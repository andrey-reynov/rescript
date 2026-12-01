import {activeTimelineVersionId} from '../lib/project-versions';
import {app,BrowserWindow,dialog,ipcMain,powerSaveBlocker,shell,type IpcMainInvokeEvent} from 'electron';
import path from 'node:path';
import type {ProjectFiles} from './project-files';
import {VisualExportJob} from './agent-visual-jobs';
import type {VisualSettings} from '../lib/agent-visual';

export function installVisualExportService(projects:ProjectFiles,devUrl:string|null,preload:string,trusted:(event:IpcMainInvokeEvent)=>boolean){
  const root=path.join(app.getPath('userData'),'visual-exports'),cache=path.join(app.getPath('userData'),'agent-exports');
  const jobs=new Map<string,VisualExportJob>();let active:VisualExportJob|null=null,runner:BrowserWindow|null=null,blocker:number|null=null,starting=false;
  let checkpoint:Promise<unknown>=Promise.resolve();
  const notify=(id:string)=>{for(const win of BrowserWindow.getAllWindows())if(win!==runner)win.webContents.send('visual-export:changed',id);};
  const loading=new Map<string,Promise<VisualExportJob|null>>();
  const load=async(id:string,versionId?:string)=>{
    const doc=await projects.read(id,versionId),selected=activeTimelineVersionId(doc),key=id+':'+selected;
    if(jobs.has(key))return jobs.get(key)!;
    let pending=loading.get(key);
    if(!pending){pending=VisualExportJob.load(root,id,selected);loading.set(key,pending);}
    try{const loaded=await pending;
      // A fresh estimate may replace this job while its old receipts are loading.
      if(loaded&&!jobs.has(key))jobs.set(key,loaded);
      return jobs.get(key)??null;
    }finally{if(loading.get(key)===pending)loading.delete(key);}
  };
  const stop=()=>{const old=runner;runner=null;active=null;if(old&&!old.isDestroyed())old.destroy();if(blocker!==null&&powerSaveBlocker.isStarted(blocker))powerSaveBlocker.stop(blocker);blocker=null;};
  const launch=async(job:VisualExportJob)=>{
    const current=await projects.read(job.projectId);await projects.mediaPath(job.projectId);
    if(current.media.fingerprint!==job.source.fingerprint||current.media.size!==job.source.size)throw Error('Source media changed. Prepare a new export.');
    checkpoint=Promise.resolve();active=job;blocker=powerSaveBlocker.start('prevent-app-suspension');
    const win=new BrowserWindow({show:false,webPreferences:{preload,contextIsolation:true,nodeIntegration:false,sandbox:false,backgroundThrottling:false}});runner=win;
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    win.webContents.on('render-process-gone',()=>{if(runner!==win)return;stop();void checkpoint.catch(()=>{}).then(()=>job.pause('Frame preparation stopped. Resume to continue.')).then(()=>notify(job.projectId));});
    try{await win.loadURL((devUrl??'app://localhost')+'/agent-frames/');}catch(e){stop();await job.pause(String(e));throw e;}
    notify(job.projectId);
  };
  const ui=(name:string,fn:(event:IpcMainInvokeEvent,...args:any[])=>unknown)=>ipcMain.handle('visual-export:'+name,(event,...args)=>{if(!trusted(event))throw Error('Untrusted export request.');return fn(event,...args);});
  ui('read',async(_event,id:string,versionId?:string)=>(await load(id,versionId))?.status??null);
  ui('estimate',async(_event,id:string,settings:VisualSettings,versionId?:string)=>{
    if(starting||runner)throw Error('Pause the current frame export first.');starting=true;
    try{await projects.mediaPath(id);const job=await VisualExportJob.create(root,cache,await projects.read(id,versionId),settings);jobs.set(id+':'+job.timelineVersionId,job);try{await launch(job);}catch(e){await job.pause(String(e));notify(id);throw e;}return job.status;}finally{starting=false;}
  });
  ui('start',async(event,id:string,versionId?:string)=>{
    if(starting||runner)throw Error('Pause the current frame export first.');starting=true;
    try{const job=await load(id,versionId);if(!job)throw Error('Estimate this export first.');if(job.status.status==='complete')return job.status;
      let parent:string|undefined;
      if(job.status.estimate&&!job.status.output){const owner=BrowserWindow.fromWebContents(event.sender)!;const result=await dialog.showOpenDialog(owner,{title:'Choose agent export folder',properties:['openDirectory','createDirectory']});if(result.canceled)return null;parent=result.filePaths[0];}
      try{await job.begin(parent);await launch(job);}catch(e){await job.pause(String(e));notify(id);throw e;}return job.status;
    }finally{starting=false;}
  });
  ui('pause',async(_event,id:string,versionId?:string)=>{const job=await load(id,versionId);if(!job)return;if(active===job)stop();await checkpoint.catch(()=>{});await job.pause();notify(id);});
  ui('reveal',async(_event,id:string,versionId?:string)=>{const folder=(await load(id,versionId))?.status.output;if(folder){const error=await shell.openPath(folder);if(error)throw Error(error);}});
  const worker=(name:string,fn:(job:VisualExportJob,...args:any[])=>unknown)=>ipcMain.handle('visual-worker:'+name,(event,...args)=>{if(!active||!runner||event.sender!==runner.webContents)throw Error('Inactive frame worker.');return fn(active,...args);});
  worker('take',async job=>{await checkpoint;const task=await job.next();notify(job.projectId);if(!task)stop();return task;});
  worker('checkpoint',(job,id:string,jpeg:Uint8Array,width:number,height:number)=>{checkpoint=job.checkpoint(id,jpeg,width,height);return checkpoint.then(()=>notify(job.projectId));});
  worker('fail',async(job,message:string)=>{stop();await checkpoint.catch(()=>{});await job.pause(message);notify(job.projectId);});
  app.on('before-quit',()=>stop());
}
