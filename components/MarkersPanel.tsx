"use client";
import {useEffect, useRef, useState} from 'react';
import {Flag, LockKeyhole, ThumbsDown, ThumbsUp, Trash2} from 'lucide-react';
import {useEditorStore} from '@/lib/store';
import type {ProjectMarker} from '@/lib/types';
import {formatTime} from '@/lib/edits';
import {useForkI18n} from './I18nProvider';
import Button from './Button';
import ActionMenu from './ActionMenu';

function MarkerRow({marker,number}:{marker:ProjectMarker;number:number}) {
  const f=useForkI18n(),selected=useEditorStore(s=>s.selectedMarkerId===marker.id),duration=useEditorStore(s=>s.duration);
  const ref=useRef<HTMLElement>(null);
  const [name,setName]=useState(marker.name),[description,setDescription]=useState(marker.description),[comment,setComment]=useState('');
  const [saved,setSaved]=useState(marker);
  if(saved!==marker){setSaved(marker);setName(marker.name);setDescription(marker.description);}
  useEffect(()=>{if(selected)ref.current?.scrollIntoView({block:'nearest'});},[selected]);
  const commit=()=>useEditorStore.getState().updateMarker(marker.id,{name:name.trim(),description});
  const feedback=(rating?:'up'|'down')=>{
    if(!rating&&!comment.trim())return;
    useEditorStore.getState().updateMarker(marker.id,{feedback:[...(marker.feedback??[]),{id:crypto.randomUUID(),at:Date.now(),...(rating?{rating}:{}),comment:comment.trim()}]});setComment('');
  };
  return <article ref={ref} data-marker-row={marker.id} className={`border-b border-zinc-100 p-4 dark:border-zinc-800 ${selected?'bg-sky-50/60 dark:bg-sky-950/20':''}`}>
    <div className="flex items-center gap-2">
      <Button title={f('Go to marker')} onClick={()=>{useEditorStore.getState().seekTo(marker.time);useEditorStore.setState({selectedMarkerId:marker.id});}}>{number}<Flag size={13}/><span className="tabular-nums">{formatTime(marker.time)}</span></Button>
      <span className="text-zinc-400">·</span>
      <input aria-label={f('Marker name')} value={name} placeholder={f('Marker {number}',{number})} onChange={e=>setName(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape')setName(marker.name);}} className="min-w-0 flex-1 rounded bg-transparent px-2 py-1 text-sm hover:bg-zinc-50 focus:outline-indigo-400 dark:hover:bg-zinc-800"/>
      <ActionMenu label={f('Marker options')} actions={[
        ...(marker.end!==undefined?[{id:'lock',label:'Lock region for agents',icon:<LockKeyhole size={13}/>,checked:!!marker.locked,run:()=>useEditorStore.getState().updateMarker(marker.id,{locked:!marker.locked})}]:[]),
        {id:'delete-marker',label:f('Delete marker'),icon:<Trash2 size={13}/>,run:()=>useEditorStore.getState().removeMarker(marker.id)},
      ]}/>
    </div>
    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-zinc-500">
      <span>{marker.author==='agent'?'Agent':'You'}{marker.locked?' · Locked for agents':''}</span>
      {(['time','end'] as const).map(key=><label key={key} className="flex items-center gap-1">{key==='time'?'Start':'End'}
        <input key={`${key}:${marker[key]}`} aria-label={key==='time'?'Marker start':'Marker end'} type="number" min={0} max={duration} step={.01} defaultValue={Number((marker[key]??marker.time).toFixed(3))} className="w-24 rounded border border-zinc-200 bg-transparent px-2 py-1 dark:border-zinc-700"
          onBlur={e=>{if(Number(e.target.value)===Number((marker[key]??marker.time).toFixed(3)))return;useEditorStore.getState().updateMarker(marker.id,{[key]:key==='end'&&Number(e.target.value)===Number(marker.time.toFixed(3))?marker.time:key==='time'&&Number(e.target.value)===Number((marker.end??marker.time).toFixed(3))?(marker.end??marker.time):Number(e.target.value)});e.target.value=String(useEditorStore.getState().markers.find(m=>m.id===marker.id)?.[key]??useEditorStore.getState().markers.find(m=>m.id===marker.id)?.time??'');}}
          onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>
      </label>)}
      {marker.end!==undefined&&<span>{formatTime(marker.end-marker.time)} duration</span>}
    </div>
    <p className="mt-1 text-[11px] text-zinc-400">{marker.locked?'Unlock this region before collapsing it to a point.':'Equal start and end make a point marker; increase the end to make a region.'}</p>
    <textarea aria-label={f('Marker description')} value={description} placeholder={f('Description')} onChange={e=>setDescription(e.target.value)} onBlur={commit} rows={2} className="mt-2 w-full resize-y rounded border border-zinc-200 bg-transparent p-2 text-xs dark:border-zinc-700"/>
    {marker.decision&&<div className="mt-2 text-sm">
      <p>{marker.decision.summary}</p>
      <details className="mt-2 text-xs text-zinc-500"><summary className="cursor-pointer">Decision details</summary><p className="mt-2 whitespace-pre-wrap">{marker.decision.details}</p><ul className="mt-2 list-inside list-disc">{marker.decision.evidence.map((e,i)=><li key={i}>{e}</li>)}</ul></details>
    </div>}
    {!!marker.history?.length&&<details className="mt-2 text-xs text-zinc-500"><summary className="cursor-pointer">Annotation history</summary>{marker.history.map((version,i)=><p key={i} className="mt-2 whitespace-pre-wrap">{formatTime(version.time)}{version.end===undefined?'':`–${formatTime(version.end)}`} · {version.name}<br/>{version.description}</p>)}</details>}
    {marker.author==='agent'&&<div className="mt-3">
      <div className="flex items-center gap-2"><Button title="Approve decision" onClick={()=>feedback('up')}><ThumbsUp size={14}/></Button><Button title="Dislike decision" onClick={()=>feedback('down')}><ThumbsDown size={14}/></Button><input aria-label="Decision feedback" placeholder="Add feedback" value={comment} onChange={e=>setComment(e.target.value)} className="min-w-0 flex-1 rounded border border-zinc-200 bg-transparent px-2 py-1 text-xs dark:border-zinc-700"/><Button disabled={!comment.trim()} onClick={()=>feedback()}>Save</Button></div>
      {!!marker.feedback?.length&&<ul className="mt-2 space-y-1 text-xs text-zinc-500">{marker.feedback.map(item=><li key={item.id}>{item.rating==='up'?'👍 ':item.rating==='down'?'👎 ':''}{item.comment||'Feedback recorded'} <time className="text-zinc-400">{new Date(item.at).toLocaleString()}</time></li>)}</ul>}
    </div>}
  </article>;
}
export default function MarkersPanel() {
  const f=useForkI18n(),markers=useEditorStore(s=>s.markers),duration=useEditorStore(s=>s.duration);
  return <div className="min-h-0 flex-1 overflow-y-auto pt-12" data-markers-panel>
    <div className="px-4"><Button disabled={!duration} onClick={()=>useEditorStore.getState().addMarker(useEditorStore.getState().currentTime)}><Flag size={14}/>{f('Add marker')}</Button></div>
    {!markers.length&&<p className="p-4 text-sm text-zinc-400">Add a point marker at the playhead, or drag in the marker lane to annotate a region.</p>}
    {markers.map((m,i)=><MarkerRow key={m.id} marker={m} number={i+1}/>)}
  </div>;
}
