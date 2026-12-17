"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTts } from "@/app/_ui/audio/use-tts";
import { markChanges, type DiaryFeedback } from "@/lib/classroom/diary";
import { retryDiaryFeedback } from "./actions";

export function DiaryFeedbackView({ feedback }: { feedback: DiaryFeedback }) {
  const { play, stop, playingKey } = useTts();
  const changed = feedback.lines.filter((l) => l.original.trim() !== l.corrected.trim());

  function toggle(text: string, key: string) {
    if (playingKey === key) stop();
    else void play(text, "normal", key);
  }

  return (
    <div className="flex flex-col gap-4 text-sm leading-relaxed text-zinc-800">
      <p className="rounded-xl bg-brand-50 px-3 py-2 font-medium text-brand-800">🐱 {feedback.praise}</p>

      <section className="flex flex-col gap-2">
        <h3 className="text-xs font-bold text-zinc-500">✏️ 이렇게 고치면 자연스러워요{changed.length === 0 ? " · 고칠 곳이 없어요!" : ""}</h3>
        <ol className="flex flex-col gap-2">
          {feedback.lines.map((l, i) => {
            const same = l.original.trim() === l.corrected.trim();
            const key = `line:${i}`;
            return (
              <li key={i} className="flex items-start gap-2 rounded-xl border border-slate-100 bg-white p-2.5">
                <div className="min-w-0 flex-1">
                  {!same && <p className="text-xs text-zinc-400 line-through decoration-red-300">{l.original}</p>}
                  <p className="text-[15px] text-zinc-900">
                    {markChanges(l.original, l.corrected).map(([w, isNew], k) => (
                      <span key={k}>
                        {k > 0 && " "}
                        {isNew && !same ? <b className="rounded bg-emerald-50 px-0.5 text-emerald-700">{w}</b> : w}
                      </span>
                    ))}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggle(l.corrected, key)}
                  aria-label="원어민 발음 듣기"
                  className={`shrink-0 rounded-lg border px-2 py-1 text-xs font-semibold ${playingKey === key ? "border-brand-400 bg-brand-50 text-brand-700" : "border-slate-200 text-zinc-600"}`}
                >
                  {playingKey === key ? "■" : "▶︎ 듣기"}
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      {feedback.points.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <h3 className="text-xs font-bold text-zinc-500">🔑 꼭 기억할 것</h3>
          <ol className="flex flex-col gap-1.5">
            {feedback.points.map((p, i) => (
              <li key={i}>
                <b className="text-zinc-900">
                  {i + 1}. {p.title}
                </b>
                <p className="text-zinc-700">{p.explain}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {feedback.aussie.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <h3 className="text-xs font-bold text-zinc-500">🇦🇺 호주에서는 이렇게도 말해요</h3>
          {feedback.aussie.map((a, i) => (
            <button
              key={i}
              type="button"
              onClick={() => toggle(a.phrase, `aussie:${i}`)}
              className="rounded-xl bg-amber-50 px-3 py-2 text-left"
            >
              <b className="text-amber-900">“{a.phrase}”</b> <span className="text-xs text-amber-700">🔊</span>
              <span className="block text-xs text-amber-800">{a.meaning}</span>
            </button>
          ))}
        </section>
      )}

      {feedback.helps.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="text-xs font-bold text-zinc-500">💬 한국어로 쓴 부분</h3>
          {feedback.helps.map((h, i) => (
            <p key={i}>
              {h.ko} → <b className="text-zinc-900">{h.en}</b>
            </p>
          ))}
        </section>
      )}
    </div>
  );
}

export function RetryFeedback({ diaryId }: { diaryId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm text-zinc-600">일기는 저장됐는데 AI 첨삭이 잠깐 안 됐어요.</p>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const res = await retryDiaryFeedback(diaryId);
            if (res.ok) router.refresh();
            else setError(res.error);
          })
        }
        className="self-start rounded-lg border border-brand-300 px-3 py-1.5 text-sm font-semibold text-brand-700 disabled:opacity-50"
      >
        {pending ? "다시 읽는 중…" : "다시 첨삭 받기"}
      </button>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
