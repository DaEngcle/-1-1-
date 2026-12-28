import { PracticeVoice } from "@/app/_ui/audio/tts-voice";

/** 단어 화면은 전부 상황 연습·쉐도잉과 같은 목소리 */
export default function VocaLayout({ children }: { children: React.ReactNode }) {
  return <PracticeVoice>{children}</PracticeVoice>;
}
