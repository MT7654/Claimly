import { NextRequest, NextResponse } from "next/server";
import { analyseClaim } from "@/lib/orchestrator";
import type { ClaimRequest } from "@/types/claim";

export const maxDuration = 120;
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({})) as ClaimRequest;
    const report = await analyseClaim(body);
    return NextResponse.json(report);
  } catch (error) {
    return NextResponse.json({
      error: "Claim analysis could not be completed.",
      detail: error instanceof Error ? error.message : "Unknown analysis error",
    }, { status: 500 });
  }
}

