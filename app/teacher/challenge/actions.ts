"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase";
import { requireTeacher } from "@/lib/classroom/dal";
import { CHALLENGE, parseRoster } from "@/lib/classroom/diary-pass";

export type AddState = { message: string; bad: string[] } | undefined;

/** 챌린지 신청자 넣기 (여러 명 한 번에). 이미 있는 번호는 이름만 고친다 */
export async function addChallengers(_prev: AddState, formData: FormData): Promise<AddState> {
  await requireTeacher();
  const { people, bad } = parseRoster(String(formData.get("people") ?? "").slice(0, 20_000));
  if (people.length === 0) return { message: "추가할 사람이 없어요. 한 줄에 '이름 전화번호'로 적어 주세요.", bad };
  const { error } = await createServerSupabaseClient()
    .from("diary_passes")
    .upsert(
      people.map((p) => ({ ...p, label: CHALLENGE.label, starts_on: CHALLENGE.startsOn, ends_on: CHALLENGE.endsOn })),
      { onConflict: "phone,label" },
    );
  if (error) {
    console.error("챌린지 명단 저장 실패:", error.message);
    return { message: "저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.", bad };
  }
  revalidatePath("/teacher/challenge");
  return { message: `${people.length}명을 명단에 넣었어요.`, bad };
}

/** 명단에서 빼기: 일기 권한만 없어지고 학생 계정과 쓴 일기는 그대로 */
export async function removeChallenger(id: string) {
  await requireTeacher();
  await createServerSupabaseClient().from("diary_passes").delete().eq("id", id);
  revalidatePath("/teacher/challenge");
}
