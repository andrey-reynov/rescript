"use client";
import {useEffect,useMemo,useRef,useState} from 'react';
import {Captions,Scan,Type} from 'lucide-react';
import {useEditorStore} from '@/lib/store';
import {sourceCaptions,captionIntervals,captionTextAt} from '@/lib/captions';
import {drawCaption} from '@/lib/caption-render';
import {useCutRanges} from '@/hooks/useCutRanges';
import ActionMenu from './ActionMenu';
import {useForkI18n} from './I18nProvider';
export default function CaptionPreview(){
 const f=useForkI18n();
 const video=useEditorStore(s=>s.videoEl),words=useEditorStore(s=>s.words),phrases=useEditorStore(s=>s.phrases),splits=useEditorStore(s=>s.sceneBoundaries),duration=useEditorStore(s=>s.duration),time=useEditorStore(s=>s.currentTime),settings=useEditorStore(s=>s.captionSettings),update=useEditorStore(s=>s.setCaptionSettings);
 const cuts=useCutRanges(),canvas=useRef<HTMLCanvasElement>(null),frame=useRef<HTMLDivElement>(null);
 const [bounds,setBounds]=useState({left:0,top:0,width:0,height:0,sourceWidth:1920,sourceHeight:1080}),[notice,setNotice]=useState('');
 const cues=useMemo(()=>captionIntervals(sourceCaptions(words,phrases,cuts,splits,duration),duration),[words,phrases,cuts,splits,duration]);
 const text=settings.enabled?captionTextAt(cues,time):'';
 useEffect(()=>{if(!video||!('videoWidth' in video))return;const v=video as HTMLVideoElement;const measure=()=>{const parent=v.parentElement;if(!parent)return;const vr=v.getBoundingClientRect(),pr=parent.getBoundingClientRect();setBounds({left:vr.left-pr.left,top:vr.top-pr.top,width:vr.width,height:vr.height,sourceWidth:v.videoWidth||1920,sourceHeight:v.videoHeight||1080});};const ro=new ResizeObserver(measure);ro.observe(v);if(v.parentElement)ro.observe(v.parentElement);v.addEventListener('loadedmetadata',measure);measure();return()=>{ro.disconnect();v.removeEventListener('loadedmetadata',measure);};},[video]);
 useEffect(()=>{if(!canvas.current)return;const result=drawCaption(canvas.current,text,settings,bounds.sourceWidth,bounds.sourceHeight);setNotice(result.overflow&&text?'Caption exceeds safe zone — reduce font size or margins.':result.missingFont?'Font unavailable — using Arial.':'');},[text,settings,bounds.sourceWidth,bounds.sourceHeight]);

 return <>
 <div className="absolute right-1 top-1 z-20 rounded-lg bg-white/80 dark:bg-zinc-900/80"><ActionMenu label={f("Preview options")} actions={[
 {id:'preview-captions',label:f('Show captions'),icon:<Captions size={14}/>,checked:settings.enabled,run:()=>update({enabled:!settings.enabled})},
 {id:'safe-zone',label:f('Safe-zone guides'),icon:<Scan size={14}/>,checked:settings.guides,run:()=>update({guides:!settings.guides})},
 {id:'caption-style',label:f('Caption style...'),icon:<Type size={14}/>,run:()=>useEditorStore.setState({captionStyleOpen:true})}
 ]}/></div>
 <div ref={frame} data-caption-frame className="pointer-events-none absolute overflow-hidden" style={{left:bounds.left,top:bounds.top,width:bounds.width,height:bounds.height}}>
 <canvas ref={canvas} data-caption-overlay aria-label={text?`Caption: ${text}`:'No active caption'} className="absolute inset-0 h-full w-full"/>
 {settings.guides&&(['left','right','top','bottom'] as const).map(key=>{const horizontal=key==='top'||key==='bottom';return <div key={key} role="slider" tabIndex={0} aria-label={`${key} safe margin`} aria-valuemin={0} aria-valuemax={45} aria-valuenow={settings[key]} aria-orientation={horizontal?'vertical':'horizontal'} title={`${key}: ${settings[key].toFixed(1)}%`} className={`pointer-events-auto absolute z-10 touch-none ${horizontal?'h-3 w-full cursor-ns-resize':'h-full w-3 cursor-ew-resize'}`} style={horizontal?{top:`${key==='top'?settings[key]:100-settings[key]}%`,transform:'translateY(-50%)'}:{left:`${key==='left'?settings[key]:100-settings[key]}%`,transform:'translateX(-50%)'}}
 onPointerDown={e=>{e.stopPropagation();e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);useEditorStore.getState().beginGesture();}}
 onPointerMove={e=>{if(!e.currentTarget.hasPointerCapture(e.pointerId)||!frame.current)return;const r=frame.current.getBoundingClientRect();const value=horizontal?(key==='top'?e.clientY-r.top:r.bottom-e.clientY)/r.height*100:(key==='left'?e.clientX-r.left:r.right-e.clientX)/r.width*100;const s=useEditorStore.getState().captionSettings,pair=key==='left'?'right':key==='right'?'left':key==='top'?'bottom':'top';update({[key]:value,...((horizontal?s.syncV:s.syncH)?{[pair]:value}:{})});}}
 onPointerUp={()=>{useEditorStore.getState().endGesture();}} onLostPointerCapture={()=>{useEditorStore.getState().endGesture();}}
 onKeyDown={e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();e.stopPropagation();const value=settings[key]+(['ArrowLeft','ArrowUp'].includes(e.key)?-.5:.5),pair=key==='left'?'right':key==='right'?'left':key==='top'?'bottom':'top';update({[key]:value,...((horizontal?settings.syncV:settings.syncH)?{[pair]:value}:{})});}}><span className={`pointer-events-none absolute border-dashed border-cyan-300 ${horizontal?'left-0 top-1/2 w-full border-t':'left-1/2 top-0 h-full border-l'}`}/></div>;})}
 </div>
 {notice&&<p role="status" className="pointer-events-none absolute bottom-1 left-1 right-1 rounded bg-amber-950/90 px-2 py-1 text-[11px] text-amber-100">{notice}</p>}
 </>;
}
