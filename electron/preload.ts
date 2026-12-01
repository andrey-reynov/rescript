import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from "electron";

/**
 * Minimal bridge for the renderer. Rescript's UI is still a normal web
 * surface; we only expose host metadata so the page can adapt chrome / skip
 * the COI service worker (headers come from the app:// protocol instead),
 * plus the few window controls the page drives (sizing, title-bar state).
 */
contextBridge.exposeInMainWorld("rescriptDesktop", {
  onSaveBeforeQuit: (save: () => Promise<void>) => {
    const listener = () => { void save().then(() => ipcRenderer.send("project:flush-reply", null)).catch(error => ipcRenderer.send("project:flush-reply", String(error))); };
    ipcRenderer.on("project:flush-request", listener);
    return () => { ipcRenderer.removeListener("project:flush-request", listener); };
  },
  visualExport:{
    read:(id:string,versionId?:string)=>ipcRenderer.invoke('visual-export:read',id,versionId),
    estimate:(id:string,settings:unknown,versionId?:string)=>ipcRenderer.invoke('visual-export:estimate',id,settings,versionId),
    start:(id:string,versionId?:string)=>ipcRenderer.invoke('visual-export:start',id,versionId),
    pause:(id:string,versionId?:string)=>ipcRenderer.invoke('visual-export:pause',id,versionId),
    reveal:(id:string,versionId?:string)=>ipcRenderer.invoke('visual-export:reveal',id,versionId),
    onChanged:(callback:(id:string)=>void)=>{const listener=(_event:unknown,id:string)=>callback(id);ipcRenderer.on('visual-export:changed',listener);return()=>ipcRenderer.removeListener('visual-export:changed',listener);},
  },
  visualProcessing:{take:()=>ipcRenderer.invoke('visual-worker:take'),checkpoint:(id:string,jpeg:Uint8Array,width:number,height:number)=>ipcRenderer.invoke('visual-worker:checkpoint',id,jpeg,width,height),fail:(message:string)=>ipcRenderer.invoke('visual-worker:fail',message)},
  silence:{
    read:(id:string)=>ipcRenderer.invoke('silence:read',id),result:(id:string)=>ipcRenderer.invoke('silence:result',id),start:(id:string)=>ipcRenderer.invoke('silence:start',id),pause:(id:string)=>ipcRenderer.invoke('silence:pause',id),
    onChanged:(callback:(id:string)=>void)=>{const listener=(_event:unknown,id:string)=>callback(id);ipcRenderer.on('silence:changed',listener);return()=>ipcRenderer.removeListener('silence:changed',listener);},
  },
  silenceProcessing:{take:()=>ipcRenderer.invoke('silence-worker:take'),checkpoint:(index:number,rms:number[],speech:number[])=>ipcRenderer.invoke('silence-worker:checkpoint',index,rms,speech),progress:(value:number)=>ipcRenderer.invoke('silence-worker:progress',value),fail:(message:string)=>ipcRenderer.invoke('silence-worker:fail',message)},
  models:{
    status:(gpu:boolean)=>ipcRenderer.invoke('models:status',gpu),
    download:(id:string,gpu:boolean)=>ipcRenderer.invoke('models:download',id,gpu),
    remove:(id:string)=>ipcRenderer.invoke('models:remove',id),
    chooseFolder:()=>ipcRenderer.invoke('models:choose-folder'),
    relocate:()=>ipcRenderer.invoke('models:relocate'),
    importStart:(id:string,file:string,size:number)=>ipcRenderer.invoke('models:import-start',id,file,size),
    importAppend:(token:string,offset:number,bytes:Uint8Array)=>ipcRenderer.invoke('models:import-append',token,offset,bytes),
    importFinish:(token:string)=>ipcRenderer.invoke('models:import-finish',token),
    importCancel:(token:string)=>ipcRenderer.invoke('models:import-cancel',token),
  },
  jobs: {
    active:()=>ipcRenderer.invoke('job:active'),
    stopActive:(id:string)=>ipcRenderer.invoke('job:stop-active',id),
    alignmentAudio:(id:string,start:number,end:number,versionId?:string)=>ipcRenderer.invoke('job:alignment-audio',id,start,end,versionId),
    start: (id:string,model:string,language:string,transcribe:boolean,versionId?:string) => ipcRenderer.invoke('job:start',id,model,language,transcribe,versionId),
    read: (id:string,versionId?:string) => ipcRenderer.invoke('job:read',id,versionId),
    pause: (id:string,versionId?:string) => ipcRenderer.invoke('job:pause',id,versionId),
    transcribeAll: (id:string,model:string,language:string,versionId?:string) => ipcRenderer.invoke('job:transcribe-all',id,model,language,versionId),
    transcribeRange: (id:string,start:number,end:number,model:string,language:string,versionId?:string) => ipcRenderer.invoke('job:transcribe-range',id,start,end,model,language,versionId),
    retryChunks: (id:string,indices:number[],versionId?:string) => ipcRenderer.invoke('job:retry-chunks',id,indices,versionId),
    fork: (sourceId:string,destinationId:string) => ipcRenderer.invoke('job:fork',sourceId,destinationId),
    result: (id:string,versionId?:string) => ipcRenderer.invoke('job:result',id,versionId),
    onChanged: (callback:(id:string)=>void) => {const listener=(_event:unknown,id:string)=>callback(id);ipcRenderer.on('job:changed',listener);return()=>{ipcRenderer.removeListener('job:changed',listener);};},
  },
  processing: {
    take: () => ipcRenderer.invoke('processing:take'),
    preparation: () => ipcRenderer.invoke('processing:preparation'),
    prepareChunk: (index:number,bytes:Uint8Array,finished:boolean) => ipcRenderer.invoke('processing:prepare-chunk',index,bytes,finished),
    completePreparedAudio: () => ipcRenderer.invoke('processing:complete-prepared-audio'),
    beginAudio: () => ipcRenderer.invoke('processing:begin-audio'),
    appendAudio: (bytes:Uint8Array) => ipcRenderer.invoke('processing:append-audio',bytes),
    audioReady: (peaks:unknown) => ipcRenderer.invoke('processing:audio-ready',peaks),
    preferCpu: () => ipcRenderer.invoke('processing:prefer-cpu'),
    next: () => ipcRenderer.invoke('processing:next'),
    checkpoint: (key:string,chunk:unknown,words:unknown) => ipcRenderer.invoke('processing:checkpoint',key,chunk,words),
    progress: (message:string,value:number|null) => ipcRenderer.invoke('processing:progress',message,value),
    fail: (message:string) => ipcRenderer.invoke('processing:fail',message),
  },
  projects: {
    listVersions:(id:string)=>ipcRenderer.invoke('project:versions-list',id),
    createVersion:(id:string,name:string)=>ipcRenderer.invoke('project:versions-create',id,name),
    renameVersion:(id:string,versionId:string,name:string)=>ipcRenderer.invoke('project:versions-rename',id,versionId,name),
    deleteVersion:(id:string,versionId:string)=>ipcRenderer.invoke('project:versions-delete',id,versionId),
    selectVersion:(id:string,versionId:string)=>ipcRenderer.invoke('project:versions-select',id,versionId),
    previewAIImport:()=>ipcRenderer.invoke('project:preview-ai-import'),
    commitAIImport:(token:string,options:unknown)=>ipcRenderer.invoke('project:commit-ai-import',token,options),
    previewProjectVersions:(id:string)=>ipcRenderer.invoke('project:preview-project-versions',id),
    commitProjectVersions:(id:string,token:string,entryIds:string[])=>ipcRenderer.invoke('project:commit-project-versions',id,token,entryIds),
    exportAI:(id:string,versionId?:string)=>ipcRenderer.invoke("project:export-ai",id,versionId),
    importAI:()=>ipcRenderer.invoke("project:import-ai"),
    migrate: (data:unknown,source:unknown) => ipcRenderer.invoke("project:migrate",data,source),
    folder: () => ipcRenderer.invoke("project:folder"),
    chooseFolder: () => ipcRenderer.invoke("project:choose-folder"),
    list: () => ipcRenderer.invoke("project:list"),
    create: (data: unknown, file: File) => ipcRenderer.invoke("project:create", data, webUtils.getPathForFile(file)),
    save: (id: string, data: unknown, versionId?:string) => ipcRenderer.invoke("project:save", id, data,versionId),
    read: (id: string,versionId?:string) => ipcRenderer.invoke("project:read", id,versionId),
    media: (id: string) => ipcRenderer.invoke("project:media", id),
    open: () => ipcRenderer.invoke("project:open"),
    saveAs: (id: string, data: unknown) => ipcRenderer.invoke("project:save-as", id, data),
    relink: (id: string) => ipcRenderer.invoke("project:relink", id),
    snapshots: (id: string) => ipcRenderer.invoke("project:snapshots", id),
    restore: (id: string, snapshot: string) => ipcRenderer.invoke("project:restore", id, snapshot),
    show: (id: string) => ipcRenderer.invoke("project:show", id),
  },
  platform: process.platform as NodeJS.Platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  },
  /** Switch between the compact upload window and the full editor window. */
  setWindowMode: (mode: "compact" | "expanded" | "library") => {
    ipcRenderer.send("window:set-mode", mode);
  },
  /** Keep native menus and dialogs in sync with the renderer preference. */
  setUiLocale: (locale: string) => {
    ipcRenderer.send("ui:set-locale", locale);
  },
  /**
   * Publish the saved-project list (newest first) so the main process can draw
   * it under File › Recent Projects. Only id + name are sent.
   */
  setRecentProjects: (projects: Array<{ id: string; name: string }>) => {
    ipcRenderer.send(
      "menu:set-recents",
      projects.map(({ id, name }) => ({ id, name }))
    );
  },
  /** Subscribe to File-menu actions; returns an unsubscribe function. */
  onMenuCommand: (callback: (command: unknown) => void) => {
    const listener = (_event: IpcRendererEvent, command: unknown) => callback(command);
    ipcRenderer.on("menu:command", listener);
    // Tell the main process the page is listening, so commands fired at a
    // window that was opened *by* the menu aren't lost before mount.
    ipcRenderer.send("menu:renderer-ready");
    return () => {
      ipcRenderer.off("menu:command", listener);
    };
  },
  isFullScreen: (): Promise<boolean> => ipcRenderer.invoke("window:is-full-screen"),
  onFullScreenChange: (callback: (value: boolean) => void) => {
    const listener = (_event: IpcRendererEvent, value: boolean) => callback(value);
    ipcRenderer.on("window:full-screen-changed", listener);
    return () => {
      ipcRenderer.off("window:full-screen-changed", listener);
    };
  },
});
