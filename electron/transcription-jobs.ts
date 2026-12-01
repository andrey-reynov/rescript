import {activeTimelineVersionId, getProjectVersions} from '../lib/project-versions';
import {assertModelLanguage} from '../lib/models';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { beginPreparation, commitPreparation, readPreparation } from './audio-preparation';
import { atomicJson, ProjectFiles } from './project-files';
import { PreparedMediaCache } from './prepared-media-cache';
export interface JobWord { language?:string; id:number; text:string; start:number; end:number; speaker:number; deleted:boolean; }
type Word = JobWord;

export const JOB_CHUNK_SECONDS=60;
const RATE=16000;
const PAD_SECONDS=2;
export interface JobState {
  projectId:string;
  /** Stable owner; absent only in pre-version job manifests. */
  versionId?:string;
  legacyResults?:boolean;
  key:string;
  baseKey?:string;
  preferWasm?:boolean;
  replacementChunks?:number[];
  replacementRange?:{start:number;end:number};
  replacementImportId?:string|null;
  replacementScope?:'selection'|'all';
  model:string;
  language:string;
  transcribe:boolean;
  status:'preparing'|'running'|'paused'|'error'|'complete';
  message:string;
  completed:number[];
  total:number;
  sampleCount:number;
  sourceFingerprint:string;
  updatedAt:number;
}
export interface JobChunk { index:number; start:number; coreStart:number; coreEnd:number; audio:Float32Array; }
export interface StoredPeaks {bucketSize:number;sampleCount:number;min:number[];max:number[];}

/** Source time is authoritative. Overlap belongs to exactly one core interval. */
export function mapChunkWords(chunk:Pick<JobChunk,'index'|'start'|'coreStart'|'coreEnd'>,words:Word[]):Word[] {
  return words.filter(word=>Number.isFinite(word.start)&&Number.isFinite(word.end)&&word.end>=word.start)
    .map(word=>({...word,start:word.start+chunk.start,end:word.end+chunk.start}))
    .filter(word=>{const center=(word.start+word.end)/2;return center>=chunk.coreStart&&center<chunk.coreEnd;})
    .map((word,index)=>({...word,id:chunk.index*100000+index,start:Math.max(0,word.start),deleted:false}));
}

/** Replace only requested source-time batches; keep edits and IDs everywhere else. */
export function mergeChunkReplacement(existing:Word[],generated:Word[],chunks:number[]):Word[] {
  const selected=new Set(chunks);
  const inSelected=(word:Word)=>selected.has(Math.floor(((word.start+word.end)/2)/JOB_CHUNK_SECONDS));
  const kept=existing.filter(word=>!inSelected(word));
  let nextId=existing.reduce((max,word)=>Math.max(max,word.id),-1)+1;
  const replacement=generated.filter(inSelected).map(word=>({...word,id:nextId++}));
  return [...kept,...replacement].sort((a,b)=>a.start-b.start||a.id-b.id);
}

export class TranscriptionJobs {
  private tail:Promise<unknown>=Promise.resolve();
  private readonly prepared:PreparedMediaCache;
  constructor(readonly projects:ProjectFiles) {this.prepared=new PreparedMediaCache(projects);}
  private serial<T>(fn:()=>Promise<T>):Promise<T>{const p=this.tail.catch(()=>{}).then(fn);this.tail=p;return p;}
  private async owner(id:string,versionId?:string){return activeTimelineVersionId(await this.projects.read(id,versionId));}
  private async manifest(id:string,versionId:string){return `${await this.projects.fileFor(id)}.cache/versions/${encodeURIComponent(versionId)}/job.json`;}
  private async cache(id:string){return `${await this.projects.fileFor(id)}.cache`;}
  async read(id:string,versionId?:string):Promise<JobState|null>{
    const doc=await this.projects.read(id,versionId),owner=activeTimelineVersionId(doc);
    try{
      const job=JSON.parse(await fs.readFile(await this.manifest(id,owner),'utf8')) as JobState;
      if(job.projectId!==id||job.versionId!==owner)throw Error('Processing checkpoint owner mismatch.');
      return job;
    }catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
    // A legacy manifest belongs only to the original timeline, never a new clone.
    if(owner!=='original')return null;
    try{
      const job=JSON.parse(await fs.readFile(`${await this.projects.fileFor(id)}.job.json`,'utf8')) as JobState;
      if(job.versionId&&job.versionId!==owner)return null;
      return {...job,versionId:owner,legacyResults:true};
    }catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return null;throw error;}
  }
  private async write(job:JobState){
    const owner=await this.owner(job.projectId,job.versionId);
    job.versionId=owner;job.updatedAt=Date.now();await atomicJson(await this.manifest(job.projectId,owner),job);return job;
  }
  async resultDirectory(job:JobState){return job.legacyResults?path.join(await this.cache(job.projectId),'transcription',job.key):path.join(await this.cache(job.projectId),'versions',encodeURIComponent(job.versionId??await this.owner(job.projectId)),'transcription',job.key);}
  private async completed(job:JobState){
    const dir=await this.resultDirectory(job);await fs.mkdir(dir,{recursive:true});
    const result:number[]=[];
    for(const name of await fs.readdir(dir))if(/^\d+\.json$/.test(name)){
      try {const row=JSON.parse(await fs.readFile(path.join(dir,name),'utf8'));const index=Number(name.slice(0,-5));if(row.key===job.key&&Array.isArray(row.words)&&index>=0&&index<job.total)result.push(index);}catch{/* Retry a damaged chunk. */}
    }
    return result.sort((a,b)=>a-b);
  }
  start(id:string,model:string,language:string,transcribe:boolean,versionId?:string):Promise<JobState>{return this.serial(async()=>{
    if(transcribe)assertModelLanguage(model,language);
    const doc=await this.projects.read(id,versionId);versionId=activeTimelineVersionId(doc);await this.projects.mediaPath(id);
    const key=createHash('sha256').update(JSON.stringify({fingerprint:doc.media.fingerprint,model,language,task:"transcribe",version:2,chunk:JOB_CHUNK_SECONDS,transcribe})).digest('hex').slice(0,24);
    const old=await this.read(id,versionId);
    if(old?.replacementRange && old.model===model && old.language===language && old.sourceFingerprint===doc.media.fingerprint && transcribe && old.status!=='complete'){
      return this.write({...old,status:'running',message:'Resuming selected range'});
    }
    const job:JobState=old&&(old.baseKey??old.key)===key?{...old,status:'running',message:'Resuming completed checkpoints'}:{projectId:id,versionId,key,model,language,transcribe,status:'preparing',message:'Preparing audio',completed:[],total:0,sampleCount:0,sourceFingerprint:doc.media.fingerprint,updatedAt:Date.now()};
    try{
      const prepared=await this.prepared.resolve(id,true);
      if(!prepared)throw Error('Prepared media is missing');
      job.sampleCount=prepared.sampleCount;job.total=transcribe?Math.ceil(prepared.sampleCount/(RATE*JOB_CHUNK_SECONDS)):0;
      job.completed=await this.completed(job);job.status=job.completed.length===job.total?'complete':'running';job.message=job.status==='complete'?'Ready':'Transcribing in saved batches';
    }catch{job.status='preparing';job.sampleCount=0;job.message='Preparing audio';}
    return this.write(job);
  });}
  private async copyCheckpoints(job:JobState,destinationId:string,versionId:string):Promise<JobState>{
    if(job.status==='running'||job.status==='preparing')throw Error('Pause processing before copying its checkpoints.');
    const cloned:JobState={...job,projectId:destinationId,versionId,legacyResults:false};
    const sourceDirectory=await this.resultDirectory(job),destinationDirectory=await this.resultDirectory(cloned);
    await fs.mkdir(destinationDirectory,{recursive:true});
    for(const index of await this.completed(job))await fs.copyFile(path.join(sourceDirectory,index+'.json'),path.join(destinationDirectory,index+'.json'));
    cloned.completed=await this.completed(cloned);
    return this.write(cloned);
  }
  importVersionCheckpoints(id:string,versionId:string,snapshot:import('./version-job-import').ImportedVersionCheckpoints):Promise<JobState>{return this.serial(async()=>{
    const doc=await this.projects.read(id,versionId);
    if(doc.media.fingerprint!==snapshot.job.sourceFingerprint)throw Error('Imported checkpoints use different source media.');
    const job:JobState={...snapshot.job,projectId:id,versionId,legacyResults:false};
    const directory=await this.resultDirectory(job);await fs.mkdir(directory,{recursive:true});
    for(const chunk of snapshot.chunks)await atomicJson(path.join(directory,chunk.index+'.json'),{key:job.key,words:chunk.words});
    job.completed=await this.completed(job);return this.write(job);
  });}
  forkVersion(id:string,sourceVersionId:string,destinationVersionId:string):Promise<JobState|null>{return this.serial(async()=>{
    if(sourceVersionId===destinationVersionId)throw Error('Choose a different timeline version.');
    await this.projects.read(id,destinationVersionId);
    const job=await this.read(id,sourceVersionId);
    return job?this.copyCheckpoints(job,id,destinationVersionId):null;
  });}
  fork(sourceId:string,destinationId:string):Promise<JobState|null>{return this.serial(async()=>{
    if(sourceId===destinationId)throw Error('A project variant needs a distinct identity.');
    const source=await this.projects.read(sourceId),sourceVersions=getProjectVersions(source);
    const states=await Promise.all(sourceVersions.map(version=>this.read(sourceId,version.id)));
    if(states.some(job=>job?.status==='running'||job?.status==='preparing'))throw Error('Pause processing before copying its checkpoints.');
    const destination=await this.projects.read(destinationId),destinationVersions=getProjectVersions(destination);
    if(source.media.fingerprint!==destination.media.fingerprint)throw Error('Project sources do not match.');
    const sourceCache=await this.cache(sourceId),destinationCache=await this.cache(destinationId);
    await fs.mkdir(destinationCache,{recursive:true});
    for(const name of ['audio.f32','audio.json','waveform.json','audio.pending','audio-preparation.json']){
      try{await fs.copyFile(path.join(sourceCache,name),path.join(destinationCache,name));}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
    }
    let active:JobState|null=null;
    for(const job of states){
      if(!job)continue;
      const versionId=destinationVersions.some(version=>version.id===job.versionId)?job.versionId!:
        job.versionId===activeTimelineVersionId(source)?activeTimelineVersionId(destination):undefined;
      if(!versionId)continue;
      const cloned=await this.copyCheckpoints(job,destinationId,versionId);
      if(versionId===activeTimelineVersionId(destination))active=cloned;
    }
    return active;
  });}
  retryChunks(id:string,indices:number[],versionId?:string):Promise<JobState>{return this.serial(async()=>{
    const old=await this.read(id,versionId);if(!old||!old.transcribe||old.total===0)throw Error('No transcription batches are available.');
    if(old.status==='running'||old.status==='preparing')throw Error('Pause processing before selecting batches to retry.');
    if(!Array.isArray(indices)||!indices.length||indices.some(i=>!Number.isInteger(i)||i<0||i>=old.total))throw Error('Select valid transcription batches.');
    const selected=[...new Set(indices)].sort((a,b)=>a-b);
    const key=randomUUID();
    const job:JobState={...old,key,legacyResults:false,baseKey:old.baseKey??old.key,status:'paused',message:'Selected batches are ready to transcribe',completed:[],replacementChunks:[...new Set([...(old.status==='complete'?[]:old.replacementChunks??[]),...selected])]};
    const oldDirectory=await this.resultDirectory(old),directory=await this.resultDirectory(job);
    await fs.mkdir(directory,{recursive:true});
    for(const index of await this.completed(old))if(!selected.includes(index)){
      const row=JSON.parse(await fs.readFile(path.join(oldDirectory,index+'.json'),'utf8'));
      await atomicJson(path.join(directory,index+'.json'),{...row,key});
      job.completed.push(index);
    }
    // Switching the manifest is the commit point. A crash while copying retains
    // the previous valid generation; committed source chunks are never deleted.
    return this.write(job);
  });}
  transcribeRange(id:string,start:number,end:number,model:string,language:string,scope:'selection'|'all'='selection',versionId?:string):Promise<JobState>{return this.serial(async()=>{
    assertModelLanguage(model,language);
    const doc=await this.projects.read(id,versionId);versionId=activeTimelineVersionId(doc);
    let old=await this.read(id,versionId);
    if(!old){const prepared=await this.prepared.resolve(id,true);if(prepared)old={projectId:id,versionId,key:randomUUID(),model,language,transcribe:false,status:'complete',message:'Ready',completed:[],total:0,sampleCount:prepared.sampleCount,sourceFingerprint:doc.media.fingerprint,updatedAt:Date.now()};}
    if(!old || old.status==='preparing'||old.status==='running')throw Error('Wait for audio preparation or pause processing first.');
    if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>old.sampleCount/RATE)throw Error('Select a valid source range.');
    if(old.sourceFingerprint!==doc.media.fingerprint)throw Error('Source media changed. Prepare audio again.');
    return this.write({...old,key:randomUUID(),legacyResults:false,baseKey:undefined,model,language,transcribe:true,preferWasm:undefined,
      replacementChunks:undefined,replacementScope:scope,replacementImportId:doc.data.transcriptImportId??null,replacementRange:{start,end},completed:[],total:Math.ceil((end-start)/JOB_CHUNK_SECONDS),status:'running',message:'Transcribing selected range'});
  });}
  async transcribeAll(id:string,model:string,language:string,versionId?:string):Promise<JobState>{
    versionId=await this.owner(id,versionId);
    const previous=await this.read(id,versionId),prepared=await this.prepared.resolve(id,true);
    const sampleCount=previous?.sampleCount??prepared?.sampleCount;
    if(!sampleCount)throw Error('Prepare source audio before retranscribing.');
    return this.transcribeRange(id,0,sampleCount/RATE,model,language,'all',versionId);
  }
  async alignmentAudio(id:string,start:number,end:number,versionId?:string):Promise<{audio:Float32Array;start:number;fingerprint:string}>{
    if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end-start>60)throw Error('Select an alignment batch of at most 60 seconds.');
    const doc=await this.projects.read(id,versionId),prepared=await this.prepared.resolve(id);
    if(!prepared)throw Error('Prepare source audio before alignment.');
    const info={fingerprint:doc.media.fingerprint,sampleCount:prepared.sampleCount};
    const file=await this.audioFile(id),stat=await fs.stat(file);
    if(info.fingerprint!==doc.media.fingerprint||!Number.isSafeInteger(info.sampleCount)||stat.size!==info.sampleCount*4||end>info.sampleCount/RATE)throw Error('Prepare source audio before alignment.');
    const from=Math.floor(start*RATE),to=Math.ceil(end*RATE),buffer=Buffer.alloc((to-from)*4),handle=await fs.open(file,'r');
    try{const {bytesRead}=await handle.read(buffer,0,buffer.length,from*4);if(bytesRead!==buffer.length)throw Error('Prepared audio is incomplete.');}finally{await handle.close();}
    return {audio:new Float32Array(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength)),start:from/RATE,fingerprint:doc.media.fingerprint};
  }
  async audioFile(id:string){const prepared=await this.prepared.resolve(id);if(!prepared)throw Error('Prepared audio is unavailable. Reopen the project to prepare it again.');return path.join(prepared.directory,'audio.f32');}
  preparation(id:string,versionId?:string){return this.serial(async()=>{const doc=await this.projects.read(id,versionId);const state=await beginPreparation(await this.cache(id),doc.media.fingerprint,doc.data.duration);return {index:state.index,sampleCount:state.sampleCount,finished:state.finished};});}
  prepareChunk(id:string,index:number,bytes:Uint8Array,finished:boolean,versionId?:string){return this.serial(async()=>{const state=await commitPreparation(await this.cache(id),index,bytes,finished);const job=await this.read(id,versionId);if(job){job.sampleCount=state.sampleCount;await this.write(job);}return {index:state.index,sampleCount:state.sampleCount,finished:state.finished};});}
  completePreparedAudio(id:string,versionId?:string):Promise<JobState>{return this.serial(async()=>{const state=await readPreparation(await this.cache(id));if(!state.finished)throw Error('Audio preparation is incomplete');return this.finishAudio(id,state,versionId);});}
  beginAudio(id:string):Promise<void>{return this.serial(async()=>{
    const cache=await this.cache(id);await fs.mkdir(cache,{recursive:true});
    await fs.writeFile(path.join(cache,'audio.pending'),'');
  });}
  appendAudio(id:string,bytes:Uint8Array):Promise<void>{return this.serial(async()=>{
    if(bytes.byteLength>8*1024*1024)throw new Error('Audio input must be sent in bounded chunks.');
    await fs.appendFile(path.join(await this.cache(id),'audio.pending'),bytes);
  });}
  audioReady(id:string,peaks:StoredPeaks,versionId?:string):Promise<JobState>{return this.serial(()=>this.finishAudio(id,peaks,versionId));}
  private async finishAudio(id:string,peaks:StoredPeaks,versionId?:string):Promise<JobState>{
    const job=await this.read(id,versionId);if(!job)throw Error('Job missing');
    const cache=await this.cache(id);const temp=path.join(cache,'audio.pending');
    if((await fs.stat(temp)).size!==peaks.sampleCount*4)throw Error('Incomplete audio extraction');
    const handle=await fs.open(temp,'r+');try{await handle.sync();}finally{await handle.close();}
    await fs.rename(temp,path.join(cache,'audio.f32'));
    await atomicJson(path.join(cache,'waveform.json'),peaks);
    await atomicJson(path.join(cache,'audio.json'),{fingerprint:job.sourceFingerprint,sampleCount:peaks.sampleCount});
    job.sampleCount=peaks.sampleCount;job.total=job.transcribe?Math.ceil(peaks.sampleCount/(RATE*JOB_CHUNK_SECONDS)):0;
    job.completed=await this.completed(job);job.status=job.completed.length===job.total?'complete':'running';
    job.message=job.status==='complete'?'Ready':'Transcribing in saved batches';return this.write(job);
  }
  async waveform(id:string):Promise<StoredPeaks|null>{const prepared=await this.prepared.resolve(id);if(prepared)return prepared.peaks;try{return await readPreparation(await this.cache(id));}catch{return null;}}
  async next(id:string,versionId?:string):Promise<JobChunk|null>{
    const job=await this.read(id,versionId);if(!job||job.status!=='running')return null;
    const index=Array.from({length:job.total},(_,i)=>i).find(i=>!job.completed.includes(i));
    if(index===undefined)return null;
    const offset=job.replacementRange?.start??0;
    const coreStart=offset+index*JOB_CHUNK_SECONDS,coreEnd=Math.min(offset+(index+1)*JOB_CHUNK_SECONDS,job.replacementRange?.end??job.sampleCount/RATE);
    const from=Math.max(Math.round((job.replacementRange?.start??0)*RATE),Math.round((coreStart-PAD_SECONDS)*RATE));
    const to=Math.min(Math.round((job.replacementRange?.end??job.sampleCount/RATE)*RATE),Math.round((coreEnd+PAD_SECONDS)*RATE));
    const buffer=Buffer.alloc((to-from)*4);const handle=await fs.open(await this.audioFile(id),'r');
    try{const {bytesRead}=await handle.read(buffer,0,buffer.length,from*4);if(bytesRead!==buffer.length)throw Error('Audio cache is incomplete; retry preparation.');}finally{await handle.close();}
    return {index,start:from/RATE,coreStart,coreEnd,audio:new Float32Array(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength))};
  }
  checkpoint(id:string,key:string,chunk:Omit<JobChunk,'audio'>,words:Word[],versionId?:string):Promise<JobState>{return this.serial(async()=>{
    const job=await this.read(id,versionId);if(!job||job.key!==key)throw Error('Stale transcription result rejected.');
    if(chunk.index<0||chunk.index>=job.total)throw Error('Invalid chunk index');
    await atomicJson(path.join(await this.resultDirectory(job),`${chunk.index}.json`),{key,words:mapChunkWords(chunk,words)});
    job.completed=await this.completed(job);
    if(job.completed.length===job.total){job.status='complete';job.message='Transcription complete';}
    return this.write(job);
  });}
  preferCpu(id:string,versionId?:string):Promise<JobState>{return this.serial(async()=>{const job=await this.read(id,versionId);if(!job)throw Error('Job missing');job.preferWasm=true;job.message='GPU reset — continuing on CPU from saved batches';return this.write(job);});}
  setStatus(id:string,status:JobState['status'],message:string,versionId?:string):Promise<JobState>{return this.serial(async()=>{const job=await this.read(id,versionId);if(!job)throw Error('Job missing');job.status=status;job.message=message;return this.write(job);});}
  async words(id:string,versionId?:string):Promise<Word[]>{const job=await this.read(id,versionId);if(!job)return [];const dir=await this.resultDirectory(job);const words:Word[]=[];for(const index of await this.completed(job)){const row=JSON.parse(await fs.readFile(path.join(dir,`${index}.json`),'utf8'));words.push(...row.words);}return words;}
}

