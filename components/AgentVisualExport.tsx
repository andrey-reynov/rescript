"use client";
import {useEffect,useState} from 'react';
import {Download,FolderOpen,Image as ImageIcon,Pause,Play} from 'lucide-react';
import {useEditorStore} from '@/lib/store';
import {flushProjectAutosave} from '@/lib/autosave';
import {DEFAULT_VISUAL_SETTINGS,type VisualSettings} from '@/lib/agent-visual';
import type {VisualExportStatus} from '@/types/agent-visual-api';
import Button from './Button';
import Dropdown from './Dropdown';
import {useForkI18n} from './I18nProvider';
const size=(bytes:number)=>bytes>=1024**3?`${(bytes/1024**3).toFixed(2)} GB`:`${(bytes/1024**2).toFixed(1)} MB`;
export default function AgentVisualExport(){
  const f=useForkI18n(),id=useEditorStore(s=>s.projectId),versionId=useEditorStore(s=>s.activeVersionId);
  const [includeFrames,setIncludeFrames]=useState(true),[settings,setSettings]=useState<VisualSettings>(DEFAULT_VISUAL_SETTINGS),[status,setStatus]=useState<VisualExportStatus|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const bridge=typeof window!=='undefined'?window.rescriptDesktop?.visualExport:undefined;
  useEffect(()=>{if(!bridge||!id)return;let alive=true;const refresh=()=>{void bridge.read(id,versionId??undefined).then(value=>{if(alive)setStatus(value);}).catch(e=>{if(alive)setError(String(e));});};refresh();const off=bridge.onChanged(changed=>{if(changed===id)refresh();});return()=>{alive=false;off();};},[bridge,id,versionId]);
  const active=status?.status==='estimating'||status?.status==='running';
  const run=async(action:()=>Promise<unknown>)=>{setBusy(true);setError('');setMessage('');try{await action();if(bridge&&id)setStatus(await bridge.read(id,versionId??undefined));}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
  const estimate=()=>run(async()=>{await flushProjectAutosave();if(!id||!bridge)throw Error('Export requires a saved desktop project.');setStatus(await bridge.estimate(id,settings,versionId??undefined));});
  const exportText=()=>run(async()=>{await flushProjectAutosave();if(!id||!window.rescriptDesktop)throw Error('Export requires a saved desktop project.');const file=await window.rescriptDesktop.projects.exportAI(id,versionId??undefined);if(file)setMessage(f('AI package saved. Give the file to your external agent and import its returned copy here.'));});
  return <section aria-label={f('Agent export')} className="space-y-2">
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeFrames} disabled={busy||active} onChange={e=>setIncludeFrames(e.target.checked)}/>{f('Include visual context')}</label>
    {includeFrames&&<>
      <Dropdown label={f('Frame frequency')} value={String(settings.interval)} disabled={busy||active} options={([1,2,5,10] as const).map(n=>({value:String(n),label:f(n===1?'Every second':n===2?'Every 2 seconds':n===5?'Every 5 seconds':'Every 10 seconds')}))} onChange={value=>setSettings({...settings,interval:Number(value) as VisualSettings['interval']})}/>
      <Dropdown label={f('Frame resolution')} value={settings.resolution} disabled={busy||active} options={[{value:'720p',label:'720p'},{value:'original',label:f('Original resolution')}]} onChange={value=>setSettings({...settings,resolution:value as VisualSettings['resolution']})}/>
      <Dropdown label={f('Frame coverage')} value={settings.coverage} disabled={busy||active} options={[{value:'editable',label:f('Skip cuts and protected regions')},{value:'whole',label:f('Entire recording')}]} onChange={value=>setSettings({...settings,coverage:value as VisualSettings['coverage']})}/>
      {settings.coverage==='editable'&&<label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={settings.protectedOverview} disabled={busy||active} onChange={e=>setSettings({...settings,protectedOverview:e.target.checked})}/>{f('Sparse previews of protected regions')}</label>}
      <p className="text-xs text-zinc-500">{f('Images provide context only. Editing protections remain unchanged.')}</p>
      <Button disabled={busy||active||!bridge} onClick={()=>void estimate()}><ImageIcon size={14}/>{f('Estimate export size')}</Button>
    </>}
    {!includeFrames&&<Button disabled={busy||active||!bridge} onClick={()=>void exportText()}><Download size={14}/>{f('Export AI package…')}</Button>}
    {status&&<div className="space-y-2 rounded-lg border border-zinc-200 p-3 text-xs dark:border-zinc-700" role="status">
      <p>{status.frameCount.toLocaleString()} {f('frames')} · {status.sheetCount.toLocaleString()} {f('overview sheets')}</p>
      {status.estimate&&<p>{f('Estimated size')}: {size(status.estimate.expected)} ({size(status.estimate.low)}–{size(status.estimate.high)})</p>}
      <p>{f(status.status==='ready'?'Ready to export':status.status==='complete'?'Export complete':status.status==='paused'?'Paused':status.status==='error'?'Export interrupted':status.phase==='samples'?'Sampling frames':status.phase==='frames'?'Exporting frames':'Creating overviews')}{active&&` · ${Math.floor(status.progress*100)}% (${status.completed}/${status.total})`}</p>
      {active&&<progress aria-label={f('Visual export progress')} className="w-full" value={status.progress} max={1}/>}
      {status.message&&<p>{f(status.message)}</p>}
      <div className="flex flex-wrap gap-2">
        {active&&<Button disabled={busy} onClick={()=>void run(()=>bridge!.pause(id!,versionId??undefined))}><Pause size={14}/>{f('Cancel preparation')}</Button>}
        {!active&&status.status!=='complete'&&<Button disabled={busy} onClick={()=>void run(async()=>{setStatus(await bridge!.start(id!,versionId??undefined));})}><Play size={14}/>{f(status.status==='ready'?'Export folder…':'Resume saved export')}</Button>}
        {status.output&&<Button disabled={busy} onClick={()=>void run(()=>bridge!.reveal(id!,versionId??undefined))}><FolderOpen size={14}/>{f('Show export folder')}</Button>}
      </div>
      {!active&&status.status!=='complete'&&<p className="text-zinc-500">{f('Resume uses the saved snapshot and settings. Estimate again to export current changes.')}</p>}
      {status.status==='complete'&&<p>{f('Give this folder to your agent. Import the returned project.rescript-ai from Project Manager.')}</p>}
    </div>}
    {error&&<p role="alert" className="text-xs text-red-600">{error}</p>}{message&&<p role="status" className="text-xs">{message}</p>}
  </section>;
}
