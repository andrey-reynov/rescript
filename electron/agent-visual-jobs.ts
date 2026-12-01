import {activeTimelineVersionId} from '../lib/project-versions';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {atomicJson,type ProjectDocument} from './project-files';
import {exportAgentPackage,type AgentPackage} from './agent-handoff-files';
import {planVisualExport,estimateSampleFrames,estimateVisualBytes,type VisualPlan,type VisualSettings,type VisualSource} from '../lib/agent-visual';
import type {VisualExportStatus,VisualTask} from '../types/agent-visual-api';

export const VISUAL_AGENT_GUIDE=`# ReScript editing package — visual context

This is a first-draft editing workflow, not a final automatic edit.
Read project.rescript-ai instructions, snapshot.data.agentInstructions, all snapshot.data.markers and decisionFeedback first, then readableTranscript.
Read media-index.json before opening images. If complete is false, preparation was interrupted: missing pictures are NOT evidence of empty or uneventful footage.
All times are ORIGINAL source seconds, never the shortened export timeline. The source video is not included.

## Work in stages
1. Understand the creator's goal, transcript, context regions, existing marks and hard protections.
2. Plan a draft structure. Region comments are approximate context: events may begin before or end after a comment's range. Consider overlapping comments together; do not automatically choose the shortest region. Strict authorized editing scope and protected ranges still apply.
3. Inspect overview contact sheets for important passages AND long transcript gaps. Lack of speech does not mean nothing interesting happens. Sheet tiles are labelled with source times; find detailed frames in media-index.json.
4. Inspect detailed images selectively when needed. Start roughly 20 seconds either side of an uncertain event and expand to minutes when necessary. Do not load every image at once.
5. Preserve uncertain action and report it for human review. Retain setup, action and outcome. One still per second cannot prove that a short event did not happen between frames. Images provide no sound-event evidence.
6. Add cuts with short reasons and evidence references (word IDs, actual frame filenames/times). Distinguish creator descriptions, transcript evidence and frames actually inspected. Never claim to have viewed images you did not open.

## Return
Edit ONLY proposals and responseNotes in project.rescript-ai. Keep the snapshot, IDs and hashes unchanged. Return that single file; unchanged images need not be returned.
Follow the package version: v1 supports cuts only; v2 and later additionally support caption corrections, phrase groups and review regions. Exact proposal examples are in project.rescript-ai instructions. Review never cuts media; corrections preserve word IDs/times and require exact before text. Sound recognition is not supplied.
Protected footage stays protected even when its images are exported. Sparse protected-region images provide context only. Existing active deletion marks must not be restored.
ReScript validates the returned file on the exporting computer. The creator can add the result as an independent timeline version in the matching project or create a separate project, review it, then finish in an NLE such as Resolve.
`;
interface Receipt {id:string;bytes:number;hash:string;width:number;height:number}
interface SavedJob {version:1;id:string;projectId:string;timelineVersionId?:string;plan:VisualPlan;bundle:AgentPackage;output?:string;estimate?:VisualExportStatus['estimate'];status:VisualExportStatus['status'];message:string}
const hash=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
const safeVersionId=(id:string)=>{if(!/^[a-zA-Z0-9-]{1,80}$/.test(id))throw Error('Invalid timeline version ID.');return id;};
const safeId=(id:string)=>{if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Invalid export project ID.');return id;};
async function atomicBytes(file:string,bytes:Uint8Array){
  await fs.mkdir(path.dirname(file),{recursive:true});const temp=file+'.'+randomUUID()+'.tmp';
  try{const handle=await fs.open(temp,'wx');try{await handle.writeFile(bytes);await handle.sync();}finally{await handle.close();}await fs.rename(temp,file);}finally{await fs.rm(temp,{force:true});}
}
/** Disk receipts are per asset: checkpoint cost stays constant on multi-hour videos. */
export class VisualExportJob {
  private receipts=new Map<string,Receipt>();
  private samples=new Map<string,Receipt>();
  private pending:VisualTask|null=null;
  private assets:Map<string,{id:string;file:string}>;
  private frames:Map<string,VisualPlan['frames'][number]>;
  private completedFrames=0;
  private frameCursor=0;
  private sheetCursor=0;
  private constructor(private root:string,private saved:SavedJob){
    this.assets=new Map([...saved.plan.frames,...saved.plan.sheets].map(item=>[item.id,item]));
    this.frames=new Map(saved.plan.frames.map(item=>[item.id,item]));
  }
  private get folder(){return path.join(this.root,this.saved.id);}
  get projectId(){return this.saved.projectId;}
  get timelineVersionId(){return this.saved.timelineVersionId??'original';}
  get source(){return this.saved.bundle.snapshot.media;}
  get status():VisualExportStatus {
    const estimating=!this.saved.estimate,sampleTotal=estimateSampleFrames(this.saved.plan).length;
    const total=estimating?sampleTotal:this.saved.plan.frames.length+this.saved.plan.sheets.length;
    const completed=estimating?this.samples.size:this.receipts.size;
    const phase=this.saved.status==='complete'?'complete':estimating?'samples':this.completedFrames<this.saved.plan.frames.length?'frames':'overviews';
    return {projectId:this.projectId,versionId:this.timelineVersionId,status:this.saved.status,phase,completed,total,progress:total?Math.min(1,completed/total):1,frameCount:this.saved.plan.frames.length,sheetCount:this.saved.plan.sheets.length,estimate:this.saved.estimate,output:this.saved.output,message:this.saved.message,settings:this.saved.plan.settings};
  }
  private async save(){await atomicJson(path.join(this.folder,'job.json'),this.saved);}
  static async create(root:string,cacheFolder:string,doc:ProjectDocument,settings:VisualSettings){
    if(doc.data.transcriptionComplete!==true)throw Error('Complete transcription before exporting to an agent.');
    if(doc.data.mediaKind!=='video')throw Error('Visual export requires a video. Use text-only export for audio.');
    const plan=planVisualExport(doc.data as VisualSource,settings),id=randomUUID(),folder=path.join(root,id);
    const bundle=await exportAgentPackage(doc,cacheFolder,path.join(folder,'project.rescript-ai'));
    const timelineVersionId=safeVersionId(activeTimelineVersionId(doc));
    const job=new VisualExportJob(root,{version:1,id,projectId:safeId(doc.id),timelineVersionId,plan,bundle,status:'estimating',message:''});
    await job.save();await atomicJson(path.join(root,doc.id+'-'+timelineVersionId+'.json'),{id});return job;
  }
  static async load(root:string,projectId:string,versionId='original'):Promise<VisualExportJob|null>{
    safeId(projectId);safeVersionId(versionId);
    let pointer:{id:string};
    try{pointer=JSON.parse(await fs.readFile(path.join(root,projectId+'-'+versionId+'.json'),'utf8'));}
    catch(e){
      if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;
      if(versionId!=='original')return null;
      // Older jobs belong only to the stable migrated original version.
      try{pointer=JSON.parse(await fs.readFile(path.join(root,projectId+'.json'),'utf8'));}
      catch(legacyError){if((legacyError as NodeJS.ErrnoException).code==='ENOENT')return null;throw legacyError;}
    }
    const saved:SavedJob=JSON.parse(await fs.readFile(path.join(root,safeId(pointer.id),'job.json'),'utf8'));
    if(saved.version!==1||saved.projectId!==projectId||(saved.timelineVersionId??'original')!==versionId)throw Error('Invalid saved visual export.');
    const job=new VisualExportJob(root,saved);
    if(['running','estimating'].includes(saved.status)){saved.status='paused';saved.message='Preparation interrupted. Resume to continue.';}
    // Verify bytes as well as presence; corrupted/incomplete assets are regenerated.
    for(const frame of estimateSampleFrames(saved.plan))await job.loadReceipt(frame.id,true);
    if(saved.output){for(const item of [...saved.plan.frames,...saved.plan.sheets])await job.loadReceipt(item.id,false);}
    if(saved.status==='complete'&&job.receipts.size!==saved.plan.frames.length+saved.plan.sheets.length){saved.status='paused';saved.message='Some images are missing or changed. Resume to repair.';}
    return job;
  }
  private assetFile(id:string,sample:boolean){
    if(sample)return path.join(this.folder,'samples',id+'.jpg');
    const item=this.assets.get(id);
    if(!item||!this.saved.output)throw Error('Unknown visual export asset.');return path.join(this.saved.output,item.file);
  }
  private receiptFile(id:string,sample:boolean){return path.join(this.folder,sample?'sample-receipts':'receipts',id+'.json');}
  private async loadReceipt(id:string,sample:boolean){
    try{const receipt:Receipt=JSON.parse(await fs.readFile(this.receiptFile(id,sample),'utf8'));const bytes=await fs.readFile(this.assetFile(id,sample));
      if(receipt.id===id&&receipt.bytes===bytes.length&&receipt.hash===hash(bytes)){if(!sample&&this.frames.has(id)&&!this.receipts.has(id))this.completedFrames++;(sample?this.samples:this.receipts).set(id,receipt);}
    }catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT'&&!(e instanceof SyntaxError))throw e;}
  }
  async begin(parent?:string){
    this.pending=null;this.frameCursor=0;this.sheetCursor=0;this.saved.message='';
    if(!this.saved.estimate){this.saved.status='estimating';await this.save();return;}
    if(!this.saved.output){
      if(!parent)throw Error('Choose an export folder.');
      const name=this.saved.bundle.snapshot.data.name.replace(/[^\p{L}\p{N}._ -]/gu,'_').slice(0,70)||'Project';
      let suffix=0;
      while(true){
        const output=path.join(parent,`${name}-agent-${this.saved.id.slice(0,8)}${suffix?'-'+suffix:''}`);
        try{await fs.mkdir(output);this.saved.output=output;break;}
        catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;suffix++;}
      }
      // Persist destination before initializing content; resume repairs incomplete setup.
      await this.save();
    }
    const output=this.saved.output;
    try{await fs.access(path.join(output,'project.rescript-ai'));}
    catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;await atomicJson(path.join(output,'project.rescript-ai'),this.saved.bundle);}
    try{await fs.access(path.join(output,'START_HERE.md'));}
    catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;await atomicBytes(path.join(output,'START_HERE.md'),Buffer.from(VISUAL_AGENT_GUIDE));}
    // Files may have changed since pause even without restarting the app.
    this.receipts.clear();this.completedFrames=0;
    for(const item of [...this.saved.plan.frames,...this.saved.plan.sheets])await this.loadReceipt(item.id,false);
    for(const frame of this.saved.plan.frames){const sample=this.samples.get(frame.id);if(sample&&!this.receipts.has(frame.id)){
      const bytes=await fs.readFile(this.assetFile(frame.id,true));await this.store(frame.id,bytes,sample.width,sample.height,false);
    }}
    this.saved.status='running';await this.writeIndex(false);await this.save();
  }
  async pause(message=''){this.pending=null;this.saved.status=message?'error':'paused';this.saved.message=message;await this.save();}
  async next():Promise<VisualTask|null>{
    if(this.pending)return this.pending;
    if(this.saved.status==='estimating'){
      const frame=estimateSampleFrames(this.saved.plan).find(f=>!this.samples.has(f.id));
      if(frame)return this.pending={kind:'frame',sample:true,frame,resolution:this.saved.plan.settings.resolution,sourceUrl:`app://localhost/__media/${this.projectId}`};
      this.saved.estimate=estimateVisualBytes(this.saved.plan,[...this.samples.values()].map(s=>s.bytes));
      const metadataBytes=Buffer.byteLength(JSON.stringify(this.saved.bundle))+Buffer.byteLength(VISUAL_AGENT_GUIDE)+this.saved.plan.frames.length*300+this.saved.plan.sheets.length*250;
      for(const key of ['low','expected','high'] as const)this.saved.estimate[key]+=metadataBytes;
      this.saved.status='ready';await this.save();return null;
    }
    if(this.saved.status!=='running')return null;
    while(this.frameCursor<this.saved.plan.frames.length&&this.receipts.has(this.saved.plan.frames[this.frameCursor].id))this.frameCursor++;
    const frame=this.saved.plan.frames[this.frameCursor];
    if(frame)return this.pending={kind:'frame',sample:false,frame,resolution:this.saved.plan.settings.resolution,sourceUrl:`app://localhost/__media/${this.projectId}`};
    while(this.sheetCursor<this.saved.plan.sheets.length&&this.receipts.has(this.saved.plan.sheets[this.sheetCursor].id))this.sheetCursor++;
    const sheet=this.saved.plan.sheets[this.sheetCursor];
    if(sheet){const frames=[];for(const id of sheet.frames){const f=this.frames.get(id)!;frames.push({time:f.time,purpose:f.purpose,jpeg:new Uint8Array(await fs.readFile(this.assetFile(id,false)))});}return this.pending={kind:'sheet',sheet,frames};}
    await this.writeIndex(true);this.saved.status='complete';await this.save();return null;
  }
  private async store(id:string,jpeg:Uint8Array,width:number,height:number,sample:boolean){
    const receipt={id,bytes:jpeg.length,hash:hash(jpeg),width,height};
    await atomicBytes(this.assetFile(id,sample),jpeg);await atomicJson(this.receiptFile(id,sample),receipt);{if(!sample&&this.frames.has(id)&&!this.receipts.has(id))this.completedFrames++;(sample?this.samples:this.receipts).set(id,receipt);}
  }
  async checkpoint(id:string,jpeg:Uint8Array,width:number,height:number){
    const task=this.pending,expected=task?.kind==='frame'?task.frame.id:task?.sheet.id;
    if(!task||expected!==id)throw Error('Unexpected image checkpoint.');
    if(!(jpeg instanceof Uint8Array)||jpeg.length<4||jpeg.length>64*1024*1024||jpeg[0]!==255||jpeg[1]!==216||jpeg.at(-2)!==255||jpeg.at(-1)!==217||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>16384||height>16384)throw Error('Invalid JPEG checkpoint.');
    await this.store(id,jpeg,width,height,task.kind==='frame'&&task.sample);this.pending=null;
  }
  private async writeIndex(complete:boolean){
    if(!this.saved.output)return;
    const plan=this.saved.plan;
    await atomicJson(path.join(this.saved.output,'media-index.json'),{format:'rescript-visual-context',version:1,complete,packageId:this.saved.bundle.packageId,timebase:'original-source-seconds',sourceName:this.source.name,sourceFingerprint:this.source.fingerprint,duration:plan.duration,settings:plan.settings,protected:plan.protected,omittedFromDetailedFrames:plan.omitted,frames:plan.frames.map(f=>({...f,...(this.receipts.get(f.id)??{}),available:this.receipts.has(f.id)})),overviews:plan.sheets.map(s=>({...s,available:this.receipts.has(s.id)}))});
  }
}
