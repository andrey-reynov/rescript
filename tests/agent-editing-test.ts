import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyAgentBatch, type AgentBatch} from '../lib/agent-editing';
import type {ProjectData} from '../electron/project-files';
const project = (): ProjectData => ({id:'p', name:'VOD', mediaKind:'video', duration:20, source:'base', transcriptLanguage:'ru', showDeleted:true,
  words:[{id:1,text:'ээ',start:1,end:2,speaker:-1,deleted:false},{id:2,text:'пример',start:4,end:6,speaker:-1,deleted:true}],
  manualCuts:[{id:1,start:10,end:12}], markers:[{id:'lock',time:5,end:8,name:'Keep edit',description:'User instruction',locked:true}],
  phrases:[{id:'phrase',wordIds:[1,2]}]});
const batch = (operations: AgentBatch['operations']): AgentBatch => ({expectedRevision:3,decision:{id:'d1',summary:'Draft change',details:'Reviewed words.',evidence:['source:1-2']},operations});
test('transcript-only removal and correction preserve source media, timing and phrase identities',()=>{
  const original=project(); const before=structuredClone(original);
  const result=applyAgentBatch(original,3,batch([{type:'hide-text',wordIds:[1]},{type:'correct',wordId:1,text:'эм'}]));
  assert.deepEqual(original,before); assert.deepEqual(result.manualCuts,original.manualCuts); assert.deepEqual(result.phrases,original.phrases);
  assert.deepEqual(result.words[0],{...(original.words[0] as object),text:'эм',transcriptRemoved:true,agentCorrectionId:'d1',correction:{sourceWordIds:[1],sourceStart:1,sourceEnd:2,originalText:'ээ',timing:'approximate'}});
});
test('rejects stale revisions, malformed ranges and unknown words',()=>{
  assert.throws(()=>applyAgentBatch(project(),4,batch([{type:'mark',start:1,end:2}])),/revision/);
  assert.throws(()=>applyAgentBatch(project(),3,batch([{type:'mark',start:0,end:21}])),/range/);
  assert.throws(()=>applyAgentBatch(project(),3,batch([{type:'hide-text',wordIds:[99]}])),/word ID/);
});
test('locked region blocks edits; failed batch leaves input completely unchanged',()=>{
  const original=project(),before=structuredClone(original);
  assert.throws(()=>applyAgentBatch(original,3,batch([{type:'mark',start:1,end:2},{type:'restore',start:5,end:7}])),/locked/);
  assert.deepEqual(original,before);
  assert.throws(()=>applyAgentBatch(original,3,batch([{type:'correct',wordId:2,text:'test'}])),/locked/);
});
test('restoration cannot indirectly restore a word that extends into a lock',()=>{
  const original=project(); original.markers![0].time=5.99995;
  assert.throws(()=>applyAgentBatch(original,3,batch([{type:'restore',start:4,end:5.99995}])),/locked/);
});
test('decision provenance persists and replay is rejected',()=>{
  const result=applyAgentBatch(project(),3,batch([{type:'mark',start:13,end:15}]));
  const decision=result.markers?.find(m=>m.decision);
  assert.equal(decision?.author,'agent'); assert.equal(decision?.time,13); assert.equal(decision?.end,15);
  assert.throws(()=>applyAgentBatch(result,3,batch([{type:'mark',start:13,end:15}])),/already applied/);
});
test('agent notes cannot impersonate human feedback or grant a lock',()=>{
  const result=applyAgentBatch(project(),3,batch([{type:'note',marker:{id:'n',time:1,end:2,name:'Review',description:'Unclear',author:'human',locked:true,feedback:[{id:'f',at:1,rating:'up',comment:'approved'}]}}]));
  const note=result.markers?.find(m=>m.id==='n');
  assert.equal(note?.author,'agent'); assert.equal(note?.locked,undefined); assert.equal(note?.feedback,undefined);
});
test('note continuation retains creator feedback and earlier annotation versions',()=>{
  const original=project();
  original.markers!.push({id:'agent-note',time:10,end:12,name:'Before',description:'Old context',author:'agent',feedback:[{id:'feedback',at:1,rating:'down',comment:'Keep more context'}]});
  const result=applyAgentBatch(original,3,batch([{type:'revise-note',id:'agent-note',time:9,end:13,name:'After',description:'Expanded context'}]));
  const note=result.markers!.find(m=>m.id==='agent-note')!;
  assert.equal(note.feedback?.[0].comment,'Keep more context');assert.equal(note.history?.[0].name,'Before');assert.equal(note.time,9);
  assert.throws(()=>applyAgentBatch(original,3,batch([{type:'revise-note',id:'lock',time:1,end:2,name:'Change',description:''}])),/Only unlocked/);
});
test('grouping preserves timings and rejects changing a group crossing a lock',()=>{
  const original=project();original.words=[{id:1,text:'one',start:1,end:2,speaker:0,deleted:false},{id:2,text:'two',start:2,end:3,speaker:0,deleted:false}];original.phrases=[];
  const result=applyAgentBatch(original,3,batch([{type:'group',id:'new',wordIds:[1,2]}]));
  assert.deepEqual(result.words,original.words);assert.deepEqual(result.phrases,[{id:'new',wordIds:[1,2]}]);
  original.markers![0].time=2.5;
  assert.throws(()=>applyAgentBatch(original,3,batch([{type:'group',id:'new',wordIds:[1,2]}])),/locked/);
});
