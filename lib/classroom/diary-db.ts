import "server-only";
import { createServerSupabaseClient } from "@/lib/supabase";
import { kstDate } from "./stats";
import { addDays } from "./membership";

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
