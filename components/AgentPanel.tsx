"use client";
import {useEffect,useRef,useState} from 'react';
import {Download,Plus,Sparkles,Trash2,Check,X} from 'lucide-react';
import {useEditorStore} from '@/lib/store';
import {flushProjectAutosave} from '@/lib/autosave';
import type {AgentHint} from '@/lib/agent-handoff';
import Button from './Button';
import Dropdown from './Dropdown';
import {useForkI18n} from './I18nProvider';

export function selectAgentItem(id:string) {
  useEditorStore.setState({selectedAgentId:id,captionStyleOpen:false});
  window.dispatchEvent(new Event('rescript:show-ai'));
}
export function addAgentHint(start:number,end:number) {
  const s=useEditorStore.getState(),id=crypto.randomUUID();
  s.setAgentInstructions({...s.agentInstructions,hints:[...s.agentInstructions.hints,{id,start,end,name:'',comment:'',protected:false}]});
  selectAgentItem(id);
  requestAnimationFrame(()=>document.querySelector<HTMLTextAreaElement>(`[data-ai-hint-row="${id}"] textarea`)?.focus());
}
function HintRow({hint}:{hint:AgentHint}) {
  const f=useForkI18n(),selected=useEditorStore(s=>s.selectedAgentId===hint.id),ref=useRef<HTMLElement>(null);
  const [error,setError]=useState('');
  useEffect(()=>{if(selected)ref.current?.scrollIntoView({block:'nearest'});},[selected]);
  const update=(patch:Partial<AgentHint>)=>{
    try{const s=useEditorStore.getState();s.setAgentInstructions({...s.agentInstructions,hints:s.agentInstructions.hints.map(h=>h.id===hint.id?{...h,...patch}:h)});setError('');}
    catch(e){setError(e instanceof Error?e.message:String(e));}
  };
  return <article ref={ref} data-ai-hint-row={hint.id} className={`space-y-2 border-b border-zinc-200 p-4 dark:border-zinc-700 ${selected?'bg-sky-50 dark:bg-sky-950/30':''}`}>
    <div className="flex items-center gap-2"><Button onClick={()=>{selectAgentItem(hint.id);useEditorStore.getState().seekTo(hint.start);}}><Sparkles size={14}/>{hint.start.toFixed(2)}–{hint.end.toFixed(2)}</Button><Button variant="icon" title={f('Delete instruction')} onClick={()=>{const s=useEditorStore.getState();s.setAgentInstructions({...s.agentInstructions,hints:s.agentInstructions.hints.filter(h=>h.id!==hint.id)});}}><Trash2 size={14}/></Button></div>
    <input key={`name:${hint.name}`} aria-label={f('Instruction name')} defaultValue={hint.name} placeholder={f('Instruction name')} onBlur={e=>{if(e.target.value!==hint.name)update({name:e.target.value});}} className="w-full rounded border border-zinc-200 bg-transparent p-2 text-sm dark:border-zinc-700"/>
    <textarea key={`comment:${hint.comment}`} aria-label={f('Instructions for this region')} defaultValue={hint.comment} placeholder={f('Explain what to keep, shorten or review here…')} onBlur={e=>{if(e.target.value!==hint.comment)update({comment:e.target.value});}} rows={3} className="w-full rounded border border-zinc-200 bg-transparent p-2 text-sm dark:border-zinc-700"/>
    <div className="flex flex-wrap gap-2">{(['start','end'] as const).map(key=><label key={key} className="text-xs">{f(key==='start'?'Start':'End')}<input key={hint[key]} aria-label={f(key==='start'?'Instruction start':'Instruction end')} type="number" min={0} step={.01} defaultValue={Number(hint[key].toFixed(3))} onBlur={e=>{if(Number(e.target.value)!==Number(hint[key].toFixed(3)))update({[key]:Number(e.target.value)});}} className="ml-1 w-24 rounded border border-zinc-200 bg-transparent p-1 dark:border-zinc-700"/></label>)}</div>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={hint.protected} disabled={hint.start===hint.end} onChange={e=>update({protected:e.target.checked})}/>{f('Protect from changes')}</label>
    {error&&<p role="alert" className="text-xs text-red-600">{f(error)}</p>}
  </article>;
}
export default function AgentPanel() {
  const f=useForkI18n(),instructions=useEditorStore(s=>s.agentInstructions),mode=useEditorStore(s=>s.aiMode),cuts=useEditorStore(s=>s.manualCuts),selected=useEditorStore(s=>s.selectedAgentId),notes=useEditorStore(s=>s.agentResponseNotes);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const selectedRow=useRef<HTMLElement>(null);
  useEffect(()=>{selectedRow.current?.scrollIntoView({block:'nearest'});},[selected]);
  const exportFile=async()=>{setBusy(true);setMessage('');try{await flushProjectAutosave();const id=useEditorStore.getState().projectId;if(!id||!window.rescriptDesktop)throw Error('Export requires a saved desktop project.');const file=await window.rescriptDesktop.projects.exportAI(id);if(file)setMessage(f('AI package saved. Give the file to your external agent and import its returned copy here.'));}catch(e){setMessage(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
  const proposals=[...new Map(cuts.filter(c=>c.agent).map(c=>[c.agent!.proposalId,c])).values()];
  return <div data-ai-panel className="min-h-0 flex-1 overflow-y-auto pt-12">
    <div className="space-y-3 border-b border-zinc-200 p-4 dark:border-zinc-700">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mode} onChange={e=>useEditorStore.getState().setAiMode(e.target.checked)}/>{f('Instructions for agent')}</label>
      <p className="text-xs text-zinc-500">{f('Select a timeline range, then choose Add instruction. Existing cuts and human markers are read-only in this mode.')}</p>
      <label className="block text-xs text-zinc-500">{f('General brief')}<textarea key={instructions.brief} defaultValue={instructions.brief} onBlur={e=>{const s=useEditorStore.getState();if(e.target.value!==s.agentInstructions.brief)s.setAgentInstructions({...s.agentInstructions,brief:e.target.value});}} rows={3} className="mt-1 w-full rounded border border-zinc-200 bg-transparent p-2 text-sm text-zinc-800 dark:border-zinc-700 dark:text-zinc-100"/></label>
      <Dropdown label={f('Editing scope')} value={instructions.scope} options={[{value:'annotated',label:f('Only regions with instructions')},{value:'whole',label:f('Entire project')}]} onChange={scope=>{const s=useEditorStore.getState();s.setAgentInstructions({...s.agentInstructions,scope:scope as 'annotated'|'whole'});}}/>
      <p className="text-xs text-zinc-500">{f('Protection wins over region comments; region comments win over the general brief. Unclear footage should be kept for review.')}</p>
      <Button disabled={busy||typeof window==='undefined'||!window.rescriptDesktop} onClick={()=>void exportFile()}><Download size={14}/>{f(busy?'Preparing…':'Export AI package…')}</Button>
      {message&&<p role="status" className="text-xs">{message}</p>}
    </div>
    <div className="flex flex-wrap items-center gap-2 p-4"><h3 className="mr-auto text-xs text-zinc-500">{f('My instructions')}</h3><Button onClick={()=>addAgentHint(useEditorStore.getState().currentTime,useEditorStore.getState().currentTime)}><Plus size={14}/>{f('Point')}</Button></div>
    {instructions.hints.map(h=><HintRow key={h.id} hint={h}/>)}
    <h3 className="p-4 text-xs text-zinc-500">{f('Agent proposals')}</h3>
    <p className="px-4 pb-3 text-xs text-zinc-500">{f('Pending and accepted proposals skip media during playback and export. Reject restores only the agent contribution.')}</p>
    {notes&&<p className="whitespace-pre-wrap px-4 pb-3 text-sm">{notes}</p>}
    {proposals.map(c=><article ref={selected===c.agent!.proposalId?selectedRow:undefined} data-ai-proposal={c.agent!.proposalId} key={c.agent!.proposalId} className={`space-y-2 border-b border-zinc-200 p-4 dark:border-zinc-700 ${selected===c.agent!.proposalId?'bg-amber-50 dark:bg-amber-950/30':''}`}>
      <Button onClick={()=>{selectAgentItem(c.agent!.proposalId);useEditorStore.getState().seekTo(c.start);}}><Sparkles size={14}/>{c.start.toFixed(2)}–{c.end.toFixed(2)} · {f(c.agent!.status==='pending'?'Pending':c.agent!.status==='accepted'?'Accepted':'Rejected')}</Button>
      <p className="text-sm">{c.agent!.reason}</p>
      {(c.agent!.details||c.agent!.evidence.length>0)&&<details className="text-xs text-zinc-500"><summary>{f('Decision details')}</summary><p className="whitespace-pre-wrap">{c.agent!.details}</p>{c.agent!.evidence.map((e,i)=><p key={i}>{e}</p>)}</details>}
      <div className="flex gap-2"><Button disabled={c.agent!.status==='accepted'} onClick={()=>useEditorStore.getState().reviewAgentProposal(c.agent!.proposalId,'accepted')}><Check size={14}/>{f('Accept')}</Button><Button disabled={c.agent!.status==='rejected'} onClick={()=>useEditorStore.getState().reviewAgentProposal(c.agent!.proposalId,'rejected')}><X size={14}/>{f('Reject')}</Button></div>
    </article>)}
    {!proposals.length&&<p className="px-4 pb-4 text-sm text-zinc-500">{f('Import an AI project from Project Manager to review proposals.')}</p>}
  </div>;
}
