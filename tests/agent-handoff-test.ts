import {test} from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {applyCutProposals,emptyAgentInstructions,reviewAgentCut,type CutProposal} from '../lib/agent-handoff';
import {exportAgentPackage,importAgentPackage} from '../electron/agent-handoff-files';
import {getCutRanges,addManualCut,shrinkManualCuts} from '../lib/edits';
import type {ManualCut,Word} from '../lib/types';
import type {ProjectData,ProjectDocument} from '../electron/project-files';
const project=():ProjectData=>({id:'p',name:'VOD',mediaKind:'video',duration:30,source:'base',transcriptLanguage:'ru',showDeleted:true,words:[{id:1,text:'пример',start:1,end:2,speaker:0,deleted:false}],manualCuts:[{id:1,start:2,end:4}],agentInstructions:{...emptyAgentInstructions(),hints:[{id:'h',start:0,end:20,name:'Intro',comment:'Shorten repetitions',protected:false},{id:'lock',start:10,end:11,name:'Keep',comment:'',protected:true}]}});
const proposal=(start=1,end=3):CutProposal=>({id:'one',type:'mark',start,end,reason:'Repeated thought'});
test('agent rejection restores only agent contribution; words and originals unchanged',()=>{
 const source=project(),before=structuredClone(source),next=applyCutProposals(source,[proposal()],'batch');const cuts=next.manualCuts as ManualCut[];
 assert.deepEqual(source,before);assert.deepEqual(next.words,source.words);assert.deepEqual(getCutRanges(next.words as Word[],30,cuts),[{start:1,end:4}]);
 assert.deepEqual(getCutRanges(next.words as Word[],30,reviewAgentCut(cuts,'batch:one','rejected')),[{start:2,end:4}]);
 assert.equal(reviewAgentCut(cuts,'batch:one','accepted')[1].agent?.status,'accepted');
});
test('strict scope and protection, including short protected gaps and atomic failure',()=>{
 const source=project(),before=structuredClone(source);
 assert.throws(()=>applyCutProposals(source,[proposal(),{...proposal(9,12),id:'two'}],'b'),/protected/);assert.deepEqual(source,before);
 assert.throws(()=>applyCutProposals(source,[proposal(19,21)],'b'),/outside/);
 source.agentInstructions!.scope='whole';assert.doesNotThrow(()=>applyCutProposals(source,[proposal(21,23)],'b'));
 source.agentInstructions!.hints[1].end=10.1;
 const next=applyCutProposals(source,[proposal(9,10),{...proposal(10.1,12),id:'two'}],'b');
 assert.deepEqual(getCutRanges([],30,next.manualCuts as ManualCut[]),[{start:2,end:4},{start:9,end:10},{start:10.1,end:12}]);
});
test('v1 rejects text rewriting, duplicate IDs, invalid ranges and empty-comment scope',()=>{
 for(const p of [{...proposal(),type:'correct'},{...proposal(),end:Infinity},{...proposal(),reason:''}])assert.throws(()=>applyCutProposals(project(),[p as CutProposal],'b'));
 assert.throws(()=>applyCutProposals(project(),[proposal(),proposal()],'b'),/unique/);
 const source=project();source.agentInstructions!.hints[0].comment='';assert.throws(()=>applyCutProposals(source,[proposal()],'b'),/outside/);
});
test('manual additions preserve agent provenance and rejected cuts stay inactive',()=>{
 const next=applyCutProposals(project(),[proposal(5,9)],'b');let cuts=next.manualCuts as ManualCut[];
 cuts=addManualCut(cuts,8,12,3).cuts;assert.equal(cuts.filter(c=>c.agent).length,1);
 cuts=reviewAgentCut(cuts,'b:one','rejected');assert.deepEqual(getCutRanges([],30,cuts),[{start:2,end:4},{start:8,end:12}]);
 assert.equal(shrinkManualCuts(cuts,5,9,20).cuts.find(c=>c.agent)?.agent?.status,'rejected');
});
test('file round trip uses immutable snapshot, makes independent draft, preserves source and feedback',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rescript-handoff-'));
 try{
 const doc:ProjectDocument={format:'rescript-project',version:1,id:'p',revision:7,createdAt:1,updatedAt:2,media:{path:'/source.mp4',name:'source.mp4',size:1,modifiedAt:1,fingerprint:'f'},data:project()};
 const file=path.join(dir,'test.rescript-ai');const bundle=await exportAgentPackage(doc,path.join(dir,'cache'),file);
 bundle.proposals=[proposal()];bundle.responseNotes='Review gameplay separately';await fs.writeFile(file,JSON.stringify(bundle));
 const draft=await importAgentPackage(file,path.join(dir,'cache'));assert.notEqual(draft.id,doc.id);assert.equal(draft.id,draft.data.id);assert.equal(draft.revision,1);assert.deepEqual(draft.media,doc.media);assert.deepEqual(draft.data.words,doc.data.words);assert.equal(draft.data.agentResponseNotes,bundle.responseNotes);assert.equal(doc.data.manualCuts!.length,1);
 bundle.snapshot.data.words=[];await fs.writeFile(file,JSON.stringify(bundle));await assert.rejects(importAgentPackage(file,path.join(dir,'cache')),/snapshot/);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
