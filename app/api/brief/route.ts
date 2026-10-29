import { database, failure, readObject, field, startingBrief, type Brief } from "../../../lib/job-data";

export async function GET() {
  try {
    const brief = await database().prepare("SELECT name, headline, locations, target_roles, strengths, linkedin, notes, updated_at FROM search_profiles WHERE id = 1").first<Brief>();
    return Response.json({ brief: brief ?? startingBrief });
  } catch (error) { return failure(error); }
}

export async function PUT(request: Request) {
  try {
    const input = await readObject(request);
    const brief: Brief = {
      name: field(input.name, 120), headline: field(input.headline, 180),
      locations: field(input.locations, 500), target_roles: field(input.target_roles, 700),
      strengths: field(input.strengths, 2500), linkedin: field(input.linkedin, 500),
      notes: field(input.notes, 2500),
    };
    if (!brief.name || !brief.locations || !brief.target_roles) {
      return Response.json({ error: "Name, locations, and target roles are required." }, { status: 400 });
    }
    const now = new Date().toISOString();
    await database().prepare(`INSERT INTO search_profiles (id, name, headline, locations, target_roles, strengths, linkedin, notes, updated_at)
      VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name, headline=excluded.headline, locations=excluded.locations,
      target_roles=excluded.target_roles, strengths=excluded.strengths, linkedin=excluded.linkedin,
      notes=excluded.notes, updated_at=excluded.updated_at`).bind(
      brief.name, brief.headline, brief.locations, brief.target_roles, brief.strengths,
      brief.linkedin, brief.notes, now
    ).run();
    return Response.json({ brief: { ...brief, updated_at: now } });
  } catch (error) { return failure(error); }
}
