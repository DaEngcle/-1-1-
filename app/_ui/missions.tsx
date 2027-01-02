"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { addMyMission, checkMission, removeMyMission } from "@/app/student/mission-actions";
import { MISSION_HOURS, MISSION_LABEL_MAX, MY_MISSION_MAX, hourLabel, type TodayMission } from "@/lib/classroom/mission";
import { ConfirmButton } from "./confirm-button";
import { cardClass, inputClass, primaryButtonClass } from "./styles";
import { SubmitButton } from "./submit-button";

/** 오늘의 미션: 시간표처럼 보여주고, 학생이 자기 미션을 더할 수 있다 */
export function Missions({ missions }: { missions: TodayMission[] }) {
  const [adding, setAdding] = useState(false);
  const [state, action] = useActionState(addMyMission, undefined);
  const done = missions.filter((m) => m.done).length;
  const all = missions.length > 0 && done === missions.length;
  const full = missions.filter((m) => m.mine).length >= MY_MISSION_MAX;

  return (
    <section className={cardClass}>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-bold text-zinc-900">오늘의 미션</h2>
        <span className={`text-xs ${all ? "font-semibold text-emerald-700" : "text-zinc-500"}`}>
          {all ? "🎉 오늘 미션 완료!" : `${done}/${missions.length}`}
        </span>
      </div>
      <ul className="flex flex-col gap-1.5 text-sm">
        {missions.map((m) => {
          const text = (
            <>
              <span aria-hidden>{m.done ? "✅" : "⬜️"}</span>
              <span className="w-16 shrink-0 text-left text-xs font-semibold text-brand-600">{hourLabel(m.hour)}</span>
              <span className={`min-w-0 flex-1 text-left font-semibold ${m.done ? "text-zinc-400 line-through" : "text-zinc-900"}`}>{m.label}</span>
            </>
          );
          const row = "flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5";
          return (
            <li key={m.id} className="flex items-center gap-1">
              {m.href ? (
                <Link href={m.href} className={row}>
                  {text}
                  <span aria-hidden className="text-brand-600">
                    →
                  </span>
                </Link>
              ) : (
                <form action={checkMission.bind(null, m.id, !m.done)} className="flex min-w-0 flex-1">
                  <button type="submit" aria-pressed={m.done} className={row}>
                    {text}
                  </button>
                </form>
              )}
              {m.mine && (
                <form action={removeMyMission.bind(null, m.id)}>
                  <ConfirmButton message={`'${m.label}' 미션을 지울까요?`} className="px-2 py-2 text-xs text-zinc-400">
                    삭제
                  </ConfirmButton>
                </form>
              )}
            </li>
          );
        })}
      </ul>

      {adding && !full ? (
        <form action={action} className="mt-3 flex flex-col gap-2">
          <input
            name="label"
            required
            maxLength={MISSION_LABEL_MAX}
            aria-label="할 일"
            placeholder="예: 출근길에 표현 3개 외우기"
            className={inputClass}
          />
          <div className="flex gap-2">
            <select name="hour" defaultValue={18} aria-label="시간" className={`${inputClass} flex-1`}>
              {MISSION_HOURS.map((h) => (
                <option key={h} value={h}>
                  {hourLabel(h)}
                </option>
              ))}
            </select>
            <SubmitButton className={primaryButtonClass}>추가</SubmitButton>
          </div>
          {state?.error && (
            <p role="alert" className="text-sm text-rose-600">
              {state.error}
            </p>
          )}
        </form>
      ) : null}
      <div className="mt-3 flex items-center justify-between text-xs font-semibold">
        {full ? (
          <span className="text-zinc-400">내 미션은 {MY_MISSION_MAX}개까지예요</span>
        ) : (
          <button type="button" onClick={() => setAdding((v) => !v)} className="text-brand-700">
            {adding ? "닫기" : "＋ 내 미션 추가"}
          </button>
        )}
        <Link href="/student/settings#notify" className="text-zinc-500 underline">
          🔔 시간 맞춰 알림 받기
        </Link>
      </div>
    </section>
  );
}
