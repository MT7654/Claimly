import fs from "node:fs";
import path from "node:path";
import { Daytona } from "@daytona/sdk";

loadEnv();

type Check = { provider: string; status: "success" | "failed"; durationMs: number; detail: string };

async function checkDaytona(): Promise<Check> {
  const started = Date.now();
  let sandbox: Awaited<ReturnType<Daytona["create"]>> | undefined;
  const client = new Daytona({ apiKey: process.env.DAYTONA_API_KEY, apiUrl: process.env.DAYTONA_API_URL, target: process.env.DAYTONA_TARGET });
  try {
    if (!process.env.DAYTONA_API_KEY) throw new Error("DAYTONA_API_KEY is not configured");
    sandbox = await client.create({ language: "typescript", labels: { project: "claimly", purpose: "credential-check" } });
    const result = await sandbox.process.codeRun("console.log(JSON.stringify({ready:true,runtime:'daytona'}))", undefined, 10);
    return { provider: "DAYTONA", status: "success", durationMs: Date.now() - started, detail: `sandbox ${sandbox.id} · ${result.result.trim()}` };
  } catch (error) {
    return failed("DAYTONA", started, error);
  } finally {
    if (sandbox) try { await client.delete(sandbox); } catch { /* best effort */ }
  }
}

async function checkNosana(): Promise<Check> {
  const started = Date.now();
  try {
    if (!process.env.NOSANA_DEPLOYMENT_ID) throw new Error("NOSANA_DEPLOYMENT_ID is required");
    let response: Response;
    if (process.env.NOSANA_INFERENCE_URL) {
      response = await fetch(`${process.env.NOSANA_INFERENCE_URL.replace(/\/$/, "")}/api/tags`);
      if (!response.ok) throw new Error(`inference endpoint returned HTTP ${response.status}`);
    } else {
      if (!process.env.NOSANA_API_KEY) throw new Error("NOSANA_API_KEY or NOSANA_INFERENCE_URL is required");
      const base = process.env.NOSANA_API_BASE_URL || "https://dashboard.k8s.prd.nos.ci/api";
      response = await fetch(`${base}/deployments/${process.env.NOSANA_DEPLOYMENT_ID}`, { headers: { Authorization: `Bearer ${process.env.NOSANA_API_KEY}` } });
      if (!response.ok) throw new Error(`deployment lookup returned HTTP ${response.status}`);
    }
    return { provider: "NOSANA", status: "success", durationMs: Date.now() - started, detail: `deployment ${process.env.NOSANA_DEPLOYMENT_ID} · endpoint reachable · model ${process.env.NOSANA_MODEL || "not configured"}` };
  } catch (error) {
    return failed("NOSANA", started, error);
  }
}

function failed(provider: string, started: number, error: unknown): Check {
  return { provider, status: "failed", durationMs: Date.now() - started, detail: error instanceof Error ? error.message : "unknown error" };
}

function loadEnv() {
  const file = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
  }
}

async function main() {
  const requested = process.argv[2]?.toLowerCase();
  const tasks = [
    { name: "daytona", run: checkDaytona },
    { name: "nosana", run: checkNosana },
  ].filter((item) => !requested || item.name === requested);

  if (requested && tasks.length === 0) {
    console.error("Usage: npm run check:integrations -- [daytona|nosana]");
    process.exitCode = 1;
    return;
  }
  const results = await Promise.all(tasks.map((item) => item.run()));
  for (const result of results) console.log(`\n${result.provider}\nstatus: ${result.status}\nduration: ${result.durationMs}ms\ndetail: ${result.detail}`);
  process.exitCode = results.every((item) => item.status === "success") ? 0 : 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Integration checker failed");
  process.exitCode = 1;
});
