import { database, failure, field, type BotStatus } from "../../../lib/job-data";

const states = ["idle", "scouting", "weekly", "paused", "attention"];

function dateOrNull(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
}

export async function GET() {
  try {
    const status = await database().prepare("SELECT state, action, next_search_at, next_weekly_at, last_run_at, last_result, updated_at FROM bot_status WHERE id = 1").first<BotStatus>();
    return Response.json({ status: status ?? null });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    const input = await request.json() as Record<string, unknown>;
    const state = field(input.state, 20);
    const action = field(input.action, 180);
    const nextSearch = dateOrNull(input.next_search_at);
    const nextWeekly = dateOrNull(input.next_weekly_at);
    const lastRun = dateOrNull(input.last_run_at);
    const lastResult = input.last_result === null ? null : field(input.last_result, 40);
    if (!states.includes(state) || !action || nextSearch === undefined || nextWeekly === undefined || lastRun === undefined || (input.last_result !== null && !lastResult)) {
      return Response.json({ error: "Invalid bot status." }, { status: 400 });
    }
    const updatedAt = new Date().toISOString();
    await database().prepare(`INSERT INTO bot_status (id, state, action, next_search_at, next_weekly_at, last_run_at, last_result, updated_at)
      VALUES (1, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET state=excluded.state, action=excluded.action,
      next_search_at=excluded.next_search_at, next_weekly_at=excluded.next_weekly_at,
      last_run_at=excluded.last_run_at, last_result=excluded.last_result, updated_at=excluded.updated_at`)
      .bind(state, action, nextSearch, nextWeekly, lastRun, lastResult, updatedAt).run();
    return Response.json({ ok: true, updated_at: updatedAt });
  } catch (error) { return failure(error); }
}
