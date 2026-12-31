"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase";
import { requireStudent } from "@/lib/classroom/dal";
import { kstDate } from "@/lib/classroom/stats";
import { addVocaPlay } from "@/lib/classroom/engagement";
import { DIARY_MAX_CHARS, DIARY_POINTS } from "@/lib/classroom/diary";
import { generateDiaryFeedback } from "@/lib/classroom/diary-ai";
import { getDiaryAccess, nextDiaryDay } from "@/lib/classroom/diary-db";

type Result = { ok: true } | { ok: false; error: string };

async function runFeedback(diaryId: string, content: string) {
  const supabase = createServerSupabaseClient();
  const feedback = await generateDiaryFeedback(content);
  await supabase
    .from("diaries")
    .update(feedback ? { status: "done", feedback } : { status: "failed" })
    .eq("id", diaryId);
  return feedback !== null;
}

/** 일기 제출 → 바로 AI 첨삭 */
export async function submitDiary(raw: string): Promise<Result> {
  const student = await requireStudent();
  const access = await getDiaryAccess(student);
  if (access.kind === "locked") return { ok: false, error: "영어 일기는 수강생·멤버십 회원이 쓸 수 있어요." };
  const content = raw.normalize("NFC").replace(/\r\n/g, "\n").trim();
  if (content.length < 10) return { ok: false, error: "조금 더 써 주세요. 한두 문장이라도 괜찮아요." };
  if (content.length > DIARY_MAX_CHARS) return { ok: false, error: `${DIARY_MAX_CHARS}자까지 쓸 수 있어요.` };
  if (!/[a-z]/i.test(content)) return { ok: false, error: "영어 문장을 한 줄 이상 써 주세요. 모르는 부분만 한국어로 써도 돼요." };

  const next = await nextDiaryDay(student.id, access.kind === "weekly");
  if (next) {
    return {
      ok: false,
      error: access.kind === "weekly" ? `체험 기간에는 일주일에 한 편이에요. ${next}부터 또 쓸 수 있어요.` : "오늘 일기는 이미 냈어요. 내일 또 써 주세요!",
    };
  }

  const supabase = createServerSupabaseClient();
  const { data: diary, error } = await supabase
    .from("diaries")
    .insert({ student_id: student.id, day: kstDate(new Date()), content })
    .select("id")
    .single();
  if (error?.code === "23505") return { ok: false, error: "오늘 일기는 이미 냈어요. 내일 또 써 주세요!" };
  if (error || !diary) {
    console.error("일기 저장 실패:", error?.message);
    return { ok: false, error: "저장하지 못했어요. 잠깐 뒤에 다시 눌러 주세요." };
  }
  // 일기 쓴 날도 연속 학습일·리그 포인트에 넣는다
  await addVocaPlay(student.id, DIARY_POINTS);
  await runFeedback(diary.id, content);
  revalidatePath("/student/diary");
  revalidatePath("/teacher/diaries");
  return { ok: true };
}

/** 첨삭이 실패한 일기만 다시 첨삭 (새 일기로 치지 않음) */
export async function retryDiaryFeedback(diaryId: string): Promise<Result> {
  const student = await requireStudent();
  const supabase = createServerSupabaseClient();
  const { data: diary } = await supabase
    .from("diaries")
    .select("id, content, status, created_at")
    .eq("id", diaryId)
    .eq("student_id", student.id)
    .maybeSingle();
  // 실패했거나, 첨삭 중에 끊겨서 2분 넘게 '읽는 중'으로 남은 일기만
  const stale = diary?.status === "pending" && Date.now() - new Date(diary.created_at as string).getTime() > 2 * 60_000;
  if (!diary || (diary.status !== "failed" && !stale)) return { ok: false, error: "다시 첨삭할 일기가 없어요." };
  // 동시에 두 번 눌러도 한 번만 돌게: 상태를 바꾼 쪽만 진행 (다시 끊겨도 또 누를 수 있게 created_at을 지금으로)
  const { data: claimed } = await supabase
    .from("diaries")
    .update({ status: "pending", created_at: new Date().toISOString() })
    .eq("id", diary.id)
    .eq("status", diary.status as string)
    .eq("created_at", diary.created_at as string)
    .select("id");
  if (!claimed?.length) return { ok: false, error: "이미 첨삭 중이에요. 잠깐만 기다려 주세요." };
  const ok = await runFeedback(diary.id, diary.content as string);
  revalidatePath("/student/diary");
  return ok ? { ok: true } : { ok: false, error: "지금은 첨삭이 어려워요. 조금 뒤에 다시 눌러 주세요." };
}
