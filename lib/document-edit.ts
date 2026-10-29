import { atsHeading } from "./ats";
export function summaryBlock(resume:string){
  const lines=resume.split("\n");
  const start=lines.findIndex(line=>atsHeading(line)==="Summary");
  if(start<0)return {start:-1,end:-1,text:""};
  let end=start+1;while(end<lines.length && !atsHeading(lines[end]))end++;
  return {start,end,text:lines.slice(start+1,end).join("\n").trim()};
}
export function replaceSummary(resume:string,summary:string){
  const text=summary.trim();
  if(!text || text.length>2000)throw new Error("Use a summary of 1–2,000 characters.");
  const lines=resume.split("\n"),block=summaryBlock(resume);
  if(block.start>=0)lines.splice(block.start,block.end-block.start,"Summary",text,"");
  else {const before=lines.findIndex(line=>atsHeading(line)==="Experience");if(before<0)throw new Error("Add an Experience heading in Edit resume before inserting a summary.");lines.splice(before,0,"Summary",text,"");}
  const result=lines.join("\n");if(result.length>20000)throw new Error("The resume exceeds its 20,000-character limit.");return result;
}
