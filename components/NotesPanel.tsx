"use client";
import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowRight,History,LockKeyhole,LockKeyholeOpen,Pencil,ShieldCheck,Trash2} from 'lucide-react';
import {useEditorStore} from '@/lib/store';
import type {ProjectMarker} from '@/lib/types';
import {formatTime} from '@/lib/edits';
import {updateMarkerBounds} from '@/lib/compact-markers';
import {useForkI18n} from './I18nProvider';
import Button from './Button';
import ActionMenu from './ActionMenu';
import PanelScrollArea from './PanelScrollArea';
import EntryHeading from './EntryHeading';
import {AgentDecisionButton} from './AgentDecisionDialog';
import {selectNote} from './notes-navigation';
import './NotesPanel.css';

type NoteEntry={source:'marker'|'hint';note:ProjectMarker};
function updateEntry(entry:NoteEntry,patch:Partial<Pick<ProjectMarker,'name'|'description'|'time'|'end'|'locked'|'editLocked'>>){
  const state=useEditorStore.getState();
  if(entry.source==='marker'){state.updateNote(entry.note.id,patch);return;}
  state.setAgentInstructions({...state.agentInstructions,hints:state.agentInstructions.hints.map(hint=>hint.id!==entry.note.id?hint:{...hint,
    ...('name'in patch?{name:patch.name!}:{}),...('description'in patch?{comment:patch.description!}:{}),...('time'in patch?{start:patch.time!}:{}),...('end'in patch?{end:patch.end??patch.time??hint.start}:{}),...('locked'in patch?{protected:patch.locked!}:{}),...('editLocked'in patch?{editLocked:patch.editLocked!}:{})})});
}
function NoteRow({entry,number,editing,onEdit,onDone}:{entry:NoteEntry;number:number;editing:boolean;onEdit:()=>void;onDone:()=>void}){
  const {note,source}=entry,f=useForkI18n(),selected=useEditorStore(s=>source==='marker'?s.selectedMarkerId===note.id:s.selectedAgentId===note.id),duration=useEditorStore(s=>s.duration);
  const row=useRef<HTMLElement>(null),nameInput=useRef<HTMLInputElement>(null);
  const [name,setName]=useState(note.name),[description,setDescription]=useState(note.description),[start,setStart]=useState(String(note.time)),[end,setEnd]=useState(note.end===undefined?'':String(note.end)),[error,setError]=useState(''),[history,setHistory]=useState(false);
  useEffect(()=>{if(selected)row.current?.scrollIntoView({block:'nearest'});},[selected]);
  useEffect(()=>{if(editing)nameInput.current?.focus();},[editing]);
  const begin=()=>{setName(note.name);setDescription(note.description);setStart(String(note.time));setEnd(note.end===undefined?'':String(note.end));setError('');onEdit();};
  const attempt=(action:()=>void)=>{try{action();setError('');}catch(e){setError(e instanceof Error?e.message:String(e));}};
  const seek=()=>{useEditorStore.getState().seekTo(note.time);selectNote(note.id,source);};
  const save=()=>attempt(()=>{
    const patch={name:name.trim(),description,time:Number(start),end:end.trim()===''?undefined:Number(end)};
    if(start.trim()===''||!updateMarkerBounds(note,patch,duration))throw Error(note.locked?'Unlock KEEP protection before collapsing this region.':'Enter valid start and end times within the video.');
    updateEntry(entry,patch);onDone();
  });
  return <article ref={row} data-note-id={note.id} data-note-source={source} className={`note-row border-b border-zinc-100 p-4 dark:border-zinc-800 ${selected?'bg-sky-50/60 dark:bg-sky-950/20':''}`}>
    <EntryHeading number={number} title={<span className="break-words text-sm">{note.name||f('Note {number}',{number})}</span>} time={<button type="button" title={f('Go to note')} onClick={seek} className="rounded text-left hover:text-blue-600 hover:underline focus-visible:outline-2 focus-visible:outline-blue-500">{formatTime(note.time)}{note.end!==undefined&&` – ${formatTime(note.end)}`}</button>} actions={<div className="note-tools flex items-center">
      <AgentDecisionButton decisionId={note.decision?.id}/>
      <Button variant="icon" title={f(note.editLocked?'Unlock note editing':'Lock note editing')} aria-label={f(note.editLocked?'Unlock note editing':'Lock note editing')} aria-pressed={!!note.editLocked} onClick={()=>attempt(()=>updateEntry(entry,{editLocked:!note.editLocked}))}>{note.editLocked?<LockKeyhole size={14}/>:<LockKeyholeOpen size={14}/>}</Button>
      <ActionMenu label={f('Note options')} actions={[
        {id:'edit-note',label:f('Edit note…'),icon:<Pencil size={13}/>,disabled:!!note.editLocked,run:begin},
        {id:'go-note',label:f('Go to note'),icon:<ArrowRight size={13}/>,run:seek},
        ...(note.end!==undefined?[{id:'keep-note',label:f('KEEP — protect video from agent cuts'),icon:<ShieldCheck size={13}/>,checked:!!note.locked,disabled:!!note.editLocked,run:()=>attempt(()=>updateEntry(entry,{locked:!note.locked}))}]:[]),
        ...(note.history?.length||note.feedback?.length?[{id:'history',label:f('Annotation history'),icon:<History size={13}/>,run:()=>setHistory(value=>!value)}]:[]),
        {id:'delete-note',label:f('Delete note'),icon:<Trash2 size={13}/>,disabled:!!note.editLocked,run:()=>attempt(()=>{const state=useEditorStore.getState();if(source==='marker')state.removeNote(note.id);else state.setAgentInstructions({...state.agentInstructions,hints:state.agentInstructions.hints.filter(hint=>hint.id!==note.id)});})},
      ]}/>
    </div>}/>
    {note.locked&&<p className="mb-1 ml-[22px] flex items-center gap-1 text-[10px] text-zinc-500"><ShieldCheck size={11}/>{f('KEEP — video protected')}</p>}
    {editing&&!note.editLocked?<form className="ml-[22px] mt-2 grid min-w-0 gap-3" onSubmit={event=>{event.preventDefault();save();}} onKeyDown={event=>{event.stopPropagation();if(event.key==='Escape'){event.preventDefault();onDone();}}}>
      <label className="grid gap-1 text-xs text-zinc-500">{f('Note name')}<input ref={nameInput} aria-label={f('Note name')} value={name} onChange={event=>setName(event.target.value)} className="w-full min-w-0 rounded border border-zinc-200 bg-transparent px-2 py-1.5 text-sm text-zinc-800 dark:border-zinc-700 dark:text-zinc-200"/></label>
      <div className="grid grid-cols-2 gap-2">{([{label:'Start',value:start,set:setStart,required:true},{label:'End (optional)',value:end,set:setEnd,required:false}] as const).map(field=><label key={field.label} className="grid min-w-0 gap-1 text-xs text-zinc-500">{f(field.label)}<input aria-label={f(field.label)} type="number" min={0} max={duration} step="any" required={field.required} value={field.value} onChange={event=>field.set(event.target.value)} className="w-full min-w-0 rounded border border-zinc-200 bg-transparent px-2 py-1.5 dark:border-zinc-700"/></label>)}</div>
      <label className="grid gap-1 text-xs text-zinc-500">{f('Description')}<textarea aria-label={f('Note description')} value={description} onChange={event=>setDescription(event.target.value)} rows={3} className="w-full min-w-0 resize-y rounded border border-zinc-200 bg-transparent p-2 text-sm text-zinc-800 dark:border-zinc-700 dark:text-zinc-200"/></label>
      <div className="flex justify-end gap-1"><Button onClick={onDone}>{f('Cancel')}</Button><Button type="submit">{f('Save')}</Button></div>
    </form>:note.description&&<p className="ml-[22px] whitespace-pre-wrap break-words text-sm text-zinc-700 dark:text-zinc-300">{note.description}</p>}
    {history&&<div className="ml-[22px] mt-3 space-y-2 text-xs text-zinc-500">{note.history?.map((item,index)=><p key={index} className="whitespace-pre-wrap">{formatTime(item.time)}{item.end===undefined?'':` – ${formatTime(item.end)}`} · {item.name}<br/>{item.description}</p>)}{note.feedback?.map(item=><p key={item.id}>{item.rating==='up'?'👍 ':item.rating==='down'?'👎 ':''}{item.comment||f('Feedback recorded')}</p>)}</div>}
    {error&&<p role="alert" className="ml-[22px] mt-2 text-xs text-red-600">{f(error)}</p>}
  </article>;
}
function ProjectBrief(){
  const f=useForkI18n(),brief=useEditorStore(s=>s.agentInstructions.brief),[editing,setEditing]=useState(false),[draft,setDraft]=useState('');
  return <section className="note-row border-b border-zinc-100 p-4 dark:border-zinc-800" aria-label={f('Project brief')}>
    <div className="flex items-center justify-between"><h3 className="text-xs font-medium text-zinc-500">{f('Project brief')}</h3><div className="note-tools"><Button variant="icon" aria-label={f('Edit project brief')} title={f('Edit project brief')} onClick={()=>{setDraft(brief);setEditing(true);}}><Pencil size={14}/></Button></div></div>
    {editing?<form onSubmit={event=>{event.preventDefault();useEditorStore.getState().setBrief(draft);setEditing(false);}} onKeyDown={event=>{event.stopPropagation();if(event.key==='Escape'){event.preventDefault();setEditing(false);}}}>
      <textarea autoFocus aria-label={f('Project brief')} value={draft} onChange={event=>setDraft(event.target.value)} rows={3} className="mt-1 w-full resize-y rounded-lg border border-zinc-200 bg-transparent p-2 text-sm dark:border-zinc-700"/>
      <div className="mt-1 flex justify-end gap-1"><Button onClick={()=>setEditing(false)}>{f('Cancel')}</Button><Button type="submit">{f('Save')}</Button></div>
    </form>:<button type="button" onClick={()=>{setDraft(brief);setEditing(true);}} className={`block w-full whitespace-pre-wrap text-left text-sm ${brief?'text-zinc-700 dark:text-zinc-300':'text-zinc-400'}`}>{brief||f('Describe the goal, desired length and editing style…')}</button>}
  </section>;
}
export default function NotesPanel(){
  const f=useForkI18n(),markers=useEditorStore(s=>s.markers),hints=useEditorStore(s=>s.agentInstructions.hints),responseNotes=useEditorStore(s=>s.agentResponseNotes),[editingKey,setEditingKey]=useState<string|null>(null);
  const notes=useMemo<NoteEntry[]>(()=>[
    ...markers.filter(note=>!note.decision?.kind||note.decision.kind==='review').map(note=>({source:'marker' as const,note})),
    ...hints.map(hint=>({source:'hint' as const,note:{id:hint.id,time:hint.start,...(hint.end>hint.start?{end:hint.end}:{}),name:hint.name,description:hint.comment,locked:hint.protected,editLocked:hint.editLocked,author:'human' as const}})),
  ].sort((a,b)=>a.note.time-b.note.time),[markers,hints]);
  useEffect(()=>{const edit=(event:Event)=>{const detail=(event as CustomEvent<{id:string;source?:string}>).detail;if(detail?.id)setEditingKey(`${detail.source??'marker'}:${detail.id}`);};window.addEventListener('rescript:edit-note',edit);return()=>window.removeEventListener('rescript:edit-note',edit);},[]);
  return <PanelScrollArea data-notes-panel aria-label={f('Notes')}>
    <ProjectBrief/>
    {responseNotes&&<details className="border-b border-zinc-100 p-4 text-xs text-zinc-500 dark:border-zinc-800"><summary className="cursor-pointer">{f('Agent summary')}</summary><p className="mt-2 whitespace-pre-wrap">{responseNotes}</p></details>}
    {!notes.length&&<p className="p-4 text-sm text-zinc-400">{f('Add a note at the playhead or annotate a selected timeline range.')}</p>}
    {notes.map((entry,index)=>{const key=`${entry.source}:${entry.note.id}`;return <NoteRow key={key} entry={entry} number={index+1} editing={editingKey===key} onEdit={()=>setEditingKey(key)} onDone={()=>setEditingKey(null)}/>;})}
  </PanelScrollArea>;
}
