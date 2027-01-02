"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRecorder } from "@/app/_ui/audio/use-recorder";
import { useTts } from "@/app/_ui/audio/use-tts";
import { CatSprite } from "@/app/_ui/cat";
import { useMyCat } from "@/app/_ui/cat-context";
import type { NewsChunk } from "@/lib/classroom/news-chunks";
import { markNewsRead } from "../actions";

type Expression = { phrase: string; meaning: string; example: string; example_ko: string; note?: string };
type Quiz = { question: string; choices: string[]; answer: number; explain: string };

// 뉴스 읽어주기 목소리: AI 면접에 쓰는 사람 같은 목소리 + 호주 억양
const NEWS_VOICE = "ava_au";
// 이 화면에서 소리는 하나만: 다른 버튼을 누르면 재생 중이던 소리를 멈춘다
let stopCurrent: (() => void) | null = null;

function Speak({ text, label = "🔊", slow }: { text: string; label?: string; slow?: boolean }) {
  const { play, stop, playingKey } = useTts();
  const speed = slow ? "slow" : "normal";
  const key = `${speed}:${text}`;
  const playing = playingKey === key;
  return (
    <button
      type="button"
      aria-label={playing ? "정지" : undefined}
      onClick={() => {
        if (playing) {
          stop();
          return;
        }
        stopCurrent?.();
        stopCurrent = stop;
        void play(text, speed, key, NEWS_VOICE);
      }}
      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold transition-colors ${
        playing ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-700 hover:bg-brand-100"
      }`}
    >
      {playing ? "⏹ 정지" : label}
    </button>
  );
}

/** 요약 듣기 + 덩어리마다 바로 밑에 직독직해 + 전체 해석 보기 */
export function NewsSummary({ en, ko, chunks }: { en: string; ko: string; chunks: NewsChunk[][] | null }) {
  const [showChunks, setShowChunks] = useState(true);
  const [showKo, setShowKo] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Speak text={en} label="🔊 듣기" />
        <Speak text={en} label="🐢 천천히" slow />
        <button
          type="button"
          onClick={() => setShowKo((v) => !v)}
          className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-zinc-700"
        >
          {showKo ? "전체 해석 숨기기" : "🇰🇷 전체 해석"}
        </button>
        {chunks && (
          <button
            type="button"
            onClick={() => setShowChunks((v) => !v)}
            className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-zinc-700"
          >
            {showChunks ? "직독직해 숨기기" : "✏️ 직독직해 보기"}
          </button>
        )}
      </div>
      {chunks && showChunks ? (
        <div className="flex flex-col gap-4">
          {chunks.map((sentence, si) => (
            <p key={si} className="flex flex-wrap gap-x-3 gap-y-2">
              {sentence.map((c, ci) => (
                <span key={ci} className="flex max-w-full flex-col border-b-2 border-brand-100 pb-0.5">
                  <span lang="en" className="text-[17px] leading-snug text-zinc-900">
                    {c.en}
                  </span>
                  <span className="text-[13px] leading-snug text-brand-700">{c.ko}</span>
                </span>
              ))}
            </p>
          ))}
        </div>
      ) : (
        <p className="text-[17px] leading-relaxed text-zinc-900">{en}</p>
      )}
      {showKo && <p className="rounded-xl bg-slate-50 p-3 text-sm leading-relaxed text-zinc-700">{ko}</p>}
    </div>
  );
}

// 요약문을 천천히 읽어도 충분한 길이
const MAX_READ_SECONDS = 120;
// 아주 짧은 무음: 누른 순간 재생기를 풀어 둬야 아이폰에서 원어민 소리 다음에 내 녹음이 이어진다
const SILENT_WAV = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

/** 마지막으로 직접 읽어 녹음하고, 앞에서 들은 원어민 소리와 번갈아 듣는다. 녹음은 이 화면에만 있고 저장하지 않는다 */
export function NewsCompare({ text }: { text: string }) {
  const { play, stop: stopNative } = useTts();
  const recorder = useRecorder(MAX_READ_SECONDS);
  const mine = useRef<HTMLAudioElement | null>(null);
  const turn = useRef(0);
  const [now, setNow] = useState<"native" | "mine" | null>(null);

  function stopAll() {
    turn.current++;
    stopNative();
    if (mine.current) {
      mine.current.onended = null;
      mine.current.pause();
    }
    setNow(null);
  }
  useEffect(
    () => () => {
      turn.current++;
      mine.current?.pause();
    },
    [],
  );

  async function listen(order: ("native" | "mine")[]) {
    stopCurrent?.();
    stopAll();
    stopCurrent = stopAll;
    const id = turn.current;
    const url = recorder.url;
    const audio = (mine.current ??= new Audio());
    if (order[0] === "native" && order.length > 1) {
      audio.src = SILENT_WAV;
      void audio.play().catch(() => {});
    }
    for (const who of order) {
      setNow(who);
      if (who === "native") {
        if (!(await play(text, "normal", `compare:${text}`, NEWS_VOICE))) break;
      } else if (url) {
        audio.src = url;
        const ok = await new Promise<boolean>((resolve) => {
          audio.onended = () => resolve(true);
          audio.play().catch(() => resolve(false));
        });
        if (!ok) break;
      }
      if (id !== turn.current) return;
    }
    if (id === turn.current) setNow(null);
  }

  const btn = (on: boolean) =>
    `rounded-full px-3 py-2 text-sm font-bold ${on ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-700"}`;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-zinc-500">아래 글을 소리 내어 읽고 녹음한 뒤, 앞에서 들은 원어민 소리와 비교해 보세요.</p>
      <p className="rounded-xl bg-slate-50 p-3 text-[15px] leading-relaxed text-zinc-900">{text}</p>
      {recorder.recording ? (
        <button type="button" onClick={recorder.stop} className="rounded-xl bg-rose-600 px-4 py-3 font-bold text-white">
          ⏹ 다 읽었어요 ({recorder.seconds}초)
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            stopCurrent?.();
            stopAll();
            void recorder.start();
          }}
          className="rounded-xl bg-brand-600 px-4 py-3 font-bold text-white"
        >
          {recorder.url ? "🎙 다시 녹음하기" : "🎙 읽고 녹음하기"}
        </button>
      )}
      {recorder.error && (
        <p role="alert" className="text-sm text-rose-600">
          {recorder.error}
        </p>
      )}
      {recorder.url && !recorder.recording && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn(now === "native")} onClick={() => (now === "native" ? stopAll() : void listen(["native"]))}>
            {now === "native" ? "⏹ 원어민" : "🔊 원어민"}
          </button>
          <button type="button" className={btn(now === "mine")} onClick={() => (now === "mine" ? stopAll() : void listen(["mine"]))}>
            {now === "mine" ? "⏹ 내 녹음" : "🎧 내 녹음"}
          </button>
          <button type="button" className={btn(false)} onClick={() => void listen(["native", "mine"])}>
            🔁 이어서 비교
          </button>
        </div>
      )}
      <p className="text-[11px] text-zinc-400">녹음은 저장되지 않아요. 이 화면을 나가면 사라져요.</p>
    </div>
  );
}

/** 핵심 표현 카드 */
export function ExpressionList({ items }: { items: Expression[] }) {
  return (
    <ol className="flex flex-col gap-2">
      {items.map((x, i) => (
        <li key={i} className="flex flex-col gap-1 rounded-2xl border border-slate-200 p-3">
          <div className="flex items-start justify-between gap-2">
            <p>
              <b className="text-lg text-brand-700">{x.phrase}</b>{" "}
              <span className="text-sm text-zinc-600">{x.meaning}</span>
            </p>
            <Speak text={x.phrase} />
          </div>
          <div className="flex items-start justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
            <p className="text-sm">
              <span className="text-zinc-900">{x.example}</span>
              <br />
              <span className="text-zinc-500">{x.example_ko}</span>
            </p>
            <Speak text={x.example} />
          </div>
          {x.note && <p className="text-xs text-amber-700">💡 {x.note}</p>}
        </li>
      ))}
    </ol>
  );
}

/** 3지선다 미니 퀴즈. 다 풀면 고양이가 반응하고 기록을 남긴다 */
export function NewsQuiz({ newsId, quiz }: { newsId: string; quiz: Quiz[] }) {
  const [picked, setPicked] = useState<(number | null)[]>(() => quiz.map(() => null));
  const [, startTransition] = useTransition();
  const cat = useMyCat();
  const done = picked.every((p) => p !== null);
  const correct = picked.filter((p, i) => p === quiz[i].answer).length;

  function pick(qi: number, ci: number) {
    if (picked[qi] !== null) return;
    const next = picked.map((p, i) => (i === qi ? ci : p));
    setPicked(next);
    if (next.every((p) => p !== null)) {
      const score = (next.filter((p, i) => p === quiz[i].answer).length / quiz.length) * 100;
      startTransition(() => markNewsRead(newsId, score));
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {quiz.map((q, qi) => (
        <div key={qi} className="flex flex-col gap-2">
          <p className="font-bold text-zinc-900">
            Q{qi + 1}. {q.question}
          </p>
          <div className="flex flex-col gap-1.5">
            {q.choices.map((c, ci) => {
              const chosen = picked[qi] === ci;
              const answered = picked[qi] !== null;
              const right = ci === q.answer;
              return (
                <button
                  key={ci}
                  type="button"
                  onClick={() => pick(qi, ci)}
                  disabled={answered}
                  className={`rounded-xl border-2 px-3 py-2 text-left text-sm font-semibold transition-colors ${
                    answered && right
                      ? "border-green-500 bg-green-50 text-green-800"
                      : chosen
                        ? "border-red-400 bg-red-50 text-red-700"
                        : "border-slate-200 bg-white text-zinc-800 hover:border-brand-300"
                  }`}
                >
                  {c}
                </button>
              );
            })}
          </div>
          {picked[qi] !== null && <p className="text-xs text-zinc-600">{q.explain}</p>}
        </div>
      ))}
      {done && (
        <div className="flex items-center gap-2 rounded-2xl bg-brand-50 p-3">
          {cat && (
            <CatSprite
              breed={cat.breed}
              stage={cat.stage}
              mood={correct === quiz.length ? "cheer" : correct > 0 ? "happy" : "sad"}
              className="h-14 w-16 shrink-0"
            />
          )}
          <p className="text-sm font-bold text-brand-700">
            {cat?.name && <span className="block text-[11px] font-semibold text-brand-500">{cat.name}</span>}
            {correct === quiz.length
              ? `${quiz.length}문제 다 맞혔어! 오늘 표현 완벽해 🎉`
              : `${quiz.length}문제 중 ${correct}개 맞혔어! 표현 한 번만 더 읽어보자 💪`}
          </p>
        </div>
      )}
    </div>
  );
}
