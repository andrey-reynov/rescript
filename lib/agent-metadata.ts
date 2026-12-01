import type {ProjectData} from '../electron/project-files';
import {validateAgentInstructions} from './agent-handoff';

/** Validate optional v2 metadata without rewriting old project snapshots. */
export function validateAgentProjectMetadata(data:ProjectData){
  if(data.agentInstructions)validateAgentInstructions(data.agentInstructions,data.duration);
  const validFeedback=(rows:unknown)=>{
    if(!Array.isArray(rows)||rows.some(f=>!f||typeof f.id!=='string'||!f.id||!Number.isFinite(f.at)||typeof f.comment!=='string'||(f.rating!==undefined&&!['up','down'].includes(f.rating))))throw Error('Invalid decision feedback.');
  };
  if(data.decisionFeedback!==undefined){
    if(!data.decisionFeedback||typeof data.decisionFeedback!=='object'||Array.isArray(data.decisionFeedback))throw Error('Invalid decision feedback ledger.');
    Object.values(data.decisionFeedback).forEach(validFeedback);
  }
  if(data.markers!==undefined){
    if(!Array.isArray(data.markers))throw Error('Invalid project notes.');
    const ids=new Set<string>();
    for(const marker of data.markers){
      if(!marker||typeof marker.id!=='string'||!marker.id||ids.has(marker.id)||typeof marker.name!=='string'||typeof marker.description!=='string'||!Number.isFinite(marker.time)||marker.time<0||marker.time>data.duration||(marker.end!==undefined&&(!Number.isFinite(marker.end)||marker.end<marker.time||marker.end>data.duration))||(marker.editLocked!==undefined&&typeof marker.editLocked!=='boolean'))throw Error('Invalid project note.');
      ids.add(marker.id);
      if(marker.feedback!==undefined)validFeedback(marker.feedback);
      const d=marker.decision;if(!d)continue;
      if(typeof d.id!=='string'||!d.id||typeof d.summary!=='string'||typeof d.details!=='string'||!Array.isArray(d.evidence)||d.evidence.some(e=>typeof e!=='string')||(d.kind!==undefined&&!['mark','correct','group','review'].includes(d.kind))||(d.status!==undefined&&!['pending','accepted','rejected'].includes(d.status)))throw Error('Invalid agent decision.');
      if(d.changes!==undefined&&(!Array.isArray(d.changes)||d.changes.some(c=>!c||!Number.isInteger(c.wordId)||typeof c.before!=='string'||typeof c.after!=='string'||!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start<0||c.end<c.start||c.end>data.duration)))throw Error('Invalid caption change provenance.');
    }
  }
  for(const value of data.words){const word=value as {agentCorrectionId?:unknown};if(word?.agentCorrectionId!==undefined&&typeof word.agentCorrectionId!=='string')throw Error('Invalid caption decision reference.');}
}
