import { database, failure, readObject, field, normalizeUrl, type Lead } from "../../../lib/job-data";

const stages = ["New", "Researching", "Shortlist", "Applied", "Interview", "Offer", "Closed"];
const priorities = ["High", "Medium", "Low"];

export async function GET() {
  try {
    const result = await database().prepare("SELECT * FROM leads ORDER BY found_at DESC LIMIT 500").all<Lead>();
    return Response.json({ leads: result.results },{headers:{"Cache-Control":"no-store"}});
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    const input = await readObject(request);
    const title = field(input.title, 180), company = field(input.company, 180);
    const url = normalizeUrl(field(input.url, 2000));
    if (!title || !company || !url) return Response.json({ error: "Title, company, and a valid job URL are required." }, { status: 400 });
    const id = crypto.randomUUID(), now = new Date().toISOString();
    const stage = stages.includes(field(input.stage)) ? field(input.stage) : "New";
    const priority = priorities.includes(field(input.priority)) ? field(input.priority) : "Medium";
    const payRange = field(input.pay_range, 180);
    await database().prepare(`INSERT INTO leads (id, title, company, location, url, source, stage, priority, pay_range, fit, notes, found_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      id, title, company, field(input.location, 180), url, field(input.source, 180), stage,
      priority, payRange, field(input.fit, 3000), field(input.notes, 5000), now, now
    ).run();
    return Response.json({ lead: { id, title, company, location: field(input.location, 180), url, source: field(input.source, 180), stage, priority, pay_range: payRange, fit: field(input.fit, 3000), notes: field(input.notes, 5000), found_at: now, updated_at: now } }, { status: 201 });
  } catch (error) {
    if (String(error).includes("UNIQUE constraint failed")) return Response.json({ error: "This job URL is already on your board." }, { status: 409 });
    return failure(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const input = await readObject(request);
    const id = field(input.id, 100);
    const limits: Record<string, number> = { title: 180, company: 180, location: 180, url: 2000, source: 180, stage: 40, priority: 40, pay_range: 180, fit: 3000, notes: 5000 };
    const updates: Record<string, string> = {};
    for (const [key, max] of Object.entries(limits)) {
      if (Object.hasOwn(input, key)) {
        if (typeof input[key] !== "string") return Response.json({ error: "Lead fields must be text." }, { status: 400 });
        updates[key] = field(input[key], max);
      }
    }
    if (!id || !Object.keys(updates).length || ("stage" in updates && !stages.includes(updates.stage)) || ("priority" in updates && !priorities.includes(updates.priority)) || ("title" in updates && !updates.title) || ("company" in updates && !updates.company)) return Response.json({ error: "Provide a valid title, company, stage, and priority." }, { status: 400 });
    if ("url" in updates) {
      const normalized = normalizeUrl(updates.url);
      if (!normalized) return Response.json({ error: "Enter a valid http or https job URL." }, { status: 400 });
      updates.url = normalized;
    }
    const columns = Object.keys(updates);
    const result = await database().prepare(`UPDATE leads SET ${columns.map(key => `${key} = ?`).join(", ")}, updated_at = ? WHERE id = ?`)
      .bind(...Object.values(updates), new Date().toISOString(), id).run();
    if (!result.meta.changes) return Response.json({ error: "Lead not found." }, { status: 404 });
    const lead = await database().prepare("SELECT * FROM leads WHERE id = ?").bind(id).first<Lead>();
    return Response.json({ lead });
  } catch (error) {
    if (String(error).includes("UNIQUE constraint failed")) return Response.json({ error: "This job URL is already on your board." }, { status: 409 });
    return failure(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const id = field((await readObject(request)).id, 100);
    if (!id) return Response.json({ error: "Lead ID is required." }, { status: 400 });
    await database().prepare("DELETE FROM leads WHERE id = ?").bind(id).run();
    return Response.json({ ok: true });
  } catch (error) { return failure(error); }
}
