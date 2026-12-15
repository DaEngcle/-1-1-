import Link from "next/link";
import { notFound } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase";
import { requireStudent } from "@/lib/classroom/dal";
import { bookIcon, coverUrl } from "@/lib/classroom/resources";
import { discountRate, manwon } from "@/lib/classroom/price";
import { COURSE_APPLY_LINKS, COURSE_APPLY_PLAN_NAMES, canGetCourseBook, isProspect, upgradePlanFor } from "@/lib/classroom/plans";
import { SubmitButton } from "@/app/_ui/submit-button";
import { requestPurchase } from "../actions";
import { BuyButton } from "./buy-button";
import { isResourcePayReady } from "@/lib/classroom/resource-pay";

/** 유료 전자책 상세: 미리보기 + 구매 신청 */
export default async function ResourceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paid?: string; payerror?: string }>;
}) {
  const { id } = await params;
  const { paid, payerror } = await searchParams;
  const student = await requireStudent();
  const supabase = createServerSupabaseClient();
  const { data: r } = await supabase
    .from("resources")
    .select(
      "id, title, description, cover_path, price, list_price, preview_dir, preview_count, size_bytes, required_course",
    )
    .eq("id", id)
    .eq("is_published", true)
    .maybeSingle();
  // 수강생 한정 자료는 그 과정 학생에게만
  if (!r) notFound();
  const [{ data: access }, { data: request }] = await Promise.all([
    supabase
      .from("resource_access")
      .select("granted_at")
      .eq("resource_id", id)
      .eq("student_id", student.id)
      .maybeSingle(),
    supabase
      .from("resource_requests")
      .select("created_at")
      .eq("resource_id", id)
      .eq("student_id", student.id)
      .maybeSingle(),
  ]);
  // 수강생 한정 자료는 그 과정 학생이나, 선생님이 따로 열어준 학생에게만
  // 수강 전인 학생(무료회원·무료 체험)은 앞부분 미리보기만 볼 수 있다
  const locked = Boolean(r.required_course) && !canGetCourseBook(student, r.required_course!) && !access;
  if (locked && !(isProspect(student) && (r.preview_count ?? 0) > 0)) notFound();
  const owned = !locked && (!r.price || Boolean(access));
  const applyPlanName = r.required_course
    ? COURSE_APPLY_PLAN_NAMES[r.required_course] ?? upgradePlanFor(r.required_course)?.name
    : undefined;
  const cover = coverUrl(r.cover_path);
  const rate = discountRate(r.list_price, r.price);
  const pages = Array.from(
    { length: r.preview_count ?? 0 },
    (_, i) => `${r.preview_dir}/p${String(i + 1).padStart(2, "0")}.jpg`,
  );

  const applyLink = r.required_course ? COURSE_APPLY_LINKS[r.required_course] : undefined;
  const action = locked ? (
    <div className="flex flex-col gap-2">
      {applyLink && (
        <a
          href={applyLink}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-xl border-b-4 border-amber-500 bg-[#ffd23f] px-5 py-3 text-center font-extrabold text-zinc-900"
        >
          📝 수강 신청하기
        </a>
      )}
      <Link
        href={`/student/lessons?course=${r.required_course}`}
        className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-center text-sm font-bold text-zinc-700"
      >
        🎬 강의 맛보기 먼저 보기
      </Link>
    </div>
  ) : owned ? (
    <a
      href={`/api/resources/${r.id}`}
      className="rounded-xl border-b-4 border-brand-800 bg-brand-600 px-5 py-3 text-center font-bold text-white"
    >
      ⬇ 전자책 받기
    </a>
  ) : isResourcePayReady() ? (
    <BuyButton id={r.id} label={`💳 ${manwon(r.price!)} 결제하고 바로 받기`} />
  ) : request ? (
    <p className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">
      ✅ 구매 신청 완료! 선생님이 카톡으로 결제 안내를 보내드려요. 결제가
      확인되면 여기서 바로 받을 수 있어요.
    </p>
  ) : (
    <form action={requestPurchase}>
      <input type="hidden" name="id" value={r.id} />
      <SubmitButton className="w-full rounded-xl border-b-4 border-amber-500 bg-[#ffd23f] px-5 py-3 font-extrabold text-zinc-900">
        🛒 {manwon(r.price!)}에 구매 신청하기
      </SubmitButton>
    </form>
  );

  return (
    <>
      <Link href="/student/resources" className="text-xs text-zinc-500">
        ← 자료실
      </Link>
      {paid && owned && (
        <p className="rounded-xl bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
          🎉 결제가 끝났어요! 아래 버튼으로 바로 받으세요. 내 자료실에도 계속 있어요.
        </p>
      )}
      {payerror && !owned && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{payerror.slice(0, 120)}</p>
      )}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row">
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element -- 공개 표지
          <img
            src={cover}
            alt={`${r.title} 표지`}
            className="w-40 shrink-0 self-center rounded-lg shadow-md sm:self-start"
          />
        )}
        <div className="flex flex-1 flex-col gap-2">
          <h1 className="text-xl font-bold text-zinc-900">{r.required_course ? bookIcon(0, r.required_course) : "📕"} {r.title}</h1>
          {r.description && (
            <p className="text-sm text-zinc-600">{r.description}</p>
          )}
          {locked ? (
            <p className="text-sm font-semibold text-zinc-700">
              🔒 {applyPlanName ?? "이 과정"} 수강생에게 드리는 교재예요. 여기서는 앞부분만 볼 수 있어요.
            </p>
          ) : r.price && !owned ? (
            <p className="flex items-baseline gap-2">
              {rate > 0 && (
                <span className="text-lg font-extrabold text-red-500">
                  {rate}%
                </span>
              )}
              <span className="text-2xl font-extrabold text-zinc-900">
                {manwon(r.price)}
              </span>
              {r.list_price && r.list_price > r.price && (
                <span className="text-sm text-zinc-400 line-through">
                  {manwon(r.list_price)}
                </span>
              )}
            </p>
          ) : (
            <p className="text-sm font-semibold text-green-700">
              ✅ 내 자료실에 있어요
            </p>
          )}
          {action}
        </div>
      </section>

      {pages.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-bold text-zinc-900">
            👀 미리보기 (앞부분 {pages.length}쪽)
          </h2>
          {pages.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- 미리보기 페이지
            <img
              key={src}
              src={src}
              alt={`미리보기 ${i + 1}쪽`}
              loading={i < 2 ? "eager" : "lazy"}
              className="w-full rounded-xl border border-slate-200 bg-white shadow-sm"
            />
          ))}
          {!owned && (
            <div className="flex flex-col gap-2 rounded-2xl bg-[#fff8db] p-4 text-center">
              <p className="font-bold text-zinc-900">
                {locked ? "전체 교재는 수강생에게 드려요" : "뒷부분이 궁금하다면? 전체를 받아보세요"}
              </p>
              {action}
            </div>
          )}
        </section>
      )}
    </>
  );
}
