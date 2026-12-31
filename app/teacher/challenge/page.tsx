import Link from "next/link";
import { createServerSupabaseClient } from "@/lib/supabase";
import { requireTeacher } from "@/lib/classroom/dal";
import { CHALLENGE } from "@/lib/classroom/diary-pass";
import { isMembershipPlan } from "@/lib/classroom/membership";
import { isTrialPlan } from "@/lib/classroom/plans";
import { kstDate } from "@/lib/classroom/stats";
import { ConfirmButton } from "@/app/_ui/confirm-button";
import { cardClass, secondaryButtonClass } from "@/app/_ui/styles";
import { AddForm } from "./add-form";
import { removeChallenger } from "./actions";

type Member = {
  id: string;
  phone: string;
  approval: string;
  is_active: boolean;
  plan: string | null;
  access_until: string | null;
  password_hash: string | null;
  login_code_hash: string | null;
};

/** 이 사람이 지금 앱에 들어올 수 있는지 (로그인 조건과 같게) */
function accountStatus(m: Member | undefined, today: string): [string, boolean] {
  if (!m || (!m.password_hash && !m.login_code_hash)) return ["아직 가입 전", false];
  if (!m.is_active || m.approval === "rejected") return ["이용 중지된 계정", false];
  if (m.approval !== "approved") return ["가입 승인 필요", false];
  if (m.access_until && m.access_until < today && !isTrialPlan(m.plan) && !isMembershipPlan(m.plan)) return ["수강 기간이 끝나 로그인 안 됨", false];
  return ["가입 완료", true];
}

export default async function ChallengePage() {
  await requireTeacher();
  const supabase = createServerSupabaseClient();
  const today = kstDate(new Date());
  const { data: passes } = await supabase
    .from("diary_passes")
    .select("id, phone, name, label, starts_on, ends_on")
    .order("starts_on", { ascending: false })
    .order("created_at");
  const rows = passes ?? [];
  const { data: members } = rows.length
    ? await supabase
        .from("students")
        .select("id, phone, approval, is_active, plan, access_until, password_hash, login_code_hash")
        .in("phone", rows.map((r) => r.phone as string))
    : { data: [] };
  const byPhone = new Map(((members ?? []) as Member[]).map((m) => [m.phone, m]));
  const ids = [...byPhone.values()].map((m) => m.id);
  const starts = rows.map((r) => r.starts_on as string).sort();
  const { data: diaries } = ids.length
    ? await supabase.from("diaries").select("student_id, day").in("student_id", ids).gte("day", starts[0]).limit(5000)
    : { data: [] };

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-extrabold text-zinc-900">🔥 {CHALLENGE.label}</h1>
        <p className="mt-1 text-sm text-zinc-600">
          명단에 있는 사람은 {CHALLENGE.startsOn} ~ {CHALLENGE.endsOn} 동안 영어 일기를 하루 한 편 쓸 수 있어요. 강의 같은 다른 유료 기능은 열리지
          않고, 끝나면 자동으로 원래대로 돌아가요.
        </p>
      </div>

      <div className={`${cardClass} flex flex-col gap-2`}>
        <h2 className="font-bold text-zinc-900">신청자 넣기</h2>
        <p className="text-sm text-zinc-600">한 줄에 한 명, 이름과 전화번호를 적어 주세요. 아직 가입 안 한 사람도 같은 번호로 가입하면 자동으로 연결돼요.</p>
        <AddForm />
        <p className="text-sm text-zinc-600">
          신청자에게 보낼 가입 주소: <b className="select-all break-all">https://dingle-classroom.vercel.app/free?from=ALIVE</b>
        </p>
      </div>

      <h2 className="font-bold text-zinc-900">명단 {rows.length}명</h2>
      {rows.length === 0 ? (
        <p className={`${cardClass} text-sm text-zinc-500`}>아직 넣은 사람이 없어요.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((r) => {
            const m = byPhone.get(r.phone as string);
            const [status, ok] = accountStatus(m, today);
            const written = (diaries ?? []).filter((d) => d.student_id === m?.id && d.day >= r.starts_on && d.day <= r.ends_on).length;
            return (
              <li key={r.id} className={`${cardClass} flex flex-wrap items-center gap-x-3 gap-y-1 text-sm`}>
                {m ? (
                  <Link href={`/teacher/students/${m.id}`} className="font-bold text-zinc-900 underline">
                    {r.name}
                  </Link>
                ) : (
                  <b className="text-zinc-900">{r.name}</b>
                )}
                <span className="text-zinc-500">{r.phone}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${ok ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{status}</span>
                <span className="text-zinc-600">일기 {written}편</span>
                {r.label !== CHALLENGE.label && <span className="text-xs text-zinc-500">{r.label}</span>}
                <form action={removeChallenger.bind(null, r.id as string)} className="ml-auto">
                  <ConfirmButton message={`${r.name}님을 명단에서 뺄까요? 쓴 일기는 그대로 남아요.`} className={secondaryButtonClass}>
                    빼기
                  </ConfirmButton>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
