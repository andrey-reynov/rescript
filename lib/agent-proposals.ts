import type {ProjectData} from '../electron/project-files';
import type {AgentDecisionRecord,AgentTextChange,DecisionFeedbackLedger,ManualCut,ProjectMarker,SceneBoundary,Word} from './types';
import {applyCutProposals,covered,emptyAgentInstructions,validateAgentInstructions,type CutProposal} from './agent-handoff';
import {getCutRanges} from './edits';
import {groupPhrase,transcriptBlocks} from './transcript-structure';

type Explanation={id:string;reason:string;details?:string;evidence?:string[]};
export type AgentProposal = CutProposal
  | (Explanation & {type:'group';wordIds:number[]})
  | (Explanation & {type:'correct';changes:Array<{wordId:number;before:string;after:string}>;intent?:'spelling'|'punctuation'|'neutralization'})
  | (Explanation & {type:'review';start:number;end:number});

export function assertAgentRange(data:ProjectData,start:number,end:number,editing=true){
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>data.duration)throw Error('Invalid proposal source range.');
  if(!editing)return;
  const instructions=data.agentInstructions??emptyAgentInstructions();
  if(instructions.hints.some(h=>h.protected&&h.start<end&&h.end>start)||(data.markers??[]).some(m=>m.locked&&m.end!==undefined&&m.time<end&&m.end>start))throw Error('Proposal intersects a protected region.');
  const context=[...instructions.hints,...(data.markers??[]).filter(m=>m.author!=='agent'&&!m.locked&&m.end!==undefined).map(m=>({id:m.id,start:m.time,end:m.end!,name:m.name,comment:m.description,protected:false}))];
  if(instructions.scope==='annotated'&&!covered(start,end,context))throw Error('Proposal is outside regions with instructions.');
}

/** External v2 results are one transaction against an immutable export snapshot. */
export function applyAgentProposals(data:ProjectData,proposals:AgentProposal[],batchId:string):ProjectData{
  validateAgentInstructions(data.agentInstructions??emptyAgentInstructions(),data.duration);
  if(!Array.isArray(proposals)||proposals.length>10000)throw Error('Invalid proposal list (maximum 10000).');
  if(typeof batchId!=='string'||!batchId)throw Error('Invalid batch ID.');
  let next=structuredClone(data);
  const ids=new Set<string>();
  for(const proposal of proposals){
    if(!proposal||typeof proposal.id!=='string'||!proposal.id||ids.has(proposal.id)||typeof proposal.reason!=='string'||!proposal.reason.trim()||(proposal.details!==undefined&&typeof proposal.details!=='string')||(proposal.evidence!==undefined&&(!Array.isArray(proposal.evidence)||proposal.evidence.some(e=>typeof e!=='string'))))throw Error('Invalid proposal: use unique IDs and a reason.');
    ids.add(proposal.id);const id=`${batchId}:${proposal.id}`;
    if((next.markers??[]).some(m=>m.decision?.id===id||m.id===`decision:${id}`)||(next.manualCuts as ManualCut[]??[]).some(c=>c.agent?.proposalId===id))throw Error('Proposal already applied.');
    const decision:AgentDecisionRecord={id,summary:proposal.reason,details:proposal.details??'',evidence:proposal.evidence??[],kind:proposal.type,status:'pending'};
    let start:number,end:number;
    if(proposal.type==='mark'||proposal.type==='review'){
      start=proposal.start;end=proposal.end;assertAgentRange(next,start,end,proposal.type==='mark');
      if(proposal.type==='mark'){
        // Scope was validated against unified creator notes above. The legacy cut
        // engine still validates hard protections and preserves existing marks.
        const instructions=next.agentInstructions;
        next=applyCutProposals({...next,agentInstructions:{...(instructions??emptyAgentInstructions()),scope:'whole'}},[proposal],batchId);
        next.agentInstructions=instructions;
      }
    }else if(proposal.type==='correct'){
      if(!Array.isArray(proposal.changes)||!proposal.changes.length||proposal.changes.length>10000)throw Error('Provide caption changes with before/after text.');
      if(proposal.intent!==undefined&&!['spelling','punctuation','neutralization'].includes(proposal.intent))throw Error('Invalid correction intent.');
      if(proposal.intent==='neutralization'&&!next.agentInstructions?.allowNeutralization)throw Error('Neutral wording requires explicit creator permission.');
      const words=next.words as Word[],byId=new Map(words.map(w=>[w.id,w])),seen=new Set<number>(),changes:AgentTextChange[]=[];
      for(const change of proposal.changes){
        if(!change||!Number.isInteger(change.wordId)||seen.has(change.wordId)||typeof change.before!=='string'||typeof change.after!=='string'||!change.after.trim())throw Error('Invalid caption change. Use unique word IDs and non-empty text.');
        seen.add(change.wordId);const word=byId.get(change.wordId);
        if(!word||word.transcriptRemoved||word.text!==change.before)throw Error('Caption text changed or word is missing. Read the current project again.');
        assertAgentRange(next,word.start,word.end);
        changes.push({wordId:word.id,before:word.text,after:change.after.trim(),start:word.start,end:word.end,previousCorrection:structuredClone(word.correction),previousAgentCorrectionId:word.agentCorrectionId});
      }
      start=Math.min(...changes.map(c=>c.start));end=Math.max(...changes.map(c=>c.end));
      const changesById=new Map(changes.map(c=>[c.wordId,c]));
      next.words=words.map(word=>{const change=changesById.get(word.id);return change?{...word,text:change.after,agentCorrectionId:id,correction:word.correction??{sourceWordIds:[word.id],sourceStart:word.start,sourceEnd:word.end,originalText:word.text,timing:'approximate' as const}}:word;});
      decision.changes=changes;decision.wordIds=changes.map(c=>c.wordId);decision.intent=proposal.intent??'spelling';
    }else if(proposal.type==='group'){
      if(!Array.isArray(proposal.wordIds)||proposal.wordIds.length<2||new Set(proposal.wordIds).size!==proposal.wordIds.length||proposal.wordIds.some(id=>!Number.isInteger(id)))throw Error('Provide unique phrase word IDs.');
      const words=next.words as Word[],selected=new Set(proposal.wordIds),members=words.filter(w=>selected.has(w.id));
      if(members.length!==selected.size)throw Error('Unknown phrase word ID.');
      const affected=new Set([...proposal.wordIds,...(next.phrases??[]).filter(g=>g.wordIds.some(id=>selected.has(id))).flatMap(g=>g.wordIds)]);
      words.filter(w=>affected.has(w.id)).forEach(w=>assertAgentRange(next,w.start,w.end));
      start=Math.min(...members.map(w=>w.start));end=Math.max(...members.map(w=>w.end));
      const previousGroups=next.phrases??[],affectedGroups=new Set(previousGroups.filter(g=>g.wordIds.some(id=>selected.has(id))).map(g=>g.id));
      next.phrases=groupPhrase(words,next.phrases??[],proposal.wordIds,transcriptBlocks(words,getCutRanges(words,next.duration,(next.manualCuts??[]) as ManualCut[]),(next.sceneBoundaries??[]) as SceneBoundary[],next.duration),`agent:${id}`);
      decision.wordIds=proposal.wordIds;decision.phraseChange={before:previousGroups.filter(g=>affectedGroups.has(g.id)),after:next.phrases.filter(g=>affectedGroups.has(g.id)||g.id===`agent:${id}`)};
    }else throw Error('Unsupported agent proposal type.');
    const marker:ProjectMarker={id:`decision:${id}`,time:start,end,name:proposal.reason,description:proposal.details??'',author:'agent',decision};
    next.markers=[...(next.markers??[]),marker].sort((a,b)=>a.time-b.time);
  }
  return next;
}

/** Review is independent of creator feedback. Corrected words are restored only
 * if their current text/timing/provenance still matches this exact decision. */
export function reviewAgentDecisionData<T extends {words:Word[];manualCuts:ManualCut[];markers:ProjectMarker[];phrases?:import('./transcript-schema').PhraseGroup[]}>(data:T,id:string,status:'pending'|'accepted'|'rejected'):T{
  if(!['pending','accepted','rejected'].includes(status))throw Error('Invalid decision status.');
  const marker=data.markers.find(m=>m.decision?.id===id),decision=marker?.decision;
  const cuts=data.manualCuts.filter(c=>c.agent?.proposalId===id);
  if(!decision&&!cuts.length)throw Error('Agent decision no longer exists.');
  if(marker?.editLocked)throw Error('Unlock this note before changing its decision.');
  let words=data.words;
  if(decision?.kind==='correct'&&(decision.status==='rejected')!==(status==='rejected')){
    const rejecting=status==='rejected',changes=decision.changes??[],byId=new Map(words.map(w=>[w.id,w]));
    for(const c of changes){const w=byId.get(c.wordId);if(!w||w.text!==(rejecting?c.after:c.before)||w.start!==c.start||w.end!==c.end||w.agentCorrectionId!==(rejecting?id:c.previousAgentCorrectionId))throw Error('Caption has newer edits. Undo them first or correct the text manually.');}
    const changesById=new Map(changes.map(c=>[c.wordId,c]));
    words=words.map(w=>{const c=changesById.get(w.id);if(!c)return w;return {...w,text:rejecting?c.before:c.after,agentCorrectionId:rejecting?c.previousAgentCorrectionId:id,correction:rejecting?c.previousCorrection:(w.correction??{sourceWordIds:[w.id],sourceStart:w.start,sourceEnd:w.end,originalText:c.before,timing:'approximate'})};});
  }
  let phrases=data.phrases;
  if(decision?.kind==='group'&&(decision.status==='rejected')!==(status==='rejected')){
    const change=decision.phraseChange;if(!change)throw Error('Use Ungroup for this older phrase decision.');
    const rejecting=status==='rejected',expected=rejecting?change.after:change.before,replacement=rejecting?change.before:change.after;
    const affected=new Set([...change.before,...change.after].map(g=>g.id)),current=(phrases??[]).filter(g=>affected.has(g.id));
    const serialized=(groups:typeof expected)=>JSON.stringify([...groups].sort((a,b)=>a.id.localeCompare(b.id)));
    if(serialized(current)!==serialized(expected))throw Error('Phrase has newer edits. Undo them first or ungroup manually.');
    phrases=[...(phrases??[]).filter(g=>!affected.has(g.id)),...structuredClone(replacement)];
  }
  return {...data,words,...(phrases?{phrases}:{}),manualCuts:data.manualCuts.map(c=>c.agent?.proposalId===id?{...c,agent:{...c.agent,status}}:c),markers:data.markers.map(m=>m.decision?.id===id?{...m,decision:{...m.decision,status}}:m)};
}

/** Retain legacy marker feedback when upgrading without tying it to edit history. */
export function collectDecisionFeedback(markers:ProjectMarker[],ledger:DecisionFeedbackLedger={}):DecisionFeedbackLedger{
  const next=structuredClone(ledger);
  for(const marker of markers){if(!marker.feedback?.length)continue;const key=marker.decision?.id??marker.id,rows=Object.hasOwn(next,key)?next[key]:[];next[key]=[...rows,...marker.feedback.filter(f=>!rows.some(r=>r.id===f.id))];}
  return next;
}
