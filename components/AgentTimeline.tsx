"use client";
import {useRef,useState,type PointerEvent} from 'react';
import {useEditorStore} from '@/lib/store';
import type {AgentHint} from '@/lib/agent-handoff';
import {selectAgentItem} from './AgentPanel';
import {useForkI18n} from './I18nProvider';

export default function AgentTimeline({pps,duration,targets,snapping}:{pps:number;duration:number;targets:number[];snapping:boolean}) {
  const f=useForkI18n(),hints=useEditorStore(s=>s.agentInstructions.hints),cuts=useEditorStore(s=>s.manualCuts),selected=useEditorStore(s=>s.selectedAgentId);
  const root=useRef<HTMLDivElement>(null),drag=useRef<{anchor:number;hint?:AgentHint;edge?:'start'|'end';x:number;moved:boolean}|null>(null);
  const [preview,setPreview]=useState<{start:number;end:number;id?:string}|null>(null);
  const time=(x:number)=>{
    const t=Math.max(0,Math.min(duration,(x-root.current!.getBoundingClientRect().left)/pps));
    if(!snapping)return t;
    let best=t,delta=8/pps;for(const target of targets){if(Math.abs(target-t)<delta){best=target;delta=Math.abs(target-t);}}
    return Math.max(0,Math.min(duration,best));
  };
  const bounds=(event:PointerEvent)=>{
    const d=drag.current!,t=time(event.clientX);
    if(!d.hint)return {start:Math.min(d.anchor,t),end:Math.max(d.anchor,t)};
    const h=d.hint;
    if(d.edge==='start')return {id:h.id,start:Math.min(t,h.end-(h.protected ? .02 : 0)),end:h.end};
    if(d.edge==='end')return {id:h.id,start:h.start,end:Math.max(t,h.start+(h.protected ? .02 : 0))};
    const delta=Math.max(-h.start,Math.min(duration-h.end,t-d.anchor));return {id:h.id,start:h.start+delta,end:h.end+delta};
  };
  return <div ref={root} data-ai-surface className="pointer-events-none absolute inset-0 z-[45]"
    onPointerDown={e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();const el=(e.target as HTMLElement).closest<HTMLElement>('[data-agent-hint]');const hint=hints.find(h=>h.id===el?.dataset.agentHint);if(!hint)return;if(hint.editLocked){selectAgentItem(hint.id);useEditorStore.getState().seekTo(hint.start);return;}drag.current={x:e.clientX,moved:false,anchor:time(e.clientX),hint,edge:(e.target as HTMLElement).dataset.edge as 'start'|'end'|undefined};if(hint)selectAgentItem(hint.id);e.currentTarget.setPointerCapture(e.pointerId);}}
    onPointerMove={e=>{if(!drag.current)return;e.stopPropagation();if(!drag.current.moved&&Math.abs(e.clientX-drag.current.x)<4)return;drag.current.moved=true;setPreview(bounds(e));}}
    onPointerCancel={()=>{drag.current=null;setPreview(null);}}
    onPointerUp={e=>{if(!drag.current)return;e.stopPropagation();const next=bounds(e),old=drag.current.hint,moved=drag.current.moved;drag.current=null;setPreview(null);if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);if(old){if(!moved)useEditorStore.getState().seekTo(old.start);if(moved&&(next.start!==old.start||next.end!==old.end)){const s=useEditorStore.getState();s.setAgentInstructions({...s.agentInstructions,hints:s.agentInstructions.hints.map(h=>h.id===old.id?{...h,start:next.start,end:next.end}:h)});}}}}>
    {hints.map(h=>{const range=preview?.id===h.id?preview:h;return <div key={h.id} data-tl-interactive data-agent-hint={h.id} className={`pointer-events-none absolute bottom-0 top-[18px] border-x ${h.protected?'border-emerald-500':'border-sky-500'} ${selected===h.id?'bg-sky-200/15':''}`} style={{left:range.start*pps,width:Math.max(8,(range.end-range.start)*pps)}}>
      <button type="button" aria-label={h.name||f('Agent instruction')} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectAgentItem(h.id);useEditorStore.getState().seekTo(h.start);}}} className={`pointer-events-auto absolute top-0 h-5 w-full cursor-grab truncate rounded-t px-1 text-left text-[10px] ${h.protected?'bg-emerald-200 text-emerald-950':'bg-sky-200 text-sky-950'}`} title={h.comment}>{h.protected?'🔒':'✦'} {h.name||f('Instruction')}</button>
      <div data-edge="start" className="pointer-events-auto absolute left-0 top-0 h-6 w-2 cursor-ew-resize"/><div data-edge="end" className="pointer-events-auto absolute right-0 top-0 h-6 w-2 cursor-ew-resize"/>
    </div>;})}
    {preview&&!preview.id&&<div className="pointer-events-none absolute bottom-0 top-[18px] border-x border-sky-500 bg-sky-200/20" style={{left:preview.start*pps,width:Math.max(2,(preview.end-preview.start)*pps)}}/>}
    {cuts.filter(c=>c.agent&&c.agent.status!=='rejected').map(c=><div key={c.id} className="pointer-events-none absolute bottom-1 top-[62px] rounded border border-amber-400/80" style={{left:c.start*pps,width:Math.max(4,(c.end-c.start)*pps)}}><button data-ai-proposal-badge type="button" aria-label={f('Review agent proposal')} title={c.agent!.reason} onPointerDown={e=>e.stopPropagation()} onClick={()=>selectAgentItem(c.agent!.proposalId)} className="pointer-events-auto absolute right-0 top-0 rounded bg-amber-100 px-1 text-xs text-amber-950 focus-visible:outline-2 focus-visible:outline-amber-600">✨</button></div>)}
  </div>;
}
