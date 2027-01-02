import { NextResponse, type NextRequest } from "next/server";
import { sendMissionPushes } from "@/lib/classroom/mission-data";
import { MISSION_HOURS } from "@/lib/classroom/mission";

export const maxDuration = 300;

/** Vercel Cron이 시각마다(한국 6~23시, 각각 하루 한 번) 호출: 그 시각 미션 알림. CRON_SECRET으로 보호 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ hour: string }> }) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const hour = Number((await params).hour);
  if (!MISSION_HOURS.includes(hour)) return NextResponse.json({ error: "bad_hour" }, { status: 400 });
  const result = await sendMissionPushes(hour);
  console.log(`미션 알림 ${hour}시:`, result);
  return NextResponse.json(result);
}
