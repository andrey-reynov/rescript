/* eslint-disable @typescript-eslint/no-explicit-any -- Runtime IPC harness tests dynamically bundled Electron handlers. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {build} from 'esbuild';
import {ProjectFiles,sourceReference} from '../electron/project-files';

test('worker lifecycle releases deleted, failed and stopped jobs while preserving valid background processing',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'rescript-lifecycle-'));
 const handlers=new Map<string,(...args:any[])=>Promise<any>>(),windows:FakeWindow[]=[],blocks=new Set<number>();let nextBlock=0,failLoad=false;
 class FakeWindow {
   static getAllWindows(){return windows.filter(w=>!w.dead);}
   dead=false;webContents=Object.assign(new EventEmitter(),{send:()=>{},isDestroyed:()=>this.dead,setWindowOpenHandler:()=>{}});
   constructor(){windows.push(this);}
   isDestroyed(){return this.dead;}
   destroy(){this.dead=true;}
   async loadURL(){if(failLoad)throw Error('Load failed');}
 }
 const electron={BrowserWindow:FakeWindow,ipcMain:{handle:(key:string,fn:any)=>handlers.set(key,fn)},powerSaveBlocker:{start:()=>{blocks.add(++nextBlock);return nextBlock;},stop:(id:number)=>blocks.delete(id),isStarted:(id:number)=>blocks.has(id)}};
 const bundled=await build({entryPoints:['electron/job-service.ts'],bundle:true,platform:'node',format:'cjs',external:['electron'],write:false,logLevel:'silent'});
 const harnessModule={exports:{} as any},require=createRequire(import.meta.url);
 vm.runInNewContext(bundled.outputFiles[0].text,{module:harnessModule,exports:harnessModule.exports,require:(name:string)=>name==='electron'?electron:require(name),setInterval,clearInterval,console:{...console,error:()=>{}},Buffer,process});
 const projects=new ProjectFiles(path.join(root,'library.json'),path.join(root,'projects'));
 const media=path.join(root,'source.mp4');await fs.writeFile(media,'sample');const source=await sourceReference(media);
 const create=async()=>{const id=randomUUID();await projects.create({id,name:'Lifecycle test',mediaKind:'video',duration:3,source:'base',transcriptLanguage:'en',words:[],showDeleted:true},source);return id;};
 const service=harnessModule.exports.installJobService(projects,null,'preload',()=>true);
 const ui=(name:string,...args:any[])=>handlers.get('job:'+name)!({},...args);
 const worker=(name:string,...args:any[])=>handlers.get('processing:'+name)!({sender:service.runner().webContents},...args);
 try{
   const scoped=await create();
   const originalVersion=(await projects.read(scoped)).activeVersionId!;
   const ownedJob=await ui('start',scoped,'base','en',true,originalVersion);
   await worker('begin-audio');await worker('append-audio',new Uint8Array(3*16000*4));
   await worker('audio-ready',{sampleCount:3*16000,bucketSize:16000,min:[0,0,0],max:[0,0,0]});
   const draft=await projects.createVersion(scoped,'Other timeline');
   assert.notEqual(draft.activeVersionId,originalVersion);
   assert.equal((await worker('take')).project.activeVersionId,originalVersion,'Worker reads its owner even after selection changes');
   await worker('checkpoint',ownedJob.key,{index:0,start:0,coreStart:0,coreEnd:3},[{id:0,text:'Original only',start:0,end:1,speaker:0,deleted:false}]);
   assert.equal((await projects.read(scoped)).data.words.length,0,'Late publication cannot overwrite active sibling');
   assert.equal((await projects.read(scoped,originalVersion)).data.words.length,1);
   assert.equal(service.active(),false);
   await fs.unlink(await projects.fileFor(scoped));
   const first=await create(),second=await create();
   await ui('start',first,'base','en',false);assert(service.active());assert.equal((await ui('active')).projectId,first);
   await assert.rejects(()=>ui('start',second,'base','en',false),/Another project/);
   // No editor window exists; the valid worker remains active until explicitly stopped.
   assert.equal(blocks.size,1);
   await fs.unlink(await projects.fileFor(first));
   for(let i=0;i<40&&service.active();i++)await new Promise(r=>setTimeout(r,50));
   assert.equal(service.active(),false,'deletion monitor must release the worker');assert.equal(blocks.size,0);
   await ui('start',second,'base','en',false);await ui('stop-active',first);assert(service.active(),'stale Stop must not cancel another project');
   await ui('stop-active',second);assert.equal(service.active(),false);assert.equal((await service.jobs.read(second)).status,'paused');
   await ui('start',second,'base','en',false);
   const setStatus=service.jobs.setStatus;service.jobs.setStatus=async()=>{throw Error('Cannot persist failure');};
   await worker('fail','Cannot read deleted files');assert.equal(service.active(),false);assert.equal(blocks.size,0);
   service.jobs.setStatus=setStatus;
   await ui('start',second,'base','en',false);await ui('stop-active',second);
   failLoad=true;await assert.rejects(()=>ui('start',second,'base','en',false),/Load failed/);assert.equal(service.active(),false);assert.equal(blocks.size,0);
   failLoad=false;await ui('start',second,'base','en',false);
   service.jobs.setStatus=async()=>{throw Error('Missing manifest');};
   service.runner().webContents.emit('render-process-gone',{},{});
   await new Promise(r=>setTimeout(r,20));assert.equal(service.active(),false);assert.equal(blocks.size,0);
   service.jobs.setStatus=setStatus;
   await ui('start',second,'base','en',false);
   await fs.unlink(await projects.fileFor(second));await worker('fail','Project missing');assert.equal(service.active(),false);
   assert.equal(await ui('active'),null);
 }finally{service.stop();await fs.rm(root,{recursive:true,force:true});}
});


