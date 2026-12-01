import type { ProjectDocument } from '../electron/project-files';
import type { JobState, JobChunk, StoredPeaks } from '../electron/transcription-jobs';
import type { Word } from '../lib/types';
export interface ActiveProcessingJob {projectId:string;versionId?:string;name:string;progress:{message:string;value:number|null}}
export interface DesktopJobs {
  active():Promise<ActiveProcessingJob|null>;
  stopActive(id:string):Promise<void>;
  alignmentAudio(id:string,start:number,end:number,versionId?:string):Promise<{audio:Float32Array;start:number;fingerprint:string}>;
  start(id:string,model:string,language:string,transcribe:boolean,versionId?:string):Promise<JobState>;
  read(id:string,versionId?:string):Promise<(JobState&{progress?:{message:string;value:number|null}})|null>;
  pause(id:string,versionId?:string):Promise<JobState|null>;
  transcribeAll(id:string,model:string,language:string,versionId?:string):Promise<JobState>;
  transcribeRange(id:string,start:number,end:number,model:string,language:string,versionId?:string):Promise<JobState>;
  retryChunks(id:string,indices:number[],versionId?:string):Promise<JobState>;
  fork(sourceId:string,destinationId:string):Promise<JobState|null>;
  result(id:string,versionId?:string):Promise<{words:Word[];waveform:StoredPeaks|null;project:ProjectDocument}>;
  onChanged(callback:(id:string)=>void):()=>void;
}
export interface ProcessingBridge {
  take():Promise<{job:JobState;project:ProjectDocument}>;
  preparation():Promise<{index:number;sampleCount:number;finished:boolean}>;
  prepareChunk(index:number,bytes:Uint8Array,finished:boolean):Promise<{index:number;sampleCount:number;finished:boolean}>;
  completePreparedAudio():Promise<JobState>;
  beginAudio():Promise<void>;
  appendAudio(bytes:Uint8Array):Promise<void>;
  audioReady(peaks:StoredPeaks):Promise<JobState>;
  preferCpu():Promise<JobState>;
  next():Promise<JobChunk|null>;
  checkpoint(key:string,chunk:Omit<JobChunk,'audio'>,words:Word[]):Promise<JobState>;
  progress(message:string,value:number|null):Promise<void>;
  fail(message:string):Promise<void>;
}
