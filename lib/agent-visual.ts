import {getCutRanges} from './edits';
import type {AgentInstructions} from './agent-handoff';
import type {ManualCut,ProjectMarker,TimeRange,Word} from './types';

export interface VisualSettings {
  interval: 1|2|5|10;
  resolution: '720p'|'original';
  coverage: 'editable'|'whole';
  protectedOverview: boolean;
}
export const DEFAULT_VISUAL_SETTINGS:VisualSettings={interval:1,resolution:'720p',coverage:'editable',protectedOverview:true};
export interface VisualFrame {id:string;time:number;file:string;purpose:'detail'|'protected-overview'}
export interface VisualSheet {id:string;file:string;frames:string[]}
export interface VisualPlan {
  duration:number;settings:VisualSettings;frames:VisualFrame[];sheets:VisualSheet[];
  omitted:TimeRange[];protected:TimeRange[];
}
export interface VisualSource {
  duration:number;words:Word[];manualCuts?:ManualCut[];markers?:ProjectMarker[];agentInstructions?:AgentInstructions;
}
export function validateVisualSettings(value:VisualSettings):VisualSettings {
  if(!value||![1,2,5,10].includes(value.interval)||!['720p','original'].includes(value.resolution)||!['editable','whole'].includes(value.coverage)||typeof value.protectedOverview!=='boolean')throw Error('Invalid frame export settings.');
  return {interval:value.interval,resolution:value.resolution,coverage:value.coverage,protectedOverview:value.protectedOverview};
}
function union(ranges:TimeRange[],duration:number):TimeRange[]{
  const out:TimeRange[]=[];
  for(const r of ranges.map(r=>({start:Math.max(0,r.start),end:Math.min(duration,r.end)})).filter(r=>r.end>r.start).sort((a,b)=>a.start-b.start)){
    const last=out.at(-1);if(last&&r.start<=last.end)last.end=Math.max(last.end,r.end);else out.push({...r});
  }return out;
}
const within=(time:number,ranges:TimeRange[])=>ranges.some(r=>time>=r.start&&time<r.end);
/** Image coverage never changes editing permissions. All timestamps use original source seconds. */
export function planVisualExport(source:VisualSource,input:VisualSettings):VisualPlan {
  const settings=validateVisualSettings(input),duration=source.duration;
  if(!Number.isFinite(duration)||duration<=0||duration>7*86400)throw Error('Invalid source duration for frame export.');
  const protectedRanges=union([
    ...(source.agentInstructions?.hints??[]).filter(h=>h.protected),
    ...(source.markers??[]).filter(m=>m.locked).map(m=>({start:m.time,end:m.end??m.time})),
  ],duration);
  const cuts=getCutRanges(source.words,duration,source.manualCuts??[]);
  const omitted=settings.coverage==='whole'?[]:union([...cuts,...protectedRanges],duration);
  const frames:VisualFrame[]=[];
  for(let time=0;time<duration;time+=settings.interval){
    if(within(time,omitted))continue;
    const id=`frame-${String(Math.round(time*1000)).padStart(12,'0')}`;
    frames.push({id,time,file:`frames/${id}.jpg`,purpose:'detail'});
  }
  if(settings.coverage==='editable'&&settings.protectedOverview){
    for(const r of protectedRanges)for(let time=r.start;time<r.end;time+=60){
      time=Math.round(time*1000)/1000;
      if(within(time,cuts))continue;
      const id=`protected-${String(Math.round(time*1000)).padStart(12,'0')}`;
      frames.push({id,time,file:`frames/${id}.jpg`,purpose:'protected-overview'});
    }
  }
  frames.sort((a,b)=>a.time-b.time);
  // One overview sample per 10 source seconds; protected samples remain visible.
  const overview:VisualFrame[]=[];let bucket=-1;
  for(const frame of frames){const next=Math.floor(frame.time/10);if(next!==bucket||frame.purpose==='protected-overview'){overview.push(frame);bucket=next;}}
  const sheets:VisualSheet[]=[];
  for(let i=0;i<overview.length;i+=12){const id=`overview-${String(sheets.length+1).padStart(6,'0')}`;sheets.push({id,file:`overviews/${id}.jpg`,frames:overview.slice(i,i+12).map(f=>f.id)});}
  return {duration,settings,frames,sheets,omitted,protected:protectedRanges};
}
export function estimateSampleFrames(plan:VisualPlan):VisualFrame[]{
  const indices=new Set<number>();
  for(let i=0;i<Math.min(12,plan.frames.length);i++)indices.add(Math.round(i*(plan.frames.length-1)/Math.max(1,Math.min(12,plan.frames.length)-1)));
  return [...indices].map(i=>plan.frames[i]);
}
export function estimateVisualBytes(plan:VisualPlan,samples:number[]):{low:number;expected:number;high:number}{
  if(!plan.frames.length)return {low:0,expected:0,high:0};
  if(!samples.length||samples.some(n=>!Number.isFinite(n)||n<=0))throw Error('Frame samples are missing.');
  const average=samples.reduce((a,b)=>a+b,0)/samples.length;
  const expected=Math.ceil(average*plan.frames.length+plan.sheets.length*300_000);
  return {low:Math.floor(expected*.6),expected,high:Math.ceil(expected*1.6)};
}
