"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase";
import { requireStudent } from "@/lib/classroom/dal";
import { MISSION_HOURS, MISSION_LABEL_MAX, MY_MISSION_MAX } from "@/lib/classroom/mission";
import { kstDate } from "@/lib/classroom/stats";

export type MyMissionState = { error: string } | undefined;

/** 내 미션 추가 (나에게만 보인다) */
export async function addMyMission(_prev: MyMissionState, formData: FormData): Promise<MyMissionState> {
  const student = await requireStudent();
  const label = String(formData.get("label") ?? "").trim().slice(0, MISSION_LABEL_MAX);
  const hour = Number(formData.get("hour"));
  if (!label) return { error: "할 일을 적어 주세요." };
  if (!MISSION_HOURS.includes(hour)) return { error: "시간을 골라 주세요." };
  const supabase = createServerSupabaseClient();
  const { count } = await supabase.from("missions").select("id", { count: "exact", head: true }).eq("student_id", student.id);
  if ((count ?? 0) >= MY_MISSION_MAX) return { error: `내 미션은 ${MY_MISSION_MAX}개까지 만들 수 있어요.` };
  const { error } = await supabase.from("missions").insert({ student_id: student.id, kind: "custom", label, hour });
  if (error) {
    console.error("내 미션 저장 실패:", error.message);
    return { error: "저장하지 못했어요. 잠시 뒤 다시 눌러 주세요." };
  }
  revalidatePath("/student");
}

export async function removeMyMission(id: string) {
  const student = await requireStudent();
  await createServerSupabaseClient().from("missions").delete().eq("id", id).eq("student_id", student.id);
  revalidatePath("/student");
}

/** 직접 체크하는 미션을 했음/안 했음으로 바꾼다 */
export async function checkMission(id: string, done: boolean) {
  const student = await requireStudent();
  const supabase = createServerSupabaseClient();
  const { data: mission } = await supabase.from("missions").select("student_id, kind").eq("id", id).maybeSingle();
  if (!mission || mission.kind !== "custom" || (mission.student_id && mission.student_id !== student.id)) return;
  const row = { mission_id: id, student_id: student.id, day: kstDate(new Date()) };
  const { error } = done
    ? await supabase.from("mission_checks").upsert(row, { ignoreDuplicates: true })
    : await supabase.from("mission_checks").delete().match(row);
  if (error) console.error("미션 체크 실패:", error.message);
  revalidatePath("/student");
}
