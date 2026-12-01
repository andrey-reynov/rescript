import {assertProjectProcessingPaused} from './version-job-import';
import {TranscriptionJobs} from './transcription-jobs';
import {ProjectVersionImports,type AgentImportOptions} from './project-version-imports';
import {activeTimelineVersionId,getProjectVersions} from '../lib/project-versions';
import {exportAgentPackage,importAgentPackage} from "./agent-handoff-files";
import { desktopLiteral } from './locale';
import { app, dialog, ipcMain, shell, type BrowserWindow, type IpcMainInvokeEvent } from "electron";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { ProjectFiles, sourceReference, type ProjectData } from "./project-files";

export function installProjectIpc(getWindow: (event: IpcMainInvokeEvent) => BrowserWindow | null) {
  const projects = new ProjectFiles(path.join(app.getPath("userData"),"project-library.json"), path.join(app.getPath("documents"),"Rescript Projects"));
  const handle = (name: string, fn: (event: IpcMainInvokeEvent, ...args: never[]) => unknown) => {
    ipcMain.handle(`project:${name}`, (event,...args) => {
      if (!getWindow(event)) throw new Error("Untrusted project request.");
      return fn(event,...args as never[]);
    });
  };
  const data = (input: ProjectData) => {
    if (!input || typeof input.id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(input.id) || typeof input.name !== 'string' || !input.name.trim() || !Array.isArray(input.words) || !['video','audio'].includes(input.mediaKind) || !Number.isFinite(input.duration)) throw new Error('Invalid project data.');
    return input;
  };
  const handoffCache=path.join(app.getPath("userData"),"agent-exports");
  const imports=new ProjectVersionImports(projects,handoffCache);
  handle('versions-list',async (_event,id:string)=>{const doc=await projects.read(id);return {activeVersionId:activeTimelineVersionId(doc),versions:getProjectVersions(doc).map(({data,...meta})=>{void data;return meta;})};});
  handle('versions-create',async(_event,id:string,name:string)=>{
    await assertProjectProcessingPaused(projects,id);
    const before=await projects.read(id),sourceVersionId=activeTimelineVersionId(before),jobs=new TranscriptionJobs(projects);
    const job=await jobs.read(id,sourceVersionId);
    if(job?.status==='running'||job?.status==='preparing')throw Error('Pause processing before creating a timeline version.');
    const created=await projects.createVersion(id,name),destinationVersionId=activeTimelineVersionId(created);
    try{await jobs.forkVersion(id,sourceVersionId,destinationVersionId);return created;}
    catch(error){
      await projects.selectVersion(id,sourceVersionId);
      await projects.deleteVersion(id,destinationVersionId);
      throw error;
    }
  });
  handle('versions-rename',(_event,id:string,versionId:string,name:string)=>projects.renameVersion(id,versionId,name));
  handle('versions-delete',async(_event,id:string,versionId:string)=>{await assertProjectProcessingPaused(projects,id);return projects.deleteVersion(id,versionId);});
  handle('versions-select',async(_event,id:string,versionId:string)=>{await assertProjectProcessingPaused(projects,id);return projects.selectVersion(id,versionId);});
  handle('preview-ai-import',async event=>{
    const result=await dialog.showOpenDialog(getWindow(event)!,{title:desktopLiteral('Import AI project…'),filters:[{name:'ReScript AI project',extensions:['rescript-ai']}],properties:['openFile']});
    return result.canceled?null:imports.previewAI(result.filePaths[0]);
  });
  handle('commit-ai-import',(_event,token:string,options:AgentImportOptions)=>imports.commitAI(token,options));
  handle('preview-project-versions',async(event,id:string)=>{
    const result=await dialog.showOpenDialog(getWindow(event)!,{title:'Add versions from projects',filters:[{name:'Rescript project',extensions:['rescript']}],properties:['openFile','multiSelections']});
    return result.canceled?null:imports.previewProjects(id,result.filePaths);
  });
  handle('commit-project-versions',(_event,id:string,token:string,entryIds:string[])=>imports.commitProjects(id,token,entryIds));
  handle('export-ai',async(event,id:string,versionId?:string)=>{
    const doc=await projects.read(id,versionId);
    if(doc.data.transcriptionComplete!==true)throw Error('Finish transcription before exporting to AI.');
    const result=await dialog.showSaveDialog(getWindow(event)!,{title:desktopLiteral('Export to AI…'),defaultPath:doc.data.name.replace(/[<>:"/\\|?*]/g,'_')+'.rescript-ai',filters:[{name:'ReScript AI project',extensions:['rescript-ai']}]});
    if(result.canceled||!result.filePath)return null;
    await exportAgentPackage(doc,handoffCache,result.filePath);return result.filePath;
  });
  handle('import-ai',async event=>{
    const result=await dialog.showOpenDialog(getWindow(event)!,{title:desktopLiteral('Import AI project…'),filters:[{name:'ReScript AI project',extensions:['rescript-ai']}],properties:['openFile']});
    if(result.canceled)return null;
    const doc=await importAgentPackage(result.filePaths[0],handoffCache);
    return (await projects.create(doc.data,doc.media)).id;
  });
  handle('folder',()=>projects.folder());
  handle('choose-folder',async event=>{
    const result=await dialog.showOpenDialog(getWindow(event)!,{title:desktopLiteral('Default project folder'),defaultPath:await projects.folder(),properties:['openDirectory','createDirectory']});
    if(result.canceled) return null;
    await projects.setFolder(result.filePaths[0]);
    return projects.folder();
  });
  handle('list',()=>projects.list());
  handle('create',async (_event,input:ProjectData,sourcePath:string)=>{
    if(!sourcePath) throw new Error('Choose the source file from disk to create a desktop project.');
    return projects.create(data(input),await sourceReference(sourcePath));
  });
  handle('migrate',async(event,input:ProjectData,expected:{name:string;size:number;fingerprint:string})=>{
    data(input);
    if(!expected||!Number.isFinite(expected.size)||typeof expected.fingerprint!=='string')throw Error('Missing source identity for migration.');
    const result=await dialog.showOpenDialog(getWindow(event)!,{title:desktopLiteral('Locate original media for browser project: ')+input.name,properties:['openFile']});
    if(result.canceled)return null;
    const source=await sourceReference(result.filePaths[0]);
    if(source.size!==expected.size||source.fingerprint!==expected.fingerprint)throw Error('This file does not match the media saved in the browser project. Select the original source.');
    return projects.create(data(input),source);
  });
  handle('save',(_event,id:string,input:ProjectData,versionId?:string)=>projects.save(id,data(input),versionId));
  handle('read',async (_event,id:string,versionId?:string)=>({...(await projects.read(id,versionId)),filePath:await projects.fileFor(id)}));
  handle('media',async (_event,id:string)=>{await projects.mediaPath(id);return `app://localhost/__media/${encodeURIComponent(id)}`;});
  handle('open',async event=>{
    const result=await dialog.showOpenDialog(getWindow(event)!,{title:desktopLiteral('Open project'),defaultPath:await projects.folder(),filters:[{name:desktopLiteral('Rescript project'),extensions:['rescript']}],properties:['openFile']});
    if(result.canceled) return null;
    return (await projects.register(result.filePaths[0])).id;
  });
  handle('save-as',async (event,id:string,input:ProjectData)=>{
    const result=await dialog.showSaveDialog(getWindow(event)!,{title:desktopLiteral('Save Project As'),defaultPath:path.join(await projects.folder(),`${input.name.replace(/[<>:"/\\|?*]/g,'_')}-copy.rescript`),filters:[{name:desktopLiteral('Rescript project'),extensions:['rescript']}]});
    if(result.canceled || !result.filePath) return null;
    await projects.save(id,data(input));
    return projects.clone(id,randomUUID(),input.name,result.filePath);
  });
  handle('relink',async (event,id:string)=>{
    const old=await projects.read(id);
    const result=await dialog.showOpenDialog(getWindow(event)!,{title:desktopLiteral('Locate original source: ')+old.media.name,properties:['openFile']});
    if(result.canceled) return null;
    return projects.relink(id,result.filePaths[0]);
  });
  handle('snapshots',(_event,id:string)=>projects.snapshots(id));
  handle('restore',(_event,id:string,snapshot:string)=>projects.restore(id,snapshot));
  handle('show',async (_event,id:string)=>{shell.showItemInFolder(await projects.fileFor(id));});
  return projects;
}
