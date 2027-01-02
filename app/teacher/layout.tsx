import { requireTeacher } from "@/lib/classroom/dal";
import { createServerSupabaseClient } from "@/lib/supabase";
import type { Metadata } from "next";
import { AppShell } from "@/app/_ui/app-shell";

export const metadata: Metadata = { title: "다잉클 클래스룸 · 선생님" };

const NAV = [
  { href: "/teacher", label: "홈" },
  { href: "/teacher/students", label: "학생" },
  { href: "/teacher/progress", label: "진도표" },
  { href: "/teacher/crm", label: "상담·고객" },
  { href: "/teacher/sales", label: "매출" },
  { href: "/teacher/memberships", label: "멤버십" },
  { href: "/teacher/lessons", label: "레슨" },
  { href: "/teacher/resources", label: "자료실" },
  { href: "/teacher/news", label: "뉴스" },
  { href: "/teacher/missions", label: "미션" },
  { href: "/teacher/submissions", label: "쉐도잉 제출" },
  { href: "/teacher/diaries", label: "영어 일기" },
  { href: "/teacher/challenge", label: "챌린지" },
  { href: "/teacher/level-tests", label: "레벨·랭킹" },
  { href: "/teacher/attendance", label: "출결" },
  { href: "/teacher/feedback", label: "학생 의견" },
  { href: "/teacher/voices", label: "목소리" },
];

export default async function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireTeacher();
  const supabase = createServerSupabaseClient();
  const [{ count }, { count: buyRequests }, { count: newFeedback }] = await Promise.all([
    supabase.from("students").select("id", { count: "exact", head: true }).eq("approval", "pending"),
    supabase.from("resource_requests").select("id", { count: "exact", head: true }),
    supabase.from("student_feedback").select("id", { count: "exact", head: true }).eq("done", false),
  ]);
  const nav = NAV.map((n) =>
    n.href === "/teacher/students" && count
      ? { ...n, label: `학생 · 신청 ${count}` }
      : n.href === "/teacher/resources" && buyRequests
        ? { ...n, label: `자료실 · 구매 ${buyRequests}` }
        : n.href === "/teacher/feedback" && newFeedback
          ? { ...n, label: `학생 의견 · 새 ${newFeedback}` }
          : n,
  );
  return (
    <AppShell title="다잉클 클래스룸 · 선생님" nav={nav}>
      {children}
    </AppShell>
  );
}
