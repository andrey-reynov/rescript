import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {useEditorStore} from '../lib/store';
import {flushProjectAutosave} from '../lib/autosave';

async function main(){
 const calls:Array<{version?:string;text:string;resolve:()=>void}>=[];
 Object.defineProperty(globalThis,'window',{configurable:true,value:{dispatchEvent:()=>true,rescriptDesktop:{projects:{save:(_id:string,data:{words:Array<{text:string}>},version?:string)=>new Promise<void>(resolve=>calls.push({version,text:data.words[0].text,resolve}))}}}});
 const file=new File(['fixture'],'versions.mp4'),word={id:1,text:'A',start:0,end:1,speaker:0,deleted:false};
 useEditorStore.setState({projectId:'p',activeVersionId:'a',videoFile:file,mediaKind:'video',projectName:'Project',status:'ready',words:[word]});
 const first=flushProjectAutosave();await delay(0);
 useEditorStore.setState({activeVersionId:'b',words:[{...word,text:'B'}],saveState:'pending'});
 const second=flushProjectAutosave();calls[0].resolve();await first;
 assert.equal(calls[0].version,'a');assert.equal(calls[0].text,'A');await delay(0);
 assert.equal(calls[1].version,'b');assert.equal(calls[1].text,'B');calls[1].resolve();await second;
 assert.equal(useEditorStore.getState().activeVersionId,'b');assert.equal(useEditorStore.getState().saveState,'saved');
 useEditorStore.getState().reset();console.log('AUTOSAVE VERSION OWNERSHIP PASSED');
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
