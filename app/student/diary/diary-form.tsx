"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DIARY_MAX_CHARS } from "@/lib/classroom/diary";
import { submitDiary } from "./actions";

const DRAFT_KEY = "dingle:diaryDraft";

export function DiaryForm() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // 쓰다가 나가도 남아 있게 (이 기기에만)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setText(saved);
    } catch {}
  }, []);
  function change(v: string) {
    setText(v);
    try {
      localStorage.setItem(DRAFT_KEY, v);
    } catch {}
  }

  function submit() {
    setError(null);
    start(async () => {
      const res = await submitDiary(text);
      if (res.ok) {
        try {
          localStorage.removeItem(DRAFT_KEY);
        } catch {}
        setText("");
        router.refresh();
      } else setError(res.error);
    });
  }

  const over = text.length > DIARY_MAX_CHARS;
  return (
    <div className="flex flex-col gap-2">
      <textarea
        value={text}
        onChange={(e) => change(e.target.value)}
        disabled={pending}
        rows={9}
        placeholder={"Today I ...\n\n모르는 말은 한국어로 써도 돼요.\n예) I went to the gym and (팔 운동) did."}
        className="w-full rounded-2xl border border-slate-200 bg-white p-3 text-base leading-relaxed text-zinc-900 outline-none focus:border-brand-400"
      />
      <div className="flex items-center justify-between gap-2">
        <span className={`text-xs tabular-nums ${over ? "font-bold text-red-600" : "text-zinc-500"}`}>
          {text.length} / {DIARY_MAX_CHARS}자
        </span>
        <button
          type="button"
          onClick={submit}
          disabled={pending || over || text.trim().length < 10}
          className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
        >
          {pending ? "AI 선생님이 읽는 중… (10초쯤)" : "제출하고 피드백 받기"}
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
