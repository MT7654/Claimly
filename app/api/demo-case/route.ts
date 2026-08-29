import { NextResponse } from "next/server";
import { analyseClaim } from "@/lib/orchestrator";

export async function GET() {
  return NextResponse.json(await analyseClaim({ demo: true }));
}

