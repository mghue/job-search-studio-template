import { skillGroups, type CareerEntry } from "./career";
export { skillGroups } from "./career";

export type SkillGroup = typeof skillGroups[number];

export function careerSkillGroup(entry: CareerEntry): SkillGroup {
  if (entry.skillGroup) return entry.skillGroup;
  const title = entry.title.toLowerCase();
  if (/certification|credential|avixa|audinate|certified|technical training/.test(title)) return "Certifications and training";
  if (/security|root.cause|reliability|incident/.test(title)) return "Security and reliability";
  if (/network|dhcp|dns|netgear|vlan/.test(title)) return "AV networking";
  if (/collaboration|conferencing|logitech|appspace|signage/.test(title)) return "Conferencing and signage";
  if (/lighting|companion|stream.deck|qlab/.test(title)) return "Lighting and show control";
  if (/automix|echo cancellation|noise reduction|^eq$|acoustic|dsp/.test(title)) return "Audio and DSP";
  if (/automation|agentic|application|lua|javascript|python|software|raspberry|home.assistant/.test(title)) return "AI, automation and software";
  if (/design|drawing|diagram|cad|commission|infrastructure|documentation/.test(title)) return "AV design and commissioning";
  if (/video|production|streaming|^srt$|obs|panasonic|analog.way/.test(title)) return "Video, broadcast and streaming";
  if (/management|leadership|budget|people|stakeholder|customer|itsm|procurement/.test(title)) return "Leadership and operations";
  return "Other skills";
}

export function groupCareerSkills(entries: CareerEntry[]) {
  return skillGroups.map(group => ({ group, entries: entries.filter(entry => careerSkillGroup(entry) === group) })).filter(section => section.entries.length);
}
