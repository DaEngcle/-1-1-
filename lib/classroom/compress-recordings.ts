import "server-only";
import { createServerSupabaseClient } from "@/lib/supabase";
import { wavToMp3 } from "./wav-to-mp3";

const BATCH = 100;
const CONCURRENCY = 6;

/**
 * 채점이 끝난 쉐도잉 녹음(WAV)을 MP3로 바꿔 저장공간을 아낀다 (2026-12-29 무료 한도 초과로 앱이 멈춘 뒤 추가).
 * MP3 저장 → 제출 기록의 경로 변경 → 원본 삭제 순서라, 중간에 실패해도 들을 수 있는 녹음은 항상 남는다.
 */
export async function compressRecordings(budgetMs: number) {
  const supabase = createServerSupabaseClient();
  const bucket = supabase.storage.from("shadowing");
  const deadline = Date.now() + budgetMs;
  const seen = new Set<string>();
  const result = { compressed: 0, failed: 0, savedBytes: 0 };

  async function one(row: { id: string; audio_path: string }) {
    const file = await bucket.download(row.audio_path);
    if (file.error) throw new Error(`내려받기: ${file.error.message}`);
    const wav = new Uint8Array(await file.data.arrayBuffer());
    const mp3 = wavToMp3(wav);
    if (!mp3) throw new Error("앱 녹음 형식이 아님");

    const mp3Path = row.audio_path.replace(/\.wav$/, ".mp3");
    const up = await bucket.upload(mp3Path, mp3, { contentType: "audio/mpeg", upsert: true });
    if (up.error) throw new Error(`올리기: ${up.error.message}`);
    const { data: moved, error } = await supabase
      .from("submissions")
      .update({ audio_path: mp3Path })
      .eq("id", row.id)
      .eq("audio_path", row.audio_path)
      .select("id");
    if (error || moved?.length !== 1) throw new Error(`경로 변경: ${error?.message ?? "기록 없음"}`);
    const removed = await bucket.remove([row.audio_path]);
    if (removed.error) throw new Error(`원본 삭제: ${removed.error.message}`);
    result.compressed++;
    result.savedBytes += wav.length - mp3.length;
  }

  while (Date.now() < deadline) {
    const { data, error } = await supabase.rpc("recordings_to_compress", { max_rows: BATCH });
    if (error) throw new Error(`압축할 녹음 조회 실패: ${error.message}`);
    const queue = ((data ?? []) as { id: string; audio_path: string }[]).filter((r) => !seen.has(r.id));
    if (queue.length === 0) break;
    await Promise.all(
      Array.from({ length: CONCURRENCY }, async () => {
        for (let row = queue.shift(); row && Date.now() < deadline; row = queue.shift()) {
          seen.add(row.id);
          try {
            await one(row);
          } catch (e) {
            result.failed++;
            console.error("녹음 압축 실패:", row.id, e);
          }
        }
      }),
    );
  }
  return result;
}
