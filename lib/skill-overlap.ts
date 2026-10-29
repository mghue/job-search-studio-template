import type { CareerEntry } from "./career";
/** Text comparison only: aliases normalize wording, never infer proficiency. */
export type SkillTerm = { id: string; label: string; aliases: string[] };
export type SkillHit = { start: number; end: number; skillId: string; label: string };
export type SkillComparison = SkillTerm & { resumeHits: SkillHit[]; postingHits: SkillHit[] };
export type HighlightRange = SkillHit & { kind: "shared" | "posting-only" };

export const skillTerms: SkillTerm[] = [
  {"id": "ross", "label": "Ross Video", "aliases": ["Ross Video", "Ross Carbonite", "Ross"]},
  {"id": "blackmagic", "label": "Blackmagic Design", "aliases": ["Blackmagic Design", "Blackmagic"]},
  {"id": "panasonic", "label": "Panasonic", "aliases": ["Panasonic"]},
  {"id": "sedna", "label": "Sedna", "aliases": ["Sedna"]},
  {"id": "dns", "label": "DNS", "aliases": ["DNS", "Domain Name System"]},
  {"id": "dhcp", "label": "DHCP", "aliases": ["DHCP"]},
  {"id": "qos", "label": "Quality of service", "aliases": ["QoS", "quality of service"]},
  {"id": "ip-addressing", "label": "IP addressing", "aliases": ["IP addressing"]},
  {"id": "itsm", "label": "ITSM", "aliases": ["ITSM", "IT service management"]},
  {"id": "noc", "label": "NOC", "aliases": ["NOC", "network operations center"]},
  {"id": "dmc-e", "label": "DMC-E", "aliases": ["DMC-E"]},
  {"id": "crestron-certified", "label": "Crestron Certified Programmer", "aliases": ["Crestron Certified Programmer"]},
  {"id": "root-cause", "label": "Root-cause analysis", "aliases": ["root-cause analysis", "root cause analysis"]},
  {"id": "acceptance-testing", "label": "Acceptance testing", "aliases": ["acceptance testing"]},
  {"id": "as-built", "label": "As-built drawings", "aliases": ["as-built drawings", "as built drawings"]},
  {"id": "punch-lists", "label": "Punch lists", "aliases": ["punch lists", "punch list"]},
  {"id": "agentic", "label": "Agentic workflows", "aliases": ["agentic workflows", "AI workflows"]},
  {"id": "av-security", "label": "AV security", "aliases": ["AV security"]},
  {"id": "servicenow", "label": "ServiceNow", "aliases": ["ServiceNow"]},
  {"id": "jira", "label": "Jira", "aliases": ["Jira"]},
  {"id": "confluence", "label": "Confluence", "aliases": ["Confluence"]},
  {"id": "vmix", "label": "vMix", "aliases": ["vMix"]},
  {"id": "resolume", "label": "Resolume", "aliases": ["Resolume"]},
  {"id": "vectorworks", "label": "Vectorworks", "aliases": ["Vectorworks"]},
  {"id": "smaart", "label": "Smaart", "aliases": ["Smaart"]},
  {"id": "qlab", "label": "QLab", "aliases": ["QLab"]},
  {"id": "dtools", "label": "D-Tools", "aliases": ["D-Tools", "DTools"]},
  {"id": "premiere", "label": "Adobe Premiere Pro", "aliases": ["Adobe Premiere Pro", "Premiere Pro"]},
  {"id": "dview", "label": "Disguise", "aliases": ["Disguise media server", "Disguise Designer"]},
  { id: "cts-i", label: "CTS-I", aliases: ["CTS-I", "Certified Technology Specialist - Installation"] },
  { id: "pmp", label: "PMP", aliases: ["PMP", "Project Management Professional"] },
  { id: "itil", label: "ITIL", aliases: ["ITIL"] },
  { id: "obs", label: "OBS Studio", aliases: ["OBS", "OBS Studio"] },
  { id: "srt", label: "SRT", aliases: ["SRT", "Secure Reliable Transport"] },
  { id: "sql", label: "SQL", aliases: ["SQL"] },
  { id: "linux", label: "Linux", aliases: ["Linux"] },
  { id: "windows", label: "Windows", aliases: ["Windows", "Microsoft Windows"] },
  { id: "fastapi", label: "FastAPI", aliases: ["FastAPI"] },
  { id: "rf-coordination", label: "RF coordination", aliases: ["RF coordination", "frequency coordination"] },
  { id: "gain-staging", label: "Gain staging", aliases: ["gain staging", "gain structure"] },
  { id: "networking", label: "Networking", aliases: ["networking", "network configuration", "network administration"] },
  { id: "tcp-ip", label: "TCP/IP", aliases: ["TCP/IP", "TCP IP"] },
  { id: "control-systems", label: "Control systems", aliases: ["control systems", "control system"] },
  { id: "customer-service", label: "Customer service", aliases: ["customer service", "client service"] },
  { id: "cross-functional", label: "Cross-functional collaboration", aliases: ["cross-functional collaboration", "cross functional collaboration"] },
  { id: "project-management", label: "Project management", aliases: ["project management", "managed projects", "managing projects"] },
  { id: "people-management", label: "People management", aliases: ["people management", "team management", "managed a team", "managing a team"] },
  { id: "budget-management", label: "Budget management", aliases: ["budget management", "managed budgets", "managing budgets", "budgeting"] },
  { id: "stakeholder-management", label: "Stakeholder management", aliases: ["stakeholder management", "stakeholder engagement"] },
  { id: "vendor-management", label: "Vendor management", aliases: ["vendor management", "managed vendors", "managing vendors"] },
  { id: "training", label: "Staff training", aliases: ["staff training", "team training", "trained staff", "trained technicians"] },
  { id: "inventory", label: "Inventory management", aliases: ["inventory management", "inventory control", "asset management"] },
  { id: "scheduling", label: "Staff scheduling", aliases: ["staff scheduling", "staffing schedules", "workforce scheduling"] },
  { id: "signal-routing", label: "Signal routing", aliases: ["signal routing", "signal flow"] },
  { id: "atem", label: "ATEM", aliases: ["ATEM"] },
  { id: "shure", label: "Shure", aliases: ["Shure"] },
  { id: "allen-heath", label: "Allen & Heath", aliases: ["Allen & Heath", "Allen and Heath"] },
  { id: "dmx", label: "DMX", aliases: ["DMX", "DMX512"] },
  { id: "powerpoint", label: "PowerPoint", aliases: ["PowerPoint", "Power Point"] },
  { id: "n8n", label: "n8n", aliases: ["n8n"] },
  { id: "appsheet", label: "AppSheet", aliases: ["AppSheet"] },
  { id: "salesforce", label: "Salesforce", aliases: ["Salesforce"] },
  { id: "qsys", label: "Q-SYS", aliases: ["Q-SYS", "Q SYS", "QSYS"] },
  { id: "dante", label: "Dante", aliases: ["Dante"] },
  { id: "qlan", label: "Q-LAN", aliases: ["Q-LAN", "QLAN", "Q LAN"] },
  { id: "crestron", label: "Crestron", aliases: ["Crestron"] },
  { id: "nvx", label: "NVX", aliases: ["NVX"] },
  { id: "extron", label: "Extron", aliases: ["Extron"] },
  { id: "biamp", label: "Biamp", aliases: ["Biamp"] },
  { id: "tesira", label: "Tesira", aliases: ["Tesira", "TesiraFORTÉ", "TesiraFORTE"] },
  { id: "amx", label: "AMX", aliases: ["AMX"] },
  { id: "clearone", label: "ClearOne", aliases: ["ClearOne"] },
  { id: "dsp", label: "DSP", aliases: ["DSP", "DSPs", "digital signal processing"] },
  { id: "lua", label: "Lua", aliases: ["Lua"] },
  { id: "cts", label: "CTS", aliases: ["CTS", "Certified Technology Specialist"] },
  { id: "cts-d", label: "CTS-D", aliases: ["CTS-D", "Certified Technology Specialist - Design"] },
  { id: "google-meet", label: "Google Meet", aliases: ["Google Meet"] },
  { id: "google-workspace", label: "Google Workspace", aliases: ["Google Workspace"] },
  { id: "cisco", label: "Cisco", aliases: ["Cisco"] },
  { id: "webex", label: "Webex", aliases: ["Webex", "WebEx"] },
  { id: "zoom", label: "Zoom", aliases: ["Zoom"] },
  { id: "zoom-rooms", label: "Zoom Rooms", aliases: ["Zoom Rooms"] },
  { id: "teams", label: "Microsoft Teams", aliases: ["Microsoft Teams", "MS Teams", "Teams Rooms"] },
  { id: "logitech", label: "Logitech", aliases: ["Logitech"] },
  { id: "netgear", label: "Netgear", aliases: ["Netgear"] },
  { id: "av-over-ip", label: "AV-over-IP", aliases: ["AV-over-IP", "AV over IP", "AVoIP"] },
  { id: "smpte-2110", label: "SMPTE 2110", aliases: ["SMPTE 2110", "SMPTE ST 2110", "ST 2110"] },
  { id: "ndi", label: "NDI", aliases: ["NDI"] },
  { id: "sdi", label: "SDI", aliases: ["SDI"] },
  { id: "hdmi", label: "HDMI", aliases: ["HDMI"] },
  { id: "vlans", label: "VLANs", aliases: ["VLAN", "VLANs"] },
  { id: "multicast", label: "Multicast", aliases: ["multicast"] },
  { id: "appspace", label: "Appspace", aliases: ["Appspace"] },
  { id: "signage", label: "Digital signage", aliases: ["digital signage", "digital-signage"] },
  { id: "video-wall", label: "Video walls", aliases: ["video wall", "video walls", "video-wall", "video-walls", "LED wall", "LED walls"] },
  { id: "analog-way", label: "Analog Way", aliases: ["Analog Way"] },
  { id: "companion", label: "Companion", aliases: ["Bitfocus Companion", "Companion"] },
  { id: "stream-deck", label: "Stream Deck", aliases: ["Stream Deck", "StreamDeck"] },
  { id: "raspberry-pi", label: "Raspberry Pi", aliases: ["Raspberry Pi"] },
  { id: "home-assistant", label: "Home Assistant", aliases: ["Home Assistant"] },
  { id: "wireless-workbench", label: "Wireless Workbench", aliases: ["Wireless Workbench"] },
  { id: "autocad", label: "AutoCAD", aliases: ["AutoCAD"] },
  { id: "sketchup", label: "SketchUp", aliases: ["SketchUp"] },
  { id: "schematics", label: "Schematics", aliases: ["schematic", "schematics", "schematic drawings", "system schematics"] },
  { id: "line-diagrams", label: "Line diagrams", aliases: ["line diagram", "line diagrams"] },
  { id: "rack-elevations", label: "Rack elevations", aliases: ["rack elevation", "rack elevations", "elevation plans"] },
  { id: "aec", label: "Acoustic echo cancellation", aliases: ["acoustic echo cancellation", "echo cancellation", "AEC"] },
  { id: "automixing", label: "Automixing", aliases: ["automixing", "auto-mixing", "automix"] },
  { id: "noise-reduction", label: "Noise reduction", aliases: ["noise reduction"] },
  { id: "eq", label: "EQ", aliases: ["EQ", "equalization"] },
  { id: "acoustical-design", label: "Acoustical design", aliases: ["acoustical design", "acoustic design"] },
  { id: "commissioning", label: "Commissioning", aliases: ["commission", "commissioned", "commissioning"] },
  { id: "programming", label: "Programming", aliases: ["programming", "programmed"] },
  { id: "procurement", label: "Procurement", aliases: ["procurement", "purchase equipment", "purchasing equipment", "equipment purchasing"] },
  { id: "troubleshooting", label: "Troubleshooting", aliases: ["troubleshooting", "troubleshoot", "troubleshot"] },
  { id: "maintenance", label: "Maintenance", aliases: ["maintenance", "maintained", "maintain"] },
  { id: "automation", label: "Automation", aliases: ["automation", "automations", "automated", "automate"] },
  { id: "documentation", label: "Documentation", aliases: ["documentation", "documented", "documenting", "document"] },
  { id: "sops", label: "SOPs", aliases: ["SOP", "SOPs", "standard operating procedures", "operational procedures"] },
  { id: "live-events", label: "Live events", aliases: ["live events", "live event", "live-event", "live-event engineering", "event production"] },
  { id: "streaming", label: "Streaming", aliases: ["streaming", "livestreaming", "livestream", "livestreams", "live stream", "live streams"] },
  { id: "broadcast", label: "Broadcast", aliases: ["broadcast", "broadcasts", "broadcasting"] },
  { id: "smartsheet", label: "Smartsheet", aliases: ["Smartsheet"] },
  { id: "google-drive", label: "Google Drive", aliases: ["Google Drive"] },
  { id: "python", label: "Python", aliases: ["Python"] },
  { id: "typescript", label: "TypeScript", aliases: ["TypeScript"] },
  { id: "javascript", label: "JavaScript", aliases: ["JavaScript"] },
  { id: "react", label: "React", aliases: ["React"] },
  { id: "api", label: "APIs", aliases: ["API", "APIs"] },
];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const word = (char: string | undefined) => Boolean(char && /[\p{L}\p{N}_]/u.test(char));
function aliasPattern(alias: string) {
  return alias.split(/([\s\-–—‑]+)/).map(part => /^[\s\-–—‑]+$/.test(part) ? "[\\s\\-–—‑]+" : escape(part)).join("");
}
function isNegated(text: string, start: number, end: number) {
  const clause = text.slice(Math.max(0, start - 100), start).split(/[.!?;\n]/).at(-1) || "";
  const following = text.slice(end, end + 100).split(/[.!?;\n]/)[0];
  return /(?:\bno\b|\bnot\b|\bwithout\b|\black(?:s|ing)?\b|\bunconfirmed\b|\bunverified\b|\bexcluded\b|\bdo not claim\b)[^.!?;\n]{0,65}$/i.test(clause)
    || /^\s*(?:(?:experience|skills?|proficiency|knowledge|programming|certification|administration)\s+)?(?:(?:is|was|are|were)\s+)?(?:unconfirmed|unverified|not\s+(?:used|held|confirmed|verified|established|supported|completed|experienced|proficient))\b/i.test(following);
}

export function findSkillHits(text: string, term: SkillTerm): SkillHit[] {
  const candidates: SkillHit[] = [];
  for (const alias of term.aliases) {
    if (!alias.trim()) continue;
    let pattern = aliasRegexes.get(alias);
    if (!pattern) {
      pattern = new RegExp(aliasPattern(alias), "giu");
      if (aliasRegexes.size >= 500) aliasRegexes.clear();
      aliasRegexes.set(alias,pattern);
    }
    for (const match of text.matchAll(pattern)) {
      const start = match.index!, end = start + match[0].length;
      if (word(text[start - 1]) || word(text[end]) || isNegated(text, start, end)) continue;
      // CTS-D/CTS-I are separate credentials, not proof of CTS.
      if (term.id === "cts" && /^[-–—‑]\s*[DI]\b/i.test(text.slice(end))) continue;
      if (term.id === "cts" && /^\s*[-–—‑]\s*Design\b/i.test(text.slice(end))) continue;
      candidates.push({ start, end, skillId: term.id, label: term.label });
    }
  }
  return nonOverlapping(candidates);
}

const aliasRegexes = new Map<string,RegExp>();
const evidenceCache = new WeakMap<CareerEntry[], Map<string,CareerEntry[]>>();
/** Career arrays are immutable React snapshots; cache scans until evidence changes. */
export function matchingCareerEvidence(entries:CareerEntry[],term:SkillTerm) {
  let cache=evidenceCache.get(entries);
  if(!cache){cache=new Map();evidenceCache.set(entries,cache);}
  const key=JSON.stringify([term.id,term.aliases]);
  const prior=cache.get(key);if(prior)return prior;
  const evidenceCategories = ["Experience", "Client portfolio", "Project portfolio", "Skills", "Achievements"];
  const matches=entries.filter(e=>evidenceCategories.includes(e.category) && !e.pendingRecalculation && ["User confirmed","Resume supported"].includes(e.status) && findSkillHits(`${e.title}\n${e.body}`,term).length>0);
  if(cache.size>=150)cache.clear();cache.set(key,matches);return matches;
}

function nonOverlapping<T extends SkillHit>(hits: T[]): T[] {
  const accepted: T[] = [];
  // Longer phrases win: preserve Zoom Rooms rather than nesting Zoom inside it.
  for (const hit of [...hits].sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start)) {
    if (!accepted.some(other => hit.start < other.end && hit.end > other.start)) accepted.push(hit);
  }
  return accepted.sort((a, b) => a.start - b.start);
}

export function customSkillTerms(labels: string[]): SkillTerm[] {
  const unique = new Map<string, string>();
  const normalize = (text: string) => text.toLowerCase().replace(/[\s\-–—‑]+/g, "");
  const knownAliases = new Set(skillTerms.flatMap(term => term.aliases.map(normalize)));
  for (const raw of labels.slice(0, 20)) {
    if (typeof raw !== "string") continue;
    const label = raw.trim();
    if (label.length < 2 || label.length > 60 || /[\n\r]/.test(label)) continue;
    if (knownAliases.has(normalize(label))) continue;
    unique.set(label.toLowerCase(), label);
  }
  return [...unique].map(([key, label]) => ({ id: `custom:${key}`, label, aliases: [label] }));
}

export function compareSkills(resume: string, posting: string, custom: string[] = [], workspaceTerms: string[] = []): SkillComparison[] {
  const extra = new Map(customSkillTerms(custom).map(term => [term.id, term]));
  for (let i = 0; i < Math.min(100, workspaceTerms.length); i += 20) for (const term of customSkillTerms(workspaceTerms.slice(i, i + 20))) extra.set(term.id, term);
  const rows = [...skillTerms, ...extra.values()].map(term => ({ ...term,
    resumeHits: findSkillHits(resume, term), postingHits: findSkillHits(posting, term),
  }));
  const resumeHits = nonOverlapping(rows.flatMap(term => term.resumeHits));
  const postingHits = nonOverlapping(rows.flatMap(term => term.postingHits));
  return rows.map(term => ({...term, resumeHits:resumeHits.filter(hit => hit.skillId === term.id), postingHits:postingHits.filter(hit => hit.skillId === term.id)})).filter(term => term.postingHits.length > 0);
}

export function comparisonHighlights(comparison: SkillComparison[], document: "resume" | "posting"): HighlightRange[] {
  return nonOverlapping(comparison.flatMap(term => {
    const kind = term.resumeHits.length ? "shared" as const : "posting-only" as const;
    return (document === "resume" ? term.resumeHits : term.postingHits).map(hit => ({ ...hit, kind }));
  }));
}

export function highlightSegments(text: string, ranges: HighlightRange[]): { text: string; hit?: HighlightRange }[] {
  const segments: { text: string; hit?: HighlightRange }[] = [];
  let cursor = 0;
  for (const hit of nonOverlapping(ranges)) {
    if (hit.start < cursor || hit.end > text.length || hit.start < 0 || hit.end <= hit.start) continue;
    if (hit.start > cursor) segments.push({ text: text.slice(cursor, hit.start) });
    segments.push({ text: text.slice(hit.start, hit.end), hit });
    cursor = hit.end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor) });
  return segments.length ? segments : [{ text }];
}

/** Rendered resume lines lose leading bullets/whitespace, so rebase exact hits. */
export function highlightsForText(text: string, comparison: SkillComparison[]): HighlightRange[] {
  return nonOverlapping(comparison.flatMap(term => term.resumeHits.length
    ? findSkillHits(text, term).map(hit => ({ ...hit, kind: "shared" as const })) : []));
}
