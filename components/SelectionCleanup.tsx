"use client";
import {Scissors,TextCursorInput,Merge} from 'lucide-react';
import type {MenuAction} from './ActionMenu';
import {useEditorStore} from '@/lib/store';
import {getCutRanges} from '@/lib/edits';
import {transcriptBlocks} from '@/lib/transcript-structure';
import {selectedFillers,selectedTextGaps} from '@/lib/selection-cleanup';

/** Same selection-only operations in both text surfaces. Counts never inspect the full video for matches. */
export function selectionCleanupActions(f:(text:string)=>string):MenuAction[]{
 const s=useEditorStore.getState(),ids=s.selectedWordIds,ready=s.status==='ready';
 const fillers=selectedFillers(s.words,ids),gaps=selectedTextGaps(s.words,ids,transcriptBlocks(s.words,getCutRanges(s.words,s.duration,s.manualCuts),s.sceneBoundaries,s.duration));
 const count=(label:string,n:number)=>f(label)+' · '+(n?String(n):f('No matches'));
 return [
  {id:'remove-transcript',group:f('Selected text'),label:f('Remove from transcript'),icon:<TextCursorInput size={13}/>,disabled:!ready||!ids.length,run:()=>s.removeTranscriptWords(ids)},
  {id:'mark-text',group:f('Selected text'),label:f('Mark for deletion'),icon:<Scissors size={13}/>,shortcut:'Delete',disabled:!ready||!ids.length,run:()=>s.deleteWords(ids)},
  {id:'remove-selected-fillers',group:f('Filler words · selection only'),label:count('Remove fillers from transcript',fillers.length),icon:<TextCursorInput size={13}/>,disabled:!ready||!fillers.length,run:()=>s.removeTranscriptWords(fillers)},
  {id:'mark-selected-fillers',group:f('Filler words · selection only'),label:count('Mark fillers for deletion',fillers.length),icon:<Scissors size={13}/>,disabled:!ready||!fillers.length,run:()=>s.deleteWords(fillers)},
  {id:'close-selected-gaps',group:f('Transcript gaps · selection only'),label:count('Close text gaps',gaps.length),title:f('Extend text blocks only; keep audio and video'),icon:<Merge size={13}/>,disabled:!ready||!gaps.length,run:()=>s.closeSelectedTextGaps()},
  {id:'mark-selected-gaps',group:f('Transcript gaps · selection only'),label:count('Mark gaps for deletion',gaps.length),icon:<Scissors size={13}/>,disabled:!ready||!gaps.length,run:()=>s.cutRanges(gaps)},
 ];
}
