import { importJobPosting, PostingImportError } from "../../../lib/job-posting";

/** Retrieve public posting text. Saving it to a particular draft remains explicit. */
export async function POST(request: Request) {
  try {
    const raw = await request.text();
    if (raw.length > 8_000) return Response.json({ error: "The posting request is too large." }, { status: 413 });
    let input: unknown;
    try { input = JSON.parse(raw); } catch { return Response.json({ error: "Enter a valid employer job-posting URL." }, { status: 400 }); }
    if (!input || typeof input !== "object" || !("url" in input) || typeof input.url !== "string" || input.url.length > 2_000) return Response.json({ error: "Enter the employer's complete job-posting URL." }, { status: 400 });
    const result = await importJobPosting(input.url);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof PostingImportError ? error.message : "The full employer posting could not be imported. No partial description was saved." }, { status: error instanceof PostingImportError ? error.statusCode : 502, headers: { "Cache-Control": "no-store" } });
  }
}
