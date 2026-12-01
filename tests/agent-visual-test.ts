import {test} from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {DEFAULT_VISUAL_SETTINGS,planVisualExport,estimateSampleFrames,estimateVisualBytes,type VisualSource} from '../lib/agent-visual';
import {VisualExportJob} from '../electron/agent-visual-jobs';
import {importAgentPackage} from '../electron/agent-handoff-files';
import type {ProjectDocument} from '../electron/project-files';
const source=():VisualSource=>({duration:130,words:[],manualCuts:[{id:1,start:10,end:20},{id:2,start:90,end:100,agent:{proposalId:'a',reason:'',details:'',evidence:[],status:'rejected'}}],markers:[{id:'m',time:110,end:115,name:'',description:'',locked:true}],agentInstructions:{brief:'Make a draft',scope:'whole',hints:[{id:'keep',start:30,end:95,name:'Keep',comment:'',protected:true}]}});
test('frame coverage excludes active cuts and protections; sparse protected context has no edit permission',()=>{
 const plan=planVisualExport(source(),DEFAULT_VISUAL_SETTINGS);
 assert(!plan.frames.some(f=>f.time>=10&&f.time<20));
 assert(!plan.frames.some(f=>f.purpose==='detail'&&((f.time>=30&&f.time<95)||(f.time>=110&&f.time<115))));
 assert.deepEqual(plan.frames.filter(f=>f.purpose==='protected-overview').map(f=>f.time),[30,90,110]);
 assert(plan.frames.some(f=>f.time===98));assert(plan.frames.every(f=>f.time<130));
 const all=planVisualExport(source(),{...DEFAULT_VISUAL_SETTINGS,coverage:'whole'});
 assert.equal(all.frames.length,130);assert.equal(all.protected.length,2);assert.equal(all.frames[20].time,20);
});
test('sample selection covers actual exported span and estimates scale with selected JPEG bytes',()=>{
 const plan=planVisualExport(source(),DEFAULT_VISUAL_SETTINGS),samples=estimateSampleFrames(plan);
 assert.equal(samples.length,12);assert.equal(samples[0].time,plan.frames[0].time);assert.equal(samples.at(-1)!.time,129);
 const size=estimateVisualBytes(plan,samples.map(()=>100000));assert(size.low<size.expected&&size.expected<size.high);
 assert.equal(size.expected,plan.frames.length*100000+plan.sheets.length*300000);
 for(const interval of [1,2,5,10] as const){const spaced=planVisualExport({...source(),manualCuts:[],markers:[],agentInstructions:undefined},{...DEFAULT_VISUAL_SETTINGS,interval});assert(spaced.frames.every(f=>f.time%interval===0));}
 assert.throws(()=>planVisualExport(source(),{...DEFAULT_VISUAL_SETTINGS,interval:0 as 1}));
});
test('fully excluded video creates empty valid visual index without divide by zero',()=>{
 const plan=planVisualExport({duration:10,words:[],manualCuts:[{id:1,start:0,end:10}]},DEFAULT_VISUAL_SETTINGS);
 assert.equal(plan.frames.length,0);assert.deepEqual(estimateVisualBytes(plan,[]),{low:0,expected:0,high:0});
});
// Storage contract only; decoding/colour/time accuracy is covered in the Electron integration check.
const jpeg=Uint8Array.from([255,216,1,2,3,255,217]);
test('visual export checkpoints resume, repair corrupted frames, preserve agent response and import an independent draft',async()=>{
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'rescript-visual-'));
 try{
  const cache=path.join(temp,'trusted'),root=path.join(temp,'jobs'),id=randomUUID();
  const doc:ProjectDocument={format:'rescript-project',version:1,id,createdAt:1,updatedAt:1,revision:1,media:{path:'test.mp4',name:'test.mp4',size:1,modifiedAt:1,fingerprint:'fingerprint'},data:{id,name:'Test',mediaKind:'video',duration:24,source:'base',transcriptLanguage:'en',words:[],showDeleted:true,transcriptionComplete:true,agentInstructions:{brief:'Shorten',scope:'whole',hints:[{id:'p',start:20,end:22,name:'Keep',comment:'',protected:true}]}}};
  let job=await VisualExportJob.create(root,cache,doc,DEFAULT_VISUAL_SETTINGS);
  let task=await job.next();assert.equal(task!.kind,'frame');
  await assert.rejects(()=>job.checkpoint('bad',jpeg,1280,720),/Unexpected/);
  while(task){assert.equal(task.kind,'frame');if(task.kind==='frame')await job.checkpoint(task.frame.id,jpeg,1280,720);task=await job.next();}
  assert.equal(job.status.status,'ready');assert(job.status.estimate!.expected>0);
  await job.begin(temp);const output=job.status.output!;
  task=await job.next();assert(task);if(task.kind==='frame')await job.checkpoint(task.frame.id,jpeg,1280,720);
  const done=job.status.completed;await job.pause();
  job=(await VisualExportJob.load(root,id))!;assert.equal(job.status.completed,done);
  const projectPath=path.join(output,'project.rescript-ai'),bundle=JSON.parse(await fs.readFile(projectPath,'utf8'));
  bundle.responseNotes='Keep action';bundle.proposals=[{id:'cut',type:'mark',start:2,end:3,reason:'Repetition'}];await fs.writeFile(projectPath,JSON.stringify(bundle));
  await job.begin();while((task=await job.next()))await job.checkpoint(task.kind==='frame'?task.frame.id:task.sheet.id,jpeg,1280,720);
  assert.equal(job.status.status,'complete');
  const index=JSON.parse(await fs.readFile(path.join(output,'media-index.json'),'utf8'));assert(index.complete);assert(index.frames.every((f:{available:boolean})=>f.available));assert.equal(index.timebase,'original-source-seconds');
  assert.equal(JSON.parse(await fs.readFile(projectPath,'utf8')).responseNotes,'Keep action');
  const imported=await importAgentPackage(projectPath,cache);assert.notEqual(imported.id,id);assert.equal(imported.data.agentResponseNotes,'Keep action');
  bundle.proposals=[{id:'bad',type:'mark',start:20,end:21,reason:'Forbidden'}];await fs.writeFile(projectPath,JSON.stringify(bundle));await assert.rejects(()=>importAgentPackage(projectPath,cache),/protected/);
  await job.pause();await fs.writeFile(path.join(output,index.frames[2].file),'corrupt');await job.begin();
  while((task=await job.next()))await job.checkpoint(task.kind==='frame'?task.frame.id:task.sheet.id,jpeg,1280,720);
  assert.deepEqual(new Uint8Array(await fs.readFile(path.join(output,index.frames[2].file))),jpeg);
  await fs.writeFile(path.join(output,index.frames[1].file),'corrupt');job=(await VisualExportJob.load(root,id))!;assert.equal(job.status.status,'paused');assert.equal(job.status.completed,job.status.total-1);
  await job.begin();while((task=await job.next()))await job.checkpoint(task.kind==='frame'?task.frame.id:task.sheet.id,jpeg,1280,720);assert.equal(job.status.status,'complete');
 }finally{await fs.rm(temp,{recursive:true,force:true});}
});

test('eight-hour sampling plan remains source-timed and groups overview tiles without gaps in its index',()=>{
 const plan=planVisualExport({duration:28800,words:[]},DEFAULT_VISUAL_SETTINGS);
 assert.equal(plan.frames.length,28800);assert.equal(plan.sheets.length,240);
 assert.equal(plan.frames.at(-1)!.time,28799);
 const sampled=plan.sheets.flatMap(s=>s.frames);assert.equal(sampled.length,2880);assert.equal(new Set(sampled).size,2880);
 assert.equal(estimateSampleFrames(plan).length,12);
});

test('visual exports resume only their own timeline version and freeze selected edits',async()=>{
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'rescript-visual-versions-'));
 try{
  const cache=path.join(temp,'trusted'),root=path.join(temp,'jobs'),id=randomUUID();
  const data={id,name:'Versioned',mediaKind:'video' as const,duration:12,source:'base',transcriptLanguage:'en',words:[],showDeleted:true,transcriptionComplete:true,manualCuts:[{id:1,start:1,end:10}]};
  const versions=[{id:'one',name:'First',createdAt:1,updatedAt:1,revision:1,data:structuredClone(data)},{id:'two',name:'Second',createdAt:1,updatedAt:1,revision:1,data:{...structuredClone(data),manualCuts:[]}}];
  const doc:ProjectDocument={format:'rescript-project',version:2,id,createdAt:1,updatedAt:1,revision:1,media:{path:'test.mp4',name:'test.mp4',size:1,modifiedAt:1,fingerprint:'fingerprint'},data:versions[0].data,versions,activeVersionId:'one'};
  const first=await VisualExportJob.create(root,cache,doc,DEFAULT_VISUAL_SETTINGS);
  const firstCount=first.status.frameCount;
  let task;while((task=await first.next()))await first.checkpoint(task.kind==='frame'?task.frame.id:task.sheet.id,jpeg,1280,720);
  await first.begin(temp);
  const firstOutput=first.status.output!;
  const frozen=JSON.parse(await fs.readFile(path.join(firstOutput,'project.rescript-ai'),'utf8'));
  assert.equal(frozen.snapshot.data.agentExportSource.versionId,'one');
  doc.activeVersionId='two';doc.data=versions[1].data;
  assert.equal(await VisualExportJob.load(root,id,'two'),null,'Another version must not see the previous job');
  const second=await VisualExportJob.create(root,cache,doc,DEFAULT_VISUAL_SETTINGS);
  assert(second.status.frameCount>firstCount);
  assert.equal(first.status.frameCount,firstCount);
  assert.equal(first.timelineVersionId,'one');assert.equal(second.timelineVersionId,'two');
  const restoredFirst=await VisualExportJob.load(root,id,'one'),restoredSecond=await VisualExportJob.load(root,id,'two');
  assert.equal(restoredFirst?.status.output,firstOutput);assert.equal(restoredFirst?.status.versionId,'one');
  assert.equal(restoredSecond?.status.versionId,'two');assert.equal(restoredSecond?.status.output,undefined);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(firstOutput,'project.rescript-ai'),'utf8')).snapshot.data.manualCuts,[{id:1,start:1,end:10}]);
  await assert.rejects(VisualExportJob.load(root,id,'../../wrong'),/Invalid timeline version/);
 }finally{await fs.rm(temp,{recursive:true,force:true});}
});
