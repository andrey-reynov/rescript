import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {ProjectFiles,sourceReference} from '../electron/project-files';
import {exportAgentPackage,importAgentPackage} from '../electron/agent-handoff-files';
import type {Word} from '../lib/types';
import {TranscriptionJobs} from '../electron/transcription-jobs';

async function main(){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'rescript-shared-cache-'));
  try{
    const source=path.join(root,'source.mp4');await fs.writeFile(source,'source identity');
    const projects=new ProjectFiles(path.join(root,'library.json'),path.join(root,'projects'));
    const media=await sourceReference(source),id=randomUUID();
    const data={agentInstructions:{brief:'Correct the captions',scope:'whole' as const,hints:[]},id,name:'Original',mediaKind:'video' as const,duration:2,source:'import' as const,transcriptLanguage:'en' as const,transcriptionComplete:true,words:[{id:1,text:'Original',start:0,end:1,speaker:0,deleted:false}],showDeleted:true};
    await projects.create(data,media);
    let jobs=new TranscriptionJobs(projects);
    await jobs.start(id,'base','en',false);await jobs.beginAudio(id);
    await jobs.appendAudio(id,new Uint8Array(2*16000*4));
    await jobs.audioReady(id,{sampleCount:32000,bucketSize:16000,min:[0,0],max:[0,0]});
    const original=await projects.read(id),originalBytes=await fs.readFile(await projects.fileFor(id));
    const draftId=randomUUID();await projects.create({...data,id:draftId,name:'Draft',manualCuts:[{id:1,start:1,end:2}]},media);
    let result=await jobs.start(draftId,'base','en',false);
    assert.equal(result.status,'complete');assert.equal(result.transcribe,false);
    assert.equal(await jobs.audioFile(draftId),await jobs.audioFile(id),'Draft should read the validated donor PCM without copying');
    assert.equal((await jobs.waveform(draftId))?.sampleCount,32000);
    await assert.rejects(fs.access(`${await projects.fileFor(draftId)}.cache/audio.f32`));
    assert.deepEqual(await fs.readFile(await projects.fileFor(id)),originalBytes,'Opening draft must not edit original');
    const packageFile=path.join(root,'reply.rescript-ai'),handoff=path.join(root,'handoff');
    const bundle=await exportAgentPackage(original,handoff,packageFile);
    bundle.proposals=[{id:'caption',type:'correct',changes:[{wordId:1,before:'Original',after:'Corrected'}],reason:'Correct recognition'},{id:'review',type:'review',start:1,end:2,reason:'Check the footage'}];
    await fs.writeFile(packageFile,JSON.stringify(bundle));
    const returned=await importAgentPackage(packageFile,handoff);
    const imported=await projects.create(returned.data,returned.media);
    const importedJob=await jobs.start(imported.id,'base','en',false);
    assert.equal(importedJob.status,'complete','Actual v2 AI import should reuse prepared media');
    assert.equal(((await projects.read(imported.id)).data.words[0] as Word).text,'Corrected');
    assert.equal(await jobs.audioFile(imported.id),await jobs.audioFile(id));
    assert.equal(((await projects.read(id)).data.words[0] as Word).text,'Original');
    jobs=new TranscriptionJobs(projects);result=await jobs.start(draftId,'base','en',false);
    assert.equal(result.status,'complete','Read-only reference survives process restart');
    const aligned=await jobs.alignmentAudio(draftId,0,1);assert.equal(aligned.audio.length,16000);
    const donor=path.dirname(await jobs.audioFile(id));
    await fs.writeFile(path.join(donor,'waveform.json'),'broken');
    result=await jobs.start(draftId,'base','en',false);assert.equal(result.status,'preparing','Invalid waveform must not appear complete');
    await fs.writeFile(path.join(donor,'waveform.json'),JSON.stringify({sampleCount:32000,bucketSize:16000,min:[0,0],max:[0,0]}));
    await fs.truncate(path.join(donor,'audio.f32'),4);
    result=await jobs.start(draftId,'base','en',false);assert.equal(result.status,'preparing','Truncated PCM must not be reused');
    assert.equal((await projects.read(id)).revision,original.revision);
    await fs.writeFile(source,'different length media');
    await assert.rejects(jobs.start(draftId,'base','en',false),/Source media/);
    console.log('PREPARED MEDIA REUSE PASSED: independent draft, no PCM copy, restart, alignment, corrupt caches, changed source');
  }finally{
    if(!path.resolve(root).startsWith(path.resolve(os.tmpdir())+path.sep)||!path.basename(root).startsWith('rescript-shared-cache-'))throw Error('Unsafe test cleanup');
    await fs.rm(root,{recursive:true,force:true});
  }
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
