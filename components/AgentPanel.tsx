"use client";
import {useEditorStore} from '@/lib/store';
import {addNote,selectNote} from './notes-navigation';
import {openAgentDecision} from './AgentDecisionDialog';
export {default} from './NotesPanel';

/** Existing timeline callers continue to work after AI and Markers become Notes. */
export function addAgentHint(start:number,end:number){addNote(start,end);}
export function selectAgentItem(id:string){
  const state=useEditorStore.getState();
  const marker=state.markers.find(note=>note.id===id||note.decision?.id===id);
  if(marker){selectNote(marker.id);if(marker.decision)openAgentDecision(marker.decision.id);return;}
  selectNote(id,'hint');
  if(state.manualCuts.some(cut=>cut.agent?.proposalId===id))openAgentDecision(id);
}
