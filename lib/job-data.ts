import { env } from "cloudflare:workers";

export type Lead = {
  id: string; title: string; company: string; location: string; url: string;
  source: string; stage: string; priority: string; pay_range: string; fit: string; notes: string;
  found_at: string; updated_at: string;
};

export type Brief = {
  name: string; headline: string; locations: string; target_roles: string;
  strengths: string; linkedin: string; notes: string; updated_at?: string;
};

export type ScoutReport = {
  id: string; created_at: string; summary: string; details: string; found_count: number;
};

export type BotStatus = {
  state: "idle" | "scouting" | "weekly" | "paused" | "attention";
  action: string;
  next_search_at: string | null;
  next_weekly_at: string | null;
  last_run_at: string | null;
  last_result: string | null;
  updated_at: string;
};

export const startingBrief: Brief = {
  name: "",
  headline: "",
  locations: "",
  target_roles: "",
  strengths: "",
  linkedin: "",
  notes: "",
};

export function database(): D1Database {
  if (!env.DB) throw new Error("The job search database is unavailable.");
  return env.DB;
}

export function field(value: unknown, max = 3000): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function normalizeUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid$|gclid$|trk$|ref$)/i.test(key)) url.searchParams.delete(key);
    }
    return url.toString();
  } catch { return null; }
}

class InputError extends Error {}
export async function readObject(request:Request):Promise<Record<string,unknown>> {
  let value:unknown;
  try {value=await request.json();} catch {throw new InputError("Send a valid JSON object.");}
  if(!value || typeof value!=="object" || Array.isArray(value))throw new InputError("Send a valid JSON object.");
  return value as Record<string,unknown>;
}

export function failure(error: unknown) {
  if(error instanceof InputError)return Response.json({error:error.message},{status:400});
  console.error("Job Search Studio data operation failed", error);
  return Response.json({ error: "Could not save or load your job search. Please try again." }, { status: 500 });
}
