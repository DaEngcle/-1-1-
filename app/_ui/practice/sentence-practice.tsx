"use client";

import { usePref } from "@/app/_ui/prefs";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { WordResult } from "@/lib/classroom/azure-speech";
import { findTipsForSentence } from "@/lib/classroom/pronunciation-tips";
import { buildDetailedFeedback } from "@/lib/classroom/detailed-feedback";
import { splitFeedback } from "@/lib/classroom/feedback-summary";
import { useTts } from "@/app/_ui/audio/use-tts";
import { toWav16kMono } from "@/app/_ui/audio/wav";
import { useRecorder } from "@/app/_ui/audio/use-recorder";
import { useSpeechRecognition } from "@/app/_ui/audio/use-speech-recognition";
import { compareSpoken } from "@/lib/classroom/village";
import { loadRecording, saveRecording } from "@/app/_ui/audio/recording-cache";
import { CatSprite } from "@/app/_ui/cat";
import { useMyCat } from "@/app/_ui/cat-context";
import type { CatMood } from "@/lib/classroom/cat";

/** 점수에 따라 고양이 반응 */
function catReaction(score: number): { mood: CatMood; text: string } {
  if (score >= 90) return { mood: "cheer", text: "원어민 같아! 완전 최고야 🎉" };
  if (score >= 80) return { mood: "happy", text: "잘했어! 조금만 더 하면 90점이야 🔥" };
  if (score >= 60) return { mood: "default", text: "좋아! 빨간 단어만 한 번 더 따라 해볼까?" };
  return { mood: "sad", text: "괜찮아, 천천히 다시 들어보고 따라 해보자 💪" };
}

export interface PracticeResult {
  status: "pending" | "scored" | "failed";
  overall_score?: number | null;
  accuracy_score?: number | null;
  fluency_score?: number | null;
  completeness_score?: number | null;
  prosody_score?: number | null;
  word_details?: WordResult[] | null;
  feedback_text?: string | null;
  error?: string;
}

const MAX_RECORD_SECONDS = 45;

function scoreColor(score: number) {
  if (score >= 80) return "text-green-700 bg-green-50";
  if (score >= 60) return "text-amber-800 bg-amber-50";
  return "text-red-700 bg-red-50";
}

function ScoreBadge({ label, value }: { label: string; value?: number | null }) {
  if (value == null) return null;
  return (
    <div className={`flex flex-col items-center rounded-lg px-2 py-1.5 ${scoreColor(value)}`}>
      <span className="text-lg font-bold">{Math.round(value)}</span>
      <span className="text-[11px]">{label}</span>
    </div>
  );
}

function ResultView({ result, onPlayWord }: { result: PracticeResult; onPlayWord: (w: string) => void }) {
  const cat = useMyCat();
  if (result.status === "failed") {
    return <p className="text-sm text-red-600">{result.error ?? "평가에 실패했어요. 다시 녹음해보세요."}</p>;
  }
  if (result.status === "pending") {
    return <p className="text-sm text-zinc-600">제출 완료! 선생님이 확인할 거예요. (AI 자동 평가 준비 중)</p>;
  }
  const words = result.word_details ?? [];
  const weakWords = words
    .filter((w) => w.errorType !== "Insertion" && w.accuracy < 70)
    .map((w) => w.word)
    .join(" ");
  const tips = weakWords ? findTipsForSentence(weakWords) : [];
  const detailed = buildDetailedFeedback(words, {
    accuracy: result.accuracy_score,
    fluency: result.fluency_score,
    completeness: result.completeness_score,
    prosody: result.prosody_score,
  });

  return (
    <div className="flex flex-col gap-3">
      {cat && result.overall_score != null && (
        <div className="flex items-center gap-2">
          <CatSprite breed={cat.breed} stage={cat.stage} mood={catReaction(result.overall_score).mood} className="h-14 w-16 shrink-0" />
          <p className="rounded-2xl rounded-tl-sm bg-brand-50 px-3 py-2 text-sm font-bold text-brand-700">
            {cat.name && <span className="block text-[11px] font-semibold text-brand-500">{cat.name}</span>}
            {catReaction(result.overall_score).text}
          </p>
        </div>
      )}
      <div className="grid grid-cols-5 gap-1.5">
        <ScoreBadge label="종합" value={result.overall_score} />
        <ScoreBadge label="정확도" value={result.accuracy_score} />
        <ScoreBadge label="유창성" value={result.fluency_score} />
        <ScoreBadge label="완성도" value={result.completeness_score} />
        <ScoreBadge label="억양" value={result.prosody_score} />
      </div>
      {words.length > 0 && (
        <p className="flex flex-wrap gap-1 text-base leading-relaxed">
          {words
            .filter((w) => w.errorType !== "Insertion")
            .map((w, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onPlayWord(w.word)}
                title={`${Math.round(w.accuracy)}점 · 눌러서 원어민 발음 듣기`}
                className={`rounded px-1 ${
                  w.errorType === "Omission"
                    ? "bg-zinc-100 text-zinc-400 line-through"
                    : scoreColor(w.accuracy)
                }`}
              >
                {w.word}
              </button>
            ))}
        </p>
      )}
      <p className="text-xs text-zinc-500">
        초록 80+ · 노랑 60~79 · 빨강 60 미만 · 회색 줄: 빠뜨린 단어
        <br />
        👆 단어를 누르면 그 단어만 천천히 들을 수 있어요.
      </p>
      {result.feedback_text ? (
        <div className="rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm leading-relaxed whitespace-pre-line text-zinc-800">
          <span className="mb-1 block text-xs font-semibold text-brand-700">AI 코치 피드백</span>
          <CoachFeedback text={result.feedback_text} />
        </div>
      ) : (
        detailed.length > 0 && (
          <div className="rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm leading-relaxed text-zinc-800">
            <span className="mb-1.5 block text-xs font-semibold text-brand-700">📝 이렇게 고쳐 보세요</span>
            <ul className="flex flex-col gap-1.5">
              {detailed.map((line, i) => (
                <li key={i}>
                  {line.word ? (
                    <button
                      type="button"
                      onClick={() => onPlayWord(line.word!)}
                      className="mr-1 rounded bg-white px-1.5 font-semibold text-brand-700 underline decoration-dotted"
                    >
                      {line.word} 🔊
                    </button>
                  ) : (
                    "• "
                  )}
                  {line.text}
                </li>
              ))}
            </ul>
          </div>
        )
      )}
      {tips.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {tips.map(({ tip }) => (
            <Link
              key={tip.id}
              href={`/student/pronunciation/${tip.id}?from=practice`}
              className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700"
            >
              💡 {tip.label} 발음 교정 팁 보기
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * 무료 연습: 브라우저 음성 인식으로 몇 번이든 말해 보고 일치율을 본다 (Azure 안 씀).
 * 정밀 채점(점수·단어별 발음)은 아래 '제출'에서만 Azure로 한다.
 * 카톡 안 브라우저처럼 음성 인식이 없는 곳에선 안내만 보여 준다.
 */
function FreePractice({ sentence, onBeforeListen }: { sentence: string; onBeforeListen: () => void }) {
  const { supported, listening, error, errorCode, listen, stop } = useSpeechRecognition("en-US");
  const [last, setLast] = useState<{ heard: string; score: number; missing: string[] } | null>(null);
  const [tries, setTries] = useState(0);
  const practiceRec = usePracticeRecording();

  // 음성 인식이 끝나면 같이 켠 녹음도 끝낸다
  useEffect(() => {
    if (!listening) practiceRec.finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listening]);

  // 녹음과 음성 인식을 같이 못 쓰는 폰이면(마이크를 한쪽만 잡음) 다음부터는 음성 인식만 한다
  useEffect(() => {
    if (errorCode === "audio-capture" && practiceRec.triedTogether()) practiceRec.disableOnThisDevice();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorCode]);

  if (supported === null) return null;
  if (supported === false) {
    return (
      <p className="text-xs text-zinc-500">
        💡 크롬·사파리에서 열면 제출 전에 무료로 몇 번이든 연습해 볼 수 있어요. (이 화면에선 녹음 후 바로 제출해 주세요)
      </p>
    );
  }

  function start() {
    onBeforeListen();
    setLast(null);
    const started = listen((alts) => {
      const best = alts.map((h) => ({ heard: h, ...compareSpoken(sentence, h) })).sort((x, y) => y.score - x.score)[0];
      setTries((n) => n + 1);
      setLast(best ?? { heard: "", score: 0, missing: [] });
    });
    // 음성 인식은 '누른 그 순간'에 켜야 해서 먼저 켜고, 녹음은 켜졌을 때만 그 뒤에 붙인다
    if (started) practiceRec.begin();
  }

  return (
    <div className="flex flex-col gap-1.5 rounded-xl bg-zinc-50 p-3">
      <div className="flex flex-wrap items-center gap-2">
        {listening ? (
          <button type="button" onClick={stop} className="rounded-lg border border-red-400 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
            ⏹ 듣고 있어요. 다 말했으면 누르세요
          </button>
        ) : (
          <button type="button" onClick={start} className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium">
            🗣 {last ? "다시 연습" : "먼저 연습해 보기"}
          </button>
        )}
        <span className="text-xs text-zinc-500">무료 · 횟수 제한 없음{tries > 0 ? ` · ${tries}번째` : ""}</span>
      </div>
      {last && (
        <div className="text-sm text-zinc-700">
          <p className={`font-bold ${last.score >= 80 ? "text-green-700" : last.score >= 60 ? "text-amber-800" : "text-red-700"}`}>
            {last.score}% 일치
            {last.score >= 80 ? " · 좋아요! 이제 녹음해서 제출해 보세요 👇" : " · 한 번 더 들어 보고 연습해 볼까요?"}
          </p>
          <p className="text-xs text-zinc-500">앱이 들은 말: {last.heard || "(알아듣지 못했어요)"}</p>
          {last.missing.length > 0 && (
            <p className="text-xs text-zinc-500">
              안 들린 단어: <b className="text-zinc-700">{last.missing.join(", ")}</b>
            </p>
          )}
        </div>
      )}
      {practiceRec.url && !listening && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-zinc-600">🎧 내 목소리</span>
          <audio src={practiceRec.url} controls className="h-9 max-w-full" />
        </div>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

const PRACTICE_REC_OFF_KEY = "dingle:practiceRecOff";

/**
 * '먼저 연습해 보기' 하는 동안 목소리를 같이 녹음해서 바로 들어 볼 수 있게 한다.
 * 저장·제출은 하지 않는다 (이 화면에서만 듣고 사라짐).
 * 마이크를 음성 인식과 같이 못 쓰는 폰이면 조용히 건너뛴다.
 */
function usePracticeRecording() {
  const [url, setUrl] = useState<string | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const triedRef = useRef(false);
  /** 지금 녹음이 필요한지 (마이크가 늦게 켜졌는데 이미 끝났으면 바로 끈다) */
  const wantedRef = useRef(false);
  const urlRef = useRef<string | null>(null);

  function setNewUrl(next: string | null) {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = next;
    setUrl(next);
  }

  function releaseStream() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  useEffect(
    () => () => {
      if (recRef.current && recRef.current.state !== "inactive") {
        recRef.current.ondataavailable = null;
        recRef.current.onstop = null;
        recRef.current.stop();
      }
      releaseStream();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  function disabled() {
    try {
      return localStorage.getItem(PRACTICE_REC_OFF_KEY) === "1";
    } catch {
      return false;
    }
  }

  function begin() {
    setNewUrl(null);
    triedRef.current = false;
    if (disabled() || typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return;
    triedRef.current = true;
    wantedRef.current = true;
    void navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        if (!wantedRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const rec = new MediaRecorder(stream);
        chunksRef.current = [];
        rec.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };
        rec.onstop = () => {
          releaseStream();
          const chunks = chunksRef.current;
          chunksRef.current = [];
          if (chunks.length === 0) return;
          const blob = new Blob(chunks, { type: rec.mimeType || chunks[0].type || "audio/mp4" });
          if (blob.size > 1000) setNewUrl(URL.createObjectURL(blob));
        };
        recRef.current = rec;
        rec.start();
      })
      .catch(() => {
        releaseStream();
      });
  }

  function finish() {
    wantedRef.current = false;
    const rec = recRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
    else releaseStream();
    recRef.current = null;
  }

  function disableOnThisDevice() {
    try {
      localStorage.setItem(PRACTICE_REC_OFF_KEY, "1");
    } catch {}
  }

  return { url, begin, finish, triedTogether: () => triedRef.current, disableOnThisDevice };
}

export function SentencePractice({
  itemId,
  index,
  sentence,
  translation,
  note,
  initialResult,
}: {
  itemId: string;
  index: number;
  sentence: string;
  translation: string | null;
  note: string | null;
  initialResult: PracticeResult | null;
}) {
  const { play, stop, playingKey, loop, setLoop } = useTts();
  // 'A 대사' 같은 화자 표시는 학생에게 필요 없어서 안 보인다 (데이터는 그대로)
  const shownNote = note && !/^[A-Z]\s*대사$/.test(note.trim()) ? note : null;
  // 처음엔 설정값(해석 항상 보기)을 따르고, 누르면 그 문장만 바뀐다
  const showKoPref = usePref("showTranslation");
  const [toggledKo, setShowTranslation] = useState<boolean | null>(null);
  const showTranslation = toggledKo ?? showKoPref;
  // 녹음이 끝나면 보관 → 입모양 가이드에 다녀와도 그대로 남는다
  const recorder = useRecorder(MAX_RECORD_SECONDS, (wav) => {
    if (wav) saveRecording(`sentence:${itemId}`, wav);
  });
  const { recording, seconds, url: recordedUrl, blob: recordedBlob } = recorder;
  const restore = recorder.restore;
  useEffect(() => {
    let alive = true;
    void loadRecording(`sentence:${itemId}`).then((wav) => {
      if (alive && wav) restore(wav);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId]);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<PracticeResult | null>(initialResult);
  const [error, setError] = useState<string | null>(null);

  const tips = findTipsForSentence(sentence);
  const tokens = sentence.split(/(\s+)/);

  function startRecording() {
    setError(null);
    stop();
    recorder.start();
  }

  async function submit() {
    if (!recordedBlob) return;
    setSubmitting(true);
    setError(null);
    try {
      const wav = await toWav16kMono(recordedBlob);
      const form = new FormData();
      form.append("lessonItemId", itemId);
      form.append("audio", wav, "recording.wav");
      const res = await fetch("/api/submissions", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "제출에 실패했어요.");
      } else {
        setResult(data);
      }
    } catch {
      setError("녹음 처리 중 문제가 생겼어요. 다시 시도해주세요.");
    } finally {
      setSubmitting(false);
    }
  }

  const btn = "rounded-lg border px-3 py-2 text-sm font-medium transition-colors disabled:opacity-50";
  // 듣기·천천히·반복·해석 4개를 한 줄에
  const tool = "rounded-lg border px-1 py-2 text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-40";

  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-brand-900/5 p-4">
      <div className="flex items-start gap-2">
        <span className="mt-1 shrink-0 rounded bg-zinc-100 px-1.5 text-xs text-zinc-500">{index}</span>
        <p className="text-lg leading-relaxed font-medium text-zinc-900">
          {tokens.map((t, i) =>
            /^\s+$/.test(t) ? (
              t
            ) : (
              <button
                key={i}
                type="button"
                onClick={() => play(t.replace(/[^A-Za-z0-9'$-]/g, ""), "slow", `word:${i}`)}
                className={`rounded underline decoration-zinc-300 decoration-dotted underline-offset-4 hover:bg-brand-50 ${
                  playingKey === `word:${i}` ? "bg-brand-100" : ""
                }`}
              >
                {t}
              </button>
            ),
          )}
        </p>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={() => (playingKey === "normal" ? stop() : play(sentence, "normal", "normal"))}
          className={`${tool} ${playingKey === "normal" ? "border-brand-400 bg-brand-50 text-brand-700" : "border-zinc-300 bg-white"}`}
        >
          {playingKey === "normal" ? "■ 정지" : "▶ 듣기"}
        </button>
        <button
          type="button"
          onClick={() => (playingKey === "slow" ? stop() : play(sentence, "slow", "slow"))}
          className={`${tool} ${playingKey === "slow" ? "border-brand-400 bg-brand-50 text-brand-700" : "border-zinc-300 bg-white"}`}
        >
          {playingKey === "slow" ? "■ 정지" : "🐢 천천히"}
        </button>
        <button
          type="button"
          onClick={() => setLoop(!loop)}
          aria-pressed={loop}
          className={`${tool} ${loop ? "border-brand-400 bg-brand-50 text-brand-700" : "border-zinc-300 bg-white"}`}
        >
          🔁 반복{loop ? " ON" : ""}
        </button>
        <button
          type="button"
          onClick={() => setShowTranslation(!showTranslation)}
          disabled={!translation && !shownNote}
          className={`${tool} ${showTranslation ? "border-brand-400 bg-brand-50 text-brand-700" : "border-zinc-300 bg-white"}`}
        >
          {showTranslation ? "해석 닫기" : "해석"}
        </button>
      </div>

      {showTranslation && (
        <div className="rounded-lg bg-zinc-50 p-3 text-sm text-zinc-700">
          {translation && <p>{translation}</p>}
          {shownNote && <p className="mt-1 text-zinc-500">{shownNote}</p>}
        </div>
      )}

      {tips.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {tips.map(({ tip, words }) => (
            <Link
              key={tip.id}
              href={`/student/pronunciation/${tip.id}?from=practice`}
              className="rounded-full bg-sky-50 px-3 py-1 text-xs text-sky-700"
            >
              💡 <b>{tip.label}</b> 주의: {words.slice(0, 3).join(", ")}
            </Link>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-2 border-t border-zinc-100 pt-3">
        <FreePractice sentence={sentence} onBeforeListen={() => { stop(); if (recording) recorder.stop(); }} />
        <div className="flex flex-wrap items-center gap-2">
          {recording ? (
            <>
              <button type="button" onClick={recorder.stop} className={`${btn} border-red-400 bg-red-50 text-red-700`}>
                ■ 녹음 끝내기 ({seconds}s)
              </button>
              {/* 소리가 들어오는지 보여주는 막대 */}
              <span className="flex h-6 items-end gap-0.5" aria-label="녹음 중인 소리 크기">
                {[0.15, 0.35, 0.55, 0.75, 0.95].map((t) => (
                  <span
                    key={t}
                    className={`w-1.5 rounded-full transition-all ${recorder.level >= t * 0.6 ? "bg-red-500" : "bg-zinc-200"}`}
                    style={{ height: `${30 + t * 70}%` }}
                  />
                ))}
              </span>
            </>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              disabled={submitting}
              className={`${btn} border-zinc-900 bg-zinc-900 text-white`}
            >
              🎙 {recordedUrl ? "다시 녹음" : "따라 말하기 녹음"}
            </button>
          )}
          {recordedUrl && !recording && (
            <>
              <audio src={recordedUrl} controls className="h-9 max-w-full" />
              <button
                type="button"
                onClick={submit}
                disabled={submitting}
                className={`${btn} border-b-4 border-brand-800 bg-brand-600 font-bold text-white active:translate-y-0.5 active:border-b-2`}
              >
                {submitting ? "AI가 듣는 중..." : "이걸로 제출 (AI 정밀 채점)"}
              </button>
            </>
          )}
        </div>
        {(error ?? recorder.error) && <p className="text-sm text-red-600">{error ?? recorder.error}</p>}
        {result && <ResultView result={result} onPlayWord={(w) => play(w, "slow")} />}
      </div>
    </article>
  );
}

/** AI 코치 피드백: 요약 3줄을 먼저 보여 주고, 긴 설명은 눌러서 본다 */
function CoachFeedback({ text }: { text: string }) {
  const { summary, detail } = splitFeedback(text);
  if (summary.length === 0) return <>{detail}</>;
  return (
    <>
      <ul className="flex list-disc flex-col gap-0.5 pl-4 font-semibold">
        {summary.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
      <details className="mt-2">
        <summary className="cursor-pointer text-xs font-semibold text-brand-700">자세히 보기</summary>
        <p className="mt-1">{detail}</p>
      </details>
    </>
  );
}
