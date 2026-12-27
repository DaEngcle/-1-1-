"use client";

import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { TtsVoiceContext } from "./tts-voice";

export type Speed = "normal" | "slow";

// 아주 짧은 무음 (재생 풀기용)
const SILENT_WAV =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

/** 재생기 하나를 계속 다시 쓴다 (없으면 만든다) */
function reuseAudio(el: HTMLAudioElement | null, src: string) {
  const audio = el ?? new Audio();
  audio.onended = null;
  audio.onpause = null;
  audio.src = src;
  return audio;
}

/**
 * 원어민 음성 재생 훅.
 * 서버 TTS(/api/tts, Azure 호주 음성)를 우선 사용하고,
 * 서버 TTS를 쓸 수 없으면 브라우저 내장 음성(speechSynthesis)으로 대체한다.
 */
export function useTts() {
  const defaultVoice = useContext(TtsVoiceContext);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cacheRef = useRef(new Map<string, string>());
  const serverAvailable = useRef(true);
  const loopRef = useRef(false);
  // 재생 요청 번호: 소리를 받아오는 사이 다른 재생·정지가 오면 늦게 온 소리는 버린다
  const playIdRef = useRef(0);
  const pendingRef = useRef(new Map<string, Promise<string | null>>());
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [loop, setLoopState] = useState(false);

  const setLoop = useCallback((value: boolean) => {
    loopRef.current = value;
    setLoopState(value);
  }, []);

  const stop = useCallback(() => {
    playIdRef.current++;
    audioRef.current?.pause();
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setPlayingKey(null);
  }, []);

  useEffect(() => () => stop(), [stop]);

  /** 브라우저 내장 음성으로 읽기. 다 읽으면 true, 못 읽으면 false */
  const speakWithBrowser = useCallback(
    (text: string, speed: Speed, key: string): Promise<boolean> => {
      const synth = window.speechSynthesis;
      if (!synth) return Promise.resolve(false);
      const utter = new SpeechSynthesisUtterance(text);
      const voices = synth.getVoices();
      utter.voice =
        voices.find((v) => v.lang === "en-AU") ??
        voices.find((v) => v.lang.startsWith("en")) ??
        null;
      utter.lang = utter.voice?.lang ?? "en-AU";
      utter.rate = speed === "slow" ? 0.65 : 0.95;
      return new Promise<boolean>((resolve) => {
        utter.onend = () => {
          if (loopRef.current) setTimeout(() => synth.speak(utter), 600);
          else setPlayingKey(null);
          resolve(true);
        };
        utter.onerror = () => {
          setPlayingKey(null);
          resolve(false);
        };
        synth.cancel();
        setPlayingKey(key);
        synth.speak(utter);
      });
    },
    [],
  );

  /** 서버 음성을 받아 캐시에 넣는다 (같은 문장은 한 번만 요청) */
  const load = useCallback(async (text: string, speed: Speed, voice: string) => {
    const cacheKey = `${voice}:${speed}:${text}`;
    const cached = cacheRef.current.get(cacheKey);
    if (cached) return cached;
    const pending = pendingRef.current.get(cacheKey);
    if (pending) return pending;
    const job = (async () => {
      try {
        const res = await fetch(`/api/tts?speed=${speed}&voice=${voice}&text=${encodeURIComponent(text)}`);
        if (res.ok) {
          const url = URL.createObjectURL(await res.blob());
          cacheRef.current.set(cacheKey, url);
          return url;
        }
        if (res.status === 503) serverAvailable.current = false;
      } catch {
        // 네트워크 문제면 브라우저 음성으로
      }
      return null;
    })();
    pendingRef.current.set(cacheKey, job);
    const url = await job;
    pendingRef.current.delete(cacheKey);
    return url;
  }, []);

  /** 미리 받아두기 (문제가 뜰 때 정답 문장을 준비) */
  const preload = useCallback(
    (text: string | undefined, speed: Speed = "normal", voice = defaultVoice) => {
      if (text && serverAvailable.current) void load(text, speed, voice);
    },
    [load, defaultVoice],
  );

  const play = useCallback(
    /** 재생. 끝까지 들렸으면 true, 재생이 막혔거나 중간에 멈추면 false */
    async (text: string, speed: Speed = "normal", key = `${speed}:${text}`, voice = defaultVoice): Promise<boolean> => {
      stop();
      const id = playIdRef.current;
      if (serverAvailable.current) {
        if (!cacheRef.current.has(`${voice}:${speed}:${text}`)) setPlayingKey(key);
        const url = await load(text, speed, voice);
        if (id !== playIdRef.current) return false; // 그사이 다른 소리를 틀었거나 멈춤
        if (url) {
          // 같은 재생기를 계속 쓴다: 처음 화면을 누를 때 풀어 둔(unlock) 재생기는
          // 아이폰에서도 나중에 손 안 대고 다시 소리를 낼 수 있다
          const audio = reuseAudio(audioRef.current, url);
          audioRef.current = audio;
          setPlayingKey(key);
          return new Promise<boolean>((resolve) => {
            audio.onended = () => {
              if (loopRef.current) {
                setTimeout(() => {
                  if (loopRef.current) void audio.play();
                }, 600);
              } else {
                setPlayingKey(null);
              }
              resolve(true);
            };
            audio.onpause = () => {
              if (!audio.ended) resolve(false);
            };
            audio.play().catch(() => {
              // 아이폰 등에서 화면을 안 누르면 소리 재생이 막힐 때
              setPlayingKey(null);
              resolve(false);
            });
          });
        }
      }
      if (id !== playIdRef.current) return false;
      return speakWithBrowser(text, speed, key);
    },
    [speakWithBrowser, stop, load, defaultVoice],
  );

  /** 버튼을 누른 순간 불러서 소리 재생을 풀어 둔다 (이후 자동 재생이 막히지 않게) */
  const unlock = useCallback(() => {
    const audio = reuseAudio(audioRef.current, SILENT_WAV);
    audioRef.current = audio;
    void audio.play().catch(() => {});
  }, []);

  return { play, stop, preload, unlock, playingKey, loop, setLoop };
}
