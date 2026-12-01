import assert from 'node:assert/strict';
import {useEditorStore} from '../lib/store';
import {applyTimelineVersion,prepareVersionChange} from '../lib/version-session';
import {flushProjectAutosave} from '../lib/autosave';
import type {ProjectDocument,ProjectData} from '../electron/project-files';

async function main(){
 const events=new EventTarget(),saves:Array<{version?:string;name:string}>=[];
 let paused=0,jobPaused=0,confirm=true,fail=false;
 Object.defineProperty(globalThis,'window',{configurable:true,value:{dispatchEvent:(e:Event)=>events.dispatchEvent(e),confirm:()=>confirm,rescriptDesktop:{
  projects:{listVersions:async()=>({versions:[{id:useEditorStore.getState().activeVersionId}]}),save:async(_id:string,d:ProjectData,version?:string)=>{if(fail)throw Error('disk full');saves.push({version,name:d.name});}},
  jobs:{read:async()=>({status:'running'}),pause:async()=>{jobPaused++;}},silence:{pause:async()=>{}},
 }}});
 const file=new File(['fixture'],'version.mp4'),waveform={bucketSize:1,sampleCount:2,min:new Int8Array([0,0]),max:new Int8Array([1,1])};
 const word={id:1,text:'Original',start:1,end:2,speaker:0,deleted:false};
 const history={words:[word],manualCuts:[],sceneBoundaries:[],speakers:[]};
 useEditorStore.setState({projectId:'test',activeVersionId:'a',projectName:'Project',videoFile:file,mediaKind:'video',duration:10,status:'ready',words:[word],waveform,hasAudio:true,currentTime:4,playing:true,past:[history],future:[],videoEl:{pause(){paused++;}} as HTMLVideoElement});
 confirm=false;assert.equal(await prepareVersionChange(),false);assert.equal(jobPaused,0);assert.equal(useEditorStore.getState().versionTransitioning,false);
 confirm=true;assert.equal(await prepareVersionChange(),true);assert.equal(jobPaused,1);assert.equal(paused,1);assert.equal(saves.at(-1)?.version,'a');
 const data={id:'test',name:'Project',mediaKind:'video',duration:10,source:'import',transcriptLanguage:'en',words:[{...word,text:'Variant'}],showDeleted:true,transcriptionComplete:true} as ProjectData;
 const doc={format:'rescript-project',version:2,id:'test',createdAt:1,updatedAt:2,revision:2,media:{path:'source.mp4',name:'source.mp4',size:1,modifiedAt:1,fingerprint:'test'},activeVersionId:'b',data,versions:[]} as ProjectDocument;
 applyTimelineVersion(doc);
 const b=useEditorStore.getState();assert.equal(b.videoFile,file);assert.equal(b.waveform,waveform);assert.equal(b.currentTime,4);assert.equal(b.playing,false);assert.equal(b.words[0].text,'Variant');assert.equal(b.past.length,0);
 await flushProjectAutosave();assert.equal(saves.at(-1)?.version,'b');
 applyTimelineVersion({...doc,activeVersionId:'a',data:{...data,words:[word]}});assert.equal(useEditorStore.getState().past.length,1);
 fail=true;await assert.rejects(prepareVersionChange(),/disk full/);assert.equal(useEditorStore.getState().activeVersionId,'a');assert.equal(useEditorStore.getState().versionTransitioning,false);
 useEditorStore.getState().reset();console.log('VERSION SESSION PASSED: pause, cancel, save ownership, retained media/playhead, independent history, failed save');
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
