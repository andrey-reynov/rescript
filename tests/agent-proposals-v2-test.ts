import {test} from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {applyAgentProposals,reviewAgentDecisionData,type AgentProposal} from '../lib/agent-proposals';
import {exportAgentPackage,importAgentPackage} from '../electron/agent-handoff-files';
import {ProjectFiles,type ProjectData,sourceReference} from '../electron/project-files';
import {getCutRanges} from '../lib/edits';
import {useEditorStore as store} from '../lib/store';
import type {ManualCut,Word} from '../lib/types';
const source=():ProjectData=>({id:randomUUID(),name:'Commentary',duration:20,mediaKind:'video',source:'base',transcriptLanguage:'en',showDeleted:true,transcriptionComplete:true,
  words:[{id:1,text:'hello',start:1,end:2,speaker:0,deleted:false},{id:2,text:'world',start:2,end:3,speaker:0,deleted:false}],manualCuts:[{id:1,start:8,end:9}],
  agentInstructions:{brief:'Fix punctuation and shorten repetitions',scope:'whole',hints:[{id:'legacy',start:0,end:4,name:'Intro',comment:'Context',protected:false}]},
  markers:[{id:'keep',time:12,end:14,name:'Keep',description:'Silent action',author:'human',locked:true},{id:'note',time:0,end:4,name:'Intro',description:'Approximate event',editLocked:true,author:'human'}]});
const correction:AgentProposal={id:'caption',type:'correct',changes:[{wordId:1,before:'hello',after:'Hello,'}],intent:'punctuation',reason:'Sentence start'};
const editState=(data:ProjectData)=>({words:data.words as Word[],manualCuts:(data.manualCuts??[]) as ManualCut[],markers:data.markers??[]});

test('v2 groups original words, corrects text only and flags protected uncertainty without cuts',()=>{
  const data=source(),original=structuredClone(data);
  const next=applyAgentProposals(data,[correction,{id:'phrase',type:'group',wordIds:[1,2],reason:'One caption'},{id:'unclear',type:'review',start:12,end:13,reason:'Inspect silent gameplay'}],'batch');
  assert.deepEqual(data,original);assert.deepEqual(next.manualCuts,data.manualCuts);
  assert.deepEqual(next.phrases,[{id:'agent:batch:phrase',wordIds:[1,2]}]);
  const words=next.words as Word[];assert.equal(words[0].text,'Hello,');assert.equal(words[0].agentCorrectionId,'batch:caption');assert.equal(words[1].agentCorrectionId,undefined);
  assert.deepEqual(words.map(w=>[w.id,w.start,w.end,w.deleted]),(data.words as Word[]).map(w=>[w.id,w.start,w.end,w.deleted]));
  assert.equal(next.markers!.find(m=>m.decision?.kind==='review')!.decision!.status,'pending');
  const onlyGroup=applyAgentProposals(data,[{id:'g',type:'group',wordIds:[1,2],reason:'Phrase'}],'g');assert.deepEqual(onlyGroup.words,data.words);
});

test('invalid/stale/protected batch is atomic and neutralization requires explicit consent',()=>{
  const data=source(),before=structuredClone(data);
  assert.throws(()=>applyAgentProposals(data,[correction,{id:'bad',type:'mark',start:12,end:13,reason:'Forbidden'}],'b'),/protected/);assert.deepEqual(data,before);
  assert.throws(()=>applyAgentProposals(data,[{...correction,type:'correct',changes:[{wordId:1,before:'stale',after:'Hello'}]}],'b'),/changed/);
  assert.throws(()=>applyAgentProposals(data,[{...correction,type:'correct',intent:'neutralization'}],'b'),/permission/);
  data.agentInstructions!.allowNeutralization=true;assert.doesNotThrow(()=>applyAgentProposals(data,[{...correction,type:'correct',intent:'neutralization'}],'b'));
  const noted=source();noted.agentInstructions!.scope='annotated';noted.agentInstructions!.hints=[];
  assert.doesNotThrow(()=>applyAgentProposals(noted,[{id:'m',type:'mark',start:1,end:2,reason:'Creator context region'}],'b'),'Annotation edit lock does not KEEP the media');
  assert.throws(()=>applyAgentProposals(noted,[{id:'m',type:'mark',start:5,end:6,reason:'Outside'}],'b'),/outside/);
});

test('correction undo/reapply checks exact current text, timing and provenance',()=>{
  const corrected=applyAgentProposals(source(),[correction],'b'),state=editState(corrected);
  const undone=reviewAgentDecisionData(state,'b:caption','rejected');assert.equal(undone.words[0].text,'hello');assert.equal(undone.words[0].agentCorrectionId,undefined);assert.deepEqual(undone.manualCuts,state.manualCuts);
  const reapplied=reviewAgentDecisionData(undone,'b:caption','accepted');assert.equal(reapplied.words[0].text,'Hello,');
  const manual={...state,words:state.words.map(w=>w.id===1?{...w,text:'Human correction'}:w)};
  assert.throws(()=>reviewAgentDecisionData(manual,'b:caption','rejected'),/newer edits/);assert.equal(manual.words[0].text,'Human correction');
  const locked={...state,markers:state.markers.map(m=>m.decision?{...m,editLocked:true}:m)};assert.throws(()=>reviewAgentDecisionData(locked,'b:caption','rejected'),/Unlock/);
});

test('feedback is independent of decision undo, regular undo and redo in actual store',()=>{
  const next=applyAgentProposals(source(),[correction,{id:'r',type:'review',start:15,end:16,reason:'Uncertain'}],'store');
  store.setState({...editState(next),duration:20,agentInstructions:next.agentInstructions!,decisionFeedback:{},past:[],future:[],aiMode:false,gestureActive:false});
  const cutsBefore=getCutRanges(store.getState().words,20,store.getState().manualCuts);
  store.getState().addDecisionFeedback('store:caption',{rating:'down',comment:'Keep my spelling'});
  store.getState().addDecisionFeedback('store:r',{rating:'up',comment:'Useful reminder'});
  assert.deepEqual(getCutRanges(store.getState().words,20,store.getState().manualCuts),cutsBefore);
  store.getState().undoAgentDecision('store:caption');assert.equal(store.getState().words[0].text,'hello');
  store.getState().undo();assert.equal(store.getState().words[0].text,'Hello,');
  store.getState().redo();assert.equal(store.getState().words[0].text,'hello');
  assert.equal(store.getState().decisionFeedback['store:caption'][0].comment,'Keep my spelling');assert.equal(store.getState().decisionFeedback['store:r'][0].rating,'up');
});

test('disk save/load and repeated export/import retain current edits, all notes and feedback',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rescript-v2-'));
  try{
    const mediaPath=path.join(dir,'source.mp4');await fs.writeFile(mediaPath,'test media');
    const repo=new ProjectFiles(path.join(dir,'library.json'),path.join(dir,'projects')),data=source();await repo.create(data,await sourceReference(mediaPath));
    const original=await repo.read(data.id),originalBytes=await fs.readFile(await repo.fileFor(data.id),'utf8'),file=path.join(dir,'result.rescript-ai'),cache=path.join(dir,'cache');
    const bundle=await exportAgentPackage(original,cache,file);assert.equal(bundle.version,2);
    bundle.proposals=[correction,{id:'group',type:'group',wordIds:[1,2],reason:'Caption grouping'},{id:'review',type:'review',start:12,end:13,reason:'Unclear gameplay'},{id:'mark',type:'mark',start:5,end:6,reason:'Repeated setup'}];await fs.writeFile(file,JSON.stringify(bundle));
    const draft=await importAgentPackage(file,cache);assert.notEqual(draft.id,data.id);assert.equal(await fs.readFile(await repo.fileFor(data.id),'utf8'),originalBytes);assert.deepEqual(draft.media,original.media);
    await repo.create(draft.data,draft.media);
    const modified={...draft.data,words:(draft.data.words as Word[]).map(w=>w.id===2?{...w,text:'world!'}:w),decisionFeedback:{[`${bundle.packageId}:caption`]:[{id:'feedback',at:10,rating:'down' as const,comment:'Use a period next time'}]}};
    await repo.save(draft.id,modified);const loaded=await repo.read(draft.id);assert.equal((loaded.data.words as Word[])[1].text,'world!');assert.deepEqual(loaded.data.decisionFeedback,modified.decisionFeedback);
    const repeat=await exportAgentPackage(loaded,cache,file);assert.deepEqual(repeat.snapshot.data.markers,loaded.data.markers);assert.deepEqual(repeat.snapshot.data.decisionFeedback,modified.decisionFeedback);
    const again=await importAgentPackage(file,cache);assert.equal((again.data.words as Word[])[1].text,'world!');assert.deepEqual(again.data.decisionFeedback,modified.decisionFeedback);assert.deepEqual(again.data.manualCuts,modified.manualCuts);
    repeat.proposals=[{...correction,type:'correct',changes:[{wordId:2,before:'world',after:'World.'}]}];await fs.writeFile(file,JSON.stringify(repeat));await assert.rejects(importAgentPackage(file,cache),/changed/);
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('group undo restores previous affected groups but retains unrelated later groups',()=>{
  const data=source();data.phrases=[{id:'old',wordIds:[1,2]}];
  const grouped=applyAgentProposals(data,[{id:'g',type:'group',wordIds:[1,2],reason:'One phrase'}],'b');
  const state={...editState(grouped),phrases:[...grouped.phrases!,{id:'unrelated',wordIds:[90,91]}]};
  const undone=reviewAgentDecisionData(state,'b:g','rejected');
  assert.deepEqual(undone.phrases,[{id:'unrelated',wordIds:[90,91]},{id:'old',wordIds:[1,2]}]);
  assert.deepEqual(undone.words,data.words);
  assert.deepEqual(reviewAgentDecisionData(undone,'b:g','pending').phrases,state.phrases.slice().reverse());
  assert.throws(()=>reviewAgentDecisionData({...state,phrases:[]},'b:g','rejected'),/newer edits/);
});

test('cached v1 packages still import cuts and reject v2 operations',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rescript-v1-'));
  try{
    const data=source(),doc={format:'rescript-project' as const,version:1 as const,id:data.id,revision:1,createdAt:1,updatedAt:1,media:{path:'/source.mp4',name:'source.mp4',size:1,modifiedAt:1,fingerprint:'f'},data};
    const file=path.join(dir,'legacy.rescript-ai'),cache=path.join(dir,'cache'),bundle=await exportAgentPackage(doc,cache,file);
    bundle.version=1;await fs.writeFile(path.join(cache,bundle.packageId+'.json'),JSON.stringify(bundle));
    bundle.proposals=[{id:'mark',type:'mark',start:5,end:6,reason:'Repeat'}];await fs.writeFile(file,JSON.stringify(bundle));
    const draft=await importAgentPackage(file,cache);assert.equal(draft.data.manualCuts!.length,2);
    bundle.proposals=[correction];await fs.writeFile(file,JSON.stringify(bundle));await assert.rejects(importAgentPackage(file,cache),/Version 1/);
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});
