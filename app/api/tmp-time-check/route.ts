import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase";
import { assessPronunciation } from "@/lib/classroom/azure-speech";

export const maxDuration = 60;

/** 임시(2026-12-30): 시각 문장 채점 수정 확인용. 저장하지 않고 점수만 돌려준다. 확인 뒤 삭제 */
export async function POST(request: NextRequest) {
  const key = request.headers.get("x-key") ?? "";
  if (createHash("sha256").update(key).digest("hex") !== "d450b9de018992ff45064ac7011adeb4c81806349a7392ba545f01dfacddea02") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { ids } = (await request.json()) as { ids: string[] };
  const supabase = createServerSupabaseClient();
  const { data } = await supabase
    .from("submissions")
    .select("id, audio_path, overall_score, lesson_items!inner(sentence)")
    .in("id", ids.slice(0, 12));
  const out = [];
  for (const r of data ?? []) {
    const sentence = (r.lesson_items as unknown as { sentence: string }).sentence;
    try {
      const file = await supabase.storage.from("shadowing").download(r.audio_path);
      if (file.error) throw file.error;
      const a = await assessPronunciation(new Uint8Array(await file.data.arrayBuffer()), sentence);
      out.push({ id: r.id, sentence, before: r.overall_score, after: a.overall, completeness: a.completeness, words: a.words.map((w) => `${w.word}:${w.accuracy}:${w.errorType}`).join(" ") });
    } catch (e) {
      out.push({ id: r.id, error: String(e).slice(0, 200) });
    }
  }
  return NextResponse.json(out);
}
