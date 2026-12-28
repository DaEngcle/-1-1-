import { PracticeVoice } from "@/app/_ui/audio/tts-voice";

/** 문법 화면도 쉐도잉·단어와 같은 목소리 */
export default function GrammarLayout({ children }: { children: React.ReactNode }) {
  return <PracticeVoice>{children}</PracticeVoice>;
}
