import type {Word,TimeRange,SceneBoundary} from './types';
import type {PhraseGroup} from './transcript-schema';
import {timelineWordBlocks,transcriptBlocks,normalizeRanges} from './transcript-structure';

export interface CaptionSettings {
 enabled:boolean; guides:boolean; fontFamily:string; fontSize:number;
 bold:boolean; italic:boolean; underline:boolean; strike:boolean; color:string;
 outline:number; outlineColor:string; shadow:number; shadowColor:string;
 background:string; backgroundOpacity:number; padding:number; lineSpacing:number;
 left:number; right:number; top:number; bottom:number; syncH:boolean; syncV:boolean;
}
export const DEFAULT_CAPTIONS:CaptionSettings={enabled:true,guides:false,fontFamily:'Arial',fontSize:54,bold:false,italic:false,underline:false,strike:false,color:'#ffffff',outline:2,outlineColor:'#000000',shadow:2,shadowColor:'#000000',background:'#000000',backgroundOpacity:0,padding:12,lineSpacing:1.2,left:8,right:8,top:8,bottom:8,syncH:true,syncV:false};
export function normalizeCaptions(raw?:Partial<CaptionSettings>|null):CaptionSettings {
 const s={...DEFAULT_CAPTIONS,...raw};
 for(const k of ['enabled','guides','bold','italic','underline','strike','syncH','syncV'] as const)s[k]=typeof s[k]==='boolean'?s[k]:DEFAULT_CAPTIONS[k];
 for(const k of ['color','outlineColor','shadowColor','background'] as const)s[k]=/^#[a-f\d]{6}$/i.test(s[k])?s[k]:DEFAULT_CAPTIONS[k];
 const bounds={fontSize:[8,300],outline:[0,16],shadow:[0,24],backgroundOpacity:[0,1],padding:[0,80],lineSpacing:[1,2],left:[0,45],right:[0,45],top:[0,45],bottom:[0,45]} as const;
 for(const k of Object.keys(bounds) as (keyof typeof bounds)[]){const [lo,hi]=bounds[k];s[k]=Number.isFinite(s[k])?Math.max(lo,Math.min(hi,s[k])):DEFAULT_CAPTIONS[k];}
 s.fontFamily=typeof s.fontFamily==='string'&&s.fontFamily.trim()?s.fontFamily.replace(/["\\\r\n]/g,'').slice(0,100):DEFAULT_CAPTIONS.fontFamily;
 return s;
}
export type CaptionCue={start:number;end:number;text:string};
/** Same projected phrase objects as the timeline; cuts clip cues, never restore hidden text. */
export function sourceCaptions(words:Word[],groups:PhraseGroup[],cuts:TimeRange[],splits:SceneBoundary[],duration:number):CaptionCue[]{
 const blocks=transcriptBlocks(words,cuts,splits,duration);
 const units=timelineWordBlocks(words,groups,blocks).filter(w=>!w.deleted&&w.text.trim()&&Number.isFinite(w.start)&&Number.isFinite(w.end));
 const result:CaptionCue[]=[],ranges=normalizeRanges(cuts,duration);
 for(const unit of units){let start=Math.max(0,unit.start);const end=Math.min(duration,unit.end);let lo=0,hi=ranges.length;while(lo<hi){const mid=(lo+hi)>>>1;if(ranges[mid].end<=start)lo=mid+1;else hi=mid;}
  for(let i=lo;i<ranges.length&&ranges[i].start<end;i++){const cut=ranges[i];if(cut.start>start)result.push({start,end:Math.min(cut.start,end),text:unit.text.trim()});start=Math.max(start,cut.end);}
  if(end>start)result.push({start,end,text:unit.text.trim()});
 }
 return result.sort((a,b)=>a.start-b.start||a.end-b.end);
}
export function captionFps(rate:string|number):number {const n=Number(rate);return n===23.976?24000/1001:n===29.97?30000/1001:n===59.94?60000/1001:Number.isFinite(n)&&n>0?n:30;}
/** Round each retained source start and duration exactly as the NLE edit does. */
export function editedCaptions(cues:CaptionCue[],keeps:TimeRange[],fps:number):CaptionCue[]{
 const result:CaptionCue[]=[];let cursor=0,index=0;
 const ordered=captionIntervals(cues,Math.max(0,...keeps.map(k=>k.end))).filter(c=>c.text);
 for(const keep of keeps){const source=Math.round(keep.start*fps),length=Math.round((keep.end-keep.start)*fps);while(index<ordered.length&&Math.round(ordered[index].end*fps)<=source)index++;for(let i=index;i<ordered.length&&Math.round(ordered[i].start*fps)<source+length;i++){const c=ordered[i];const start=Math.max(source,Math.round(c.start*fps)),end=Math.min(source+length,Math.round(c.end*fps));if(end>start)result.push({text:c.text,start:(cursor+start-source)/fps,end:(cursor+end-source)/fps});}cursor+=length;}
 return result.sort((a,b)=>a.start-b.start||a.end-b.end);
}
/** An interval sweep supports overlapping speech without dropping a caption. */
export function captionIntervals(cues:CaptionCue[],duration:number):CaptionCue[]{
 const events=new Map<number,{add:number[];remove:number[]}>();const at=(t:number)=>{if(!events.has(t))events.set(t,{add:[],remove:[]});return events.get(t)!;};at(0);at(duration);
 cues.forEach((c,i)=>{const start=Math.max(0,c.start),end=Math.min(duration,c.end);if(end>start){at(start).add.push(i);at(end).remove.push(i);}});
 const times=[...events.keys()].sort((a,b)=>a-b),active=new Set<number>(),out:CaptionCue[]=[];
 for(let i=0;i<times.length-1;i++){const t=times[i],e=events.get(t)!;e.remove.forEach(n=>active.delete(n));e.add.forEach(n=>active.add(n));const text=[...active].sort((a,b)=>a-b).map(n=>cues[n].text).join('\n');const last=out.at(-1);if(last&&last.text===text)last.end=times[i+1];else out.push({start:t,end:times[i+1],text});}return out;
}
export function captionTextAt(cues:CaptionCue[],time:number):string {let lo=0,hi=cues.length;while(lo<hi){const m=(lo+hi)>>>1;if(cues[m].start<=time)lo=m+1;else hi=m;}const c=cues[lo-1];return c&&time<c.end?c.text:'';}
export function captionFile(cues:CaptionCue[],format:'srt'|'vtt'|'json'):string {
 if(format==='json')return JSON.stringify(cues.filter(c=>c.text.trim()),null,2);
 const stamp=(t:number)=>{const ms=Math.round(t*1000);return `${String(Math.floor(ms/3600000)).padStart(2,'0')}:${String(Math.floor(ms/60000)%60).padStart(2,'0')}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}${format==='srt'?',':'.'}${String(ms%1000).padStart(3,'0')}`;};
 return (format==='vtt'?'WEBVTT\n\n':'')+cues.filter(c=>c.text.trim()).map((c,i)=>`${i+1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`).join('\n');
}
