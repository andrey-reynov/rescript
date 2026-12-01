"use client";
import {useEffect,useState} from 'react';
import {ChevronDown,Sparkles,ThumbsDown,ThumbsUp,Undo2} from 'lucide-react';
import {useEditorStore} from '@/lib/store';
import {formatTime} from '@/lib/edits';
import AgentModal from './AgentModal';
import Button from './Button';
import {useForkI18n} from './I18nProvider';

type Feedback={id:string;at:number;rating?:'up'|'down';comment:string};
type DecisionView={id:string;title:string;start:number;end?:number;reason:string;details:string;evidence:string[];status?:'pending'|'accepted'|'rejected';kind?:string;changes?:Array<{wordId:number;before:string;after:string;start:number;end:number}>;feedback:Feedback[];history?:Array<{time:number;end?:number;name:string;description:string}>};
export function openAgentDecision(id:string){window.dispatchEvent(new CustomEvent('rescript:agent-decision',{detail:{id}}));}
export function AgentDecisionButton({decisionId}:{decisionId?:string}){
  const f=useForkI18n();
  return decisionId?<Button variant="icon" title={f('Agent decision')} aria-label={f('Agent decision')} onClick={()=>openAgentDecision(decisionId)}><Sparkles size={14}/></Button>:null;
}
function DecisionContent({decision}:{decision:DecisionView}){
  const f=useForkI18n(),last=decision.feedback.at(-1),[rating,setRating]=useState<'up'|'down'|undefined>(last?.rating),[comment,setComment]=useState(''),[feedbackOpen,setFeedbackOpen]=useState(false),[detailsOpen,setDetailsOpen]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(''),[dirty,setDirty]=useState(false);
  const save=()=>{
    try{useEditorStore.getState().addDecisionFeedback(decision.id,{rating,comment:comment.trim()});setDirty(false);setMessage(f('Feedback saved'));setError('');}
    catch(e){setError(e instanceof Error?e.message:String(e));}
  };
  const undo=()=>{try{useEditorStore.getState().undoAgentDecision(decision.id);setError('');}catch(e){setError(e instanceof Error?e.message:String(e));}};
  return <>
    <h3 className="text-base font-medium">{decision.title}</h3>
    <p className="mt-0.5 text-xs tabular-nums text-zinc-500">{formatTime(decision.start)}{decision.end!==undefined&&` – ${formatTime(decision.end)}`}</p>
    <p className="mt-4 whitespace-pre-wrap text-sm">{decision.reason}</p>
    {!!decision.changes?.length&&<div className="mt-4 grid grid-cols-2 gap-3 text-sm">
      <div><p className="mb-1 text-[11px] text-zinc-500">{f('Before')}</p><p className="whitespace-pre-wrap break-words">{decision.changes.map(change=>change.before).join(' ')}</p></div>
      <div><p className="mb-1 text-[11px] text-zinc-500">{f('After')}</p><p className="whitespace-pre-wrap break-words">{decision.changes.map(change=>change.after).join(' ')}</p></div>
    </div>}
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-1" role="group" aria-label={f('Decision feedback')}>
        {(['up','down'] as const).map(value=><Button key={value} variant="icon" aria-pressed={rating===value} title={f(value==='up'?'Good decision':'Poor decision')} aria-label={f(value==='up'?'Good decision':'Poor decision')} className={rating===value?'bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-300':''} onClick={()=>{setRating(rating===value?undefined:value);setFeedbackOpen(true);setDirty(true);setMessage('');}}>{value==='up'?<ThumbsUp size={14}/>:<ThumbsDown size={14}/>}</Button>)}
        <Button onClick={()=>setFeedbackOpen(value=>!value)} aria-expanded={feedbackOpen}>{f('Comment')}</Button>
      </div>
      <Button onClick={()=>setDetailsOpen(value=>!value)} aria-expanded={detailsOpen}>{f('More details')}<ChevronDown size={13}/></Button>
    </div>
    {feedbackOpen&&<form className="mt-3" onSubmit={event=>{event.preventDefault();save();}}>
      <textarea aria-label={f('Decision feedback')} placeholder={f('What worked, or what should change?')} value={comment} onChange={event=>{setComment(event.target.value);setDirty(true);setMessage('');}} rows={2} className="w-full resize-y rounded-lg border border-zinc-200 bg-transparent p-2 text-sm dark:border-zinc-700"/>
      <div className="mt-2 flex items-center justify-between gap-2"><span role="status" className="text-xs text-zinc-500">{message}</span><Button type="submit" disabled={!dirty||(!rating&&!comment.trim())}>{f('Save feedback')}</Button></div>
    </form>}
    {detailsOpen&&<div className="mt-4 space-y-3 border-t border-zinc-100 pt-3 text-xs text-zinc-500 dark:border-zinc-800">
      {decision.details&&<p className="whitespace-pre-wrap">{decision.details}</p>}
      {!!decision.evidence.length&&<ul className="list-inside list-disc">{decision.evidence.map((item,index)=><li key={index}>{item}</li>)}</ul>}
      {!!decision.history?.length&&<div><p className="font-medium">{f('Annotation history')}</p>{decision.history.map((item,index)=><p key={index} className="mt-2 whitespace-pre-wrap">{formatTime(item.time)}{item.end===undefined?'':` – ${formatTime(item.end)}`} · {item.name}<br/>{item.description}</p>)}</div>}
      {!!decision.feedback.length&&<div><p className="font-medium">{f('Feedback')}</p>{decision.feedback.map(item=><p key={item.id} className="mt-2 whitespace-pre-wrap">{item.rating==='up'?'👍 ':item.rating==='down'?'👎 ':''}{item.comment||f('Feedback recorded')} <time>{new Date(item.at).toLocaleString()}</time></p>)}</div>}
    </div>}
    {decision.kind!=='review'&&<div className="mt-4 border-t border-zinc-100 pt-3 dark:border-zinc-800"><Button disabled={decision.status==='rejected'} onClick={undo}><Undo2 size={14}/>{f(decision.status==='rejected'?'Decision undone':'Undo this decision')}</Button><p className="mt-1 text-[11px] text-zinc-500">{f('Feedback does not change the edit. Undo is a separate action.')}</p></div>}
    {error&&<p role="alert" className="mt-3 text-xs text-red-600">{f(error)}</p>}
  </>;
}
export default function AgentDecisionDialog(){
  const f=useForkI18n(),[id,setId]=useState<string|null>(null),markers=useEditorStore(s=>s.markers),cuts=useEditorStore(s=>s.manualCuts),feedback=useEditorStore(s=>s.decisionFeedback);
  useEffect(()=>{const close=()=>setId(null);window.addEventListener('rescript:version-changed',close);return()=>window.removeEventListener('rescript:version-changed',close);},[]);
  useEffect(()=>{const show=(event:Event)=>{const id=(event as CustomEvent<{id?:string}>).detail?.id;if(id)setId(id);};window.addEventListener('rescript:agent-decision',show);return()=>window.removeEventListener('rescript:agent-decision',show);},[]);
  if(!id)return null;
  const marker=markers.find(item=>item.decision?.id===id||item.id===id&&item.decision),cut=cuts.find(item=>item.agent?.proposalId===id);
  const decision=marker?.decision;
  const view:DecisionView|undefined=decision&&marker?{id:decision.id,title:marker.name||f(decision.kind==='correct'?'Correct transcript':decision.kind==='group'?'Group transcript words':decision.kind==='mark'?'Mark for deletion':'Review this moment'),start:marker.time,end:marker.end,reason:decision.summary,details:decision.details,evidence:decision.evidence,status:decision.status,kind:decision.kind,changes:decision.changes,history:marker.history,feedback:feedback[decision.id]??marker.feedback??[]}:cut?.agent?{id:cut.agent.proposalId,title:f('Mark for deletion'),start:cut.start,end:cut.end,reason:cut.agent.reason,details:cut.agent.details,evidence:cut.agent.evidence,status:cut.agent.status,kind:'mark',feedback:feedback[id]??[]}:undefined;
  return <AgentModal title={f('Agent decision')} onClose={()=>setId(null)}>{view?<DecisionContent key={view.id} decision={view}/>:<p className="text-sm text-zinc-500">{f('This decision is no longer available.')}</p>}</AgentModal>;
}
