"use client";
import {useState} from 'react';
import {Flag,Trash2} from 'lucide-react';
import {useEditorStore} from '@/lib/store';
import type {ProjectMarker} from '@/lib/types';
import {useForkI18n} from './I18nProvider';
import Button from './Button';
import ActionMenu from './ActionMenu';
function MarkerRow({marker,number}:{marker:ProjectMarker;number:number}){
 const f=useForkI18n(),[name,setName]=useState(marker.name),[description,setDescription]=useState(marker.description);
 const [saved,setSaved]=useState(marker);if(saved!==marker){setSaved(marker);setName(marker.name);setDescription(marker.description);}
 const commit=()=>useEditorStore.getState().updateMarker(marker.id,{name:name.trim(),description});
 return <article data-marker-row={marker.id} className="border-b border-zinc-100 p-4 dark:border-zinc-800">
  <div className="flex items-center gap-2"><Button title={f('Go to marker')} onClick={()=>useEditorStore.getState().seekTo(marker.time)}>{number}<Flag size={13}/><span className="tabular-nums">{Math.floor(marker.time/60)}:{(marker.time%60).toFixed(2).padStart(5,'0')}</span></Button><span className="text-zinc-400">·</span>
   <input aria-label={f('Marker name')} value={name} placeholder={f('Marker {number}',{number})} onChange={e=>setName(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){setName(marker.name);}}} className="min-w-0 flex-1 rounded bg-transparent px-2 py-1 text-sm hover:bg-zinc-50 focus:outline-indigo-400 dark:hover:bg-zinc-800"/>
   <ActionMenu label={f('Marker options')} actions={[{id:'delete-marker',label:f('Delete marker'),icon:<Trash2 size={13}/>,run:()=>useEditorStore.getState().removeMarker(marker.id)}]}/>
  </div>
  <textarea aria-label={f('Marker description')} value={description} placeholder={f('Description')} onChange={e=>setDescription(e.target.value)} onBlur={commit} rows={2} className="mt-2 w-full resize-y rounded border border-zinc-200 bg-transparent p-2 text-xs dark:border-zinc-700"/>
 </article>;
}
export default function MarkersPanel(){const f=useForkI18n(),markers=useEditorStore(s=>s.markers),duration=useEditorStore(s=>s.duration);return <div className="min-h-0 flex-1 overflow-y-auto pt-12" data-markers-panel>
 <div className="px-4"><Button disabled={!duration} onClick={()=>useEditorStore.getState().addMarker(useEditorStore.getState().currentTime)}><Flag size={14}/>{f('Add marker')}</Button></div>
 {!markers.length&&<p className="p-4 text-sm text-zinc-400">{f('Add markers from the timeline context menu or at the playhead.')}</p>}
 {markers.map((m,i)=><MarkerRow key={m.id} marker={m} number={i+1}/>)}
 </div>;}
