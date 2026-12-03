import "server-only";
import { createServerSupabaseClient } from "@/lib/supabase";
import { STEP_TRIAL_WEEK } from "./preview";

export type StepTrialLesson = { id: string; course_id: string; done: boolean; open: boolean };

/**
 * 1주 체험 과정의 강의 순서와 열림 상태.
 * 1주차 강의를 정렬 순서대로 보고, 첫 강의는 열려 있고 앞 강의를 완강(영상 90% 이상)하면 다음 강의가 열린다.
 */
export async function stepTrialLessons(studentId: string, courses: readonly string[]): Promise<StepTrialLesson[]> {
  if (courses.length === 0) return [];
  const supabase = createServerSupabaseClient();
  const { data: rows } = await supabase
    .from("lessons")
    .select("id, course_id, sort_order")
    .in("course_id", [...courses])
    .eq("week_number", STEP_TRIAL_WEEK)
    .eq("is_published", true)
    .order("sort_order");
  const lessons = (rows ?? []) as { id: string; course_id: string }[];
  if (lessons.length === 0) return [];
  const { data: progress } = await supabase
    .from("video_progress")
    .select("lesson_id")
    .eq("student_id", studentId)
    .not("completed_at", "is", null)
    .in(
      "lesson_id",
      lessons.map((l) => l.id),
    );
  const done = new Set((progress ?? []).map((p) => p.lesson_id as string));
  const prevDone = new Map<string, boolean>();
  return lessons.map((l) => {
    // 과정마다 첫 강의는 열려 있다
    const open = prevDone.get(l.course_id) ?? true;
    const isDone = done.has(l.id);
    prevDone.set(l.course_id, open && isDone);
    return { id: l.id, course_id: l.course_id, done: isDone, open };
  });
}
