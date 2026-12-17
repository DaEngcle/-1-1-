import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { isDiaryFeedback, type DiaryFeedback } from "./diary";

const SYSTEM = `당신은 호주 워킹홀리데이를 준비하는 한국인 학생들의 영어 일기를 첨삭하는 다정한 선생님입니다.
학생은 영어로 일기를 씁니다. 모르는 부분은 한국어를 섞거나, 한국어 원문을 같이 적거나, 빈칸(____)으로 남기기도 합니다.
한국어가 있으면 그걸 보고 학생이 하려던 말을 정확히 살려서 고치세요.

고치는 원칙:
- 학생 수준(초·중급)에 맞게, 쉬운 단어로 자연스럽게 고칩니다. 너무 어려운 표현으로 바꾸지 마세요.
- 호주식 철자(realise, colour 등)와 호주에서 실제로 쓰는 말투를 따릅니다.
- 학생이 쓴 영어 문장을 순서대로 한 줄씩 고칩니다. 이미 맞은 문장은 그대로 둡니다.
- 학생이 한국어만 쓴 줄은 영어로 옮겨서 넣고, 한국어 원문과 영어 영작을 둘 다 쓴 경우엔 영어 쪽만 lines에 넣습니다.
- 빈칸이나 한국어로 쓴 부분은 helps에 한국어 → 영어로 알려 줍니다.

반드시 아래 JSON만 답하세요 (다른 글 없이):
{
  "praise": "잘한 점 1~2문장. 구체적으로, 친근한 존댓말",
  "lines": [{"original": "학생이 쓴 영어 문장 그대로 (한국어만 쓴 줄이면 그 한국어)", "corrected": "고친 영어 문장"}],
  "points": [{"title": "꼭 기억할 점 제목 (20자 안팎)", "explain": "한국인이 왜 이렇게 틀리는지 + 바른 형태, 2문장 이내, 예시 포함"}],
  "aussie": [{"phrase": "호주에서 자주 쓰는 자연스러운 영어 표현", "meaning": "한국어 뜻과 언제 쓰는지 한 줄"}],
  "helps": [{"ko": "학생이 한국어로 쓰거나 비워 둔 말", "en": "영어로"}]
}
- points는 가장 중요한 것만 2~3개 (같은 실수가 반복되면 하나로 묶기).
- aussie는 이 일기 내용과 관련된 것 1~2개.
- helps는 없으면 빈 배열.
- 마크다운, 이모지 없이 평문으로.`;

let client: Anthropic | null = null;

/** 일기 첨삭. 실패하면 null */
export async function generateDiaryFeedback(content: string): Promise<DiaryFeedback | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  client ??= new Anthropic();
  try {
    const response = await client.beta.messages.create({
      model: "claude-sonnet-5-5",
      max_tokens: 4000,
      output_config: { effort: "medium" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      messages: [{ role: "user", content: `학생 일기:\n${content}` }],
    });
    if (response.stop_reason === "refusal") return null;
    const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    const json: unknown = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    if (!isDiaryFeedback(json)) return null;
    const str = (v: unknown, max: number) => String(v ?? "").slice(0, max);
    return {
      praise: str(json.praise, 400),
      lines: json.lines
        .slice(0, 40)
        .map((l) => ({ original: str(l?.original, 500), corrected: str(l?.corrected, 500) }))
        .filter((l) => l.corrected),
      points: json.points.slice(0, 3).map((p) => ({ title: str(p?.title, 60), explain: str(p?.explain, 400) })),
      aussie: (Array.isArray(json.aussie) ? json.aussie : [])
        .slice(0, 2)
        .map((a) => ({ phrase: str(a?.phrase, 120), meaning: str(a?.meaning, 200) })),
      helps: (Array.isArray(json.helps) ? json.helps : [])
        .slice(0, 10)
        .map((h) => ({ ko: str(h?.ko, 120), en: str(h?.en, 200) })),
    };
  } catch (error) {
    if (error instanceof Anthropic.APIError) console.error(`일기 첨삭 실패 (${error.status}):`, error.message);
    else console.error("일기 첨삭 실패:", error);
    return null;
  }
}
