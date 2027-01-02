import { createServerSupabaseClient } from "@/lib/supabase";
import { requireTeacher } from "@/lib/classroom/dal";
import type { MissionKind } from "@/lib/classroom/mission";
import { ConfirmButton } from "@/app/_ui/confirm-button";
import { cardClass, secondaryButtonClass } from "@/app/_ui/styles";
import { removeMission } from "./actions";
import { MissionForm } from "./mission-form";

export default async function TeacherMissionsPage() {
  await requireTeacher();
  const supabase = createServerSupabaseClient();
  const [{ data }, { data: subs }] = await Promise.all([
    supabase.from("missions").select("id, kind, label, hour").is("student_id", null).order("hour").order("created_at"),
    supabase.from("push_subscriptions").select("student_id"),
  ]);
  const rows = (data ?? []) as { id: string; kind: MissionKind; label: string | null; hour: number }[];
  const pushStudents = new Set((subs ?? []).map((s) => s.student_id)).size;

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-extrabold text-zinc-900">🎯 오늘의 미션</h1>
        <p className="mt-1 text-sm text-zinc-600">
          여기 있는 미션은 모든 학생 홈에 보여요. 정한 시간(한국)에 아직 안 한 학생에게 알림도 가요. 지금 알림을 켠 학생은 {pushStudents}명이에요.
        </p>
      </div>

      <ul className="flex flex-col gap-2">
        {rows.map((m) => (
          <li key={m.id} className={`${cardClass} flex flex-wrap items-start gap-2`}>
            <MissionForm mission={m} />
            <form action={removeMission.bind(null, m.id)}>
              <ConfirmButton message="이 미션을 모든 학생 화면에서 지울까요?" className={secondaryButtonClass}>
                삭제
              </ConfirmButton>
            </form>
          </li>
        ))}
      </ul>

      <div className={`${cardClass} flex flex-col gap-2`}>
        <h2 className="font-bold text-zinc-900">미션 추가</h2>
        <MissionForm />
        <p className="text-sm text-zinc-600">
          뉴스는 퀴즈까지 풀면, 강의는 90% 이상 보면, 일기·쉐도잉은 내면 자동으로 체크돼요. 일기를 쓸 수 없는 무료회원에게는 일기 대신 쉐도잉이 나와요.
        </p>
      </div>
    </section>
  );
}
