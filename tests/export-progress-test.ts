/* eslint-disable @typescript-eslint/no-explicit-any -- Exercise bundled browser modules through a narrow FFmpeg/React test harness. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

test('burn-in reports each real stage, phase progress, output and cleanup; errors remain failures',async()=>{
  const stages:string[]=[],fractions:Array<{stage:string;value:number}>=[],deleted:string[]=[];
  let current='',encoderCode=0,captionFailure=false,executions=0,args:string[]=[];
  const events=new Map<string,Set<(...args:any[])=>void>>();
  class FFmpeg {
    async load(){} async writeFile(){} async readFile(){return Uint8Array.from([0,0,0,1]);}
    async deleteFile(name:string){deleted.push(name);}
    on(name:string,fn:(...args:any[])=>void){if(!events.has(name))events.set(name,new Set());events.get(name)!.add(fn);}
    off(name:string,fn:(...args:any[])=>void){events.get(name)?.delete(fn);}
    async exec(input:string[]){executions++;args=input;for(const value of [.5,1])for(const fn of events.get('progress')??[])fn({time:value*4e6,progress:value});return encoderCode;}
    terminate(){}
  }
  const bundle=await build({entryPoints:['lib/ffmpeg.ts'],bundle:true,format:'cjs',platform:'node',write:false,logLevel:'silent',plugins:[{name:'browser-edges',setup(b){
    b.onResolve({filter:/^@ffmpeg\//},a=>({path:a.path,namespace:'stub'}));
    b.onResolve({filter:/caption-burn|wasmFeatures/},a=>({path:a.path,namespace:'stub'}));
    b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:a.path.includes('caption-burn')?'export const prepareCaptionImages=globalThis.captionImages;':a.path.includes('wasmFeatures')?'export const hasWasmSimd=()=>true;':a.path==='@ffmpeg/ffmpeg'?'export const FFmpeg=globalThis.TestFFmpeg;export const FFFSType={WORKERFS:"WORKERFS"};':'export const toBlobURL=async u=>u;export const fetchFile=async()=>new Uint8Array([1]);'}));
  }}]});
  const harness={exports:{} as any};
  vm.runInNewContext(bundle.outputFiles[0].text,{module:harness,exports:harness.exports,require:createRequire(import.meta.url),TestFFmpeg:FFmpeg,
    captionImages:async(_burn:any,_duration:number,write:any,progress:any)=>{await write('caption-0.png',new Uint8Array([1]));progress(.5);if(captionFailure)throw Object.assign(Error('Caption layout failed'),{captionFiles:['caption-0.png']});progress(1);return ['caption-0.png','captions.ffconcat'];},
    self:{crossOriginIsolated:true},SharedArrayBuffer,location:{href:'http://localhost/'},URL,Uint8Array,Blob,TextEncoder,setTimeout,clearTimeout,console});
  const source={size:1,name:'source.mp4'},captions={cues:[],settings:{},width:1280,height:720,fps:30};
  const onStage=(stage:string)=>{current=stage;stages.push(stage);};const onProgress=(value:number)=>fractions.push({stage:current,value});
  const reset=()=>{stages.length=0;fractions.length=0;deleted.length=0;};
  try{
    const blob=await harness.exports.exportVideo(source,[{start:0,end:4}],4,onProgress,{captions,onStage});
    assert.equal(blob.type,'video/mp4');assert.equal(blob.size,4);
    assert.deepEqual(stages,['Loading media engine','Preparing media','Preparing captions','Rendering video','Finalizing file']);
    assert.deepEqual(fractions.filter(p=>p.stage==='Preparing captions').map(p=>p.value),[.5,1]);
    assert.deepEqual(fractions.filter(p=>p.stage==='Rendering video').map(p=>p.value),[0,.5,1]);
    assert(args.includes('captions.ffconcat'));assert(args.some(a=>a.includes('overlay=')));
    assert(deleted.includes('caption-0.png')&&deleted.includes('captions.ffconcat')&&deleted.includes('output.mp4'));
    assert.equal(events.get('progress')?.size,0);
    reset();const legacy:number[]=[];await harness.exports.exportVideo(source,[{start:0,end:4}],4,(n:number)=>legacy.push(n),{captions});
    assert(legacy.every((value,i)=>i===0||value>=legacy[i-1]),'legacy aggregate progress must not jump backwards between caption preparation and encoding');
    reset();encoderCode=1;await assert.rejects(()=>harness.exports.exportVideo(source,[{start:0,end:4}],4,onProgress,{captions,onStage}));
    assert(!stages.includes('Finalizing file'));assert(deleted.includes('caption-0.png'));assert.equal(events.get('progress')?.size,0);
    reset();captionFailure=true;const before=executions;await assert.rejects(()=>harness.exports.exportVideo(source,[{start:0,end:4}],4,onProgress,{captions,onStage}),/Caption layout failed/);
    assert.equal(executions,before);assert(deleted.includes('caption-0.png'));assert(!stages.includes('Rendering video'));assert.equal(events.get('progress')?.size,0);
    reset();captionFailure=false;encoderCode=0;await harness.exports.exportAudio(source,[{start:0,end:4}],4,onProgress,{onStage});
    assert.deepEqual(stages,['Loading media engine','Preparing media','Rendering audio','Finalizing file']);
  }finally{await harness.exports.releaseFFmpeg();}
});

test('desktop processing updates and read errors cannot take ownership away from an active export',async()=>{
  let job:any={status:'complete',key:'done',completed:[],sampleCount:0,total:0,transcribe:false,message:'Ready'},readError=false,listener:(id:string)=>void=()=>{},effect:()=>void=()=>{};
  const state:any={projectId:'test',status:'exporting',words:[{id:1}],speakers:[],manualCuts:[],sceneBoundaries:[],error:null,setError:(error:string)=>{state.status='error';state.error=error;}};
  const store=Object.assign(()=>{}, {getState:()=>state,setState:(patch:any)=>Object.assign(state,typeof patch==='function'?patch(state):patch)});
  const bundle=await build({entryPoints:['hooks/useDesktopJob.ts'],bundle:true,format:'cjs',platform:'node',write:false,logLevel:'silent',plugins:[{name:'hook-edges',setup(b){
    b.onResolve({filter:/^react$|^@\/lib\/store$|^@\/lib\/autosave$/},a=>({path:a.path,namespace:'stub'}));
    b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:a.path==='react'?'export const useEffect=globalThis.effect;':a.path.endsWith('/store')?'export const useEditorStore=globalThis.store;':'export const flushProjectAutosave=async()=>{};'}));
  }}]});
  const harness={exports:{} as any};
  const callableStore=Object.assign((selector:any)=>selector(state),store);
  vm.runInNewContext(bundle.outputFiles[0].text,{module:harness,exports:harness.exports,require:createRequire(import.meta.url),effect:(fn:()=>void)=>{effect=fn;},store:callableStore,console,window:{rescriptDesktop:{jobs:{
    read:async()=>{if(readError)throw Error('Project disconnected');return job;},result:async()=>({project:{data:{}},waveform:null}),onChanged:(fn:(id:string)=>void)=>{listener=fn;return()=>{};}
  }}}});
  harness.exports.useDesktopJob();const cleanup=effect() as unknown as ()=>void;
  const tick=()=>new Promise(r=>setTimeout(r,0));
  try{
    await tick();assert.equal(state.status,'exporting');
    job={...job,status:'running',key:'next',progress:{message:'Preparing audio',value:.2}};listener('test');await tick();assert.equal(state.status,'exporting');
    readError=true;listener('test');await tick();assert.equal(state.status,'exporting');assert.match(state.error,/reconnect|disconnected/i);
  }finally{cleanup();}
});
