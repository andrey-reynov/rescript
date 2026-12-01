import {test} from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {ProjectFiles,sourceReference} from '../electron/project-files';
import {TranscriptionJobs} from '../electron/transcription-jobs';

test('timeline checkpoints are isolated, cloned independently and saved with all versions',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'rescript-version-jobs-'));
  try{
    const media=path.join(root,'source.mp4');await fs.writeFile(media,'fixture');
    const projects=new ProjectFiles(path.join(root,'library.json'),path.join(root,'projects'));
    const id=randomUUID();const original=await projects.create({id,name:'Versions',mediaKind:'video',duration:65,source:'base',transcriptLanguage:'en',words:[],showDeleted:true},await sourceReference(media));
    const first=original.activeVersionId!;let jobs=new TranscriptionJobs(projects);
    let job=await jobs.start(id,'base','en',true,first);
    await jobs.beginAudio(id);await jobs.appendAudio(id,new Uint8Array(65*16000*4));
    job=await jobs.audioReady(id,{sampleCount:65*16000,bucketSize:16000,min:Array(65).fill(0),max:Array(65).fill(0)},first);
    const chunk=(await jobs.next(id,first))!;
    await jobs.checkpoint(id,job.key,chunk,[{id:0,text:'First',start:1,end:2,speaker:0,deleted:false}],first);
    await jobs.setStatus(id,'paused','Paused',first);
    const second=(await projects.createVersion(id,'Second')).activeVersionId!;
    assert.equal(await jobs.read(id,second),null,'A new version must not borrow the original manifest');
    await jobs.forkVersion(id,first,second);
    assert.deepEqual((await jobs.read(id,second))!.completed,[0]);
    assert.notEqual(await jobs.resultDirectory((await jobs.read(id,first))!),await jobs.resultDirectory((await jobs.read(id,second))!));
    await jobs.start(id,'base','en',true,second);
    const last=(await jobs.next(id,second))!;
    await jobs.checkpoint(id,job.key,last,[{id:0,text:'Second only',start:3,end:4,speaker:0,deleted:false}],second);
    assert.deepEqual((await jobs.read(id,first))!.completed,[0]);
    assert.deepEqual((await jobs.read(id,second))!.completed,[0,1]);
    assert.equal((await jobs.read(id,first))!.status,'paused');
    const audio=await jobs.audioFile(id);
    await projects.selectVersion(id,first);assert.equal(await jobs.audioFile(id),audio);
    jobs=new TranscriptionJobs(projects);assert.equal((await jobs.read(id,second))!.status,'complete');
    const copy=randomUUID();await projects.clone(id,copy,'Copy');await jobs.fork(id,copy);
    assert.deepEqual((await jobs.read(copy,first))!.completed,[0]);assert.deepEqual((await jobs.read(copy,second))!.completed,[0,1]);
    const third=(await projects.createVersion(id,'Prepared only')).activeVersionId!;
    const restarted=await jobs.transcribeAll(id,'base','en',third);
    assert.equal(restarted.status,'running','New version reuses prepared PCM without an old job manifest');
    assert.equal(restarted.sampleCount,65*16000);
    await projects.deleteVersion(id,third);
    await assert.rejects(jobs.checkpoint(id,restarted.key,chunk,[],third),/no longer exists/);
  }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('legacy processing state belongs only to the original version',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'rescript-legacy-job-'));
  try{
    const media=path.join(root,'source.mp4');await fs.writeFile(media,'fixture');
    const projects=new ProjectFiles(path.join(root,'library.json'),path.join(root,'projects'));
    const id=randomUUID(),source=await sourceReference(media),file=path.join(root,'legacy.rescript');
    await fs.writeFile(file,JSON.stringify({format:'rescript-project',version:1,id,createdAt:1,updatedAt:1,revision:1,media:source,data:{id,name:'Legacy',mediaKind:'video',duration:1,source:'base',transcriptLanguage:'en',words:[],showDeleted:true}}));
    await projects.register(file);
    await fs.writeFile(file+'.job.json',JSON.stringify({projectId:id,key:'legacy-key',model:'base',language:'en',transcribe:true,status:'paused',message:'Paused',completed:[0],total:1,sampleCount:16000,sourceFingerprint:source.fingerprint,updatedAt:1}));
    const jobs=new TranscriptionJobs(projects),legacy=await jobs.read(id);
    assert.equal(legacy!.versionId,'original');assert.equal(legacy!.legacyResults,true);
    const clone=await projects.createVersion(id,'New');assert.equal(await jobs.read(id,clone.activeVersionId!),null);
    assert.equal((await jobs.read(id,'original'))!.key,'legacy-key');
    await jobs.setStatus(id,'paused','Still paused','original');
    assert.equal((await new TranscriptionJobs(projects).read(id,'original'))!.versionId,'original');
  }finally{await fs.rm(root,{recursive:true,force:true});}
});
