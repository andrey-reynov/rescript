"use client";
import {useMemo,useRef,useState} from 'react';
import {useEditorStore} from '@/lib/store';
import {stickySnap} from '@/lib/timeline-tools';
import {clusterMarkers} from '@/lib/compact-markers';
import type {ProjectMarker} from '@/lib/types';
import ContextMenu from './ContextMenu';

export default function CompactMarkerRuler({pps,duration,width,scrollLeft,viewportWidth,targets,snapping}:{pps:number;duration:number;width:number;scrollLeft:number;viewportWidth:number;targets:number[];snapping:boolean}){
  const markers=useEditorStore(s=>s.markers),selected=useEditorStore(s=>s.selectedMarkerId);
  const clusters=useMemo(()=>clusterMarkers(markers.filter(m=>!m.decision?.kind||m.decision.kind==='review'),pps),[markers,pps]);
  const [menu,setMenu]=useState<{x:number;y:number;markers:ProjectMarker[]}|null>(null);
  const [preview,setPreview]=useState<{id:string;time:number;end?:number}|null>(null);
  const drag=useRef<{marker:ProjectMarker;x:number;left:number;edge?:string;moved:boolean;next?:{time:number;end?:number}}|null>(null);
  const choose=(id:string)=>{const marker=markers.find(m=>m.id===id);if(marker)useEditorStore.getState().seekTo(marker.time);useEditorStore.setState({selectedMarkerId:id,captionStyleOpen:false});window.dispatchEvent(new Event('rescript:show-markers'));};
  const selectedMarker=markers.find(m=>m.id===selected);
  return <>
    {selectedMarker&&[selectedMarker.time,selectedMarker.end].filter((t):t is number=>t!==undefined).map((t,i)=><div key={i} className="pointer-events-none absolute z-30 border-l border-amber-500/60" style={{left:t*pps,top:18,bottom:0}}/>)}
    <div data-marker-ruler className="pointer-events-none absolute left-0 top-0 z-40" style={{height:18,width}}>
      {clusters.filter(c=>c.right>=scrollLeft-12&&c.start*pps<=scrollLeft+viewportWidth+12).map(cluster=><div key={cluster.markers[0].id}>
        {cluster.markers.map(original=>{
          const m=preview?.id===original.id?{...original,...preview}:original;
          return <button key={m.id} data-tl-interactive data-project-marker={m.id} aria-label={m.name||'Marker'} title={`${m.name||'Marker'}${m.locked?' · Locked for agents':''}`} aria-pressed={selected===m.id} type="button"
            className="pointer-events-auto absolute border-0 text-amber-600 focus-visible:outline-2 focus-visible:outline-amber-600"
            style={{left:m.time*pps,top:m.end===undefined?0:12,height:m.end===undefined?15:6,width:Math.max(10,((m.end??m.time)-m.time)*pps),background:m.end===undefined?'transparent':'rgba(245,158,11,0.25)',borderBottom:m.end===undefined?undefined:'1px solid rgba(217,119,6,.65)'}}
            onContextMenu={e=>{e.preventDefault();e.stopPropagation();setMenu({x:e.clientX,y:e.clientY,markers:cluster.markers});}}
            onPointerDown={e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();if(original.editLocked){choose(original.id);return;}
              drag.current={marker:original,x:e.clientX,left:e.currentTarget.parentElement!.parentElement!.getBoundingClientRect().left,edge:(e.target as HTMLElement).dataset.edge,moved:false};e.currentTarget.setPointerCapture(e.pointerId);}}
            onPointerMove={e=>{const d=drag.current;if(!d)return;e.stopPropagation();if(Math.abs(e.clientX-d.x)<3&&!d.moved)return;d.moved=true;
              let t=Math.max(0,Math.min(duration,(e.clientX-d.left)/pps));if(snapping)t=stickySnap(t,targets,pps,0,duration,[],null).time;
              const old=d.marker,span=(old.end??old.time)-old.time;let movedStart=Math.max(0,Math.min(duration-span,old.time+(e.clientX-d.x)/pps));if(snapping)movedStart=stickySnap(movedStart,targets,pps,0,duration-span,[],null).time;
              const next=d.edge==='end'?{time:old.time,end:Math.max(old.time,t)}:d.edge==='start'?{time:old.end===undefined?t:Math.min(old.end,t),end:old.end}: {time:movedStart,...(old.end===undefined?{}:{end:movedStart+span})};
              if(old.locked&&next.end===next.time)return;d.next=next;setPreview({id:old.id,...next});}}
            onPointerUp={e=>{const d=drag.current;if(!d)return;e.stopPropagation();if(d.next){useEditorStore.getState().updateMarker(d.marker.id,d.next);useEditorStore.setState({selectedMarkerId:d.marker.id});}else if(cluster.markers.length>1)setMenu({x:e.clientX,y:e.clientY,markers:cluster.markers});else choose(d.marker.id);drag.current=null;setPreview(null);if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}}
            onPointerCancel={()=>{drag.current=null;setPreview(null);}} onLostPointerCapture={()=>{drag.current=null;setPreview(null);}}
            onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();if(cluster.markers.length>1){const r=e.currentTarget.getBoundingClientRect();setMenu({x:r.left,y:r.bottom,markers:cluster.markers});}else choose(m.id);}}}
          >{m.end===undefined?'◆':null}
            {selected===m.id&&!m.editLocked&&<>{m.end!==undefined&&<span data-edge="start" title="Marker start" className="absolute inset-y-0 left-0 w-2 cursor-ew-resize bg-amber-600/40"/>}<span data-edge="end" style={{right:m.end===undefined?-8:0}} title={m.locked?'Unlock the region before collapsing it':'Marker end — drag to expand or collapse'} className="absolute inset-y-0 right-0 w-2 cursor-ew-resize bg-amber-600/40"/></>}
          </button>;
        })}
        {cluster.markers.length>1&&<button data-tl-interactive data-project-marker={cluster.markers[0].id} aria-label={`${cluster.markers.length} overlapping markers`} type="button" className="pointer-events-auto absolute top-0 rounded bg-amber-100 px-1 text-[9px] leading-3 text-amber-900" style={{left:cluster.start*pps}} onPointerDown={e=>e.stopPropagation()} onClick={e=>setMenu({x:e.clientX,y:e.clientY,markers:cluster.markers})}>{cluster.markers.length}</button>}
      </div>)}
    </div>
    {menu&&<ContextMenu label="Markers in this range" point={menu} actions={menu.markers.map(m=>({id:m.id,label:`${m.name||'Marker'} · ${m.time.toFixed(2)}${m.end===undefined?'':`–${m.end.toFixed(2)}`} s`,icon:<span>◆</span>,run:()=>choose(m.id)}))} onClose={()=>setMenu(null)}/>}
  </>;
}
