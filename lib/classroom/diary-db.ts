import "server-only";
import { createServerSupabaseClient } from "@/lib/supabase";
import { kstDate } from "./stats";
import { addDays } from "./membership";
import { diaryAccess, type DiaryAccess, type DiaryPass } from "./diary";

/** 이 학생이 지금 일기를 몇 편 쓸 수 있는지. 챌린지 명단은 전화번호로 찾는다 */
export async function getDiaryAccess(student: Parameters<typeof diaryAccess>[0] & { id: string }): Promise<DiaryAccess> {
  const supabase = createServerSupabaseClient();
  const today = kstDate(new Date());
  const { data: me, error } = await supabase.from("students").select("phone").eq("id", student.id).maybeSingle();
  if (error) console.error("일기 권한 조회 실패:", error.message);
  if (!me?.phone) return diaryAccess(student, [], today);
  const { data, error: passError } = await supabase
    .from("diary_passes")
    .select("label, starts_on, ends_on")
    .eq("phone", me.phone)
    .gte("ends_on", today)
    .order("starts_on");
  if (passError) console.error("챌린지 명단 조회 실패:", passError.message);
  return diaryAccess(student, (data ?? []) as DiaryPass[], today);
}

/** 오늘(체험생은 최근 7일) 이미 쓴 일기가 있으면 다음에 쓸 수 있는 날, 없으면 null */
export async function nextDiaryDay(studentId: string, weekly: boolean): Promise<string | null> {
  const today = kstDate(new Date());
  const from = weekly ? addDays(today, -6) : today;
  const { data } = await createServerSupabaseClient()
    .from("diaries")
    .select("day")
    .eq("student_id", studentId)
    .gte("day", from)
    .order("day", { ascending: false })
    .limit(1);
  const last = data?.[0]?.day as string | undefined;
  if (!last) return null;
  return weekly ? addDays(last, 7) : addDays(today, 1);
}
