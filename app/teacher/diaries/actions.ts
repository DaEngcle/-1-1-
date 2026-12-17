"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase";
import { requireTeacher } from "@/lib/classroom/dal";
import { sendPushToStudent } from "@/lib/classroom/push";

/** 일기에 선생님 코멘트 남기기 (처음 달 때만 학생에게 알림) */
export async function saveDiaryComment(diaryId: string, formData: FormData) {
  await requireTeacher();
  const comment = String(formData.get("comment") ?? "").trim().slice(0, 2000);
  const supabase = createServerSupabaseClient();
  const { data: diary } = await supabase
    .from("diaries")
    .select("id, student_id, teacher_comment")
    .eq("id", diaryId)
    .maybeSingle();
  if (!diary) return;
  await supabase
    .from("diaries")
    .update({ teacher_comment: comment || null, teacher_commented_at: comment ? new Date().toISOString() : null })
    .eq("id", diaryId);
  if (comment && !diary.teacher_comment) {
    await sendPushToStudent(
      diary.student_id as string,
      { title: "📔 다니엘 쌤이 일기에 코멘트를 남겼어요", body: comment.slice(0, 80), url: "/student/diary", tag: `diary:${diaryId}` },
      "diary_comment",
    ).catch((e) => console.error("일기 코멘트 알림 실패:", e));
  }
  revalidatePath("/teacher/diaries");
  revalidatePath("/student/diary");
}
