// Optional audit export includes tracked application code only, never untracked documents or deployment settings.
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync,lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
const files=execFileSync('git',['ls-files','--cached'],{encoding:'utf8'}).trim().split('\n').filter(p=>/^(app|components|lib|db|build)\/.+\.(tsx?|mts|mjs)$/.test(p) && p!=='lib/project-source.generated.ts' && !/(secret|credential|private|backup|export)/i.test(p));
const parts=[];let part=[],size=0;
for(const path of [...new Set(files)].sort()){
 // --cached also lists tracked files deleted in the working tree; skip them instead of crashing.
 if(!existsSync(path))continue;
 if(!lstatSync(path).isFile())throw new Error('Audit input must be a regular tracked file.');
 const text=readFileSync(path,'utf8');if(text.includes('\0'))continue;
 if(/sk-ant-[a-zA-Z0-9_-]{20,}|\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}|\bAKIA[0-9A-Z]{16}\b|-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(text))throw new Error('Credential detected in source. Export stopped.');
 const bytes=Buffer.byteLength(text);if(size+bytes>280000 && part.length){parts.push(part);part=[];size=0;}
 part.push({path,text,hash:createHash('sha256').update(text).digest('hex')});size+=bytes;
}
if(part.length)parts.push(part);
const hash=createHash('sha256').update(JSON.stringify(parts)).digest('hex');
writeFileSync('lib/project-source.generated.ts',`// Generated server-only audit input. Regenerate before packaging.\nexport const sourceHash=${JSON.stringify(hash)};\nexport const sourceParts=${JSON.stringify(parts)};\n`);
console.log(JSON.stringify({files:files.length,parts:parts.length,hash}));
