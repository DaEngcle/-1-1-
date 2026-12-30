import "server-only";
import { spellOutTimes } from "./spoken-time";

export const TTS_VOICE = "en-AU-FreyaNeural";
// 쉐도잉·대화 듣기용 두 목소리 (A: 여성, B: 남성). 예전엔 Natasha·William (AI 같다는 의견이 있어 바꿈)
export const TTS_VOICES = {
  a: "en-AU-FreyaNeural",
  // Andrew(다국어 목소리)에게 호주 억양으로 읽게 한다 (아래 AU_ACCENT)
  b: "en-US-AndrewMultilingualNeural",
  // AI 면접관 목소리 (호주 억양)
  freya: "en-AU-FreyaNeural", // (Carly는 아이 목소리라 쓰지 않는다)
  duncan: "en-AU-DuncanNeural",
  annette: "en-AU-AnnetteNeural",
  ken: "en-AU-KenNeural",
  elsie: "en-AU-ElsieNeural",
  tina: "en-AU-TinaNeural",
  tim: "en-AU-TimNeural",
  // 더 자연스러운 목소리 후보 (선생님 '목소리 비교' 화면에서 들어보고 고른다)
  ava_hd: "en-US-Ava:DragonHDLatestNeural",
  andrew_hd: "en-US-Andrew:DragonHDLatestNeural",
  emma_hd: "en-US-Emma:DragonHDLatestNeural",
  brian_hd: "en-US-Brian:DragonHDLatestNeural",
  ava_ml: "en-US-AvaMultilingualNeural",
  andrew_ml: "en-US-AndrewMultilingualNeural",
  andrew_au: "en-US-AndrewMultilingualNeural",
  ava_au: "en-US-AvaMultilingualNeural",
  // AI 면접관용: 사람 같은 다국어 목소리 + 호주 억양
  emma_au: "en-US-EmmaMultilingualNeural",
  brian_au: "en-US-BrianMultilingualNeural",
  serena_au: "en-US-SerenaMultilingualNeural",
  phoebe_au: "en-US-PhoebeMultilingualNeural",
  davis_au: "en-US-DavisMultilingualNeural",
} as const;
/** 다국어 목소리에 호주 억양(en-AU)을 입힐 목소리들 */
export function hasAuAccent(voice: string) {
  return voice === "b" || voice.endsWith("_au");
}
/** 새 목소리가 안 되면(지역 미지원 등) 대신 쓸 기존 호주 목소리 */
const FALLBACK: Partial<Record<TtsVoiceKey, TtsVoiceKey>> = {
  b: "duncan",
  ava_au: "freya",
  andrew_au: "duncan",
  emma_au: "annette",
  brian_au: "ken",
  serena_au: "elsie",
  phoebe_au: "tina",
  davis_au: "tim",
};
type TtsVoiceKey = keyof typeof TTS_VOICES;
export type TtsVoice = keyof typeof TTS_VOICES;
export const TTS_SPEEDS = { normal: "0%", slow: "-25%" } as const;
export type TtsSpeed = keyof typeof TTS_SPEEDS;

function getConfig() {
  const key = process.env.AZURE_SPEECH_KEY;
  const region = process.env.AZURE_SPEECH_REGION;
  return key && region ? { key, region } : null;
}

export function isAzureConfigured() {
  return getConfig() !== null;
}

function escapeXml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * 기계 음성이 이상하게 읽는 호주 구어 표현: 화면 글자는 그대로 두고 읽는 소리만 바꾼다.
 * (예: G'day를 "지 데이"로 읽는 문제). 바꾸면 PRONOUNCE_VERSION을 올려 예전 캐시를 안 쓰게 한다.
 */
export const PRONOUNCE_VERSION = 1;
// 긴 표현부터 (한 번에 하나만 바뀌게 한 정규식으로 묶는다)
const PRONOUNCE: [string, string][] = [
  ["How ya going", "How yuh goin"],
  ["G'?day", "gidday"],
  ["arvo", "ahvo"],
  ["ya", "yuh"],
];
const PRONOUNCE_RE = new RegExp(PRONOUNCE.map(([src]) => `\\b(${src})\\b`).join("|"), "gi");
/** 바꿔 읽을 말이 있는지 (캐시 키에 버전을 넣을지 정할 때) */
export function needsPronounceFix(text: string) {
  return new RegExp(PRONOUNCE_RE.source, "i").test(text);
}
/** 원문을 이스케이프하고, 바꿔 읽을 부분은 <sub alias>로 감싼다 */
function withPronounce(text: string) {
  let out = "";
  let last = 0;
  for (const m of text.matchAll(PRONOUNCE_RE)) {
    const i = m.slice(1).findIndex((g) => g !== undefined);
    out += escapeXml(text.slice(last, m.index)) + `<sub alias="${PRONOUNCE[i][1]}">${escapeXml(m[0])}</sub>`;
    last = m.index! + m[0].length;
  }
  return out + escapeXml(text.slice(last));
}

/** Azure 신경망 TTS로 mp3 생성 */
export async function synthesizeSpeech(
  text: string,
  speed: TtsSpeed,
  voice: TtsVoice = "a",
  opts: { noFallback?: boolean } = {},
): Promise<Uint8Array & { fellBack?: boolean }> {
  const config = getConfig();
  if (!config) throw new Error("Azure Speech가 설정되지 않았습니다.");

  const name = TTS_VOICES[voice];
  const lang = name.slice(0, 5);
  // 보통 속도는 그대로 읽게 둔다 (속도 태그를 안 씌우는 게 더 자연스럽다)
  const spoken = withPronounce(text);
  let body = speed === "normal" ? spoken : `<prosody rate="${TTS_SPEEDS[speed]}">${spoken}</prosody>`;
  if (hasAuAccent(voice)) body = `<lang xml:lang="en-AU">${body}</lang>`;
  const ssml = `<speak version="1.0" xml:lang="${lang}"><voice name="${name}">${body}</voice></speak>`;

  const res = await fetch(
    `https://${config.region}.tts.speech.microsoft.com/cognitiveservices/v1`,
    {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": config.key,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "dingle-classroom",
      },
      body: ssml,
    },
  );
  if (!res.ok) {
    const detail = `${res.status} ${await res.text()}`;
    const fallback = FALLBACK[voice];
    if (fallback && !opts.noFallback) {
      console.error(`Azure TTS ${voice} 실패 → ${fallback}로 대신: ${detail}`);
      const audio = await synthesizeSpeech(text, speed, fallback);
      return Object.assign(audio, { fellBack: true });
    }
    throw new Error(`Azure TTS 실패: ${detail}`);
  }
  return new Uint8Array(await res.arrayBuffer());
}

export interface WordResult {
  word: string;
  accuracy: number;
  /** None | Mispronunciation | Omission | Insertion */
  errorType: string;
  phonemes: { phoneme: string; accuracy: number }[];
}

export interface AssessmentResult {
  recognizedText: string;
  overall: number;
  accuracy: number;
  fluency: number;
  completeness: number;
  prosody: number | null;
  words: WordResult[];
}

type AzureScores = {
  AccuracyScore?: number;
  FluencyScore?: number;
  CompletenessScore?: number;
  PronScore?: number;
  ProsodyScore?: number;
  ErrorType?: string;
};

type AzureWord = AzureScores & {
  Word: string;
  PronunciationAssessment?: AzureScores;
  Phonemes?: (AzureScores & {
    Phoneme: string;
    PronunciationAssessment?: AzureScores;
  })[];
};

/**
 * 녹음 앞뒤의 조용한 부분을 잘라낸다 (16kHz 모노 16bit WAV). Azure 무료 요금제는 보낸 '소리 길이'로
 * 한 달 한도를 세서, 말 안 한 구간을 빼면 같은 한도로 더 많이 채점할 수 있다. 앞뒤 0.3초는 남긴다.
 */
export function trimSilence(audio: Uint8Array): Uint8Array {
  if (audio.length < 44 + 3200) return audio;
  const view = new DataView(audio.buffer, audio.byteOffset, audio.byteLength);
  if (view.getUint32(0, false) !== 0x52494646 || view.getUint16(22, true) !== 1 || view.getUint32(24, true) !== 16000 || view.getUint16(34, true) !== 16) {
    return audio;
  }
  const n = Math.floor((audio.length - 44) / 2);
  const sample = (i: number) => view.getInt16(44 + i * 2, true);
  const WIN = 320; // 20ms
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(sample(i)));
  const threshold = Math.max(500, peak * 0.08);
  const loud = (w: number) => {
    let sum = 0;
    for (let i = w * WIN; i < Math.min(n, (w + 1) * WIN); i++) sum += Math.abs(sample(i));
    return sum / WIN > threshold * 0.35;
  };
  const wins = Math.floor(n / WIN);
  let first = 0;
  while (first < wins && !loud(first)) first++;
  let last = wins - 1;
  while (last > first && !loud(last)) last--;
  if (first >= last) return audio; // 판단이 안 되면 그대로
  const pad = 4800; // 0.3초
  const from = Math.max(0, first * WIN - pad);
  const to = Math.min(n, (last + 1) * WIN + pad);
  if (to - from > n - 3200) return audio; // 0.2초도 안 줄면 그대로
  const out = new Uint8Array(44 + (to - from) * 2);
  out.set(audio.subarray(0, 44), 0);
  out.set(audio.subarray(44 + from * 2, 44 + to * 2), 44);
  const ov = new DataView(out.buffer);
  ov.setUint32(4, 36 + (to - from) * 2, true);
  ov.setUint32(40, (to - from) * 2, true);
  return out;
}

/** Azure 음성 인식 요청. 잠깐 몰리거나(429) 서버 오류(5xx)·연결 끊김이면 조금 쉬었다가 두 번까지 다시 보낸다 */
async function sttFetch(url: string, headers: Record<string, string>, audio: Uint8Array): Promise<Response> {
  const body = Buffer.from(trimSilence(audio));
  const waits = [1200, 2500];
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { method: "POST", headers, body });
      if ((res.status === 429 || res.status >= 500) && attempt < waits.length) {
        const after = Number(res.headers.get("retry-after"));
        await res.text().catch(() => "");
        await new Promise((r) => setTimeout(r, after > 0 && after <= 5 ? after * 1000 : waits[attempt]));
        continue;
      }
      return res;
    } catch (e) {
      if (attempt >= waits.length) throw e;
      await new Promise((r) => setTimeout(r, waits[attempt]));
    }
  }
}

/**
 * Azure 발음 평가 (짧은 음성 REST API, 60초 이하).
 * audio: 16kHz 모노 16bit PCM WAV. 운율(prosody) 평가는 en-US에서만 지원.
 */
export async function assessPronunciation(
  audio: Uint8Array,
  referenceText: string,
): Promise<AssessmentResult> {
  const config = getConfig();
  if (!config) throw new Error("Azure Speech가 설정되지 않았습니다.");

  const params = Buffer.from(
    JSON.stringify({
      ReferenceText: spellOutTimes(referenceText),
      GradingSystem: "HundredMark",
      Granularity: "Phoneme",
      Dimension: "Comprehensive",
      EnableMiscue: true,
      EnableProsodyAssessment: true,
    }),
  ).toString("base64");

  const res = await sttFetch(
    `https://${config.region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed`,
    {
      "Ocp-Apim-Subscription-Key": config.key,
      "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
      "Pronunciation-Assessment": params,
      Accept: "application/json",
    },
    audio,
  );
  if (!res.ok) {
    throw new Error(`Azure 발음 평가 실패: ${res.status} ${await res.text()}`);
  }

  const data = (await res.json()) as {
    RecognitionStatus: string;
    NBest?: (AzureScores & {
      Display?: string;
      PronunciationAssessment?: AzureScores;
      Words?: AzureWord[];
    })[];
  };
  const best = data.NBest?.[0];
  if (data.RecognitionStatus !== "Success" || !best) {
    throw new Error(`음성을 인식하지 못했어요 (${data.RecognitionStatus})`);
  }

  // API 버전에 따라 점수가 PronunciationAssessment 안/밖에 있음
  const scores = { ...best, ...best.PronunciationAssessment };
  const pick = (s: AzureScores & { PronunciationAssessment?: AzureScores }) => ({
    ...s,
    ...s.PronunciationAssessment,
  });

  return {
    recognizedText: best.Display ?? "",
    overall: scores.PronScore ?? 0,
    accuracy: scores.AccuracyScore ?? 0,
    fluency: scores.FluencyScore ?? 0,
    completeness: scores.CompletenessScore ?? 0,
    prosody: scores.ProsodyScore ?? null,
    words: (best.Words ?? []).map((w) => {
      const ws = pick(w);
      return {
        word: w.Word,
        accuracy: ws.AccuracyScore ?? 0,
        errorType: ws.ErrorType ?? "None",
        phonemes: (w.Phonemes ?? []).map((p) => ({
          phoneme: p.Phoneme,
          accuracy: pick(p).AccuracyScore ?? 0,
        })),
      };
    }),
  };
}

/** 음성을 글자로 받아 적기 (자유 발화용) */
export async function transcribe(audio: Uint8Array): Promise<string> {
  const config = getConfig();
  if (!config) throw new Error("Azure Speech가 설정되지 않았습니다.");
  const res = await sttFetch(
    `https://${config.region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed`,
    {
      "Ocp-Apim-Subscription-Key": config.key,
      "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
      Accept: "application/json",
    },
    audio,
  );
  if (!res.ok) throw new Error(`Azure 받아쓰기 실패: ${res.status} ${await res.text()}`);
  const data = (await res.json()) as { RecognitionStatus: string; NBest?: { Display?: string }[] };
  return data.RecognitionStatus === "Success" ? (data.NBest?.[0]?.Display ?? "").trim() : "";
}

/**
 * 대본 없는 자유 발화 평가: 먼저 받아 적고, 받아 적은 문장을 기준으로 발음·유창성·억양을 채점.
 * 아무 말도 인식되지 않으면 null.
 */
export async function assessFreeSpeech(audio: Uint8Array) {
  const transcript = await transcribe(audio);
  if (!transcript) return null;
  const result = await assessPronunciation(audio, transcript);
  return { ...result, transcript };
}
