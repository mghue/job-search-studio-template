import { database, failure, field, type ScoutReport } from "../../../lib/job-data";

export async function GET() {
  try {
    const result = await database().prepare("SELECT * FROM scout_reports ORDER BY created_at DESC LIMIT 100").all<ScoutReport>();
    return Response.json({ reports: result.results });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    const input = await request.json() as Record<string, unknown>;
    if (typeof input.details === "string" && input.details.trim().length > 50000) {
      return Response.json({ error: "Report is too long. Please keep details under 50,000 characters." }, { status: 413 });
    }
    const summary = field(input.summary, 500);
    const details = field(input.details, 50000);
    const foundCount = Number(input.found_count);
    if (!summary || !details || !Number.isInteger(foundCount) || foundCount < 0 || foundCount > 500) {
      return Response.json({ error: "A summary, details, and valid lead count are required." }, { status: 400 });
    }
    const report: ScoutReport = { id: crypto.randomUUID(), created_at: new Date().toISOString(), summary, details, found_count: foundCount };
    await database().prepare("INSERT INTO scout_reports (id, created_at, summary, details, found_count) VALUES (?, ?, ?, ?, ?)")
      .bind(report.id, report.created_at, report.summary, report.details, report.found_count).run();
    return Response.json({ report }, { status: 201 });
  } catch (error) { return failure(error); }
}
