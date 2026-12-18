import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

function loadRootEnv(): Record<string, string> {
  const rootEnvPath = path.resolve(process.cwd(), "../.env");
  const result: Record<string, string> = {};
  if (!fs.existsSync(rootEnvPath)) return result;

  const lines = fs.readFileSync(rootEnvPath, "utf-8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key.startsWith("NEXT_PUBLIC_")) {
      result[key] = val;
    }
  }
  return result;
}

const rootEnv = loadRootEnv();

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  env: {
    NEXT_PUBLIC_SUPABASE_URL:
      process.env.NEXT_PUBLIC_SUPABASE_URL ??
      rootEnv.NEXT_PUBLIC_SUPABASE_URL ??
      "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
      rootEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
      "",
    NEXT_PUBLIC_API_URL:
      process.env.NEXT_PUBLIC_API_URL ??
      rootEnv.NEXT_PUBLIC_API_URL ??
      "http://localhost:8000",
  },
};

export default nextConfig;
