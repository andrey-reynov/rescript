import {activeTimelineVersionId} from '../lib/project-versions';
import { BrowserWindow, ipcMain, powerSaveBlocker, type IpcMainInvokeEvent } from 'electron';
import { promises as fs } from 'node:fs';
import { ProjectFiles } from './project-files';
import { publishTranscriptionProgress } from './progressive-results';
import { TranscriptionJobs, type JobState, type JobChunk, type StoredPeaks } from './transcription-jobs';
import type { JobWord as Word } from './transcription-jobs';

/** A separate hidden renderer owns inference; the editor can close or crash independently. */
export function installJobService(projects:ProjectFiles,devUrl:string|null,preload:string,trusted:(event:IpcMainInvokeEvent)=>boolean,modelsChanging:()=>boolean=()=>false) {
  const jobs=new TranscriptionJobs(projects);
  let runner:BrowserWindow|null=null, activeId:string|null=null, activeVersionId:string|null=null, blocker:number|null=null;
  let starting=false;
  let monitor:ReturnType<typeof setInterval>|null=null,activeName='';
  let checkPending:Promise<void>|null=null;
  const progress=new Map<string,{message:string;value:number|null}>();
  const notify=(id:string)=>{for(const win of BrowserWindow.getAllWindows())if(win!==runner&&!win.webContents.isDestroyed())win.webContents.send('job:changed',id);};
  const release=()=>{if(blocker!==null&&powerSaveBlocker.isStarted(blocker))powerSaveBlocker.stop(blocker);blocker=null;};
  const closeRunner=()=>{const old=runner;runner=null;activeId=null;activeVersionId=null;activeName='';if(monitor){clearInterval(monitor);monitor=null;}if(old&&!old.isDestroyed())old.destroy();release();};
  // Release ownership first. Reporting an error must never keep a dead worker locked.
  const recordStatus=async(id:string,status:'paused'|'error',message:string,versionId?:string)=>{
    try{await fs.access(await projects.fileFor(id));if(activeId!==id)await jobs.setStatus(id,status,message,versionId);}
    catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')console.error('Could not save processing status',error);}
    finally{progress.delete(id);notify(id);}
  };
  const failRunner=async(id:string,owner:BrowserWindow,message:string)=>{
    if(runner!==owner)return;
    const versionId=activeVersionId??undefined;closeRunner();await recordStatus(id,'error',message,versionId);
  };
  const checkProject=():Promise<void>=>{
    if(checkPending)return checkPending;
    if(!runner||!activeId)return Promise.resolve();
    const owner=runner,id=activeId;
    checkPending=(async()=>{
      try{await fs.access(await projects.fileFor(id));}
      catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT'&&runner===owner){closeRunner();progress.delete(id);notify(id);}}
      finally{checkPending=null;}
    })();
    return checkPending;
  };
  const publish=async(id:string,versionId?:string)=>{
    const job=await jobs.read(id,versionId);if(!job?.transcribe||!job.completed.length)return;
    const generated=await jobs.words(id,job.versionId);
    await projects.update(id,data=>publishTranscriptionProgress(data,job,generated),job.versionId);
  };
  const finish=async(id:string,versionId?:string)=>{
    const owner=runner;
    const job=await jobs.read(id,versionId);if(!job||job.status!=='complete')return;
    await publish(id,job.versionId);
    if(job.transcribe)await projects.update(id,data=>data.source==='import'||data.transcriptionComplete?data:{...data,transcriptionComplete:true,transcriptionResultKey:job.key,transcriptionChunks:job.completed},job.versionId);
    notify(id);if(runner===owner&&activeId===id&&activeVersionId===job.versionId)closeRunner();
  };
  const launch=async(id:string,versionId?:string)=>{
    if(runner&&activeId===id&&activeVersionId===versionId)return;
    if(runner)throw new Error('Another project is processing. Pause it before starting this project.');
    const doc=await projects.read(id,versionId);activeName=doc.data.name;activeVersionId=activeTimelineVersionId(doc);activeId=id;blocker=powerSaveBlocker.start('prevent-app-suspension');
    const win=new BrowserWindow({show:false,width:400,height:300,webPreferences:{preload,contextIsolation:true,nodeIntegration:false,sandbox:false,backgroundThrottling:false}});
    runner=win;
    win.webContents.on('render-process-gone',(_event,details)=>{
      if(runner!==win)return;
      console.error('Background processing renderer exited',details);
      void failRunner(id,win,'The processing worker stopped. Completed batches are saved; resume to continue.');
    });
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    monitor=setInterval(()=>{void checkProject();},1000);monitor.unref();
    notify(id);
    try{await win.loadURL(`${devUrl??'app://localhost'}/processing/?project=${encodeURIComponent(id)}`);}
    catch(error){await failRunner(id,win,String(error));throw error;}
  };
  const ui=(channel:string,fn:(event:IpcMainInvokeEvent,...args:never[])=>unknown)=>ipcMain.handle(`job:${channel}`,(event,...args)=>{if(!trusted(event))throw Error('Untrusted job request');return fn(event,...args as never[]);});
  const worker=(channel:string,fn:(id:string,versionId:string,...args:never[])=>unknown)=>ipcMain.handle(`processing:${channel}`,(event,...args)=>{if(!runner||event.sender!==runner.webContents||!activeId||!activeVersionId)throw Error('Inactive processing worker');const id=activeId,versionId=activeVersionId,owner=runner;return Promise.resolve().then(()=>fn(id,versionId,...args as never[])).catch(async error=>{await failRunner(id,owner,String(error));throw error;});});
  ui('start',async(_event,id:string,model:string,language:string,transcribe:boolean,versionId?:string)=>{
    await checkProject();
    if(modelsChanging())throw Error('Wait for model relocation or deletion to finish.');
    if(starting)throw Error('A processing job is starting. Try again.');
    versionId=activeTimelineVersionId(await projects.read(id,versionId));
    if(runner){if(activeId===id&&activeVersionId===versionId)return jobs.read(id,versionId);throw Error('Another project or timeline version is processing. Pause it first.');}
    if(typeof model!=='string'||typeof language!=='string'||typeof transcribe!=='boolean')throw Error('Invalid job settings');
    starting=true;
    try{
      progress.delete(id);const job=await jobs.start(id,model,language,transcribe,versionId);
      if(job.status==='complete')await finish(id,job.versionId);else {await publish(id,job.versionId);await launch(id,job.versionId);}
      notify(id);return job;
    }finally{starting=false;}
  });
  ui('fork',async(_event,sourceId:string,destinationId:string)=>{
    await checkProject();
    if(modelsChanging())throw Error('Wait for model relocation or deletion to finish.');
    if(starting||activeId===sourceId||activeId===destinationId)throw Error('Pause processing before copying checkpoints.');
    starting=true;try{return await jobs.fork(sourceId,destinationId);}finally{starting=false;}
  });
  ui('retry-chunks',async(_event,id:string,indices:number[],versionId?:string)=>{
    await checkProject();
    if(modelsChanging())throw Error('Wait for model relocation or deletion to finish.');
    if(starting||runner)throw Error('Pause the active processing job before retrying selected batches.');
    starting=true;
    try{await jobs.retryChunks(id,indices,versionId);const previous=(await jobs.read(id,versionId))!;const job=await jobs.start(id,previous.model,previous.language,true,previous.versionId);await launch(id,job.versionId);notify(id);return job;}finally{starting=false;}
  });
  ui('transcribe-range',async(_event,id:string,start:number,end:number,model:string,language:string,versionId?:string)=>{
    await checkProject();
    if(modelsChanging())throw Error('Wait for model relocation or deletion to finish.');
    if(starting||runner)throw Error('Pause active processing before retranscribing a selection.');
    if(typeof model!=='string'||typeof language!=='string')throw Error('Invalid transcription settings.');
    starting=true;
    try{progress.delete(id);const job=await jobs.transcribeRange(id,start,end,model,language,'selection',versionId);await launch(id,job.versionId);notify(id);return job;}finally{starting=false;}
  });
  ui('transcribe-all',async(_event,id:string,model:string,language:string,versionId?:string)=>{
    await checkProject();
    if(modelsChanging())throw Error('Wait for model relocation or deletion to finish.');
    if(starting||runner)throw Error('Pause active processing before retranscribing.');
    if(typeof model!=='string'||typeof language!=='string')throw Error('Invalid transcription settings.');
    starting=true;
    try{progress.delete(id);const job=await jobs.transcribeAll(id,model,language,versionId);await launch(id,job.versionId);notify(id);return job;}finally{starting=false;}
  });
  ui('alignment-audio',async(_event,id:string,start:number,end:number,versionId?:string)=>{await checkProject();if(starting||runner)throw Error('Pause processing before aligning selected text.');return jobs.alignmentAudio(id,start,end,versionId);});
  ui('read',async(_event,id:string,versionId?:string)=>{const job=await jobs.read(id,versionId);return job?{...job,progress:activeId===id&&activeVersionId===job.versionId?progress.get(id):undefined}:null;});
  ui('active',async()=>{
    await checkProject();if(!runner||!activeId)return null;
    return {projectId:activeId,versionId:activeVersionId,name:activeName,progress:progress.get(activeId)??{message:'Preparing audio',value:null}};
  });
  ui('stop-active',async(_event,id:string)=>{
    // Ignore a stale button if another project has since started.
    if(activeId!==id)return;
    const versionId=activeVersionId??undefined;closeRunner();await recordStatus(id,'paused','Paused — completed batches are saved',versionId);
  });
  ui('pause',async(_event,id:string,versionId?:string)=>{versionId=activeTimelineVersionId(await projects.read(id,versionId));if(activeId===id&&activeVersionId===versionId)closeRunner();await recordStatus(id,'paused','Paused — completed batches are saved',versionId);return jobs.read(id,versionId);});
  ui('result',async(_event,id:string,versionId?:string)=>{versionId=activeTimelineVersionId(await projects.read(id,versionId));return {words:await jobs.words(id,versionId),waveform:await jobs.waveform(id),project:await projects.read(id,versionId)};});
  worker('take',async(id,versionId)=>({job:await jobs.read(id,versionId),project:await projects.read(id,versionId)}));
  worker('preparation',(id,versionId)=>jobs.preparation(id,versionId));
  worker('prepare-chunk',async(id,versionId,index:number,bytes:Uint8Array,finished:boolean)=>{const result=await jobs.prepareChunk(id,index,bytes,finished,versionId);notify(id);return result;});
  worker('complete-prepared-audio',async(id,versionId)=>{const job=await jobs.completePreparedAudio(id,versionId);if(job.status==='complete')await finish(id,job.versionId);else notify(id);return job;});
  worker('begin-audio',id=>jobs.beginAudio(id));
  worker('append-audio',(id,_versionId,bytes:Uint8Array)=>jobs.appendAudio(id,bytes));
  worker('audio-ready',async(id,versionId,peaks:StoredPeaks)=>{const job=await jobs.audioReady(id,peaks,versionId);if(job.status==='complete')await finish(id,job.versionId);else notify(id);return job;});
  worker('prefer-cpu',async(id,versionId)=>{const job=await jobs.preferCpu(id,versionId);progress.delete(id);notify(id);return job;});
  worker('next',(id,versionId)=>jobs.next(id,versionId));
  worker('checkpoint',async(id,versionId,key:string,chunk:Omit<JobChunk,'audio'>,words:Word[])=>{const job=await jobs.checkpoint(id,key,chunk,words,versionId);if(job.status==='complete')await finish(id,job.versionId);else {await publish(id,job.versionId);notify(id);}return job;});
  worker('progress',(id,_versionId,message:string,value:number|null)=>{progress.set(id,{message,value});notify(id);});
  worker('fail',async(id,_versionId,message:string)=>{const owner=runner;if(owner)await failRunner(id,owner,message);});
  return {jobs,stop:closeRunner,runner:()=>runner,active:()=>starting||!!runner};
}

