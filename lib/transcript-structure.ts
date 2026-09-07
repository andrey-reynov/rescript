import type {PhraseGroup,ClipName,CorrectionProvenance} from './transcript-schema';
export type {TranscriptView,PhraseGroup,ClipName,CorrectionProvenance} from './transcript-schema';
import type {Word,TimeRange,SceneBoundary} from './types';

/** Names are anchored in source time, not unstable displayed clip numbers. */
export interface TranscriptBlock {id:string;kind:'clip'|'deleted';start:number;end:number;words:Word[];partialIds:number[];splitId?:number;name?:string;clipIndex?:number}

export function normalizeRanges(ranges:TimeRange[],duration:number):TimeRange[]{
 const valid=ranges.filter(r=>Number.isFinite(r.start)&&Number.isFinite(r.end)).map(r=>({start:Math.max(0,r.start),end:Math.min(duration,r.end)})).filter(r=>r.end>r.start).sort((a,b)=>a.start-b.start);
 const result:TimeRange[]=[];for(const r of valid){const last=result.at(-1);if(last&&r.start<=last.end)last.end=Math.max(last.end,r.end);else result.push({...r});}return result;
}

/** Word assignment is O(words Ã— log(regions)) after building boundaries. Each word has one primary row.
 * Partial words belong to the region containing their midpoint; the source span
 * and partial indicator are retained, never snapped to the edit boundary. */
export function transcriptBlocks(words:Word[],cuts:TimeRange[],splits:SceneBoundary[],duration:number,names:ClipName[]=[]):TranscriptBlock[]{
 const deleted=normalizeRanges(cuts,duration);
 const points=[0,duration,...deleted.flatMap(r=>[r.start,r.end]),...splits.filter(s=>s.time>0&&s.time<duration&&!deleted.some(r=>s.time>r.start&&s.time<r.end)).map(s=>s.time)];
 const edges=[...new Set(points)].sort((a,b)=>a-b);const blocks:TranscriptBlock[]=[];let cutIndex=0,clipIndex=0;
 const splitMap=new Map(splits.map(s=>[s.time,s.id]));
 for(let i=0;i<edges.length-1;i++){
  const start=edges[i],end=edges[i+1];if(end<=start)continue;
  while(cutIndex<deleted.length&&deleted[cutIndex].end<=start)cutIndex++;
  const isDeleted=!!deleted[cutIndex]&&deleted[cutIndex].start<=start&&deleted[cutIndex].end>=end;
  blocks.push({id:`${isDeleted?'deleted':'clip'}:${start}:${end}`,kind:isDeleted?'deleted':'clip',start,end,words:[],partialIds:[],splitId:splitMap.get(start),...(!isDeleted?{clipIndex:clipIndex++}:{}),name:isDeleted?undefined:names.filter(n=>n.time>=start&&n.time<end).map(n=>n.name).filter(Boolean).join(' / ')||undefined});
 }
 // Overlapping words can have non-monotonic midpoints even in source order.
 for(const word of words){if(word.transcriptRemoved)continue;const anchor=Math.max(0,Math.min(duration,(word.start+word.end)/2));let lo=0,hi=blocks.length;while(lo<hi){const mid=(lo+hi)>>>1;if(blocks[mid].end<=anchor)lo=mid+1;else hi=mid;}const b=blocks[Math.min(lo,blocks.length-1)];if(!b)continue;b.words.push(word);if(word.start<b.start||word.end>b.end)b.partialIds.push(word.id);}
 return blocks;
}

export function selectedRange(words:Word[],anchor:number,targetIds:number[]):number[]{
 words=words.filter(w=>!w.transcriptRemoved);
 const positions=new Map(words.map((w,i)=>[w.id,i]));const a=positions.get(anchor);const targets=targetIds.map(id=>positions.get(id)).filter((i):i is number=>i!==undefined);
 if(a===undefined||!targets.length)return targetIds.filter(id=>positions.has(id));
 const from=targets.reduce((x,y)=>Math.min(x,y),a),to=targets.reduce((x,y)=>Math.max(x,y),a);return words.slice(from,to+1).map(w=>w.id);
}

export function groupPhrase(words:Word[],groups:PhraseGroup[],ids:number[],blocks:TranscriptBlock[],id:string):PhraseGroup[]{
 words=words.filter(w=>!w.transcriptRemoved);
 const selected=new Set(ids),members=words.filter(w=>selected.has(w.id)&&!w.transcriptRemoved);
 if(members.length<2)throw Error('Select at least two words in one clip.');
 const first=words.indexOf(members[0]),last=words.indexOf(members.at(-1)!);
 if(last-first+1!==members.length)throw Error('Select consecutive words.');
 const start=members.reduce((value,word)=>Math.min(value,word.start),Infinity),end=members.reduce((value,word)=>Math.max(value,word.end),-Infinity);
 const clip=blocks.find(b=>b.kind==='clip'&&b.start<=start&&b.end>=end);
 if(!clip||members.some(w=>w.deleted))throw Error('Group words within one retained clip.');
 const leftovers=groups.map(g=>({...g,wordIds:g.wordIds.filter(id=>!selected.has(id))})).filter(g=>g.wordIds.length>1);
 return [...leftovers,{id,wordIds:members.map(w=>w.id)}];
}

/** Projects a persisted phrase into valid contiguous pieces after cuts/splits or
 * transcription replacement. Never attaches a stale ID to a regenerated word. */
export function projectPhrases(groups:PhraseGroup[],blocks:TranscriptBlock[]):PhraseGroup[]{
 const membership=new Map<number,{block:string;position:number}>();for(const b of blocks)if(b.kind==='clip')b.words.forEach((w,position)=>{if(!b.partialIds.includes(w.id))membership.set(w.id,{block:b.id,position});});
 const present=new Set(blocks.flatMap(b=>b.words.map(w=>w.id)));
 const result:PhraseGroup[]=[];
 for(const g of groups){let part:number[]=[],previous:ReturnType<typeof membership.get>,partIndex=0;
  const flush=()=>{if(part.length>1||(part.length===1&&g.wordIds.filter(id=>present.has(id)).length===1))result.push({id:`${g.id}:${partIndex++}`,wordIds:part});part=[];};
  for(const id of g.wordIds.filter(id=>present.has(id))){const current=membership.get(id);if(!current){flush();previous=undefined;continue;}if(previous&&(current.block!==previous.block||current.position!==previous.position+1))flush();part.push(id);previous=current;}flush();
 }return result;
}

/** Used before entering a draft and again at commit: never hide an invalid range. */
export function correctionSelection(words:Word[],ids:number[],blocks:TranscriptBlock[]){
 words=words.filter(w=>!w.transcriptRemoved);
 const selected=new Set(ids),members=words.filter(w=>selected.has(w.id)&&!w.transcriptRemoved);
 if(!members.length||members.length!==selected.size)throw Error('Select text to correct.');
 const from=words.indexOf(members[0]),to=words.indexOf(members.at(-1)!);
 if(to-from+1!==members.length)throw Error('Select consecutive text to correct.');
 // Overlapping speech can extend beyond the last source-ordered word.
 const start=members.reduce((value,word)=>Math.min(value,word.start),Infinity),end=members.reduce((value,word)=>Math.max(value,word.end),-Infinity);
 if(!blocks.some(b=>b.kind==='clip'&&b.start<=start&&b.end>=end)||members.some(w=>w.deleted))throw Error('Correct visible words within one retained clip.');
 return {members,from,to,start,end};
}

export function replaceTimedText(words:Word[],ids:number[],text:string,blocks:TranscriptBlock[]):Word[]{
 const {members,start,end}=correctionSelection(words,ids,blocks);
 const from=words.indexOf(members[0]),to=words.indexOf(members.at(-1)!);
 const tokens=text.trim().split(/\s+/u).filter(Boolean);
 const inherited=members.flatMap(w=>w.correction?.sourceWordIds??[w.id]);
 const provenance:CorrectionProvenance={sourceWordIds:[...new Set(inherited)],sourceStart:Math.min(...members.map(w=>w.correction?.sourceStart??w.start)),sourceEnd:Math.max(...members.map(w=>w.correction?.sourceEnd??w.end)),originalText:members.filter((w,i)=>!w.correction||i===0||w.correction.sourceStart!==members[i-1].correction?.sourceStart||w.correction.sourceEnd!==members[i-1].correction?.sourceEnd).map(w=>w.correction?.originalText??w.text).join(' '),timing:'approximate'};
 const speaker=members.every(w=>w.speaker===members[0].speaker)?members[0].speaker:-1;
 let nextId=words.reduce((m,w)=>Math.max(m,w.id),-1)+1;
 // Empty correction retains a zero-text timed token as provenance, not a media cut.
 const replacement=(tokens.length?tokens:['']).map((token,i)=>({id:nextId++,text:token,start:start+(end-start)*i/Math.max(tokens.length,1),end:start+(end-start)*(i+1)/Math.max(tokens.length,1),speaker,deleted:false,language:members[0].language,correction:provenance}));
 return [...words.slice(0,from),...replacement,...words.slice(from,to+1).filter(w=>w.transcriptRemoved),...words.slice(to+1)].sort((a,b)=>a.start-b.start||a.id-b.id);
}

/** Presentation only: retain each original member and its optional attribution. */
export function timelineWordBlocks(words:Word[],groups:PhraseGroup[],blocks:TranscriptBlock[]):(Word&{memberIds:number[];members:Word[]})[]{
 const projected=projectPhrases(groups,blocks);
 const byFirst=new Map(projected.map(group=>[group.wordIds[0],group]));
 const grouped=new Set(projected.flatMap(group=>group.wordIds));
 const byId=new Map(words.map(word=>[word.id,word]));
 return words.filter(w=>!w.transcriptRemoved).flatMap(word=>{
  const group=byFirst.get(word.id);
  if(!group)return grouped.has(word.id)?[]:[{...word,memberIds:[word.id],members:[word]}];
  const members=group.wordIds.map(id=>byId.get(id)!);
  return [{...word,start:members.reduce((time,member)=>Math.min(time,member.start),Infinity),end:members.reduce((time,member)=>Math.max(time,member.end),-Infinity),speaker:members.every(member=>member.speaker===word.speaker)?word.speaker:-1,text:members.map(member=>member.text).join(' '),memberIds:group.wordIds,members}];
 });
}

/** Replace internal timing with equal slots; original alignment remains provenance only. */
export function spacePhraseWords(words:Word[],ids:number[],start:number,end:number):Word[]{
 const selected=new Set(ids),members=words.filter(w=>selected.has(w.id)&&!w.transcriptRemoved);
 if(!members.length||!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return words;
 const slots=new Map(members.map((w,i)=>[w.id,{start:start+(end-start)*i/members.length,end:start+(end-start)*(i+1)/members.length}]));
 return words.map(w=>{const slot=slots.get(w.id);return slot?{...w,...slot,correction:w.correction?{...w.correction,timing:'approximate'}:{sourceWordIds:[w.id],sourceStart:w.start,sourceEnd:w.end,originalText:w.text,timing:'approximate'}}:w;});
}
