import { NextResponse } from "next/server";
import { collectAnalystHistory } from "@/lib/experts/analystHistory";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  try {
    const result = await collectAnalystHistory();
    const ok = result.failed.length === 0;
    return NextResponse.json({ ok, ...result }, { status: ok ? 200 : 503 });
  } catch (error) {
    console.error("Analyst history collection failed.", error);
    return NextResponse.json({ error: "Analyst history collection failed." }, { status: 500 });
  }
}
