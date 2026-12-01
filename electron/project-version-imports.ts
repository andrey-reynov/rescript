import {assertProjectProcessingPaused,snapshotVersionCheckpoints,type ImportedVersionCheckpoints} from './version-job-import';
import {TranscriptionJobs} from './transcription-jobs';
import {randomUUID} from 'node:crypto';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {validateProjectDocument,type ProjectDocument,type ProjectFiles} from './project-files';
import {validateAgentPackage,type ValidatedAgentImport} from './agent-handoff-files';
import {getProjectVersions} from '../lib/project-versions';
import {validateAgentProjectMetadata} from '../lib/agent-metadata';

export interface AgentImportPreview {token:string;name:string;sourceProjectId:string;packageId:string;compatibleProjects:Array<{id:string;name:string;duplicate:boolean}>;}
export interface ProjectVersionsPreview {token:string;entries:Array<{id:string;name:string;sourceProjectName:string;compatible:boolean;error?:string}>;}
export interface AgentImportOptions {projectId?:string;name?:string;allowRepeat?:boolean;}
const versionName=(name:string)=>name.trim().slice(0,120)||'Imported version';
const compatible=(a:ProjectDocument,b:ProjectDocument)=>a.media.fingerprint===b.media.fingerprint&&a.media.size===b.media.size&&a.data.mediaKind===b.data.mediaKind&&Math.abs(a.data.duration-b.data.duration)<0.001;
const duplicate=(doc:ProjectDocument,imported:ValidatedAgentImport)=>getProjectVersions(doc).some(v=>{
  const source=v.data.agentDraftSource as {packageId?:string;resultHash?:string}|undefined;
  return (v.origin?.packageId===imported.packageId&&v.origin.resultHash===imported.resultHash)||(source?.packageId===imported.packageId&&source.resultHash===imported.resultHash);
});
type Donor={file:string;checkpoints:ImportedVersionCheckpoints|null;id:string;name:string;doc:ProjectDocument;data:ProjectDocument['data'];versionId:string;revision:number};
/** Preview tokens retain validated bytes in the main process; the renderer never submits file paths or editorial data. */
export class ProjectVersionImports {
  private ai=new Map<string,ValidatedAgentImport>();
  private donors=new Map<string,{projectId:string;items:Donor[]}>();
  constructor(private projects:ProjectFiles,private handoffCache:string){}
  private remember<T>(map:Map<string,T>,value:T){while(map.size>=8)map.delete(map.keys().next().value!);const token=randomUUID();map.set(token,value);return token;}
  async previewAI(file:string):Promise<AgentImportPreview>{
    const imported=await validateAgentPackage(file,this.handoffCache),compatibleProjects:AgentImportPreview['compatibleProjects']=[];
    for(const row of await this.projects.list()){
      if(row.missing)continue;
      try{const doc=await this.projects.read(row.id);if(compatible(doc,imported.doc))compatibleProjects.push({id:row.id,name:row.name,duplicate:duplicate(doc,imported)});}catch{/* Unreadable unrelated projects are not candidates. */}
    }
    compatibleProjects.sort((a,b)=>Number(b.id===imported.sourceProjectId)-Number(a.id===imported.sourceProjectId));
    return {token:this.remember(this.ai,imported),name:imported.doc.data.name,sourceProjectId:imported.sourceProjectId,packageId:imported.packageId,compatibleProjects};
  }
  async commitAI(token:string,options:AgentImportOptions):Promise<ProjectDocument>{
    const imported=this.ai.get(token);if(!imported)throw Error('Import preview expired. Choose the file again.');
    let result:ProjectDocument;
    if(options.projectId){
      await assertProjectProcessingPaused(this.projects,options.projectId);
      const target=await this.projects.read(options.projectId);
      if(!compatible(target,imported.doc))throw Error('This project uses different source media or duration.');
      if(duplicate(target,imported)&&options.allowRepeat!==true)throw Error('This agent result is already imported. Confirm adding another version.');
      result=await this.projects.addVersions(target.id,[{name:options.name?.trim()||versionName(imported.doc.data.name),data:structuredClone(imported.doc.data),origin:{kind:'agent',projectId:imported.sourceProjectId,versionId:imported.sourceVersionId,revision:imported.sourceRevision,packageId:imported.packageId,resultHash:imported.resultHash}}],imported.doc.media,imported.doc.data.duration);
    }else{
      const data=structuredClone(imported.doc.data);data.id=randomUUID();if(options.name?.trim())data.name=options.name.trim();
      result=await this.projects.create(data,imported.doc.media);
    }
    this.ai.delete(token);return result;
  }
  async previewProjects(projectId:string,files:string[]):Promise<ProjectVersionsPreview>{
    const target=await this.projects.read(projectId),entries:ProjectVersionsPreview['entries']=[],items:Donor[]=[];
    for(const file of [...new Set(files)]){
      try{
        const stat=await fs.stat(file);if(stat.size>128*1024*1024)throw Error('Project exceeds 128 MB.');
        const doc=validateProjectDocument(JSON.parse(await fs.readFile(file,'utf8')));
        if(doc?.format!=='rescript-project'||![1,2].includes(doc.version)||!doc.media||typeof doc.media.path!=='string'||!doc.data||doc.id!==doc.data.id||!Array.isArray(doc.data.words)||!Number.isFinite(doc.data.duration))throw Error('Invalid project file.');
        doc.media.path=path.resolve(path.dirname(file),doc.media.path);
        if(doc.id===projectId)throw Error('This is the current project. Use Create version instead.');
        const versions=getProjectVersions(doc);
        for(const v of versions){
          validateAgentProjectMetadata(v.data);
          const id=randomUUID(),name=versionName(versions.length===1?doc.data.name:`${doc.data.name} — ${v.name}`),matches=compatible(target,doc);
          try{
            const checkpoints=matches?await snapshotVersionCheckpoints(file,doc,v.id):null;
            entries.push({id,name,sourceProjectName:doc.data.name,compatible:matches,...(!matches?{error:'Different source media or duration.'}:{})});
            if(matches)items.push({file,checkpoints,id,name,doc,data:structuredClone(v.data),versionId:v.id,revision:v.revision});
          }catch(error){entries.push({id,name,sourceProjectName:doc.data.name,compatible:false,error:error instanceof Error?error.message:'Cannot read processing checkpoints.'});}
        }
      }catch(error){entries.push({id:randomUUID(),name:path.basename(file),sourceProjectName:path.basename(file),compatible:false,error:error instanceof Error?error.message:'Cannot read project.'});}
    }
    return {token:this.remember(this.donors,{projectId,items}),entries};
  }
  async commitProjects(projectId:string,token:string,entryIds:string[]):Promise<ProjectDocument>{
    const preview=this.donors.get(token);if(!preview||preview.projectId!==projectId)throw Error('Import preview expired. Choose the files again.');
    if(!Array.isArray(entryIds)||entryIds.length===0||new Set(entryIds).size!==entryIds.length)throw Error('Select at least one valid version.');
    const items=entryIds.map(id=>{const item=preview.items.find(row=>row.id===id);if(!item)throw Error('Invalid or incompatible project version.');return item;});
    await assertProjectProcessingPaused(this.projects,projectId);
    const target=await this.projects.read(projectId);if(items.some(item=>!compatible(target,item.doc)))throw Error('The target source changed. Preview the import again.');
    const result=await this.projects.addVersions(projectId,items.map(item=>({name:item.name,data:structuredClone(item.data),origin:{kind:'project' as const,projectId:item.doc.id,versionId:item.versionId,revision:item.revision}})),items[0].doc.media,items[0].doc.data.duration);
    const oldIds=new Set(getProjectVersions(target).map(version=>version.id));
    const added=getProjectVersions(result).filter(version=>!oldIds.has(version.id));
    try{
      const jobs=new TranscriptionJobs(this.projects);
      for(let index=0;index<items.length;index++)if(items[index].checkpoints)await jobs.importVersionCheckpoints(projectId,added[index].id,items[index].checkpoints!);
    }catch(error){
      await this.projects.selectVersion(projectId,target.activeVersionId??'original');
      for(const version of added)await this.projects.deleteVersion(projectId,version.id);
      throw error;
    }
    this.donors.delete(token);return result;
  }
}
