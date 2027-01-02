import "server-only";
import { createServerSupabaseClient } from "@/lib/supabase";
import { kstDate } from "./stats";
import { getLessonProgress, studentActivity, studentSubmissions } from "./progress";
import { getDiaryAccess, nextDiaryDay } from "./diary-db";
import { isMembershipPlan } from "./membership";
import { COURSE_SHORT, isTrialPlan, studentCourses } from "./plans";
import { sendPushToStudent } from "./push";
import { hourLabel, pickTodayLesson, type MissionKind, type TodayMission } from "./mission";

type MissionRow = { id: string; student_id: string | null; kind: MissionKind; label: string | null; hour: number };
type MissionStudent = { id: string; courses: readonly string[]; member: boolean; isTrial: boolean };

/** 학생 한 명의 오늘 미션 (공통 + 직접 추가한 것), 시간순 */
export async function getTodayMissions(student: MissionStudent): Promise<TodayMission[]> {
  const supabase = createServerSupabaseClient();
  const today = kstDate(new Date());
  const { data, error } = await supabase
    .from("missions")
    .select("id, student_id, kind, label, hour")
    .or(`student_id.is.null,student_id.eq.${student.id}`)
    .order("hour")
    .order("created_at");
  if (error) console.error("미션 조회 실패:", error.message);
  const rows = (data ?? []) as MissionRow[];
  const has = (kind: MissionKind) => rows.some((r) => r.kind === kind);

  const [checks, activity, subs, news, lesson, diary] = await Promise.all([
    has("custom")
      ? supabase.from("mission_checks").select("mission_id").eq("student_id", student.id).eq("day", today).then((r) => r.data ?? [])
      : [],
    studentActivity(student.id),
    studentSubmissions(student.id),
    has("news") ? newsToday(student.id, today) : null,
    // 수강 중인 과정이 없으면(무료회원) 정해진 Day가 없다
    has("lesson") && student.courses.length > 0
      ? getLessonProgress(student.id).then((l) => pickTodayLesson(l, (at) => kstDate(at) === today))
      : null,
    has("diary") ? diaryToday(student, today) : null,
  ]);
  const checked = new Set(checks.map((c) => c.mission_id as string));
  const shadowed = subs.some((s) => kstDate(s.created_at) === today);
  const watched = activity.find((a) => a.day === today)?.watched_seconds ?? 0;

  const shadowing = { label: "쉐도잉 1문장 제출", done: shadowed, href: "/student/shadowing" };
  const auto = (m: MissionRow): { label: string; done: boolean; href: string | null } => {
    switch (m.kind) {
      case "news":
        return { label: m.label ?? "호주 뉴스 보기", done: news!.done, href: news!.href };
      case "lesson": {
        if (!lesson) return { label: "강의 10분 듣기", done: watched >= 600, href: "/student/lessons" };
        const l = lesson.row.lesson;
        const name = l.kind === "day" ? `Day ${String(l.day_number).padStart(2, "0")}` : l.title;
        const course = student.courses.length > 1 ? `${COURSE_SHORT[l.course_id] ?? ""} ` : "";
        return { label: `${course}${name} 강의 듣기`, done: lesson.done, href: `/student/lessons/${l.id}` };
      }
      case "diary":
        // 일기를 쓸 수 없는 학생(무료회원, 이번 주 체험 일기를 이미 쓴 학생)은 할 수 있는 것으로 바꿔 준다
        return diary!.open ? { label: m.label ?? "오늘의 일기 쓰기", done: diary!.done, href: "/student/diary" } : shadowing;
      case "shadowing":
        return { ...shadowing, label: m.label ?? shadowing.label };
      case "custom":
        return { label: m.label ?? "", done: checked.has(m.id), href: null };
    }
  };
  return rows.map((m) => ({ id: m.id, hour: m.hour, manual: m.kind === "custom", mine: m.student_id !== null, ...auto(m) }));
}

async function newsToday(studentId: string, today: string) {
  const supabase = createServerSupabaseClient();
  const [{ data: latest }, { data: read }] = await Promise.all([
    supabase
      .from("news_lessons")
      .select("id")
      .eq("is_published", true)
      .order("published_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("news_reads").select("news_id").eq("student_id", studentId).gte("created_at", `${today}T00:00:00+09:00`).limit(1),
  ]);
  return { done: Boolean(read?.length), href: latest ? `/student/news/${latest.id}` : "/student/news" };
}

async function diaryToday(student: MissionStudent, today: string) {
  const { data } = await createServerSupabaseClient().from("diaries").select("id").eq("student_id", student.id).eq("day", today).limit(1);
  if (data?.length) return { open: true, done: true };
  const access = await getDiaryAccess(student);
  const open = access.kind === "daily" || (access.kind === "weekly" && !(await nextDiaryDay(student.id, true)));
  return { open, done: false };
}

/** 미션 시각 알림: 알림을 켠 학생 중 이 시각 미션을 아직 안 한 학생에게 (하루 한 번, 시각마다) */
export async function sendMissionPushes(hour: number) {
  const supabase = createServerSupabaseClient();
  const today = kstDate(new Date());
  const kind = `mission:${hour}`;
  const { data: owners, error } = await supabase.from("missions").select("student_id").eq("hour", hour);
  if (error) throw new Error(`미션 조회 실패: ${error.message}`);
  if (!owners?.length) return { checked: 0, sent: 0 };
  const forAll = owners.some((o) => o.student_id === null);
  const { data: subs } = await supabase.from("push_subscriptions").select("student_id");
  const ids = [...new Set((subs ?? []).map((s) => s.student_id as string))].filter(
    (id) => forAll || owners.some((o) => o.student_id === id),
  );
  if (ids.length === 0) return { checked: 0, sent: 0 };

  const [{ data: students }, { data: sentToday }, { data: paused }] = await Promise.all([
    supabase.from("students").select("id, is_active, approval, plan, courses, access_until").in("id", ids),
    supabase.from("push_log").select("student_id").in("student_id", ids).eq("kind", kind).gte("sent_at", `${today}T00:00:00+09:00`),
    supabase.from("push_log").select("student_id, sent_at").in("student_id", ids).eq("kind", "paused").order("sent_at"),
  ]);
  const already = new Set((sentToday ?? []).map((l) => l.student_id as string));
  const pausedAt = new Map((paused ?? []).map((l) => [l.student_id as string, kstDate(l.sent_at as string)]));

  let sent = 0;
  for (const st of students ?? []) {
    if (!st.is_active || st.approval !== "approved" || already.has(st.id)) continue;
    const ended = Boolean(st.access_until && st.access_until < today);
    const trial = isTrialPlan(st.plan);
    const membership = isMembershipPlan(st.plan);
    if (ended && !trial && !membership) continue; // 수강이 끝나 로그인이 안 되는 학생
    // '알림을 잠시 쉴게요'를 보낸 뒤로 공부 기록이 없으면 미션 알림도 쉰다
    const rest = pausedAt.get(st.id);
    if (rest) {
      const [acts, mine] = await Promise.all([studentActivity(st.id), studentSubmissions(st.id)]);
      const back =
        acts.some((a) => a.day > rest && (a.watched_seconds > 0 || (a.voca_plays ?? 0) > 0)) ||
        mine.some((s) => kstDate(s.created_at) > rest);
      if (!back) continue;
    }
    const todo = (
      await getTodayMissions({
        id: st.id,
        courses: ended ? [] : studentCourses(st.plan, st.courses as string[] | null),
        member: membership && !ended,
        isTrial: trial && !ended,
      })
    ).filter((m) => m.hour === hour && !m.done);
    if (todo.length === 0) continue;
    const n = await sendPushToStudent(
      st.id,
      {
        title: `⏰ ${hourLabel(hour)} 미션`,
        body: todo.map((m) => m.label).join(" · "),
        url: (todo.length === 1 && todo[0].href) || "/student",
        tag: kind,
      },
      kind,
    );
    if (n) sent++;
  }
  return { checked: ids.length, sent };
}
