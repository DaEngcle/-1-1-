"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase";
import { requireTeacher } from "@/lib/classroom/dal";
import { MISSION_HOURS, MISSION_KINDS, MISSION_LABEL_MAX, type MissionKind } from "@/lib/classroom/mission";

export type MissionState = { message: string; ok: boolean } | undefined;

/** 모든 학생 공통 미션 추가·수정 (id가 있으면 수정) */
export async function saveMission(_prev: MissionState, formData: FormData): Promise<MissionState> {
  await requireTeacher();
  const id = String(formData.get("id") ?? "");
  const kind = String(formData.get("kind")) as MissionKind;
  const hour = Number(formData.get("hour"));
  // 강의 미션 이름은 학생별 Day로 자동으로 붙는다
  const label = kind === "lesson" ? null : String(formData.get("label") ?? "").trim().slice(0, MISSION_LABEL_MAX) || null;
  if (!MISSION_KINDS.includes(kind) || !MISSION_HOURS.includes(hour)) return { ok: false, message: "종류와 시간을 골라 주세요." };
  if (kind === "custom" && !label) return { ok: false, message: "직접 쓰는 미션은 이름을 적어 주세요." };
  const table = createServerSupabaseClient().from("missions");
  const { error } = id
    ? await table.update({ kind, hour, label }).eq("id", id).is("student_id", null)
    : await table.insert({ kind, hour, label });
  if (error) {
    console.error("미션 저장 실패:", error.message);
    return { ok: false, message: "저장하지 못했어요. 잠시 뒤 다시 눌러 주세요." };
  }
  revalidatePath("/teacher/missions");
  revalidatePath("/student");
  return { ok: true, message: id ? "바꿨어요." : "추가했어요. 모든 학생 홈에 바로 보여요." };
}

export async function removeMission(id: string) {
  await requireTeacher();
  await createServerSupabaseClient().from("missions").delete().eq("id", id).is("student_id", null);
  revalidatePath("/teacher/missions");
  revalidatePath("/student");
}
