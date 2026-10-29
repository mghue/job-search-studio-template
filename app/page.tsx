"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Columns3, Download, LayoutList, Pencil, RefreshCw, Target, ArrowDownUp, ArrowRight, BriefcaseBusiness, Check, ChevronDown, Clipboard, ExternalLink, FileText, Filter, MapPin, Moon, Plus, Search, Settings2, Sparkles, Sun, Trash2, X } from "lucide-react";
import {DotRequest} from "../components/studio-workflow";
import type {CareerWorkspace} from "../lib/career";
import type { Brief, Lead, ScoutReport } from "../lib/job-data";

import {studioViewFromUrl,studioViewUrl,type StudioView as View} from "../lib/studio-workflow";
type LeadSort = "newest" | "updated" | "pay_high" | "pay_low";
const stages = ["New", "Researching", "Shortlist", "Applied", "Interview", "Offer", "Closed"];
const priorities = ["High", "Medium", "Low"];
const emptyLead = { title: "", company: "", location: "", url: "", source: "", priority: "Medium", pay_range: "", fit: "", notes: "" };

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(body.error || "Request failed");
  return body as T;
}

function Chip({ children, kind = "plain" }: { children: React.ReactNode; kind?: string }) {
  return <span className={`chip chip-${kind}`}>{children}</span>;
}

function annualPayFloor(payRange: string): number | null {
  const posted = payRange.match(/\$\s*([\d,]+(?:\.\d+)?)\s*([kKmM])?/);
  if (!posted) return null;
  const amount = Number(posted[1].replaceAll(",", ""));
  if (!Number.isFinite(amount)) return null;
  const scale = posted[2]?.toLowerCase() === "m" ? 1_000_000 : posted[2]?.toLowerCase() === "k" ? 1_000 : 1;
  const rate = amount * scale;
  if (/\/\s*(?:hr|hour)\b|\b(?:per hour|hourly)\b/i.test(payRange)) return rate * 2_080;
  if (/\/\s*mo(?:nth)?\b|\b(?:per month|monthly)\b/i.test(payRange)) return rate * 12;
  if (/\/\s*(?:wk|week)\b|\b(?:per week|weekly)\b/i.test(payRange)) return rate * 52;
  return rate;
}

function reportInline(line: string): React.ReactNode[] {
  const pieces: React.ReactNode[] = [];
  const tokens = /(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*)/g;
  let start = 0;
  for (const match of line.matchAll(tokens)) {
    const index = match.index ?? 0;
    if (index > start) pieces.push(line.slice(start, index));
    pieces.push(match[2] ? <a key={index} href={match[3]} target="_blank" rel="noopener noreferrer">{match[2]}</a> : <strong key={index}>{match[4]}</strong>);
    start = index + match[0].length;
  }
  if (start < line.length) pieces.push(line.slice(start));
  return pieces;
}

function ReportBody({ details }: { details: string }) {
  const lines = details.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (line.startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const cells = lines[i].trim().replace(/^\||\|$/g, "").split("|").map(cell => cell.trim());
        if (!cells.every(cell => /^:?-{3,}:?$/.test(cell))) rows.push(cells);
        i++;
      }
      i--;
      blocks.push(<div className="report-table-wrap" key={`table-${i}`}><table><thead><tr>{rows[0]?.map((cell, j) => <th key={j}>{reportInline(cell)}</th>)}</tr></thead><tbody>{rows.slice(1).map((row, j) => <tr key={j}>{row.map((cell, k) => <td key={k}>{reportInline(cell)}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }
    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) { const Tag = `h${Math.min(heading[1].length + 2, 6)}` as "h3" | "h4" | "h5" | "h6"; blocks.push(<Tag key={i}>{reportInline(heading[2])}</Tag>); continue; }
    const bullet = line.match(/^(?:[-*]|\d+\.)\s+(.+)$/);
    if (bullet) { blocks.push(<p className="report-bullet" key={i}>• {reportInline(bullet[1])}</p>); continue; }
    blocks.push(<p key={i}>{reportInline(line)}</p>);
  }
  return <div className="report-body">{blocks}</div>;
}

function pacificTime(value: string | null): string {
  if (!value) return "Not scheduled";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Schedule unavailable";
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(date);
}

export default function Home() {
  const [view, setView] = useState<View>("leads");
  const [brief, setBrief] = useState<Brief | null>(null);
  const [draftBrief, setDraftBrief] = useState<Brief | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [career,setCareer]=useState<CareerWorkspace|null>(null);
  useEffect(()=>{const sync=()=>setView(studioViewFromUrl(window.location.href));sync();window.addEventListener("popstate",sync);return()=>window.removeEventListener("popstate",sync);},[]);
  function navigateView(next:View){window.history.pushState(null,"",studioViewUrl(window.location.href,next));setView(next);}
  const [reports, setReports] = useState<ScoutReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [stageFilter, setStageFilter] = useState("All stages");
  const [leadSort, setLeadSort] = useState<LeadSort>("newest");
  const [showAdd, setShowAdd] = useState(false);
  const [newLead, setNewLead] = useState(emptyLead);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [priorityFilter, setPriorityFilter] = useState("All priorities");
  const [boardMode, setBoardMode] = useState<"list" | "pipeline">("list");
  const [reportQuery, setReportQuery] = useState("");
  const [pendingIds, setPendingIds] = useState<string[]>([]);
  const modalRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const savingRef = useRef(false);
  const latestBrief = useRef<Brief | null>(null);
  const modalDirtyRef = useRef(false);
  const refreshSequence = useRef(0);
  const mutationIds = useRef(new Set<string>());
  useEffect(() => { savingRef.current = saving; }, [saving]);
  const briefDirty=Boolean(draftBrief && brief && (Object.keys(draftBrief) as (keyof Brief)[]).some(key=>key!=="updated_at" && draftBrief[key]!==brief[key]));
  const initialLead=leads.find(l=>l.id===editingId);
  const leadDirty=showAdd && (Object.keys(emptyLead) as (keyof typeof emptyLead)[]).some(key=>newLead[key]!== (initialLead?.[key] ?? emptyLead[key]));
  useEffect(()=>{modalDirtyRef.current=leadDirty;},[leadDirty]);
  useEffect(()=>{if(!briefDirty && !leadDirty)return;const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",guard);return()=>window.removeEventListener("beforeunload",guard);},[briefDirty,leadDirty]);
  function closeLead(){if(savingRef.current)return;if(modalDirtyRef.current && !window.confirm("Discard unsaved lead edits?"))return;setShowAdd(false);}
  const [darkMode, setDarkMode] = useState(false);

  useEffect(() => { const frame = requestAnimationFrame(() => setDarkMode(document.documentElement.dataset.theme === "dark")); return () => cancelAnimationFrame(frame); }, []);
  useEffect(() => {
    if (!showAdd) return;
    const previous = openerRef.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") closeLead();
      if (event.key !== "Tab") return;
      const focusable = Array.from(modalRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input, textarea, select, a[href]') ?? []);
      const first = focusable[0], last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; previous?.focus(); };
  }, [showAdd]);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(""), 5000); return () => clearTimeout(timer); }, [notice]);
  function openLead(lead?: Lead) {
    openerRef.current = document.activeElement as HTMLElement | null;
    setEditingId(lead?.id ?? null); setNewLead(lead ? { ...lead } : { ...emptyLead }); setShowAdd(true); setError("");
  }
  function openPartner(){navigateView("leads");requestAnimationFrame(()=>document.getElementById("dot-workflow")?.scrollIntoView({behavior:"smooth"}));}
  function clearFilters() { setQuery(""); setStageFilter("All stages"); setPriorityFilter("All priorities"); }
  function toggleTheme() {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.dataset.theme = next ? "dark" : "light";
    document.documentElement.style.colorScheme = next ? "dark" : "light";
    try { localStorage.setItem("job-studio-theme", next ? "dark" : "light"); } catch { /* Private browsing may block storage. */ }
  }

  const refresh = useCallback(async () => {
    const sequence=++refreshSequence.current;
    try {
      setError("");
      const results=await Promise.allSettled([
        fetch("/api/brief",{cache:"no-store"}).then(r=>readJson<{brief:Brief}>(r)),
        fetch("/api/leads",{cache:"no-store"}).then(r=>readJson<{leads:Lead[]}>(r)),
        fetch("/api/reports",{cache:"no-store"}).then(r=>readJson<{reports:ScoutReport[]}>(r)),
        fetch("/api/career",{cache:"no-store"}).then(r=>readJson<{workspace:CareerWorkspace}>(r)),
      ]);
      if(sequence!==refreshSequence.current)return;
      const [profile,jobs,scout,applications]=results;
      if(applications.status==="fulfilled")setCareer(applications.value.workspace);
      if(profile.status==="fulfilled") {
        const prior=latestBrief.current,next=profile.value.brief;
        setBrief(next);latestBrief.current=next;
        setDraftBrief(current=>current && prior && (Object.keys(current) as (keyof Brief)[]).some(key=>key!=="updated_at" && current[key]!==prior[key]) ? current : next);
      }
      if(jobs.status==="fulfilled")setLeads(jobs.value.leads);
      if(scout.status==="fulfilled")setReports(scout.value.reports);
      const failed=results.map((result,i)=>result.status==="rejected"?["search brief","lead board","scout reports","application workspaces"][i]:"").filter(Boolean);
      if(failed.length)setError(`Could not load ${failed.join(", ")}. Other available data is still usable. Retry to refresh.`);
    } catch (cause) { if(sequence===refreshSequence.current)setError(cause instanceof Error ? cause.message : "Could not load your workspace."); }
    finally { if(sequence===refreshSequence.current)setLoading(false); }
  }, []);
  useEffect(() => { const frame = requestAnimationFrame(() => { void refresh(); }); return () => cancelAnimationFrame(frame); }, [refresh]);
  useEffect(() => {
    type BrowserTools = { registerTool: (tool: { name: string; title: string; description: string; inputSchema: object; annotations: { readOnlyHint: boolean; untrustedContentHint: boolean }; execute: (input: unknown) => Promise<unknown> }, options?: { signal: AbortSignal }) => void | Promise<void> };
    const context = (document as Document & { modelContext?: BrowserTools }).modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    const register = (tool: Parameters<BrowserTools["registerTool"]>[0]) => {
      try { void Promise.resolve(context.registerTool(tool, { signal: lifecycle.signal })).catch(() => {}); } catch { /* Browser does not support this tool. */ }
    };
    register({
      name: "list_job_leads", title: "List job leads", description: "Read saved roles and their application stages from the job board.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      async execute() { const data = await readJson<{ leads: Lead[] }>(await fetch("/api/leads")); return { leads: data.leads }; },
    });
    register({
      name: "add_job_lead", title: "Add a job lead", description: "Save a verified job listing to the visible lead board.",
      inputSchema: { type: "object", properties: { title: { type: "string" }, company: { type: "string" }, url: { type: "string" }, location: { type: "string" }, source: { type: "string" }, pay_range: { type: "string" }, fit: { type: "string" }, priority: { type: "string", enum: priorities } }, required: ["title", "company", "url"], additionalProperties: false },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
      async execute(input) {
        if (!input || typeof input !== "object") throw new Error("Lead details are required.");
        const lead = input as Record<string, unknown>;
        if (![lead.title, lead.company, lead.url].every(x => typeof x === "string" && x.trim())) throw new Error("Title, company and URL are required.");
        const data = await readJson<{ lead: Lead }>(await fetch("/api/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(lead) }));
        await refresh(); return { id: data.lead.id, title: data.lead.title, company: data.lead.company, stage: data.lead.stage };
      },
    });
    register({
      name: "set_job_stage", title: "Set job stage", description: "Move a saved job to another application stage on the board.",
      inputSchema: { type: "object", properties: { id: { type: "string" }, stage: { type: "string", enum: stages } }, required: ["id", "stage"], additionalProperties: false },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
      async execute(input) {
        if (!input || typeof input !== "object") throw new Error("Lead ID and stage are required.");
        const change = input as { id?: unknown; stage?: unknown };
        if (typeof change.id !== "string" || !stages.includes(String(change.stage))) throw new Error("Invalid lead ID or stage.");
        await readJson(await fetch("/api/leads", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: change.id, stage: change.stage }) }));
        await refresh(); return { id: change.id, stage: change.stage };
      },
    });
    return () => lifecycle.abort();
  }, [refresh]);

  const counts = useMemo(() => ({
    total: leads.length,
    shortlist: leads.filter(x => x.stage === "Shortlist").length,
    active: leads.filter(x => ["Applied", "Interview", "Offer"].includes(x.stage)).length,
    interviews: leads.filter(x => x.stage === "Interview").length,
  }), [leads]);
  const shown = useMemo(() => {
    const filtered = leads.filter(x => {
      const haystack = `${x.title} ${x.company} ${x.location} ${x.pay_range} ${x.fit} ${x.notes}`.toLowerCase();
      return query.trim().toLowerCase().split(/\s+/).every(term => haystack.includes(term)) && (stageFilter === "All stages" || x.stage === stageFilter) && (priorityFilter === "All priorities" || x.priority === priorityFilter);
    });
    if (leadSort === "newest" || leadSort === "updated") return filtered.sort((a, b) => new Date(leadSort === "newest" ? b.found_at : b.updated_at).getTime() - new Date(leadSort === "newest" ? a.found_at : a.updated_at).getTime());
    return filtered.sort((a, b) => {
      const aPay = annualPayFloor(a.pay_range);
      const bPay = annualPayFloor(b.pay_range);
      if (aPay === null) return bPay === null ? 0 : 1;
      if (bPay === null) return -1;
      return leadSort === "pay_high" ? bPay - aPay : aPay - bPay;
    });
  }, [leads, query, stageFilter, priorityFilter, leadSort]);

  const stageCounts = useMemo(() => Object.fromEntries(stages.map(stage => [stage, leads.filter(lead => lead.stage === stage).length])), [leads]);
  const filteredReports = reports.filter(report => `${report.summary} ${report.details}`.toLowerCase().includes(reportQuery.trim().toLowerCase()));
  const hasFilters = !!query || stageFilter !== "All stages" || priorityFilter !== "All priorities";
  function exportLeads() {
    const columns = ["title", "company", "location", "stage", "priority", "pay_range", "url", "source", "fit", "notes"] as const;
    const cell = (value: string) => '"' + (/^[=+@\-\t\r]/.test(value) ? "'" : "") + value.replaceAll('"', '""') + '"';
    const csv = [columns.join(","), ...shown.map(lead => columns.map(key => cell(lead[key])).join(","))].join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `job-leads-${new Date().toISOString().slice(0,10)}.csv`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000); setNotice(`Exported ${shown.length} leads.`);
  }
  async function addLead(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if(savingRef.current)return; savingRef.current=true;setSaving(true); setError("");
    try {
      const data = await readJson<{ lead: Lead }>(await fetch("/api/leads", { method: editingId ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...newLead, ...(editingId ? { id: editingId } : {}) }) }));
      setLeads(items => editingId ? items.map(item => item.id === editingId ? data.lead : item) : [data.lead, ...items]); setNewLead(emptyLead); setShowAdd(false); setNotice(editingId ? "Lead updated." : "Lead saved to your board."); setEditingId(null); navigateView("leads");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save the lead."); }
    finally { savingRef.current=false;setSaving(false); }
  }

  async function updateLead(lead: Lead, patch: Partial<Lead>) {
    if(mutationIds.current.has(lead.id))return;mutationIds.current.add(lead.id);
    setPendingIds(ids => [...ids, lead.id]);
    try {
      const data = await readJson<{ lead: Lead }>(await fetch("/api/leads", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: lead.id, ...patch }) }));
      setLeads(items => items.map(x => x.id === lead.id ? data.lead : x));
      setNotice(`Moved to ${data.lead.stage}.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update the lead."); }
    finally { mutationIds.current.delete(lead.id);setPendingIds(ids => ids.filter(id => id !== lead.id)); }
  }

  async function removeLead(lead: Lead) {
    if(mutationIds.current.has(lead.id))return;
    if (!window.confirm(`Remove ${lead.title} at ${lead.company}?`)) return;
    try {
      await readJson(await fetch("/api/leads", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: lead.id }) }));
      setLeads(items => items.filter(x => x.id !== lead.id)); setNotice("Lead removed.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not remove the lead."); }
  }

  async function saveBrief(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!draftBrief || savingRef.current) return; savingRef.current=true;setSaving(true); setError("");
    try {
      const data = await readJson<{ brief: Brief }>(await fetch("/api/brief", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draftBrief) }));
      setBrief(data.brief);latestBrief.current=data.brief;setDraftBrief(data.brief); setNotice("Search brief saved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save the brief."); }
    finally { savingRef.current=false;setSaving(false); }
  }

  async function copyPartnerPrompt() {
    if (!brief) return;
    const prompt = `Find current, live openings matching the saved target roles for ${brief.name}. Current role: ${brief.headline}. Locations: ${brief.locations}. Target roles: ${brief.target_roles}. Evidence from resumes: ${brief.strengths}. Additional direction: ${brief.notes}. LinkedIn: ${brief.linkedin}. Search employer career pages and public listings; verify each URL, date, location and title, deduplicate, identify fit and gaps, and return the strongest leads with sources. Do not apply or message anyone. Save the exact employer-posted pay range and pay basis for each lead when available; leave it blank if not posted. Add verified leads to my Job Search Studio when site access is available.`;
    try { await navigator.clipboard.writeText(prompt); setNotice("Request copied. Paste it into your existing chat with dot. No search has started from this page."); }
    catch { setError("Clipboard access is unavailable. Try a supported browser."); }
  }

  return <div className="shell">
    <aside className="rail">
      <div className="brand"><span className="brand-mark"><span /></span><div><strong>Job Search Studio</strong><small>Private workspace</small></div></div>
      <div className="rail-label">YOUR WORKFLOW</div>
      <nav aria-label="Main navigation">
        <button aria-current={view === "leads" ? "page" : undefined} className={view === "leads" ? "nav active" : "nav"} onClick={() => navigateView("leads")}><Search size={18}/><span>New jobs</span><span className="nav-count">{counts.total}</span></button>
        <a href="/prepare" className="nav"><FileText size={18}/> Prepare</a>
        <a href="/review" className="nav"><Check size={18}/> Review</a>
        <a href="/applications" className="nav"><Target size={18}/> Tracking</a>
      </nav>
      <div className="rail-label secondary-label">EVIDENCE &amp; HISTORY</div>
      <nav aria-label="Evidence and history"><a href="/career" className="nav"><FileText size={17}/> Career wiki</a><a href="/skills" className="nav"><Target size={17}/> Skills &amp; gaps</a><button className={view === "reports" ? "nav active" : "nav"} onClick={() => navigateView("reports")}><LayoutList size={17}/> Search history</button><a href="/maintenance" className="nav"><Clipboard size={17}/> Archived reviews</a><button className={view === "brief" ? "nav active" : "nav"} onClick={() => navigateView("brief")}><Settings2 size={17}/> Search brief</button></nav>
      <section className="rail-bottom dot-sidebar"><span className="dot-monogram">d.</span><b>Your conversation is the starting point.</b><p>Ask dot in your existing chat. Come here to read, edit and decide.</p><small>No in-site chat or paid model calls.</small></section>
      <details className="home-mobile-evidence"><summary>Evidence &amp; history</summary><div><a href="/career">Career wiki</a><a href="/skills">Skills &amp; gaps</a><button onClick={()=>navigateView("reports")}>Search history</button><a href="/maintenance">Archived reviews</a><button onClick={()=>navigateView("brief")}>Search brief</button></div></details>
      <div className="rail-footer">PRIVATE WORKSPACE <span>·</span> CALIFORNIA</div>
    </aside>

    <a className="skip-link" href="#workspace-content">Skip to workspace</a><main className="main" id="workspace-content">
      <header className="topbar"><div><span className="eyebrow">CAREER COMMAND CENTER</span><div className="topbar-title">Job Search Studio<span className="orange-dot">.</span></div></div><div className="topbar-actions"><span className="private-label"><span/> Private space</span><button className="theme-toggle" type="button" onClick={toggleTheme} aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"} title={darkMode ? "Switch to light mode" : "Switch to dark mode"} aria-pressed={darkMode}>{darkMode ? <Sun size={18}/> : <Moon size={18}/>}<span>{darkMode ? "Light mode" : "Dark mode"}</span></button><button className="button dark" onClick={() => openLead()}><Plus size={17}/> Add a lead</button></div></header>
      {error && <div className="alert error" role="alert">{error}<button onClick={() => void refresh()}>Retry</button><button aria-label="Dismiss error" onClick={() => setError("")}><X size={16}/></button></div>}
      {notice && <div className="alert notice" role="status">{notice}<button aria-label="Dismiss notice" onClick={() => setNotice("")}><X size={16}/></button></div>}

      {view === "leads" && <div className="content"><div className="workflow-heading"><span className="eyebrow">01 / NEW JOBS</span><h1>Your next chapter.<br/><span>One clear move at a time.</span></h1><p>Find the right opportunities with dot. Prepare from your evidence, review every word, and keep track of what comes next.</p></div><div id="dot-workflow"><DotRequest title="Start with a conversation." description="Ask dot to find new roles, prepare a specific application, or help decide what deserves your attention." request={`dot, find current roles for my Job Search Studio using my saved search brief: ${brief?.target_roles || "AV leadership, event systems, and technical production"}. Locations: ${brief?.locations || "read my saved search brief"}. Verify employer links, exact posted pay and fit evidence. Deduplicate against saved leads. Add verified results only when site access and permissions are available. Do not recalculate fit, use paid APIs, contact employers or apply. Tell me what you checked and any access limitations.`}/></div><div className="workflow-section-head"><h2>Saved opportunities <span>{counts.total}</span></h2><a className="text-button" href="/prepare">Continue preparing <ArrowRight size={16}/></a></div><div className="stage-strip" aria-label="Pipeline stages"><button className={stageFilter === "All stages" ? "selected" : ""} onClick={() => setStageFilter("All stages")}>All leads <span>{counts.total}</span></button>{stages.map(stage => <button key={stage} className={stageFilter === stage ? "selected" : ""} onClick={() => setStageFilter(stage)}>{stage}<span>{stageCounts[stage]}</span></button>)}</div><div className="board-toolbar"><div className="searchbox"><Search size={18}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search roles, companies, or locations" aria-label="Search leads"/></div><label className="selectbox"><Filter size={16}/><select value={stageFilter} onChange={e => setStageFilter(e.target.value)} aria-label="Filter by stage"><option>All stages</option>{stages.map(s => <option key={s}>{s}</option>)}</select><ChevronDown size={14}/></label><label className="selectbox"><Target size={16}/><select aria-label="Filter by priority" value={priorityFilter} onChange={e => setPriorityFilter(e.target.value)}><option>All priorities</option>{priorities.map(priority => <option key={priority}>{priority}</option>)}</select><ChevronDown size={14}/></label><label className="selectbox pay-sort"><ArrowDownUp size={16}/><select value={leadSort} onChange={e => setLeadSort(e.target.value as LeadSort)} aria-label="Sort leads"><option value="newest">Newest first</option><option value="updated">Recently updated</option><option value="pay_high">Pay: high to low</option><option value="pay_low">Pay: low to high</option></select><ChevronDown size={14}/></label><button className="button dark" onClick={() => openLead()}><Plus size={17}/> Add lead</button></div>{leadSort.startsWith("pay_") && <p className="sort-note">Sorted by the low end of posted pay. Hourly rates use 2,080 hours per year for comparison; unlisted pay appears last.</p>}<div className="board-subbar"><span aria-live="polite">{shown.length} of {counts.total} opportunities{hasFilters && <button className="text-button" onClick={clearFilters}>Clear filters <X size={13}/></button>}</span><div><button className="icon-button" aria-label="Refresh workspace" onClick={() => void refresh()}><RefreshCw size={16}/></button><button className="button outline export-button" disabled={!shown.length} onClick={exportLeads}><Download size={15}/> Export</button><div className="view-toggle" aria-label="Board layout"><button aria-label="List view" aria-pressed={boardMode === "list"} onClick={() => setBoardMode("list")}><LayoutList size={17}/></button><button aria-label="Pipeline view" aria-pressed={boardMode === "pipeline"} onClick={() => setBoardMode("pipeline")}><Columns3 size={17}/></button></div></div></div><div className={boardMode === "pipeline" && shown.length ? "pipeline" : "board-panel"}>{loading ? <div className="empty-board">Loading opportunities…</div> : shown.length ? boardMode === "pipeline" ? stages.filter(stage => stageFilter === "All stages" || stage === stageFilter).map(stage => <section className="pipeline-column" key={stage}><header><h2>{stage}</h2><span>{shown.filter(lead => lead.stage === stage).length}</span></header><div className="pipeline-cards">{shown.filter(lead => lead.stage === stage).map(lead => <article className="pipeline-card" key={lead.id}><div className="pipeline-card-top"><span className="lead-avatar">{lead.company[0]?.toUpperCase()}</span><Chip kind={lead.priority.toLowerCase()}>{lead.priority}</Chip></div><a className="card-title" href={`/review?lead=${encodeURIComponent(lead.id)}`}>{lead.title}</a><p>{lead.company}</p><small><MapPin size={12}/>{lead.location || "Location unverified"}</small><strong className="pipeline-pay">{lead.pay_range || "Pay not listed"}</strong><a className="button dark job-next-action" href={`/review?${career?.drafts.some(d=>d.leadId===lead.id)?`draft=${encodeURIComponent(career.drafts.find(d=>d.leadId===lead.id)!.id)}`:`lead=${encodeURIComponent(lead.id)}`}`}>{career?.drafts.some(d=>d.leadId===lead.id&&d.resume.trim())?"Review draft":"Prepare application"} <ArrowRight size={15}/></a><select disabled={pendingIds.includes(lead.id)} aria-label={`Stage for ${lead.title}`} value={lead.stage} onChange={e => void updateLead(lead, { stage: e.target.value })}>{stages.map(s => <option key={s}>{s}</option>)}</select><a href={lead.url} target="_blank" rel="noopener noreferrer" className="source-link">Original listing <ExternalLink size={13}/></a></article>)}{!shown.some(lead => lead.stage === stage) && <p className="empty-column">No opportunities here yet</p>}</div></section>) : shown.map(lead => <article className="lead-row" key={lead.id}><div className="lead-main"><div className="lead-avatar">{lead.company[0]?.toUpperCase()}</div><div><h3><a className="card-title" href={`/review?lead=${encodeURIComponent(lead.id)}`}>{lead.title}</a></h3><div className="lead-meta">{lead.company}<span>·</span><MapPin size={13}/>{lead.location || "Location unverified"}</div>{lead.fit && <p className="fit">{lead.fit}</p>}{(lead.fit || lead.notes) && <details className="lead-details"><summary>Fit &amp; notes <ChevronDown size={14}/></summary>{lead.fit && <p><strong>Why it fits</strong>{lead.fit}</p>}{lead.notes && <p><strong>Notes and next steps</strong>{lead.notes}</p>}</details>}<a href={lead.url} target="_blank" rel="noopener noreferrer" className="source-link">View original listing <ExternalLink size={13}/></a></div></div><div className="lead-controls"><div className={lead.pay_range ? "lead-pay" : "lead-pay missing"}><small>POSTED PAY</small><strong>{lead.pay_range || "Not listed"}</strong></div><Chip kind={lead.priority.toLowerCase()}>{lead.priority} priority</Chip><a className="button dark job-next-action" href={`/review?${career?.drafts.some(d=>d.leadId===lead.id)?`draft=${encodeURIComponent(career.drafts.find(d=>d.leadId===lead.id)!.id)}`:`lead=${encodeURIComponent(lead.id)}`}`}>{career?.drafts.some(d=>d.leadId===lead.id&&d.resume.trim())?"Review draft":"Prepare application"} <ArrowRight size={15}/></a><select disabled={pendingIds.includes(lead.id)} aria-label={`Stage for ${lead.title}`} value={lead.stage} onChange={e => void updateLead(lead, { stage: e.target.value })}>{stages.map(s => <option key={s}>{s}</option>)}</select><button className="icon-button" aria-label={`Edit ${lead.title}`} onClick={() => openLead(lead)}><Pencil size={16}/></button><button className="icon-button" disabled={pendingIds.includes(lead.id)} aria-label={`Remove ${lead.title}`} onClick={() => void removeLead(lead)}><Trash2 size={16}/></button></div></article>) : <div className="empty-board"><div className="empty-symbol"><BriefcaseBusiness size={23}/></div><h2>{leads.length ? "No leads match those filters" : "A good search starts with one lead"}</h2><p>{leads.length ? "Try another search or stage." : "Ask dot in your chat to find live openings, or save a posting yourself."}</p><button className="button dark" onClick={leads.length ? clearFilters : openPartner}>{leads.length ? "Clear filters" : "Work with dot"} <ArrowRight size={16}/></button></div>}</div></div>}

      {view === "brief" && <div className="content"><div className="page-heading"><span className="eyebrow">YOUR DIRECTION</span><h1>The search brief</h1><p>This gives dot the context to find relevant roles and explain why each one fits.</p></div>{draftBrief && <form className="brief-form" onSubmit={saveBrief}><div className="form-grid"><label>YOUR NAME<input value={draftBrief.name} onChange={e => setDraftBrief({ ...draftBrief, name: e.target.value })} required/></label><label>CURRENT ROLE<input value={draftBrief.headline} onChange={e => setDraftBrief({ ...draftBrief, headline: e.target.value })}/></label></div><label>LOCATIONS<input value={draftBrief.locations} onChange={e => setDraftBrief({ ...draftBrief, locations: e.target.value })} required/><small>List places where you would consider working.</small></label><label>TARGET ROLES<textarea rows={3} value={draftBrief.target_roles} onChange={e => setDraftBrief({ ...draftBrief, target_roles: e.target.value })} required/></label><label>EXPERIENCE TO HIGHLIGHT<textarea rows={5} value={draftBrief.strengths} onChange={e => setDraftBrief({ ...draftBrief, strengths: e.target.value })}/></label><label>LINKEDIN PROFILE<input type="url" value={draftBrief.linkedin} onChange={e => setDraftBrief({ ...draftBrief, linkedin: e.target.value })}/></label><label>SEARCH NOTES<textarea rows={4} value={draftBrief.notes} onChange={e => setDraftBrief({ ...draftBrief, notes: e.target.value })}/></label><div className="form-actions"><button className="button dark" disabled={saving}><Check size={17}/>{saving ? "Saving…" : "Save search brief"}</button><button type="button" className="button outline" onClick={copyPartnerPrompt}><Clipboard size={16}/> Copy for dot</button></div></form>}<div className="brief-tip"><Sparkles size={19}/><span>The Offer Toolkit can also help decode a job description, tailor a resume, prepare interview stories, compare offers, and plan a negotiation.</span></div></div>}
      {view === "reports" && <div className="content">
        <div className="page-heading"><span className="eyebrow">SEARCH ACTIVITY</span><h1>Scout reports</h1><p>Saved searches record what was checked, what was found, and where follow-up is needed. Historical reports and their original provenance remain available.</p></div>
        <div className="board-toolbar report-search"><div className="searchbox"><Search size={18}/><input aria-label="Search reports" placeholder="Search report findings and summaries" value={reportQuery} onChange={e => setReportQuery(e.target.value)}/></div><span className="report-count">{filteredReports.length} reports</span></div><div className="board-panel">{loading ? <div className="empty-board">Loading reports…</div> : filteredReports.length ? filteredReports.map(report => <details className="report-row" key={report.id}><summary><span className="report-summary"><span className="eyebrow">{pacificTime(report.created_at)}</span><strong>{report.summary}</strong></span><span className="report-summary-actions"><Chip kind="medium">{report.found_count} new {report.found_count === 1 ? "lead" : "leads"}</Chip><ChevronDown size={18}/></span></summary><ReportBody details={report.details}/></details>) : <div className="empty-board"><div className="empty-symbol"><FileText size={23}/></div><h2>{reportQuery ? "No reports match your search" : "No scouting report yet"}</h2><p>{reportQuery ? "Try another keyword or clear your search." : "Saved search reports appear here. Copying a request does not start a search."}</p>{reportQuery && <button className="button outline" onClick={() => setReportQuery("")}>Clear search</button>}</div>}</div>
      </div>}
    </main>

    {showAdd && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) closeLead(); }}><div ref={modalRef} className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-head"><div><span className="eyebrow">SAVE AN OPPORTUNITY</span><h2 id="modal-title">{editingId ? "Edit opportunity" : "Add a lead"}</h2></div><button className="icon-button" aria-label="Close" disabled={saving} onClick={closeLead}><X size={19}/></button></div>{error && <div className="modal-error" role="alert">{error}</div>}<form onSubmit={addLead}><div className="form-grid"><label>ROLE TITLE<input autoFocus required value={newLead.title} onChange={e => setNewLead({ ...newLead, title: e.target.value })} placeholder="Senior AV Manager"/></label><label>COMPANY<input required value={newLead.company} onChange={e => setNewLead({ ...newLead, company: e.target.value })} placeholder="Company or organization"/></label></div><div className="form-grid"><label>LOCATION<input value={newLead.location} onChange={e => setNewLead({ ...newLead, location: e.target.value })} placeholder="Los Angeles, CA"/></label><label>PRIORITY<select value={newLead.priority} onChange={e => setNewLead({ ...newLead, priority: e.target.value })}>{priorities.map(p => <option key={p}>{p}</option>)}</select></label></div><label>POSTED PAY RANGE<input value={newLead.pay_range} onChange={e => setNewLead({ ...newLead, pay_range: e.target.value })} placeholder="$140,000–$180,000/year, if listed"/><small>Copy the employer’s range and pay basis. Leave blank if unlisted.</small></label><label>ORIGINAL JOB URL<input type="url" required value={newLead.url} onChange={e => setNewLead({ ...newLead, url: e.target.value })} placeholder="https://company.com/careers/role"/></label><label>WHERE YOU FOUND IT<input value={newLead.source} onChange={e => setNewLead({ ...newLead, source: e.target.value })} placeholder="Company careers page"/></label><label>WHY IT FITS<textarea rows={3} value={newLead.fit} onChange={e => setNewLead({ ...newLead, fit: e.target.value })} placeholder="Relevant experience, responsibilities, or questions to check"/></label><label>NOTES<textarea rows={2} value={newLead.notes} onChange={e => setNewLead({ ...newLead, notes: e.target.value })} placeholder="Next step or follow-up"/></label><div className="form-actions"><button className="button dark" disabled={saving}>{saving ? "Saving…" : editingId ? "Save changes" : "Save lead"}<ArrowRight size={17}/></button><button type="button" className="button subtle" disabled={saving} onClick={() => closeLead()}>Cancel</button></div></form></div></div>}
  </div>;
}
