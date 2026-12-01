import {promises as fs} from 'node:fs';
import path from 'node:path';
import {atomicJson, type ProjectFiles} from './project-files';
import type {StoredPeaks} from './transcription-jobs';

interface PreparedMedia {directory:string;sampleCount:number;peaks:StoredPeaks;}
/** Local read-only references share preparation, never editorial state or job checkpoints. */
export class PreparedMediaCache {
  constructor(private readonly projects:ProjectFiles) {}
  private async directory(id:string){return `${await this.projects.fileFor(id)}.cache`;}
  private async validated(id:string,fingerprint:string):Promise<PreparedMedia|null>{
    try{
      const directory=await this.directory(id);
      const info=JSON.parse(await fs.readFile(path.join(directory,'audio.json'),'utf8'));
      if(info.fingerprint!==fingerprint||!Number.isSafeInteger(info.sampleCount)||info.sampleCount<0)return null;
      if((await fs.stat(path.join(directory,'audio.f32'))).size!==info.sampleCount*4)return null;
      const peaks=JSON.parse(await fs.readFile(path.join(directory,'waveform.json'),'utf8')) as StoredPeaks;
      if(peaks.sampleCount!==info.sampleCount||!Number.isSafeInteger(peaks.bucketSize)||peaks.bucketSize<1||!Array.isArray(peaks.min)||!Array.isArray(peaks.max)||peaks.min.length!==peaks.max.length||peaks.min.length!==Math.ceil(peaks.sampleCount/peaks.bucketSize))return null;
      if(peaks.min.some((n,i)=>!Number.isFinite(n)||n < -128||n>127||!Number.isFinite(peaks.max[i])||peaks.max[i]<n||peaks.max[i]>127))return null;
      return {directory,sampleCount:info.sampleCount,peaks};
    }catch{return null;}
  }
  async resolve(id:string,discover=false):Promise<PreparedMedia|null>{
    const doc=await this.projects.read(id),fingerprint=doc.media.fingerprint;
    const local=await this.validated(id,fingerprint);if(local)return local;
    const reference=path.join(await this.directory(id),'prepared-source.json');
    try{
      const saved=JSON.parse(await fs.readFile(reference,'utf8'));
      // References are local project IDs, never paths supplied by an AI package.
      if(saved.fingerprint===fingerprint&&typeof saved.projectId==='string'&&saved.projectId!==id){
        const source=await this.projects.read(saved.projectId);
        if(source.media.fingerprint===fingerprint){const ready=await this.validated(saved.projectId,fingerprint);if(ready)return ready;}
      }
    }catch{/* A removed donor simply requires another compatible cache or preparation. */}
    if(!discover)return null;
    for(const row of await this.projects.list()){
      if(row.id===id||row.missing)continue;
      try{
        const source=await this.projects.read(row.id);
        if(source.media.fingerprint!==fingerprint)continue;
        const ready=await this.validated(row.id,fingerprint);if(!ready)continue;
        await fs.mkdir(path.dirname(reference),{recursive:true});
        await atomicJson(reference,{projectId:row.id,fingerprint});
        return ready;
      }catch{/* Ignore unrelated missing or damaged projects. */}
    }
    return null;
  }
}
