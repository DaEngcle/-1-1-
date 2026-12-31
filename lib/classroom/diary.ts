// 영어 일기: 누가 몇 편 쓸 수 있는지, AI 피드백 모양. 서버·브라우저 공용

export const DIARY_MAX_CHARS = 1000;
/** 일기 쓴 날 리그 포인트 (보카와 합쳐 하루 100P까지) */
export const DIARY_POINTS = 30;

export type DiaryAccess =
  | { kind: "daily"; pass?: DiaryPass } // 수강생·멤버십, 또는 챌린지 기간: 하루 1편
  | { kind: "weekly" } // 무료 체험: 7일에 1편
  | { kind: "locked"; upcoming?: DiaryPass }; // 무료회원 (upcoming: 곧 시작하는 챌린지)

/** 일기만 열어주는 기간 권한 (ALIVE 챌린지). 시작일·종료일 포함, 한국 날짜 */
export type DiaryPass = { label: string; starts_on: string; ends_on: string };

export function diaryAccess(
  student: { courses: readonly string[]; member: boolean; isTrial: boolean },
  passes: readonly DiaryPass[],
  today: string,
): DiaryAccess {
  // 체험(주 1편)보다 챌린지(하루 1편)가 먼저
  const pass = passes.find((p) => p.starts_on <= today && today <= p.ends_on);
  if (pass) return { kind: "daily", pass };
  if (student.isTrial) return { kind: "weekly" };
  if (student.courses.length > 0 || student.member) return { kind: "daily" };
  return { kind: "locked", upcoming: passes.find((p) => p.starts_on > today) };
}

export type DiaryFeedback = {
  /** 잘한 점 한두 문장 */
  praise: string;
  /** 학생 문장 → 고친 문장 (순서대로) */
  lines: { original: string; corrected: string }[];
  /** 꼭 기억할 것 2~3개 */
  points: { title: string; explain: string }[];
  /** 호주에서 이렇게도 말해요 1~2개 */
  aussie: { phrase: string; meaning: string }[];
  /** 학생이 비워 둔 칸·한국어로 쓴 부분 도움 (없으면 빈 배열) */
  helps: { ko: string; en: string }[];
};

export function isDiaryFeedback(v: unknown): v is DiaryFeedback {
  const f = v as DiaryFeedback;
  return Boolean(f && typeof f.praise === "string" && Array.isArray(f.lines) && Array.isArray(f.points));
}

/**
 * 고친 문장에서 새로 들어가거나 바뀐 단어 표시 (단어 단위 LCS).
 * 돌려주는 배열: [단어, 바뀜 여부]
 */
export function markChanges(original: string, corrected: string): [string, boolean][] {
  const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, "");
  const a = original.split(/\s+/).filter(Boolean).map(norm);
  const words = corrected.split(/\s+/).filter(Boolean);
  const b = words.map(norm);
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const kept = new Array<boolean>(b.length).fill(false);
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      kept[j] = true;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return words.map((w, k) => [w, !kept[k] && b[k] !== ""]);
}
