import type {ManualCut, ProjectMarker, Word} from './types';
import type {ProjectData} from '../electron/project-files';
import {addManualCut, restoreRangesResult, getCutRanges} from './edits';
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
  | {type: 'correct'; wordId: number; text: string}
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
    if (markers.some(m => m.locked && m.end !== undefined && start < m.end && end > m.time))
      throw new Error('This operation intersects a locked region.');
  };
  const decisions = markers.filter(m => m.author === 'agent').flatMap(m => m.decision ? [m.decision.id] : []);
  if (decisions.includes(batch.decision.id)) throw new Error('Decision already applied. Read its existing result before continuing.');
  const touched: Array<{start: number; end: number}> = [];
  for (const op of batch.operations) {
    if (op.type === 'mark' || op.type === 'restore') {
      protect(op.start, op.end);
      touched.push(op);
      if (op.type === 'mark') {
        const added = addManualCut(cuts, op.start, op.end, nextId);
        cuts = added.cuts; nextId = added.nextId;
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
      words = words.map(w => !ids.includes(w.id) ? w : op.type === 'correct' ? {
        ...w, text: op.text.trim(), correction: w.correction ?? {sourceWordIds: [w.id], sourceStart: w.start, sourceEnd: w.end, originalText: w.text, timing: 'approximate'},
      } : {...w, transcriptRemoved: op.type === 'hide-text'});
    } else if (op.type === 'group') {
      if(!op.id || (next.phrases??[]).some(g=>g.id===op.id))throw new Error('Use a new phrase ID.');
      if(!Array.isArray(op.wordIds)||new Set(op.wordIds).size!==op.wordIds.length)throw new Error('Provide unique word IDs.');
      const affected=new Set([...op.wordIds,...(next.phrases??[]).filter(g=>g.wordIds.some(id=>op.wordIds.includes(id))).flatMap(g=>g.wordIds)]);
      words.filter(w=>affected.has(w.id)).forEach(w=>{protect(w.start,w.end);touched.push(w);});
      if(op.wordIds.some(id=>!words.some(w=>w.id===id)))throw new Error('Unknown word ID.');
      next.phrases=groupPhrase(words,next.phrases??[],op.wordIds,transcriptBlocks(words,getCutRanges(words,data.duration,cuts),(next.sceneBoundaries??[]) as SceneBoundary[],data.duration),op.id);
    } else if (op.type === 'revise-note') {
      const index=markers.findIndex(m=>m.id===op.id), old=markers[index];
      if(!old||old.author!=='agent'||old.locked)throw new Error('Only unlocked agent notes can be revised.');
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
    name: batch.decision.summary, description: '', author: 'agent', decision: structuredClone(batch.decision)});
  return {...next, words, manualCuts: cuts, markers: markers.sort((a, b) => a.time - b.time)};
}
