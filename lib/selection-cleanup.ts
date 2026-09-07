import type {Word,TimeRange} from './types';
import type {TranscriptBlock} from './transcript-structure';
import {isFillerWord} from './fillers';

/** Only adjacent selected visible words in the same retained clip own an internal gap. */
export function selectedTextGaps(words:Word[],ids:number[],blocks:TranscriptBlock[]):(TimeRange&{leftId:number})[]{
 const hidden=words.filter(w=>w.transcriptRemoved);
 const selected=new Set(ids),gaps:(TimeRange&{leftId:number})[]=[];
 for(const block of blocks){
  if(block.kind!=='clip')continue;
  const visible=block.words.filter(w=>!w.transcriptRemoved).sort((a,b)=>a.start-b.start||a.id-b.id);
  let coveredEnd=block.start;
  for(let i=0;i<visible.length;i++){
   const right=visible[i],left=visible[i-1];
   if(left&&selected.has(left.id)&&selected.has(right.id)&&!left.deleted&&!right.deleted&&right.start>coveredEnd&&left.end>=coveredEnd){
    // Hidden text still has spoken source coverage; do not treat it as an empty gap.
    if(!hidden.some(w=>w.start<right.start&&w.end>coveredEnd))gaps.push({start:coveredEnd,end:right.start,leftId:left.id});
   }
   coveredEnd=Math.max(coveredEnd,right.end);
  }
 }
 return gaps;
}
export function selectedFillers(words:Word[],ids:number[]):number[]{
 const selected=new Set(ids);return words.filter(w=>selected.has(w.id)&&!w.transcriptRemoved&&isFillerWord(w.text)).map(w=>w.id);
}
