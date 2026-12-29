import { NextResponse, type NextRequest } from "next/server";
import { compressRecordings } from "@/lib/classroom/compress-recordings";

export const maxDuration = 300;

/** Vercel Cron이 매일 새벽(한국 4시) 호출: 채점이 끝난 녹음을 MP3로 압축. CRON_SECRET으로 보호 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const summary = await compressRecordings(240_000);
  console.log("녹음 압축:", summary);
  return NextResponse.json(summary);
}
