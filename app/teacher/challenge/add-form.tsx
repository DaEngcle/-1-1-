"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/app/_ui/submit-button";
import { inputClass, primaryButtonClass } from "@/app/_ui/styles";
import { addChallengers } from "./actions";

export function AddForm() {
  const [state, action] = useActionState(addChallengers, undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      <textarea
        name="people"
        rows={4}
        required
        aria-label="신청자 이름과 전화번호"
        placeholder={"홍길동 010-1234-5678\n김영희 01098765432"}
        className={inputClass}
      />
      <SubmitButton className={`${primaryButtonClass} self-start`}>명단에 넣기</SubmitButton>
      {state && (
        <div role="status" className="text-sm text-zinc-700">
          <p className="font-semibold">{state.message}</p>
          {state.bad.length > 0 && <p className="text-rose-600">못 읽은 줄: {state.bad.join(" / ")}</p>}
        </div>
      )}
    </form>
  );
}
