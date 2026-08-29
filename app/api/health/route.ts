import { NextResponse } from "next/server";
import { getClaimlyMode } from "@/lib/config";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "claimly",
    mode: getClaimlyMode(),
    providers: {
      daytona: Boolean(process.env.DAYTONA_API_KEY),
      nosana: Boolean(process.env.NOSANA_DEPLOYMENT_ID && (process.env.NOSANA_API_KEY || process.env.NOSANA_INFERENCE_URL)),
    },
  });
}

