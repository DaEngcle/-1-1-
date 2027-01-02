"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/app/_ui/submit-button";
import { inputClass, primaryButtonClass } from "@/app/_ui/styles";
import { MISSION_HOURS, MISSION_KINDS, MISSION_KIND_LABEL, MISSION_LABEL_MAX, hourLabel, type MissionKind } from "@/lib/classroom/mission";
import { saveMission } from "./actions";

export function MissionForm({ mission }: { mission?: { id: string; kind: MissionKind; label: string | null; hour: number } }) {
  const [state, action] = useActionState(saveMission, undefined);
  const [kind, setKind] = useState<MissionKind>(mission?.kind ?? "custom");
  const [hour, setHour] = useState(mission?.hour ?? 18);
  const [label, setLabel] = useState(mission?.label ?? "");
  return (
    <form action={action} className="flex flex-1 flex-wrap items-center gap-2">
      {mission && <input type="hidden" name="id" value={mission.id} />}
      <select name="hour" value={hour} onChange={(e) => setHour(Number(e.target.value))} aria-label="시간" className={inputClass}>
        {MISSION_HOURS.map((h) => (
          <option key={h} value={h}>
            {hourLabel(h)}
          </option>
        ))}
      </select>
      <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as MissionKind)} aria-label="종류" className={inputClass}>
        {MISSION_KINDS.map((k) => (
          <option key={k} value={k}>
            {MISSION_KIND_LABEL[k]}
          </option>
        ))}
      </select>
      {kind !== "lesson" && (
        <input
          name="label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          required={kind === "custom"}
          maxLength={MISSION_LABEL_MAX}
          aria-label="미션 이름"
          placeholder={kind === "custom" ? "예: 오늘 배운 표현으로 혼잣말하기" : `비우면 '${MISSION_KIND_LABEL[kind]}'`}
          className={`${inputClass} min-w-48 flex-1`}
        />
      )}
      <SubmitButton className={primaryButtonClass}>{mission ? "저장" : "추가"}</SubmitButton>
      {state && (
        <p role="status" className={`w-full text-sm ${state.ok ? "text-emerald-700" : "text-rose-600"}`}>
          {state.message}
        </p>
      )}
    </form>
  );
}
