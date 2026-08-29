export type ClaimlyMode = "demo" | "hybrid";

export function getClaimlyMode(): ClaimlyMode {
  return process.env.CLAIMLY_MODE === "demo" ? "demo" : "hybrid";
}

export function getTimeout(name: "DAYTONA_TIMEOUT_MS" | "NOSANA_TIMEOUT_MS", fallback: number) {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

