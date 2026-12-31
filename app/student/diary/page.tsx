import Link from "next/link";
import { createServerSupabaseClient } from "@/lib/supabase";
import { requireStudent } from "@/lib/classroom/dal";
import { cardClass } from "@/app/_ui/styles";
import { isDiaryFeedback } from "@/lib/classroom/diary";
import { getDiaryAccess, nextDiaryDay } from "@/lib/classroom/diary-db";
import { DiaryForm } from "./diary-form";
import { DiaryFeedbackView, RetryFeedback } from "./diary-feedback";

// 제출하면서 AI 첨삭까지 기다린다
export const maxDuration = 60;

/** 첨삭 중에 끊겨서 2분 넘게 '읽는 중'으로 남은 일기 */
function isStuck(createdAt: string) {
  return Date.now() - new Date(createdAt).getTime() > 2 * 60_000;
}

function dayLabel(day: string) {
  const [, m, d] = day.split("-").map(Number);
  const w = "일월화수목금토"[new Date(`${day}T00:00:00Z`).getUTCDay()];
  return `${m}월 ${d}일 (${w})`;
}

export default async function DiaryPage() {
  const student = await requireStudent();
  const access = await getDiaryAccess(student);
  const supabase = createServerSupabaseClient();
  const [{ data }, next] = await Promise.all([
    supabase
      .from("diaries")
      .select("id, day, content, status, feedback, teacher_comment, created_at")
      .eq("student_id", student.id)
      .order("created_at", { ascending: false })
      .limit(60),
    access.kind === "locked" ? Promise.resolve(null) : nextDiaryDay(student.id, access.kind === "weekly"),
  ]);
  const diaries = data ?? [];

  return (
    <>
      <div>
        <h1 className="text-xl font-bold text-zinc-900">📔 영어 일기</h1>
        <p className="text-sm text-zinc-500">
          오늘 있었던 일을 영어로 써 보세요. 내면 AI 선생님이 바로 고쳐 주고, 다니엘 쌤이 가끔 코멘트도 달아요.
        </p>
      </div>

      <section className={cardClass}>
        {access.kind === "locked" && access.upcoming ? (
          <p className="text-sm text-zinc-700">
            🔥 <b>{access.upcoming.label}</b> 신청이 확인됐어요. <b>{dayLabel(access.upcoming.starts_on)}</b>부터{" "}
            {dayLabel(access.upcoming.ends_on)}까지 여기서 하루 한 편씩 쓸 수 있어요.
          </p>
        ) : access.kind === "locked" ? (
          <div className="flex flex-col gap-2 text-sm text-zinc-700">
            <p>영어 일기 첨삭은 수강생·멤버십 회원이 쓸 수 있어요.</p>
            <Link href="/student/membership" className="self-start rounded-lg bg-brand-600 px-3 py-2 font-semibold text-white">
              멤버십 알아보기
            </Link>
          </div>
        ) : next ? (
          <p className="text-sm text-zinc-700">
            {access.kind === "weekly" ? (
              <>
                ✅ 이번 주 일기를 냈어요. 체험 기간에는 일주일에 한 편이라 <b>{dayLabel(next)}</b>부터 또 쓸 수 있어요.
              </>
            ) : (
              <>✅ 오늘 일기를 냈어요. 내일 또 써 주세요!</>
            )}
          </p>
        ) : (
          <>
            <h2 className="mb-2 text-sm font-bold text-zinc-800">
              오늘의 일기 <span className="font-normal text-zinc-500">· {access.kind === "weekly" ? "체험 기간: 일주일에 1편" : access.pass ? `하루 1편 · ${access.pass.label} (${dayLabel(access.pass.ends_on)}까지)` : "하루 1편"}</span>
            </h2>
            <DiaryForm />
          </>
        )}
      </section>

      {diaries.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-bold text-zinc-700">내 일기</h2>
          {diaries.map((d, i) => (
            <details key={d.id} open={i === 0} className={`${cardClass} group`}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
                <span className="font-semibold text-zinc-900">{dayLabel(d.day as string)}</span>
                <span className="flex items-center gap-1.5 text-xs">
                  {d.teacher_comment && <span className="rounded-full bg-violet-50 px-2 py-0.5 font-semibold text-violet-700">쌤 코멘트</span>}
                  <span className="text-zinc-400 group-open:rotate-180">▾</span>
                </span>
              </summary>
              <div className="mt-3 flex flex-col gap-4">
                <div>
                  <h3 className="mb-1 text-xs font-bold text-zinc-500">📝 내가 쓴 일기</h3>
                  <p className="whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-zinc-700">{d.content}</p>
                </div>
                {d.status === "done" && isDiaryFeedback(d.feedback) ? (
                  <DiaryFeedbackView feedback={d.feedback} />
                ) : d.status === "failed" || isStuck(d.created_at as string) ? (
                  <RetryFeedback diaryId={d.id} />
                ) : (
                  <p className="text-sm text-zinc-500">AI 선생님이 읽는 중이에요… 잠시 뒤 새로고침해 주세요.</p>
                )}
                {d.teacher_comment && (
                  <div className="rounded-xl border border-violet-100 bg-violet-50 p-3 text-sm">
                    <span className="mb-1 block text-xs font-bold text-violet-700">👨‍🏫 다니엘 쌤 코멘트</span>
                    <p className="whitespace-pre-wrap text-zinc-800">{d.teacher_comment}</p>
                  </div>
                )}
              </div>
            </details>
          ))}
        </section>
      )}
    </>
  );
}
