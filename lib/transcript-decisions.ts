import type {ManualCut,ProjectMarker,Word} from './types';
import type {TranscriptBlock} from './transcript-structure';

export interface TranscriptDecisionRange {id:string;start:number;end:number;kind:'cut'|'review'}
/** Removed transcript text can still contain speech in the original audio. */
export function sourceSpeechLookup(words:Word[]){
 const sorted=[...words].sort((a,b)=>a.start-b.start),maxEnds:number[]=[];
 sorted.forEach((word,index)=>maxEnds.push(Math.max(word.end,maxEnds[index-1]??-Infinity)));
 return (start:number,end:number)=>{let lo=0,hi=sorted.length;while(lo<hi){const mid=(lo+hi)>>>1;if(sorted[mid].start<end)lo=mid+1;else hi=mid;}return lo>0&&maxEnds[lo-1]>start;};
}
/** Index annotations once per edit, rather than scanning all decisions for every word on playback. */
export function decisionRangeLookup(ranges:TranscriptDecisionRange[]){
 const sorted=[...ranges].sort((a,b)=>a.start-b.start),maxEnds:number[]=[];
 sorted.forEach((range,i)=>maxEnds.push(Math.max(range.end,maxEnds[i-1]??-Infinity)));
 return (start:number,end:number)=>{
  let lo=0,hi=sorted.length;while(lo<hi){const mid=(lo+hi)>>>1;if(sorted[mid].start<end)lo=mid+1;else hi=mid;}
  let review:TranscriptDecisionRange|undefined;
  for(let i=lo-1;i>=0&&maxEnds[i]>start;i--){const range=sorted[i];if(range.end<=start)continue;if(range.kind==='cut')return range;review??=range;}
  return review;
 };
}
export function transcriptDecisionRanges(cuts:ManualCut[],markers:ProjectMarker[]):TranscriptDecisionRange[]{
 return [
  ...cuts.filter(c=>c.agent&&c.agent.status!=='rejected').map(c=>({id:c.agent!.proposalId,start:c.start,end:c.end,kind:'cut' as const})),
  ...markers.filter(m=>m.decision?.kind==='review'&&m.decision.status!=='rejected'&&m.end!==undefined&&m.end>m.time).map(m=>({id:m.decision!.id,start:m.time,end:m.end!,kind:'review' as const})),
 ];
}
/** Review boundaries are presentation only. They never create cuts, project splits or new clip IDs. */
export function reviewPresentationBlocks(blocks:TranscriptBlock[],ranges:TranscriptDecisionRange[]):TranscriptBlock[]{
 const boundaries=[...new Set(ranges.filter(r=>r.kind==='review').flatMap(r=>[r.start,r.end]))].sort((a,b)=>a-b);
 if(!boundaries.length)return blocks;
 let index=0;
 return blocks.flatMap(block=>{
  while(index<boundaries.length&&boundaries[index]<=block.start)index++;
  const edges=[block.start];let cursor=index;while(cursor<boundaries.length&&boundaries[cursor]<block.end){edges.push(boundaries[cursor++]);}edges.push(block.end);
  if(edges.length===2||block.kind==='deleted')return [block];
  const parts=edges.slice(0,-1).map((start,i)=>({...block,id:block.id+':review:'+start,start,end:edges[i+1],words:[] as Word[],partialIds:[] as number[],splitId:i===0?block.splitId:undefined}));
  for(const word of block.words){const midpoint=(word.start+word.end)/2;let lo=0,hi=parts.length;while(lo<hi){const mid=(lo+hi)>>>1;if(parts[mid].end<=midpoint)lo=mid+1;else hi=mid;}const part=parts[Math.min(lo,parts.length-1)];part.words.push(word);if(block.partialIds.includes(word.id)||word.start<part.start||word.end>part.end)part.partialIds.push(word.id);}
  return parts;
 });
}
export function sourceTime(seconds:number){const tenths=Math.round(Math.max(0,seconds)*10),hours=Math.floor(tenths/36000),minutes=Math.floor(tenths/600)%60,remainder=((tenths%600)/10).toFixed(1).padStart(4,'0');return (hours?hours+':'+String(minutes).padStart(2,'0'):String(Math.floor(tenths/600)).padStart(2,'0'))+':'+remainder;}
