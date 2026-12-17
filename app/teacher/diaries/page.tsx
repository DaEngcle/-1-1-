import { createServerSupabaseClient } from "@/lib/supabase";
import { requireTeacher } from "@/lib/classroom/dal";
import { cardClass } from "@/app/_ui/styles";
import { isDiaryFeedback } from "@/lib/classroom/diary";
import { saveDiaryComment } from "./actions";

export default async function TeacherDiariesPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  await requireTeacher();
  const { filter } = await searchParams;
  const onlyOpen = filter !== "all";
  const supabase = createServerSupabaseClient();
  let query = supabase
    .from("diaries")
    .select("id, day, content, status, feedback, teacher_comment, created_at, students(name, nickname)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (onlyOpen) query = query.is("teacher_comment", null);
  const { data } = await query;
  const rows = data ?? [];

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-extrabold text-zinc-900">📔 영어 일기</h1>
        <p className="mt-1 text-sm text-zinc-600">
          학생이 쓴 일기와 AI 첨삭이에요. 코멘트를 달면 학생에게 알림이 가요 (처음 달 때 한 번).
        </p>
        <div className="mt-2 flex gap-2 text-sm">
          <a href="/teacher/diaries" className={`rounded-full px-3 py-1 font-semibold ${onlyOpen ? "bg-zinc-900 text-white" : "bg-slate-100 text-zinc-700"}`}>
            코멘트 안 단 것
          </a>
          <a href="/teacher/diaries?filter=all" className={`rounded-full px-3 py-1 font-semibold ${!onlyOpen ? "bg-zinc-900 text-white" : "bg-slate-100 text-zinc-700"}`}>
            전체
          </a>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className={`${cardClass} text-sm text-zinc-500`}>{onlyOpen ? "코멘트할 새 일기가 없어요." : "아직 들어온 일기가 없어요."}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => {
            const st = r.students as unknown as { name: string; nickname: string | null } | null;
            const fb = isDiaryFeedback(r.feedback) ? r.feedback : null;
            return (
              <li key={r.id} className={`${cardClass} flex flex-col gap-3`}>
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                  <span className="font-semibold text-zinc-800">{st ? (st.nickname ? `${st.name} (${st.nickname})` : st.name) : "(탈퇴한 학생)"}</span>
                  <span>{r.day as string}</span>
                  {r.status !== "done" && <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">AI 첨삭 {r.status === "failed" ? "실패" : "중"}</span>}
                </div>
                <p className="whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-zinc-800">{r.content as string}</p>
                {fb && (
                  <details className="text-sm">
                    <summary className="cursor-pointer text-xs font-semibold text-brand-700">AI 첨삭 보기</summary>
                    <div className="mt-2 flex flex-col gap-1.5 text-zinc-700">
                      <p>🐱 {fb.praise}</p>
                      {fb.lines.map((l, i) => (
                        <p key={i}>
                          {l.original !== l.corrected && <span className="text-zinc-400 line-through">{l.original}</span>}{" "}
                          → <b className="text-zinc-900">{l.corrected}</b>
                        </p>
                      ))}
                      {fb.points.map((p, i) => (
                        <p key={i}>
                          🔑 <b>{p.title}</b> {p.explain}
                        </p>
                      ))}
                    </div>
                  </details>
                )}
                <form action={saveDiaryComment.bind(null, r.id as string)} className="flex flex-col gap-2">
                  <textarea
                    name="comment"
                    defaultValue={(r.teacher_comment as string | null) ?? ""}
                    rows={2}
                    placeholder="한마디 코멘트 (예: 과거형 완벽해졌네요! 내일은 오늘 먹은 음식도 써 볼까요?)"
                    className="w-full rounded-xl border border-slate-200 p-2 text-sm"
                  />
                  <button className="self-end rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white">
                    {r.teacher_comment ? "코멘트 고치기" : "코멘트 달기"}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
