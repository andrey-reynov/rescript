import type {AgentTextChange, ManualCut, ProjectMarker, Word} from './types';
import type {ProjectData} from '../electron/project-files';
import {restoreRangesResult, getCutRanges} from './edits';
import {groupPhrase, transcriptBlocks} from './transcript-structure';
import type {SceneBoundary} from './types';

export interface AgentDecision {
  id: string;
  summary: string;
  details: string;
  evidence: string[];
}
export type AgentOperation =
  | {type: 'mark' | 'restore'; start: number; end: number}
  | {type: 'correct'; wordId: number; text: string; before?:string; intent?:'spelling'|'punctuation'|'neutralization'}
  | {type:'review';start:number;end:number}
  | {type: 'hide-text' | 'show-text'; wordIds: number[]}
  | {type: 'group'; id: string; wordIds: number[]}
  | {type: 'revise-note'; id: string; name: string; description: string; time: number; end?: number}
  | {type: 'note'; marker: ProjectMarker};
export interface AgentBatch {
  expectedRevision: number;
  decision: AgentDecision;
  operations: AgentOperation[];
}

function range(start: number, end: number, duration: number) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > duration)
    throw new Error('Invalid source range. Use source seconds within the recording.');
}

/** Pure transaction: validation failure leaves the caller's project untouched. */
export function applyAgentBatch(data: ProjectData, revision: number, batch: AgentBatch): ProjectData {
  if (!batch || batch.expectedRevision !== revision) throw new Error('Project revision changed. Read the current project again.');
  if (!batch.decision?.id || !batch.decision.summary?.trim() || !Array.isArray(batch.decision.evidence) || typeof batch.decision.details !== 'string')
    throw new Error('Provide a decision ID, summary, details and evidence references.');
  if (!Array.isArray(batch.operations) || !batch.operations.length || batch.operations.length > 1000) throw new Error('Provide between 1 and 1000 operations.');
  const next = structuredClone(data);
  let words = next.words as Word[];
  let cuts = (next.manualCuts ?? []) as ManualCut[];
  let nextId = cuts.reduce((n, cut) => Math.max(n, cut.id + 1), 1);
  const markers = next.markers ?? [];
  for (const marker of markers) {
    if (marker.locked) {
      if (marker.end === undefined) throw new Error('A locked marker must have a valid region. Repair it in ReScript.');
      range(marker.time, marker.end, data.duration);
    }
  }
  const protect = (start: number, end: number) => {
    range(start, end, data.duration);
    if (markers.some(m => m.locked && m.end !== undefined && start < m.end && end > m.time)||(next.agentInstructions?.hints??[]).some(h=>h.protected&&start<h.end&&end>h.start))
      throw new Error('This operation intersects a locked region.');
  };
  const decisions = markers.filter(m => m.author === 'agent').flatMap(m => m.decision ? [m.decision.id] : []);
  if (decisions.includes(batch.decision.id)) throw new Error('Decision already applied. Read its existing result before continuing.');
  const touched: Array<{start: number; end: number}> = [];
  const changes:AgentTextChange[]=[];
  for (const op of batch.operations) {
    if (op.type === 'mark' || op.type === 'restore') {
      protect(op.start, op.end);
      touched.push(op);
      if (op.type === 'mark') {
        cuts=[...cuts,{id:nextId++,start:op.start,end:op.end,agent:{proposalId:batch.decision.id,reason:batch.decision.summary,details:batch.decision.details,evidence:batch.decision.evidence,status:'pending'}}];
      } else {
        const result = restoreRangesResult(words, cuts, [op], nextId);
        if (result) {
          result.words.forEach((w, i) => { if (w.deleted !== words[i].deleted) protect(w.start, w.end); });
          words = result.words; cuts = result.manualCuts; nextId = result.nextCutId;
        }
      }
    } else if (op.type === 'correct' || op.type === 'hide-text' || op.type === 'show-text') {
      const ids = op.type === 'correct' ? [op.wordId] : op.wordIds;
      if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length) throw new Error('Provide unique word IDs.');
      const selected = words.filter(w => ids.includes(w.id));
      if (selected.length !== ids.length) throw new Error('Unknown word ID. Read the transcript again.');
      selected.forEach(w => { protect(w.start, w.end); touched.push(w); });
      if (op.type === 'correct' && (typeof op.text !== 'string' || !op.text.trim())) throw new Error('Correction cannot be empty. Use hide-text to remove written text.');
      if(op.type==='correct'){
        const word=selected[0];if(op.before!==undefined&&op.before!==word.text)throw Error('Caption text changed. Read the current project again.');
        if(op.intent!==undefined&&!['spelling','punctuation','neutralization'].includes(op.intent))throw Error('Invalid correction intent.');
        if(op.intent==='neutralization'&&!next.agentInstructions?.allowNeutralization)throw Error('Neutral wording requires explicit creator permission.');
        changes.push({wordId:word.id,before:word.text,after:op.text.trim(),start:word.start,end:word.end,previousCorrection:structuredClone(word.correction),previousAgentCorrectionId:word.agentCorrectionId});
      }
      words = words.map(w => !ids.includes(w.id) ? w : op.type === 'correct' ? {
        ...w, text: op.text.trim(), agentCorrectionId:batch.decision.id, correction: w.correction ?? {sourceWordIds: [w.id], sourceStart: w.start, sourceEnd: w.end, originalText: w.text, timing: 'approximate'},
      } : {...w, transcriptRemoved: op.type === 'hide-text'});
    } else if (op.type === 'group') {
      if(!op.id || (next.phrases??[]).some(g=>g.id===op.id))throw new Error('Use a new phrase ID.');
      if(!Array.isArray(op.wordIds)||new Set(op.wordIds).size!==op.wordIds.length)throw new Error('Provide unique word IDs.');
      const affected=new Set([...op.wordIds,...(next.phrases??[]).filter(g=>g.wordIds.some(id=>op.wordIds.includes(id))).flatMap(g=>g.wordIds)]);
      words.filter(w=>affected.has(w.id)).forEach(w=>{protect(w.start,w.end);touched.push(w);});
      if(op.wordIds.some(id=>!words.some(w=>w.id===id)))throw new Error('Unknown word ID.');
      next.phrases=groupPhrase(words,next.phrases??[],op.wordIds,transcriptBlocks(words,getCutRanges(words,data.duration,cuts),(next.sceneBoundaries??[]) as SceneBoundary[],data.duration),op.id);
    } else if(op.type==='review'){
      range(op.start,op.end,data.duration);touched.push(op);
    } else if (op.type === 'revise-note') {
      const index=markers.findIndex(m=>m.id===op.id), old=markers[index];
      if(!old||old.author!=='agent'||old.locked||old.editLocked)throw new Error('Only unlocked agent notes can be revised.');
      if(typeof op.name!=='string'||typeof op.description!=='string'||!Number.isFinite(op.time)||op.time<0||op.time>data.duration)throw new Error('Invalid note.');
      if(op.end!==undefined&&op.end!==op.time)range(op.time,op.end,data.duration);
      markers[index]={...old,time:op.time,end:op.end===op.time?undefined:op.end,name:op.name,description:op.description,
        history:[...(old.history??[]),{time:old.time,end:old.end,name:old.name,description:old.description}]};
    } else if (op.type === 'note') {
      const m = op.marker;
      if (!m || typeof m.id !== 'string' || !m.id || markers.some(x => x.id === m.id) ||
          typeof m.name !== 'string' || typeof m.description !== 'string' || !Number.isFinite(m.time) || m.time < 0 || m.time > data.duration)
        throw new Error('Invalid or duplicate marker.');
      if (m.end !== undefined && m.end !== m.time) range(m.time, m.end, data.duration);
      // External agents can annotate, but cannot grant themselves protections or human approval.
      markers.push({id: m.id, time: m.time, ...(m.end === undefined || m.end === m.time ? {} : {end: m.end}), name: m.name, description: m.description, author: 'agent'});
    } else throw new Error('Unsupported agent operation.');
  }
  const decisionMarkerId = `decision:${batch.decision.id}`;
  if (markers.some(m => m.id === decisionMarkerId)) throw new Error('Decision marker ID already exists.');
  markers.push({id: decisionMarkerId, time: touched.length ? Math.min(...touched.map(r => r.start)) : 0,
    ...(touched.length ? {end: Math.max(...touched.map(r => r.end))} : {}),
    name: batch.decision.summary, description: '', author: 'agent', decision: {...structuredClone(batch.decision),kind:changes.length?'correct':batch.operations.some(op=>op.type==='mark')?'mark':batch.operations.every(op=>op.type==='group')?'group':batch.operations.some(op=>op.type==='review')?'review':undefined,status:'pending',...(batch.operations.every(op=>op.type==='group')?{phraseChange:{before:structuredClone(data.phrases??[]),after:structuredClone(next.phrases??[])}}:{}),...(changes.length?{changes,wordIds:changes.map(c=>c.wordId)}:{})}});
  return {...next, words, manualCuts: cuts, markers: markers.sort((a, b) => a.time - b.time)};
}
