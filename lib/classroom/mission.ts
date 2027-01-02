// 오늘의 미션 모양과 규칙. 서버·브라우저 공용

export const MISSION_KINDS = ["news", "lesson", "diary", "shadowing", "custom"] as const;
export type MissionKind = (typeof MISSION_KINDS)[number];

export const MISSION_KIND_LABEL: Record<MissionKind, string> = {
  news: "호주 뉴스 보기",
  lesson: "오늘 강의 듣기 (학생별 Day 자동)",
  diary: "오늘의 일기 쓰기",
  shadowing: "쉐도잉 1문장 제출",
  custom: "직접 쓰기 (학생이 눌러서 체크)",
};

/** 알림을 보낼 수 있는 시각 (vercel.json의 cron과 같아야 한다) */
export const MISSION_HOURS = Array.from({ length: 18 }, (_, i) => i + 6);
export const MISSION_LABEL_MAX = 40;
/** 학생이 직접 추가할 수 있는 개수 */
export const MY_MISSION_MAX = 5;

export function hourLabel(hour: number) {
  if (hour === 12) return "낮 12시";
  if (hour < 12) return `오전 ${hour}시`;
  return `${hour < 18 ? "오후" : hour < 21 ? "저녁" : "밤"} ${hour - 12}시`;
}

export type TodayMission = {
  id: string;
  hour: number;
  label: string;
  done: boolean;
  /** 누르면 가는 곳 (직접 체크하는 미션은 없음) */
  href: string | null;
  /** 학생이 눌러서 체크하는 미션 */
  manual: boolean;
  /** 이 학생이 직접 추가한 미션 (지울 수 있음) */
  mine: boolean;
};

type LessonRow = {
  lesson: { id: string; course_id: string; kind: string; day_number: number | null; title: string };
  videoPercent: number | null;
  videoCompleted: boolean;
  completedAt: string | null;
  lastViewedAt: string | null;
};

/**
 * 오늘 들을 강의 하나. rows는 과정·순서대로.
 * 오늘 끝낸 강의가 있으면 그 강의(완료), 아니면 마지막으로 보던 강의부터 이어서,
 * 다 봤으면 같은 과정의 다음 강의, 그 과정을 끝냈으면 남은 강의.
 */
export function pickTodayLesson<T extends LessonRow>(rows: readonly T[], isToday: (at: string) => boolean): { row: T; done: boolean } | null {
  const videos = rows.filter((r) => r.videoPercent != null);
  const latest = (key: "completedAt" | "lastViewedAt", list: readonly T[]) =>
    list.filter((r) => r[key]).sort((a, b) => Date.parse(b[key]!) - Date.parse(a[key]!))[0];
  const today = latest("completedAt", videos.filter((r) => r.completedAt && isToday(r.completedAt)));
  if (today) return { row: today, done: true };
  const last = latest("lastViewedAt", videos);
  if (last) {
    if (!last.videoCompleted) return { row: last, done: false };
    const course = videos.filter((r) => r.lesson.course_id === last.lesson.course_id);
    const next = course.slice(course.indexOf(last) + 1).find((r) => !r.videoCompleted) ?? course.find((r) => !r.videoCompleted);
    if (next) return { row: next, done: false };
  }
  const first = videos.find((r) => !r.videoCompleted);
  return first ? { row: first, done: false } : null;
}
