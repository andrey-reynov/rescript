"use client";
import {useMemo, useRef, useState} from 'react';
import {useEditorStore} from '@/lib/store';
import {stickySnap} from '@/lib/timeline-tools';
import type {ProjectMarker} from '@/lib/types';

export const MARKER_LANE_HEIGHT = 52;
export function markerRows(markers: ProjectMarker[], pps: number) {
  const ends: number[] = [];
  return [...markers].sort((a,b)=>a.time-b.time).map(marker=>{
    const start=marker.time*pps, end=Math.max((marker.end??marker.time)*pps,start+24);
    let row=ends.findIndex(x=>x+4<=start); if(row<0)row=ends.length;
    ends[row]=end; return {marker,row};
  });
}

export default function MarkerLane({pps,duration,width,scrollLeft,viewportWidth,targets,snapping}:{pps:number;duration:number;width:number;scrollLeft:number;viewportWidth:number;targets:number[];snapping:boolean}) {
  const markers=useEditorStore(s=>s.markers), selected=useEditorStore(s=>s.selectedMarkerId);
  const rows=useMemo(()=>markerRows(markers,pps),[markers,pps]);
  const [draft,setDraft]=useState<{start:number;end:number}|null>(null);
  const drag=useRef<{start:number;origin:number;id?:string;edge?:'start'|'end';marker?:ProjectMarker}|null>(null);
  const snap=(t:number)=>snapping?stickySnap(t,targets,pps,0,duration,[],null).time:Math.max(0,Math.min(duration,t));
  const selectedMarker=markers.find(m=>m.id===selected);
  return <>
    {selectedMarker&&[selectedMarker.time,selectedMarker.end].filter((t):t is number=>t!==undefined).map((t,i)=><div key={i} className="pointer-events-none absolute z-30 border-l border-amber-500/70" style={{left:t*pps,top:18+MARKER_LANE_HEIGHT,bottom:0}}/>)}
    <div data-tl-interactive data-marker-lane aria-label="Marker lane" className="absolute z-30 overflow-y-auto bg-sky-100/70 dark:bg-sky-950/60" style={{top:18,height:MARKER_LANE_HEIGHT,width}}
      onContextMenu={e=>e.stopPropagation()}
      onPointerDown={e=>{
        if(e.button!==0)return;e.stopPropagation();e.preventDefault();
        const t=snap((e.clientX-e.currentTarget.getBoundingClientRect().left)/pps);
        const button=(e.target as HTMLElement).closest<HTMLElement>('[data-project-marker]');
        const marker=button?markers.find(m=>m.id===button.dataset.projectMarker):undefined;
        if(marker){useEditorStore.setState({selectedMarkerId:marker.id,captionStyleOpen:false});}
        drag.current={start:t,origin:t,...(marker?{id:marker.id,marker,edge:(e.target as HTMLElement).dataset.edge as 'start'|'end'|undefined}:{})};
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e=>{
        const d=drag.current;if(!d)return;e.stopPropagation();
        const t=snap((e.clientX-e.currentTarget.getBoundingClientRect().left)/pps);
        if(d.marker){
          const m=d.marker;
          if(d.edge==='start')setDraft({start:Math.min(t,(m.end??duration)-.02),end:m.end??t});
          else if(d.edge==='end')setDraft({start:m.time,end:Math.max(m.time+.02,t)});
          else {const length=(m.end??m.time)-m.time,start=Math.max(0,Math.min(duration-length,m.time+t-d.origin));setDraft({start,end:start+length});}
        } else setDraft({start:Math.min(d.start,t),end:Math.max(d.start,t)});
      }}
      onPointerUp={e=>{
        const d=drag.current;if(!d)return;e.stopPropagation();
        if(draft){if(d.id)useEditorStore.getState().updateMarker(d.id,{time:draft.start,...(d.marker?.end!==undefined?{end:draft.end}:{})});
          else if(draft.end-draft.start>=.02)useEditorStore.getState().addMarker(draft.start,draft.end);}
        drag.current=null;setDraft(null);if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
      }}
      onPointerCancel={()=>{drag.current=null;setDraft(null);}}
      onLostPointerCapture={()=>{drag.current=null;setDraft(null);}}
    >
      <div style={{height:Math.max(MARKER_LANE_HEIGHT,...rows.map(r=>(r.row+1)*24)),position:'relative'}}>
        {!markers.length&&<span className="pointer-events-none absolute top-4 text-xs text-sky-700 dark:text-sky-300" style={{left:scrollLeft+12}}>Drag to add a marker region</span>}
        {rows.filter(({marker:m})=>(m.end??m.time)*pps>=scrollLeft-24&&m.time*pps<=scrollLeft+viewportWidth+24).map(({marker:m,row})=><button key={m.id} data-project-marker={m.id} type="button" title={m.name||'Marker'} aria-label={m.name||'Marker'} aria-pressed={selected===m.id}
          onClick={()=>useEditorStore.setState({selectedMarkerId:m.id,captionStyleOpen:false})}
          className={`absolute h-5 truncate rounded-t-md px-2 text-left text-xs text-amber-950 ${selected===m.id?'bg-amber-300 ring-1 ring-amber-600':'bg-amber-200 hover:bg-amber-300'}`}
          style={{left:m.time*pps,top:row*24+2,width:Math.max(20,((m.end??m.time)-m.time)*pps)}}>
          {m.end!==undefined&&<span data-edge="start" className="absolute inset-y-0 left-0 w-2 cursor-ew-resize"/>}
          {m.locked?'🔒 ':m.end===undefined?'◆ ':''}{m.name||'Region'}
          {m.end!==undefined&&<span data-edge="end" className="absolute inset-y-0 right-0 w-2 cursor-ew-resize"/>}
        </button>)}
        {draft&&<div className="pointer-events-none absolute top-0 h-5 rounded-t-md border border-amber-600 bg-amber-300/70" style={{left:draft.start*pps,width:Math.max(2,(draft.end-draft.start)*pps)}}/>}
      </div>
    </div>
  </>;
}
