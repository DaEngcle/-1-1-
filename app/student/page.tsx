import Link from "next/link";
import { InstallAppCard } from "@/app/_ui/pwa";
import { ReviewMarquee, ReviewWall } from "@/app/_ui/reviews";
import { requireStudent } from "@/lib/classroom/dal";
import { isPlanId, isTrialPlan, planName } from "@/lib/classroom/plans";
import { MEMBERSHIP } from "@/lib/classroom/membership";
import { kstDate } from "@/lib/classroom/stats";
import { CatSprite } from "@/app/_ui/cat";
import { CatPicker } from "@/app/_ui/cat-picker";
import { CatNameForm } from "@/app/_ui/cat-name-form";
import type { CatMood } from "@/lib/classroom/cat";

/** 오늘 상태에 따라 고양이 표정과 한마디 (듀오링고식) */
function catGreeting(
  name: string,
  streak: number,
  bestStreak: number,
  missionsDone: number,
  missionsTotal: number,
): { mood: CatMood; text: string } {
  if (missionsTotal > 0 && missionsDone === missionsTotal)
    return { mood: "cheer", text: "오늘 미션 다 했어! 진짜 최고야 🎉" };
  if (missionsDone > 0)
    return { mood: "happy", text: streak > 1 ? `오늘도 해냈다! ${streak}일 연속이야 🔥` : "오늘도 해냈다! 내일도 같이 하자 🔥" };
  if (streak > 0)
    return { mood: "default", text: `${name}님, ${streak}일 연속이야! 오늘도 한 문장만 같이 하자 🔥` };
  if (bestStreak > 0) return { mood: "sad", text: "요즘 안 와서 기다렸어… 오늘 한 문장만 해볼까? 🥺" };
  return { mood: "default", text: "반가워! 나랑 같이 오늘 첫 문장 해볼까? 🎧" };
}

function daysLeft(until: string) {
  const ms =
    new Date(`${until}T00:00:00Z`).getTime() -
    new Date(`${kstDate(new Date())}T00:00:00Z`).getTime();
  return Math.max(0, Math.round(ms / 86400000));
}
import { getStudentStats } from "@/lib/classroom/stats";
import { getCourseProgress } from "@/lib/classroom/progress";
import { ScoreTrendChart } from "@/app/_ui/score-trend-chart";
import { cardClass } from "@/app/_ui/styles";
import { ATTENDANCE_LABEL } from "@/lib/classroom/attendance";
import { getEngagement, getSeasonRanking, maskName, weekShadowingCount, WEEKLY_SHADOWING_GOAL } from "@/lib/classroom/engagement";
import { LeagueCard } from "@/app/_ui/league";
import { getTests } from "@/lib/classroom/level-test-data";
import { createServerSupabaseClient } from "@/lib/supabase";
import { LevelCard } from "@/app/_ui/level-card";
import { Badges, StudyCalendar } from "@/app/_ui/engagement";
import { Missions } from "@/app/_ui/missions";
import { getTodayMissions } from "@/lib/classroom/mission-data";
import { getHomeCourseState } from "@/lib/classroom/course-data";
import { catStage } from "@/lib/classroom/cat-stage-data";
import { CatEvolution } from "@/app/_ui/cat-evolution";
import { FirstVisitGuide } from "./first-visit-guide";

function StatTile({
  label,
  value,
  unit,
}: {
  label: string;
  value: string | number;
  unit?: string;
}) {
  return (
    <div className={`${cardClass} flex flex-col gap-1`}>
      <span className="text-xs text-zinc-500">{label}</span>
      <span className="text-2xl font-bold text-zinc-900">
        {value}
        {unit && (
          <span className="ml-0.5 text-sm font-normal text-zinc-500">
            {unit}
          </span>
        )}
      </span>
    </div>
  );
}

function ProgressBar({ percent }: { percent: number }) {
  return (
    <span className="h-2 w-full overflow-hidden rounded-full bg-zinc-200">
      <span
        className="block h-full bg-brand-500"
        style={{ width: `${percent}%` }}
      />
    </span>
  );
}

export default async function StudentHomePage({ searchParams }: { searchParams: Promise<{ guide?: string }> }) {
  const student = await requireStudent();
  const { guide } = await searchParams;
  const [stats, progressMap, engagement, ranking, tests, { data: latestNews }, weekShadow, courseState, cat, missions] = await Promise.all([
    getStudentStats(student.id),
    getCourseProgress([student.id]),
    getEngagement(student.id),
    getSeasonRanking({ masked: true }),
    getTests(student.id),
    createServerSupabaseClient()
      .from("news_lessons")
      .select("id, title_ko, topic, level, image_url")
      .eq("is_published", true)
      .order("published_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    weekShadowingCount(student.id),
    getHomeCourseState(student.id),
    catStage(student.id),
    getTodayMissions(student),
  ]);
  const courseReady = courseState.hasCourse;
  // 처음 온 학생(코스 없음 · 안내 안 봄)에게만, 또는 더보기 '앱 사용법 다시 보기'로 왔을 때
  const showGuide = guide === "1" || (!courseReady && !courseState.guideSeen);
  const nickname = student.nickname;
  const progress = progressMap.get(student.id)!;
  const totalClasses = Object.values(stats.attendance).reduce(
    (a, b) => a + b,
    0,
  );
  const attended = stats.attendance.present + stats.attendance.late;
  const greeting = catGreeting(
    nickname ?? student.name,
    engagement.streak,
    engagement.bestStreak,
    missions.filter((m) => m.done).length,
    missions.length,
  );

  return (
    <>
      {!showGuide && student.catBreed && cat.stage > (cat.seen ?? 1) && (
        <CatEvolution breed={student.catBreed} name={nickname ?? maskName(student.name)} from={cat.seen ?? 1} to={cat.stage} />
      )}
      {showGuide && (
        <FirstVisitGuide breed={student.catBreed ?? "cheese"} name={nickname ?? maskName(student.name)} hasCourse={courseReady} />
      )}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 to-brand-500 p-5 text-white shadow-lg shadow-brand-900/15">
        <span
          aria-hidden
          className="pointer-events-none absolute -top-10 -right-10 h-40 w-40 rounded-full bg-white/10"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-14 right-16 h-28 w-28 rounded-full bg-white/10"
        />
        {student.catBreed ? (
          <div className="relative flex items-center gap-3">
            <Link
              href="/student/cat-house"
              aria-label="고양이 집 가기"
              className="shrink-0 rounded-2xl bg-white/15 p-1.5"
            >
              <CatSprite breed={student.catBreed} mood={greeting.mood} stage={cat.stage} className="h-16 w-20" />
            </Link>
            <div className="flex min-w-0 flex-col gap-1.5">
              <h1 className="text-xl font-extrabold tracking-tight">
                {nickname ?? student.name}님, 반가워요 👋
              </h1>
              <p className="rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-sm font-bold text-brand-700 shadow-sm">
                {student.catName && (
                  <span className="block text-[11px] font-semibold text-brand-500">{student.catName}</span>
                )}
                {greeting.text}
              </p>
            </div>
          </div>
        ) : (
          <>
            <p className="text-sm text-brand-100">오늘도 한 문장!</p>
            <h1 className="text-2xl font-extrabold tracking-tight">
              {nickname ?? student.name}님, 반가워요 👋
            </h1>
          </>
        )}
        <div className="mt-3 flex flex-wrap gap-2 text-sm font-semibold">
          <span className="rounded-full bg-white/15 px-3 py-1">
            🔥 {engagement.streak}일 연속
          </span>
          {isPlanId(student.plan) && student.courses.length > 0 && (
            <span className="rounded-full bg-white/15 px-3 py-1">
              {isTrialPlan(student.plan) ? "🎁" : "🎫"} {planName(student.plan, student.courses).replace("다잉클 ", "")}
              {student.accessUntil && ` · D-${daysLeft(student.accessUntil)}`}
            </span>
          )}
          {student.member && (
            <Link href="/student/membership" className="rounded-full bg-white/15 px-3 py-1">
              💳 앱 멤버십
            </Link>
          )}
          {student.courses.length === 0 && !student.member && (
            <span className="rounded-full bg-[#ffd23f] px-3 py-1 text-zinc-900">
              🎁 무료회원
            </span>
          )}
          {!nickname && (
            <Link
              href="/student/profile"
              className="rounded-full bg-white px-3 py-1 text-brand-700"
            >
              ✏️ 랭킹 닉네임 정하기
            </Link>
          )}
          <span className="rounded-full bg-white/15 px-3 py-1">
            🎯 오늘 미션 {missions.filter((m) => m.done).length}/
            {missions.length}
          </span>
        </div>
        {engagement.nextLesson && (
          <Link
            href={`/student/lessons/${engagement.nextLesson.id}`}
            className="mt-4 flex items-center justify-between gap-3 rounded-2xl border-b-4 border-brand-100 bg-white px-4 py-3 text-brand-700 transition-all active:translate-y-0.5 active:border-b-2"
          >
            <span className="flex min-w-0 flex-col">
              <span className="text-xs font-semibold text-brand-500">
                이어서 공부하기
              </span>
              <span className="truncate font-bold">
                {engagement.nextLesson.label}
              </span>
            </span>
            <span className="shrink-0 text-xl">→</span>
          </Link>
        )}
      </section>

      <InstallAppCard hideWhenInstalled />

      <Link
        href={courseReady ? "/student/course" : "/student/course/start"}
        className={`${cardClass} flex items-center gap-3 hover:border-brand-300`}
      >
        <CatSprite breed={student.catBreed ?? "cheese"} mood={courseReady ? "happy" : "default"} stage={cat.stage} className="h-12 w-16 shrink-0" />
        <span className="flex min-w-0 flex-col">
          <span className="text-xs font-semibold text-brand-600">🧭 내 워홀 코스</span>
          <span className="font-bold text-zinc-900">{courseReady ? "오늘의 연습 하러 가기" : "1분 질문으로 코스 만들기"}</span>
          <span className="text-xs text-zinc-500">
            {courseReady ? "새 표현 · 복습 · 오늘 할 것" : "가는 곳·하고 싶은 일·걱정되는 순간에 맞춰 순서를 짜 드려요"}
          </span>
        </span>
        <span className="ml-auto shrink-0 text-xl text-brand-600">→</span>
      </Link>

      {!student.catBreed && (
        <section className="flex flex-col gap-3 rounded-3xl border-2 border-dashed border-brand-200 bg-white p-4">
          <div>
            <p className="font-extrabold text-zinc-900">🐾 나랑 같이 공부할 고양이를 골라주세요!</p>
            <p className="text-sm text-zinc-500">
              고른 고양이가 매일 응원해주고, 점수가 높으면 같이 기뻐해요. 나중에 바꿀 수도 있어요.
            </p>
          </div>
          <CatPicker current={null} />
        </section>
      )}

      {student.catBreed && !student.catName && (
        <section className="flex flex-col gap-2 rounded-3xl border-2 border-dashed border-brand-200 bg-white p-4">
          <p className="font-extrabold text-zinc-900">🐾 고양이 이름을 지어주세요!</p>
          <CatNameForm current={null} />
        </section>
      )}

      {student.courses.length === 0 && !student.member && MEMBERSHIP.onSale && (
        <Link href="/subscribe" className="flex items-center justify-between gap-3 rounded-2xl bg-brand-600 p-4 text-white shadow-md">
          <span className="flex flex-col">
            <span className="font-extrabold">💳 앱 멤버십으로 매일 말하기</span>
            <span className="text-sm text-white/80">AI 면접·상황극·보카 전체 · 월 {MEMBERSHIP.price.toLocaleString("ko-KR")}원</span>
          </span>
          <span className="rounded-full bg-white px-3 py-1 text-sm font-bold text-brand-700">보기</span>
        </Link>
      )}

      {student.courses.length === 0 && !student.member && (
        <section className="flex flex-col gap-2 rounded-2xl bg-[#fff8db] p-4 text-zinc-900">
          <p className="font-bold">🎁 무료회원으로 이용 중이에요</p>
          <p className="text-sm text-zinc-700">
            자료실 전자책, 강의 맛보기(과정별 Day 1~3), 레벨테스트를 무료로
            써보세요.
          </p>
          <div className="flex flex-wrap gap-2 text-sm font-semibold">
            <Link
              href="/student/resources"
              className="rounded-full bg-[#ffd23f] px-3 py-1"
            >
              📕 자료 받기
            </Link>
            <Link
              href="/student/lessons?course=bootcamp"
              className="rounded-full bg-white px-3 py-1"
            >
              🎬 강의 맛보기
            </Link>
            <Link
              href="/student/level-test"
              className="rounded-full bg-white px-3 py-1"
            >
              📊 레벨테스트
            </Link>
          </div>
        </section>
      )}

      {student.courses.length === 0 && (
        <section className="flex flex-col gap-3 overflow-hidden rounded-3xl border border-slate-200/80 bg-slate-50 py-4 text-zinc-900 shadow-sm">
          <div className="flex items-end justify-between gap-2 px-4">
            <div>
              <p className="text-xs text-zinc-500">
                먼저 들은 분들의 진짜 후기
              </p>
              <p className="text-2xl font-extrabold text-brand-700">
                ⭐ 진짜 수강생 후기
              </p>
            </div>
            <a
              href="#all-reviews"
              className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-zinc-700 hover:bg-slate-100"
            >
              전체 보기 ↓
            </a>
          </div>
          <ReviewMarquee />
        </section>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Missions missions={missions} />
        <LeagueCard rows={ranking} meId={student.id} meStage={cat.stage} />
      </div>

      {latestNews && (
        <Link
          href={`/student/news/${latestNews.id}`}
          className={`${cardClass} flex items-center gap-3 hover:border-brand-300`}
        >
          {latestNews.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- ABC 대표 사진
            <img src={latestNews.image_url} alt="" className="h-14 w-20 shrink-0 rounded-xl object-cover" />
          ) : (
            <span className="text-3xl">📰</span>
          )}
          <span className="flex min-w-0 flex-col">
            <span className="text-xs font-semibold text-brand-600">
              뉴스로 배우는 영어 · {latestNews.level}
            </span>
            <span className="truncate font-bold text-zinc-900">{latestNews.title_ko}</span>
            <span className="text-xs text-zinc-500">쉬운 영어 요약 + 핵심 표현 5개 + 1분 퀴즈</span>
          </span>
          <span className="ml-auto shrink-0 text-xl text-brand-600">→</span>
        </Link>
      )}

      <section className="grid grid-cols-3 gap-3">
        <div
          className={`${cardClass} flex flex-col items-center gap-0.5 text-center`}
        >
          <span className="text-xl">🔥</span>
          <span className="text-2xl font-bold text-zinc-900">
            {engagement.streak}
            <span className="ml-0.5 text-sm font-normal text-zinc-500">일</span>
          </span>
          <span className="text-xs text-zinc-500">
            최고 {engagement.bestStreak}일
          </span>
        </div>
        <Link
          href="/student/lessons"
          className={`${cardClass} flex flex-col items-center gap-0.5 text-center hover:border-brand-300`}
        >
          <span className="text-xl">🎬</span>
          <span className="text-2xl font-bold text-zinc-900">
            {progress.videoPercent}
            <span className="ml-0.5 text-sm font-normal text-zinc-500">%</span>
          </span>
          <span className="text-xs text-zinc-500">강의 수강</span>
          <ProgressBar percent={progress.videoPercent} />
        </Link>
        <Link
          href="/student/shadowing"
          className={`${cardClass} flex flex-col items-center gap-0.5 text-center hover:border-brand-300`}
        >
          <span className="text-xl">🎤</span>
          <span className="text-2xl font-bold text-zinc-900">
            {weekShadow}
            <span className="ml-0.5 text-sm font-normal text-zinc-500">
              /{WEEKLY_SHADOWING_GOAL}
            </span>
          </span>
          <span className="text-xs text-zinc-500">이번 주 쉐도잉</span>
          <ProgressBar percent={Math.min(100, Math.round((weekShadow / WEEKLY_SHADOWING_GOAL) * 100))} />
        </Link>
      </section>

      <StudyCalendar
        month={engagement.month}
        streak={engagement.streak}
        bestStreak={engagement.bestStreak}
        totalDays={engagement.totalDays}
      />

      <LevelCard pre={tests.pre} post={tests.post} href="/student/level-test" />

      {/* 자세한 기록은 접어 둔다 (홈이 너무 길어서 오늘 할 일이 안 보였다) */}
      <details className="group rounded-3xl bg-white/60 p-1">
        <summary className="cursor-pointer list-none rounded-2xl bg-white px-4 py-3 text-sm font-bold text-zinc-800 shadow-sm">
          📊 내 기록 자세히 보기 (배지·발음 점수·자주 틀리는 단어·출결)
        </summary>
        <div className="mt-3 flex flex-col gap-5">
        <Badges badges={engagement.badges} />

        <section className="grid grid-cols-3 gap-3">
          <StatTile
            label="평균 발음 점수"
            value={stats.averageScore ?? "-"}
            unit={stats.averageScore != null ? "점" : undefined}
          />
          <StatTile
            label="연습한 문장"
            value={stats.practicedSentences}
            unit="개"
          />
          <StatTile
            label="출석률"
            value={
              totalClasses ? Math.round((attended / totalClasses) * 100) : "-"
            }
            unit={totalClasses ? "%" : undefined}
          />
        </section>

        <section className={cardClass}>
          <h2 className="mb-2 font-bold text-zinc-900">
            최근 30일 평균 발음 점수
          </h2>
          <ScoreTrendChart data={stats.dailyScores} />
          <p className="mt-1 text-xs text-zinc-500">
            총 {stats.totalSubmissions}회 제출 · 학습한 날 {stats.activeDays}일
            {stats.bestScore != null && ` · 최고 ${stats.bestScore}점`}
          </p>
        </section>

        <div className="grid gap-3 sm:grid-cols-2">
          <section className={cardClass}>
            <h2 className="mb-2 font-bold text-zinc-900">
              자주 틀리는 단어 TOP 5
            </h2>
            {stats.weakWords.length === 0 ? (
              <p className="text-sm text-zinc-500">
                채점 결과가 쌓이면 여기에 보여요.
              </p>
            ) : (
              <ol className="flex flex-col gap-1.5 text-sm">
                {stats.weakWords.map((w, i) => (
                  <li key={w.word} className="flex justify-between">
                    <span>
                      <span className="mr-2 text-zinc-400">{i + 1}</span>
                      <b>{w.word}</b>
                    </span>
                    <span className="text-zinc-500">
                      {w.count}회 · 평균 {w.avg}점
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className={cardClass}>
            <h2 className="mb-2 font-bold text-zinc-900">출결</h2>
            {totalClasses === 0 ? (
              <p className="text-sm text-zinc-500">아직 출결 기록이 없어요.</p>
            ) : (
              <>
                <p className="mb-2 text-sm text-zinc-700">
                  {(
                    Object.keys(
                      ATTENDANCE_LABEL,
                    ) as (keyof typeof ATTENDANCE_LABEL)[]
                  )
                    .map(
                      (k) =>
                        `${ATTENDANCE_LABEL[k].label} ${stats.attendance[k]}`,
                    )
                    .join(" · ")}
                </p>
                <ul className="flex flex-col gap-1 text-sm">
                  {stats.recentAttendance.map((a) => (
                    <li key={a.class_date} className="flex justify-between">
                      <span className="text-zinc-600">{a.class_date}</span>
                      <span>
                        {ATTENDANCE_LABEL[a.status].icon}{" "}
                        {ATTENDANCE_LABEL[a.status].label}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>
        </div>
      </details>








      {student.courses.length === 0 && (
        <div
          id="all-reviews"
          className="scroll-mt-6 rounded-3xl bg-white p-4 shadow-sm"
        >
          <ReviewWall tone="light" initial={6} />
        </div>
      )}
    </>
  );
}
