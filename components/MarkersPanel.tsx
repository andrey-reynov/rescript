"use client";
import {useEffect, useRef, useState} from 'react';
import {ArrowRight, LockKeyhole, Pencil, ThumbsDown, ThumbsUp, Trash2} from 'lucide-react';
import {useEditorStore} from '@/lib/store';
import type {ProjectMarker} from '@/lib/types';
import {formatTime} from '@/lib/edits';
import {updateMarkerBounds} from '@/lib/compact-markers';
import {useForkI18n} from './I18nProvider';
import Button from './Button';
import ActionMenu from './ActionMenu';
import PanelScrollArea from './PanelScrollArea';

function MarkerRow({marker,number}:{marker:ProjectMarker;number:number}) {
  const f=useForkI18n(),selected=useEditorStore(s=>s.selectedMarkerId===marker.id),duration=useEditorStore(s=>s.duration);
  const ref=useRef<HTMLElement>(null),nameRef=useRef<HTMLInputElement>(null);
  const [editing,setEditing]=useState(false),[name,setName]=useState(marker.name),[description,setDescription]=useState(marker.description);
  const [start,setStart]=useState(String(marker.time)),[end,setEnd]=useState(marker.end===undefined?'':String(marker.end));
  const [error,setError]=useState(''),[comment,setComment]=useState('');
  useEffect(()=>{if(selected)ref.current?.scrollIntoView({block:'nearest'});},[selected]);
  useEffect(()=>{if(editing)nameRef.current?.focus();},[editing]);
  const edit=()=>{setName(marker.name);setDescription(marker.description);setStart(String(marker.time));setEnd(marker.end===undefined?'':String(marker.end));setError('');setEditing(true);};
  const seek=()=>{useEditorStore.getState().seekTo(marker.time);useEditorStore.setState({selectedMarkerId:marker.id});};
  const save=()=>{
    const patch={name:name.trim(),description,time:Number(start),end:end.trim()===''?undefined:Number(end)};
    if(start.trim()===''||!updateMarkerBounds(marker,patch,duration)){
      setError(marker.locked?'Unlock this region before collapsing it to a point.':'Enter valid start and end times within the video.');return;
    }
    useEditorStore.getState().updateMarker(marker.id,patch);setEditing(false);setError('');
  };
  const feedback=(rating?:'up'|'down')=>{
    if(!rating&&!comment.trim())return;
    useEditorStore.getState().updateMarker(marker.id,{feedback:[...(marker.feedback??[]),{id:crypto.randomUUID(),at:Date.now(),...(rating?{rating}:{}),comment:comment.trim()}]});setComment('');
  };
  return <article ref={ref} data-marker-row={marker.id} className={`border-b border-zinc-100 p-4 dark:border-zinc-800 ${selected?'bg-sky-50/60 dark:bg-sky-950/20':''}`}>
    <div className="flex min-w-0 items-center gap-2">
      <span className="min-w-3.5 text-xs tabular-nums text-zinc-400">{number}</span>
      <h3 className="min-w-0 flex-1 break-words text-sm font-medium text-zinc-800 dark:text-zinc-200">{marker.name||f('Marker {number}',{number})}</h3>
      {marker.locked&&<LockKeyhole size={13} className="shrink-0 text-zinc-400" aria-label={f('Locked for agents')}/>}
      <ActionMenu label={f('Marker options')} actions={[
        {id:'edit-marker',label:f('Edit marker…'),icon:<Pencil size={13}/>,run:edit},
        {id:'go-to-marker',label:f('Go to marker'),icon:<ArrowRight size={13}/>,run:seek},
        ...(marker.end!==undefined?[{id:'lock',label:f('Lock region for agents'),icon:<LockKeyhole size={13}/>,checked:!!marker.locked,run:()=>useEditorStore.getState().updateMarker(marker.id,{locked:!marker.locked})}]:[]),
        {id:'delete-marker',label:f('Delete marker'),icon:<Trash2 size={13}/>,run:()=>useEditorStore.getState().removeMarker(marker.id)},
      ]}/>
    </div>
    {editing?<form className="ml-[22px] mt-2 grid min-w-0 gap-3" onSubmit={e=>{e.preventDefault();save();}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();setEditing(false);}}}>
      <label className="grid gap-1 text-xs text-zinc-500">{f('Marker name')}<input ref={nameRef} aria-label={f('Marker name')} value={name} onChange={e=>setName(e.target.value)} className="w-full min-w-0 rounded border border-zinc-200 bg-transparent px-2 py-1.5 text-sm text-zinc-800 dark:border-zinc-700 dark:text-zinc-200"/></label>
      <div className="grid grid-cols-2 gap-2">
        <label className="grid min-w-0 gap-1 text-xs text-zinc-500">{f('Start')}<input aria-label={f('Marker start')} type="number" min={0} max={duration} step="any" required value={start} onChange={e=>setStart(e.target.value)} className="w-full min-w-0 rounded border border-zinc-200 bg-transparent px-2 py-1.5 dark:border-zinc-700"/></label>
        <label className="grid min-w-0 gap-1 text-xs text-zinc-500">{f('End (optional)')}<input aria-label={f('Marker end')} type="number" min={0} max={duration} step="any" value={end} onChange={e=>setEnd(e.target.value)} className="w-full min-w-0 rounded border border-zinc-200 bg-transparent px-2 py-1.5 dark:border-zinc-700"/></label>
      </div>
      <p className="text-[11px] text-zinc-400">{f(marker.locked?'Unlock this region before collapsing it to a point.':'Equal start and end make a point marker; increase the end to make a region.')}</p>
      <label className="grid gap-1 text-xs text-zinc-500">{f('Marker description')}<textarea aria-label={f('Marker description')} value={description} onChange={e=>setDescription(e.target.value)} rows={3} className="w-full min-w-0 resize-y rounded border border-zinc-200 bg-transparent p-2 text-sm text-zinc-800 dark:border-zinc-700 dark:text-zinc-200"/></label>
      {error&&<p role="alert" className="text-xs text-red-600">{f(error)}</p>}
      <div className="flex justify-end gap-1"><Button type="button" onClick={()=>setEditing(false)}>{f('Cancel')}</Button><Button type="submit">{f('Save')}</Button></div>
    </form>:<>
      <button type="button" title={f('Go to marker')} onClick={seek} className="-mt-1 mb-2 ml-[22px] block rounded py-0.5 text-left text-xs tabular-nums text-zinc-500 hover:text-blue-600 hover:underline focus-visible:outline-2 focus-visible:outline-blue-500 dark:text-zinc-400 dark:hover:text-blue-400">
        {formatTime(marker.time)}{marker.end!==undefined&&` – ${formatTime(marker.end)}`}
      </button>
      {marker.description&&<p className="ml-[22px] whitespace-pre-wrap break-words text-sm text-zinc-700 dark:text-zinc-300">{marker.description}</p>}
    </>}
    {marker.decision&&<div className="ml-[22px] mt-2 text-sm">
      <p>{marker.decision.summary}</p>
      <details className="mt-2 text-xs text-zinc-500"><summary className="cursor-pointer">{f('Decision details')}</summary><p className="mt-2 whitespace-pre-wrap">{marker.decision.details}</p><ul className="mt-2 list-inside list-disc">{marker.decision.evidence.map((e,i)=><li key={i}>{e}</li>)}</ul></details>
    </div>}
    {!!marker.history?.length&&<details className="ml-[22px] mt-2 text-xs text-zinc-500"><summary className="cursor-pointer">{f('Annotation history')}</summary>{marker.history.map((version,i)=><p key={i} className="mt-2 whitespace-pre-wrap">{formatTime(version.time)}{version.end===undefined?'':`–${formatTime(version.end)}`} · {version.name}<br/>{version.description}</p>)}</details>}
    {marker.author==='agent'&&<details className="ml-[22px] mt-2 text-xs text-zinc-500">
      <summary className="cursor-pointer">{f('Agent feedback')}</summary>
      <div className="mt-2 flex flex-wrap items-center gap-2"><Button title={f('Approve decision')} onClick={()=>feedback('up')}><ThumbsUp size={14}/></Button><Button title={f('Dislike decision')} onClick={()=>feedback('down')}><ThumbsDown size={14}/></Button><input aria-label={f('Decision feedback')} placeholder={f('Add feedback')} value={comment} onChange={e=>setComment(e.target.value)} className="min-w-0 flex-1 rounded border border-zinc-200 bg-transparent px-2 py-1 text-xs dark:border-zinc-700"/><Button disabled={!comment.trim()} onClick={()=>feedback()}>{f('Save')}</Button></div>
      {!!marker.feedback?.length&&<ul className="mt-2 space-y-1 text-xs text-zinc-500">{marker.feedback.map(item=><li key={item.id}>{item.rating==='up'?'👍 ':item.rating==='down'?'👎 ':''}{item.comment||f('Feedback recorded')} <time className="text-zinc-400">{new Date(item.at).toLocaleString()}</time></li>)}</ul>}
    </details>}
  </article>;
}
export default function MarkersPanel() {
  const f=useForkI18n(),markers=useEditorStore(s=>s.markers);
  return <PanelScrollArea className="pt-2" data-markers-panel aria-label={f('Markers')}>
    {!markers.length&&<p className="p-4 text-sm text-zinc-400">{f('Add a point marker at the playhead, or select a timeline range and choose Add marker.')}</p>}
    {markers.map((m,i)=><MarkerRow key={m.id} marker={m} number={i+1}/>)}
  </PanelScrollArea>;
}
