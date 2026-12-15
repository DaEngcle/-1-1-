import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { getVerifiedStudent } from "@/lib/classroom/dal";
import { createServerSupabaseClient } from "@/lib/supabase";
import { confirmResourcePayment, lookupResourcePayment, type ProxyPayment } from "@/lib/classroom/resource-pay";
import { resourceIdFromOrder } from "@/lib/classroom/resource-order";
import { kstDate } from "@/lib/classroom/stats";

// 전자책 결제창 성공 → 여기로 돌아온다 (?paymentKey&orderId&amount). 승인되면 바로 자료실에 열어 준다
export const maxDuration = 60;

// 결제 기록용 구글 시트 (dingle-english 결제와 같은 시트)
const SHEET_URL =
  "https://script.google.com/macros/s/AKfycbwTP9sQcFhrh_R9JwejWF89J0oVwurzVdtD1l-IEgXNF5XRjUsWyHTIoMxalzQ_bHUd/exec";

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const paymentKey = url.searchParams.get("paymentKey") ?? "";
  const orderId = url.searchParams.get("orderId") ?? "";
  const amount = Number(url.searchParams.get("amount"));
  const resourceId = resourceIdFromOrder(orderId);
  const page = (q: string) =>
    NextResponse.redirect(new URL(resourceId ? `/student/resources/${resourceId}?${q}` : `/student/resources`, url));
  const fail = (message: string) => page(`payerror=${encodeURIComponent(message)}`);

  const student = await getVerifiedStudent();
  if (!student) return NextResponse.redirect(new URL("/login", url));
  if (!paymentKey || !resourceId) return fail("결제 정보가 없어요. 다시 시도해 주세요.");

  const supabase = createServerSupabaseClient();
  const { data: r } = await supabase.from("resources").select("id, title, price").eq("id", resourceId).maybeSingle();
  if (!r?.price || amount !== r.price) return fail("결제 금액이 자료 가격과 달라요. 결제를 진행하지 않았어요.");

  let payment: ProxyPayment;
  try {
    const confirmed = await confirmResourcePayment(paymentKey, orderId, amount);
    payment = confirmed.data;
    if (!confirmed.ok) {
      // 이미 승인된 주문(새로고침 등)이면 주문번호로 다시 확인
      const again = await lookupResourcePayment(orderId).catch(() => null);
      if (again?.ok && again.data.status === "DONE" && again.data.totalAmount === r.price) payment = again.data;
      else return fail(confirmed.data.message ?? "결제 승인에 실패했어요.");
    }
  } catch {
    const again = await lookupResourcePayment(orderId).catch(() => null);
    if (again?.ok && again.data.status === "DONE" && again.data.totalAmount === r.price) payment = again.data;
    else return fail("결제 확인이 늦어지고 있어요. 잠시 후 자료실을 다시 열어 보거나 카카오톡으로 문의해 주세요.");
  }
  if (payment.status !== "DONE") return fail("결제가 끝나지 않았어요. 카카오톡으로 문의해 주세요.");

  const { data: had } = await supabase
    .from("resource_access")
    .select("granted_at")
    .eq("resource_id", r.id)
    .eq("student_id", student.id)
    .maybeSingle();
  await supabase.from("resource_access").upsert({ resource_id: r.id, student_id: student.id });
  await supabase.from("resource_requests").delete().eq("resource_id", r.id).eq("student_id", student.id);

  if (!had) {
    // 매출 기록 (한 번만)
    await supabase.from("purchases").insert({
      student_id: student.id,
      buyer_name: student.name,
      paid_on: kstDate(new Date()),
      amount: r.price,
      source: "클래스룸 자료실",
      method: "토스 카드",
      product: r.title,
      kind: "전자책",
      note: `주문번호 ${orderId}`,
    });
    const { data: s } = await supabase.from("students").select("phone").eq("id", student.id).maybeSingle();
    try {
      await fetch(SHEET_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({
          name: `[결제완료] ${student.name}`,
          phone: s?.phone ?? "",
          email: "",
          plan: `${r.title} (클래스룸 전자책)`,
          price: r.price,
          pay: `토스 카드 결제완료 · 주문번호 ${orderId}`,
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      /* 시트 기록 실패는 결제 결과에 영향 없음 */
    }
  }

  revalidatePath(`/student/resources/${r.id}`);
  revalidatePath("/student/resources");
  revalidatePath("/teacher/resources");
  revalidatePath("/teacher/sales");
  return page("paid=1");
}
