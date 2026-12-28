"use client";

import { createContext } from "react";

/** useTts가 목소리를 따로 안 정했을 때 쓰는 목소리 (감싸지 않은 화면은 "a" = Freya) */
export const TtsVoiceContext = createContext("a");

/** 상황 연습·쉐도잉·단어·문법·일기 목소리: 사람 같은 대화체 Ava + 호주 억양. "a"(Freya)보다 덜 딱딱하고 말도 빠르다 */
export function PracticeVoice({ children }: { children: React.ReactNode }) {
  return <TtsVoiceContext value="ava_au">{children}</TtsVoiceContext>;
}
