import {promises as fs} from 'node:fs';
import path from 'node:path';
import type {ProjectDocument,ProjectFiles} from './project-files';
import {getProjectVersions} from '../lib/project-versions';
import {TranscriptionJobs,type JobState,type JobWord} from './transcription-jobs';

export interface ImportedVersionCheckpoints {job:JobState;chunks:Array<{index:number;words:JobWord[]}>}

export async function assertProjectProcessingPaused(projects:ProjectFiles,id:string):Promise<void>{
  const jobs=new TranscriptionJobs(projects),doc=await projects.read(id);
  for(const version of getProjectVersions(doc)){
    const job=await jobs.read(id,version.id);
    if(job?.status==='running'||job?.status==='preparing')throw Error('Pause processing before changing timeline versions.');
  }
}

/** Freeze donor checkpoints during preview, without registering or changing its project. */
export async function snapshotVersionCheckpoints(file:string,doc:ProjectDocument,versionId:string):Promise<ImportedVersionCheckpoints|null>{
  const data=getProjectVersions(doc).find(version=>version.id===versionId)!.data;
  if(data.transcriptionComplete!==false)return null;
  const cache=file+'.cache',versionFolder=path.join(cache,'versions',encodeURIComponent(versionId));
  let job:JobState;
  try{
    try{job=JSON.parse(await fs.readFile(path.join(versionFolder,'job.json'),'utf8'));}
    catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT'||versionId!=='original')throw error;job={...JSON.parse(await fs.readFile(file+'.job.json','utf8')),legacyResults:true};}
    if(job.projectId!==doc.id||(job.versionId&&job.versionId!==versionId)||job.sourceFingerprint!==doc.media.fingerprint||
      !/^[a-zA-Z0-9-]{1,100}$/.test(job.key)||!Array.isArray(job.completed)||!Number.isSafeInteger(job.total)||job.total<0||job.total>100000||
      typeof job.model!=='string'||typeof job.language!=='string'||typeof job.transcribe!=='boolean'||
      !Number.isSafeInteger(job.sampleCount)||job.sampleCount<0||!['paused','error','complete','running','preparing'].includes(job.status))throw Error('Invalid processing checkpoint.');
    if(job.status==='running'||job.status==='preparing')throw Error('Pause processing in the source project before importing this version.');
    const directory=job.legacyResults?path.join(cache,'transcription',job.key):path.join(versionFolder,'transcription',job.key);
    const chunks:ImportedVersionCheckpoints['chunks']=[];let totalBytes=0;
    for(const index of [...new Set(job.completed)]){
      if(!Number.isSafeInteger(index)||index<0||index>=job.total)throw Error('Invalid processing batch.');
      const chunkFile=path.join(directory,index+'.json'),size=(await fs.stat(chunkFile)).size;totalBytes+=size;if(size>16*1024*1024||totalBytes>128*1024*1024)throw Error('Processing batch exceeds the supported size.');
      const row=JSON.parse(await fs.readFile(chunkFile,'utf8'));
      if(row.key!==job.key||!Array.isArray(row.words)||row.words.some((w:JobWord)=>!Number.isSafeInteger(w.id)||typeof w.text!=='string'||!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<0||w.end<w.start||w.end>data.duration+2))throw Error('Invalid processing batch.');
      chunks.push({index,words:row.words});
    }
    return {job:{...job,versionId,status:job.status==='complete'?'complete':'paused',message:job.status==='complete'?'Ready':'Paused — completed batches are saved'},chunks};
  }catch(error){
    if(error instanceof Error&&error.message.startsWith('Pause processing'))throw error;
    throw Error('This unfinished version has missing or damaged checkpoints. Reopen and resume the source project before importing it.');
  }
}
