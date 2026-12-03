/** 맛보기: 열린 과정의 Day 1~3은 수강권이 없어도 볼 수 있다 */
export const PREVIEW_DAYS = 3;

export function isPreviewLesson(l: { kind: string; day_number: number | null }) {
  return l.kind === "day" && l.day_number != null && l.day_number <= PREVIEW_DAYS;
}

/** 무료 체험은 앞부분만: Day 1~20과 그 주차(4주차)까지의 복습 드릴 */
export const TRIAL_LAST_DAY = 20;
const TRIAL_LAST_WEEK = 4;

export function isTrialLesson(l: { kind: string; day_number: number | null; week_number?: number | null }) {
  if (l.kind === "day") return l.day_number != null && l.day_number <= TRIAL_LAST_DAY;
  return l.week_number != null && l.week_number <= TRIAL_LAST_WEEK;
}

/** 선생님이 학생 한 명에게만 따로 열어준 강의 (early_courses 안에 "lesson:<id>"로 저장) */
export function grantedLessonIds(earlyCourses: readonly string[]) {
  return earlyCourses.filter((c) => c.startsWith("lesson:")).map((c) => c.slice(7));
}

/**
 * 1주 체험(차례로 열림): early_courses 안에 "week:<과정>@<마지막 날>"로 저장 (예: week:bootcamp@2026-12-09).
 * 그 과정 1주차만, 앞 강의를 완강하면 다음 강의가 열린다. 마지막 날(한국 날짜)이 지나면 체험이 끝나고 보통 무료회원처럼 된다.
 * 날짜 없는 "week:<과정>"은 기한 없음.
 */
export const STEP_TRIAL_PREFIX = "week:";
export const STEP_TRIAL_WEEK = 1;
export const STEP_TRIAL_DAYS = 7;

export function parseStepTrial(entry: string): { course: string; until: string | null } | null {
  if (!entry.startsWith(STEP_TRIAL_PREFIX)) return null;
  const [course, until] = entry.slice(STEP_TRIAL_PREFIX.length).split("@");
  return { course, until: until && /^\d{4}-\d{2}-\d{2}$/.test(until) ? until : null };
}

/** 지금 1주 체험 중인 과정 (today: 한국 날짜 YYYY-MM-DD) */
export function stepTrialCourses(earlyCourses: readonly string[], today: string) {
  return earlyCourses
    .map(parseStepTrial)
    .filter((t): t is { course: string; until: string | null } => t != null && (!t.until || t.until >= today))
    .map((t) => t.course);
}

/** 기한이 지난 1주 체험 표시는 빼고 돌려준다 */
export function withoutEndedStepTrials(earlyCourses: readonly string[], today: string) {
  return earlyCourses.filter((c) => {
    const t = parseStepTrial(c);
    return !t || !t.until || t.until >= today;
  });
}

/**
 * 레슨을 열 수 있는지.
 * - 열린 과정: 수강권에 있거나, 미리 열어준 과정이거나, 맛보기(Day 1~3)
 * - 무료 체험 중이면 수강권 과정도 앞부분(Day 1~20)만
 * - 준비 중인 과정: 선생님이 미리 열어준 학생만
 * - 선생님이 이 학생에게만 따로 열어준 강의(선물 강의)
 * - 1주 체험 과정: 지금까지 열린 강의만 (맛보기 Day 1~3도 차례대로. 열린 강의는 dal에서 "lesson:<id>"로 넣어 준다)
 */
export function canOpenLesson(
  courses: readonly string[],
  l: { id?: string; course_id: string; kind: string; day_number: number | null; week_number?: number | null },
  courseStatus: string | null | undefined,
  earlyCourses: readonly string[] = [],
  isTrial = false,
) {
  if (earlyCourses.includes(l.course_id)) return true;
  if (l.id && earlyCourses.includes(`lesson:${l.id}`)) return true;
  if (!courses.includes(l.course_id) && earlyCourses.some((c) => parseStepTrial(c)?.course === l.course_id)) return false;
  if (courseStatus !== "open") return false;
  if (isPreviewLesson(l)) return true;
  return courses.includes(l.course_id) && (!isTrial || isTrialLesson(l));
}
