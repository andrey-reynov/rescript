"use client";
import {useEffect,useState} from 'react';
import {Sparkles} from 'lucide-react';
import {useEditorStore} from '@/lib/store';
import AgentModal from './AgentModal';
import AgentVisualExport from './AgentVisualExport';
import Dropdown from './Dropdown';
import Button from './Button';
import {useForkI18n} from './I18nProvider';

export function openAgentExport(){window.dispatchEvent(new Event('rescript:review-with-agent'));}
export function AgentReviewButton(){
  const f=useForkI18n(),status=useEditorStore(s=>s.status),projectId=useEditorStore(s=>s.projectId);
  return <Button disabled={!projectId||status!=='ready'} title={f('Review with agent…')} aria-label={f('Review with agent…')} onClick={openAgentExport}><Sparkles size={14}/><span className="hidden lg:inline">{f('Review with agent…')}</span></Button>;
}
export default function AgentExportDialog(){
  const f=useForkI18n(),[openedFor,setOpenedFor]=useState<string|null>(null),id=useEditorStore(s=>s.projectId),versionId=useEditorStore(s=>s.activeVersionId),instructions=useEditorStore(s=>s.agentInstructions);
  useEffect(()=>{const show=()=>{const state=useEditorStore.getState();setOpenedFor(state.projectId+':'+state.activeVersionId);};const close=()=>setOpenedFor(null);window.addEventListener('rescript:review-with-agent',show);window.addEventListener('rescript:version-changed',close);return()=>{window.removeEventListener('rescript:review-with-agent',show);window.removeEventListener('rescript:version-changed',close);};},[]);
  const identity=id+':'+versionId;
  if(openedFor!==identity||!id)return null;
  return <AgentModal title={f('Review with agent…')} onClose={()=>setOpenedFor(null)}>
    <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">{f('Export the current edit, project brief, notes, decisions and feedback. Give the files to your external agent and import the returned project for review.')}</p>
    <div className="mb-4"><p className="text-xs text-zinc-500">{f('Editing scope')}</p><Dropdown label={f('Editing scope')} value={instructions.scope} options={[{value:'annotated',label:f('Only regions with notes')},{value:'whole',label:f('Entire project')}]} onChange={value=>{const state=useEditorStore.getState();state.setAgentInstructions({...state.agentInstructions,scope:value as 'annotated'|'whole'});}}/></div>
    <AgentVisualExport key={identity}/>
  </AgentModal>;
}
