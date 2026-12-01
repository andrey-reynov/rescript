import {test} from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {ProjectFiles,sourceReference,type ProjectData} from '../electron/project-files';
import {ProjectVersionImports} from '../electron/project-version-imports';
import {exportAgentPackage} from '../electron/agent-handoff-files';
import {getProjectVersions} from '../lib/project-versions';

const data=(name='Source'):ProjectData=>({id:randomUUID(),name,mediaKind:'video',duration:20,source:'base',transcriptLanguage:'en',showDeleted:true,transcriptionComplete:true,words:[{id:1,text:'hello',start:1,end:2,speaker:0,deleted:false}],manualCuts:[],agentInstructions:{brief:'Shorten repetitions',scope:'whole',hints:[]}});
async function fixture(){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rescript-version-import-'));const mediaFile=path.join(dir,'source.mp4');await fs.writeFile(mediaFile,'shared source');const media=await sourceReference(mediaFile);const projects=new ProjectFiles(path.join(dir,'library.json'),path.join(dir,'projects'));const original=await projects.create(data(),media);const cache=path.join(dir,'exports');return {dir,projects,original,media,cache,imports:new ProjectVersionImports(projects,cache)};}

test('AI preview is read-only and import adds snapshot-derived version without overwriting newer edits',async()=>{
 const f=await fixture();try{
  await f.projects.createVersion(f.original.id,'Other edit');
  const exportDoc=await f.projects.read(f.original.id),file=path.join(f.dir,'result.rescript-ai');
  const bundle=await exportAgentPackage(exportDoc,f.cache,file);
  assert.equal(bundle.snapshot.versions,undefined);assert.equal(bundle.snapshot.version,1);
  assert.equal((bundle.snapshot.data.agentExportSource as {versionId:string}).versionId,exportDoc.activeVersionId);
  bundle.proposals=[{id:'cut',type:'mark',start:4,end:5,reason:'Repetition'}];await fs.writeFile(file,JSON.stringify(bundle));
  await f.projects.save(exportDoc.id,{...exportDoc.data,manualCuts:[{id:10,start:10,end:11}]},exportDoc.activeVersionId);
  const before=await fs.readFile(await f.projects.fileFor(exportDoc.id),'utf8');const preview=await f.imports.previewAI(file);
  assert.equal(await fs.readFile(await f.projects.fileFor(exportDoc.id),'utf8'),before);
  assert.equal(preview.compatibleProjects[0].id,exportDoc.id);
  const imported=await f.imports.commitAI(preview.token,{projectId:exportDoc.id});
  assert.equal(getProjectVersions(imported).length,3);assert.equal(imported.id,exportDoc.id);
  assert.deepEqual((await f.projects.read(exportDoc.id,exportDoc.activeVersionId)).data.manualCuts,[{id:10,start:10,end:11}]);
  assert.equal((imported.data.manualCuts as Array<{start:number}>)[0].start,4);
  assert.equal(getProjectVersions(imported).find(v=>v.id===imported.activeVersionId)!.origin!.versionId,exportDoc.activeVersionId);
  const repeated=await f.imports.previewAI(file);assert.equal(repeated.compatibleProjects.find(p=>p.id===exportDoc.id)!.duplicate,true);
  await assert.rejects(f.imports.commitAI(repeated.token,{projectId:exportDoc.id}),/already imported/);
  await f.imports.commitAI(repeated.token,{projectId:exportDoc.id,allowRepeat:true});
  assert.equal(getProjectVersions(await f.projects.read(exportDoc.id)).length,4);
 }finally{await fs.rm(f.dir,{recursive:true,force:true});}
});

test('multi-project preview checks source, retains donor bytes, and imports selected independent versions',async()=>{
 const f=await fixture();try{
  const donor1=await f.projects.create(data('Draft 1'),f.media),donor2=await f.projects.create(data('Draft 2'),f.media);
  const donor3=await f.projects.create(data('Other source'),{...f.media,fingerprint:'different'});
  const paths=await Promise.all([donor1,donor2,donor3].map(d=>f.projects.fileFor(d.id))),bytes=await Promise.all(paths.map(p=>fs.readFile(p,'utf8')));
  const preview=await f.imports.previewProjects(f.original.id,paths);assert.equal(preview.entries.length,3);assert.equal(preview.entries.filter(e=>e.compatible).length,2);
  await assert.rejects(f.imports.commitProjects(f.original.id,preview.token,preview.entries.map(e=>e.id)),/incompatible/);
  const result=await f.imports.commitProjects(f.original.id,preview.token,preview.entries.filter(e=>e.compatible).map(e=>e.id));
  assert.equal(getProjectVersions(result).length,3);assert.deepEqual(await Promise.all(paths.map(p=>fs.readFile(p,'utf8'))),bytes);
  await f.projects.save(result.id,{...result.data,words:[]},result.activeVersionId);assert.equal((await f.projects.read(donor2.id)).data.words.length,1);
 }finally{await fs.rm(f.dir,{recursive:true,force:true});}
});

test('AI new-project route remains independent and bad snapshots cannot reach commit',async()=>{
 const f=await fixture();try{
  const file=path.join(f.dir,'result.rescript-ai'),bundle=await exportAgentPackage(f.original,f.cache,file);
  const preview=await f.imports.previewAI(file),copy=await f.imports.commitAI(preview.token,{});assert.notEqual(copy.id,f.original.id);assert.equal(getProjectVersions(copy).length,1);
  bundle.snapshot.data.words=[];await fs.writeFile(file,JSON.stringify(bundle));await assert.rejects(f.imports.previewAI(file),/changed the project snapshot/);
 }finally{await fs.rm(f.dir,{recursive:true,force:true});}
});
