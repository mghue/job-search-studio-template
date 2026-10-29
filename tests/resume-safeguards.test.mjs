import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";

const compile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const url=source=>"data:text/javascript;base64,"+Buffer.from(compile(source)).toString("base64");
const skills=url(readFileSync(new URL("../lib/skill-overlap.ts",import.meta.url),"utf8"));
const safeguards=url(readFileSync(new URL("../lib/resume-safeguards.ts",import.meta.url),"utf8").replace('"./skill-overlap"',JSON.stringify(skills)));
const {resumeLineChanges,resumeSafeguards,restoreResumeChange}=await import(safeguards);
const evidence=(body,status="User confirmed")=>({id:crypto.randomUUID(),title:"Evidence",category:"Skills",body,evidence:"Owner record",status,tags:[],sourceIds:[]});

test("line comparison isolates reviewable changes and safely restores one block",()=>{
 const before="Summary\nManaged 12 rooms\nTools: Dante\nEducation";
 const after="Summary\nManaged 24 rooms\nTools: Dante and Lua\nEducation";
 const changes=resumeLineChanges(before,after);
 assert.equal(changes.length,1);
 assert.equal(restoreResumeChange(after,changes[0]),before);
 assert.throws(()=>restoreResumeChange(`${after}\nNewer edit`,{...changes[0],afterStart:99}),/changed after this comparison/);
});

test("safeguards flag exact-value, unsupported-skill and seniority additions without scoring",()=>{
 const before="AV engineer supporting 12 rooms with Dante.";
 const after="Senior AV manager supporting 24 rooms with Dante and Lua.";
 const findings=resumeSafeguards(before,after,[evidence("Dante deployment")]);
 assert.deepEqual(new Set(findings.map(item=>item.kind)),new Set(["number","evidence","seniority"]));
 assert.match(findings.find(item=>item.kind==="evidence").detail,/Lua/);
 assert.match(findings.find(item=>item.kind==="number"&&item.title.startsWith("New"))?.detail || "",/24/);
 assert.match(findings.find(item=>item.kind==="number"&&item.title.startsWith("Existing"))?.detail || "",/12/);
});

test("confirmed evidence suppresses only the matching unsupported-term finding",()=>{
 const findings=resumeSafeguards("AV engineer","AV engineer using Lua and Q-SYS",[evidence("Built Lua controls")]);
 const unsupported=findings.find(item=>item.kind==="evidence");
 assert.ok(unsupported);
 assert.doesNotMatch(unsupported.detail,/Lua/);
 assert.match(unsupported.detail,/Q-SYS/);
});

test("ordinary staff and installation wording is not treated as a title change",()=>{
 const findings=resumeSafeguards("AV engineer","AV engineer who trained staff and handled lead installation work",[]);
 assert.equal(findings.some(item=>item.kind==="seniority"),false);
});
