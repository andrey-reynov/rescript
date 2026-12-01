import type {ProjectData} from '../electron/project-files';
import type {ManualCut, Word} from './types';

export interface AgentHint {
  id: string;
  start: number;
  end: number;
  name: string;
  comment: string;
  protected: boolean;
  editLocked?: boolean;
}
export interface AgentInstructions {
  brief: string;
  scope: 'annotated' | 'whole';
  /** Explicit creator consent; external proposals cannot enable it. */
  allowNeutralization?: boolean;
  hints: AgentHint[];
}
export const emptyAgentInstructions = (): AgentInstructions => ({brief:'',scope:'annotated',hints:[]});
export interface CutProposal {
  id: string;
  type: 'mark';
  start: number;
  end: number;
  reason: string;
  details?: string;
  evidence?: string[];
}
export function validateAgentInstructions(value: AgentInstructions, duration: number): void {
  if(!value || typeof value.brief!=='string' || !['annotated','whole'].includes(value.scope) || !Array.isArray(value.hints) || value.hints.length>10000)
    throw Error('Invalid agent instructions.');
  if(value.allowNeutralization!==undefined&&typeof value.allowNeutralization!=='boolean')throw Error('Invalid neutralization permission.');
  const ids = new Set<string>();
  for(const hint of value.hints) {
    if(!hint || typeof hint.id!=='string' || !hint.id || ids.has(hint.id) || typeof hint.name!=='string' || typeof hint.comment!=='string' || typeof hint.protected!=='boolean') throw Error('Invalid or duplicate agent hint.');
    if(hint.editLocked!==undefined&&typeof hint.editLocked!=='boolean')throw Error('Invalid annotation lock.');
    ids.add(hint.id);
    if(!Number.isFinite(hint.start)||!Number.isFinite(hint.end)||hint.start<0||hint.end<hint.start||hint.end>duration || (hint.protected && hint.start===hint.end)) throw Error('Invalid agent hint range. Protection requires a region.');
  }
}
export function covered(start:number,end:number,hints:AgentHint[]) {
  let cursor=start;
  for(const hint of [...hints].filter(h=>h.comment.trim() && !h.protected).sort((a,b)=>a.start-b.start)) {
    if(hint.end<=cursor)continue;
    if(hint.start>cursor)break;
    cursor=Math.max(cursor,hint.end);
    if(cursor>=end)return true;
  }
  return false;
}
/** Strict, atomic first-version contract: only source-time media deletion marks. */
export function applyCutProposals(data:ProjectData, proposals:CutProposal[], batchId:string):ProjectData {
  const instructions=data.agentInstructions ?? emptyAgentInstructions();
  validateAgentInstructions(instructions,data.duration);
  if(!Array.isArray(proposals)||proposals.length>10000)throw Error('Invalid proposal list (maximum 10000).');
  const cuts=(data.manualCuts??[]) as ManualCut[];
  const ids=new Set<string>();
  let nextId=cuts.reduce((n,c)=>Math.max(n,c.id+1),1);
  const additions:ManualCut[]=[];
  for(const p of proposals) {
    if(!p || p.type!=='mark' || typeof p.id!=='string' || !p.id || ids.has(p.id) || typeof p.reason!=='string' || !p.reason.trim() || (p.details!==undefined&&typeof p.details!=='string') || (p.evidence!==undefined&&(!Array.isArray(p.evidence)||p.evidence.some(e=>typeof e!=='string'))))throw Error('Invalid proposal. Version 1 only supports marks with a reason and unique ID.');
    ids.add(p.id);
    if(!Number.isFinite(p.start)||!Number.isFinite(p.end)||p.start<0||p.end<=p.start||p.end>data.duration)throw Error('Invalid proposal source range.');
    if(instructions.hints.some(h=>h.protected && h.start<p.end && h.end>p.start) || (data.markers??[]).some(m=>m.locked && m.end!==undefined && m.time<p.end && m.end>p.start))throw Error('Proposal intersects a protected region.');
    if(instructions.scope==='annotated'&&!covered(p.start,p.end,instructions.hints))throw Error('Proposal is outside regions with instructions.');
    const proposalId=`${batchId}:${p.id}`;
    if(cuts.some(c=>c.agent?.proposalId===proposalId))throw Error('Proposal already applied.');
    additions.push({id:nextId++,start:p.start,end:p.end,agent:{proposalId,reason:p.reason,details:p.details??'',evidence:p.evidence??[],status:'pending'}});
  }
  return {...structuredClone(data),manualCuts:[...structuredClone(cuts),...additions]};
}
export function reviewAgentCut(cuts:ManualCut[],proposalId:string,status:'accepted'|'rejected'|'pending'):ManualCut[] {
  return cuts.map(c=>c.agent?.proposalId===proposalId?{...c,agent:{...c.agent,status}}:c);
}
/** Derived reading aid only; JSON word IDs and source seconds remain authoritative. */
export function readableAgentTranscript(data:ProjectData):string {
  const words=data.words as Word[];
  const lines=[`# ${data.name}`, '', 'Source seconds. Original word IDs and timings are authoritative; return validated proposals, never edit the snapshot.', ''];
  let block:Word[]=[];
  const flush=()=>{if(!block.length)return;lines.push(`[${block[0].start.toFixed(3)}–${Math.max(...block.map(w=>w.end)).toFixed(3)}] IDs ${block.map(w=>w.id).join(', ')}: ${block.map(w=>w.text).join(' ')}`);block=[];};
  const boundaries=[...((data.sceneBoundaries??[]) as Array<{time:number}>)].sort((a,b)=>a.time-b.time);let boundary=0;
  for(const word of words) {
    let crossed=false;while(boundary<boundaries.length&&boundaries[boundary].time<=word.start){crossed=true;boundary++;}
    const last=block.at(-1);
    if(last&&(crossed||word.start-last.end>1.2||last.speaker!==word.speaker||block.length>=80))flush();
    block.push(word);
  }
  flush();return lines.join('\n');
}
