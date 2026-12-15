"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase";
import { getVerifiedStudent, requireStudent } from "@/lib/classroom/dal";
import { isResourcePayReady, payClientKey } from "@/lib/classroom/resource-pay";
import { resourceOrderId } from "@/lib/classroom/resource-order";

/** 유료 자료 구매 신청 → 선생님이 결제 안내 후 열어준다 (결제 설정이 없을 때만 쓰는 예비 방법) */
export async function requestPurchase(formData: FormData) {
  const student = await requireStudent();
  const id = String(formData.get("id"));
  if (!/^[0-9a-f-]{36}$/.test(id)) return;
  const supabase = createServerSupabaseClient();
  const { data: resource } = await supabase.from("resources").select("id, price").eq("id", id).maybeSingle();
  if (!resource?.price) return;
  await supabase
    .from("resource_requests")
    .upsert({ resource_id: id, student_id: student.id }, { onConflict: "resource_id,student_id", ignoreDuplicates: true });
  revalidatePath(`/student/resources/${id}`);
  revalidatePath("/student/resources");
  revalidatePath("/teacher/resources");
}

export type ResourcePayStart =
  | { clientKey: string; orderId: string; amount: number; orderName: string; customerName: string }
  | { error: string };

/** 결제창 열기 전: 가격은 서버에서 정한다 */
export async function startResourcePayment(id: string): Promise<ResourcePayStart> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return { error: "자료를 찾을 수 없어요." };
  if (!isResourcePayReady()) return { error: "결제 준비 중이에요. 카카오톡으로 문의해 주세요." };
  const student = await getVerifiedStudent();
  if (!student) return { error: "먼저 로그인해 주세요." };
  const supabase = createServerSupabaseClient();
  const [{ data: r }, { data: access }] = await Promise.all([
    supabase.from("resources").select("id, title, price, is_published").eq("id", id).maybeSingle(),
    supabase.from("resource_access").select("granted_at").eq("resource_id", id).eq("student_id", student.id).maybeSingle(),
  ]);
  if (!r?.price || !r.is_published) return { error: "판매 중인 자료가 아니에요." };
  if (access) return { error: "이미 내 자료실에 있어요." };
  const clientKey = await payClientKey().catch(() => "");
  if (!clientKey) return { error: "결제 준비 중이에요. 카카오톡으로 문의해 주세요." };
  return {
    clientKey,
    orderId: resourceOrderId(r.id),
    amount: r.price,
    orderName: String(r.title).slice(0, 100),
    customerName: student.name,
  };
}
