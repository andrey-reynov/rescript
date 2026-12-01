"use client";
import PanelScrollArea from "./PanelScrollArea";
import {useEditorStore} from '@/lib/store';
import type {CaptionSettings} from '@/lib/captions';
import {CAPTION_FONTS,captionFontAvailable} from '@/lib/caption-render';
import Button from './Button';
import {useForkI18n} from './I18nProvider';
import Dropdown from './Dropdown';
import {ArrowLeft,Bold,Italic,Underline,Strikethrough} from 'lucide-react';
export default function CaptionStylePanel(){
 const f=useForkI18n();
 const s=useEditorStore(v=>v.captionSettings),update=useEditorStore(v=>v.setCaptionSettings);
 const margin=(key:'left'|'right'|'top'|'bottom',value:number)=>{const pair=key==='left'?'right':key==='right'?'left':key==='top'?'bottom':'top';update({[key]:value,...((key==='left'||key==='right'?s.syncH:s.syncV)?{[pair]:value}:{})});};
 const number=(key:keyof CaptionSettings,label:string,min:number,max:number,step=1,change?:(n:number)=>void)=><label className="flex items-center justify-between gap-3 text-xs" key={key}>{label}<input aria-label={label} type="number" min={min} max={max} step={step} value={s[key] as number} onFocus={()=>useEditorStore.getState().beginGesture()} onBlur={()=>useEditorStore.getState().endGesture()} onChange={e=>{if(e.target.value!=='')(change??(n=>update({[key]:n})))(Number(e.target.value));}} className="w-20 rounded-lg border border-zinc-200 bg-transparent px-2 py-1 dark:border-zinc-700"/></label>;
 const color=(key:'color'|'outlineColor'|'shadowColor'|'background',label:string)=><label className="flex items-center justify-between text-xs" key={key}>{label}<input aria-label={label} type="color" value={s[key]} onFocus={()=>useEditorStore.getState().beginGesture()} onBlur={()=>useEditorStore.getState().endGesture()} onChange={e=>update({[key]:e.target.value})} className="h-7 w-12 cursor-pointer bg-transparent"/></label>;
 return <PanelScrollArea data-caption-style className="px-4 pb-5 pt-2" onKeyDown={e=>e.stopPropagation()}>
 <Button onClick={()=>useEditorStore.setState({captionStyleOpen:false})}><ArrowLeft size={14}/>Back to panel</Button>
 <div className="mx-auto mt-3 flex max-w-lg flex-col gap-4">
 <h2 className="text-sm font-medium">Caption style</h2><p className="text-xs text-zinc-500">Captions follow timeline text groups. Sizes are relative to a 1080p frame.</p>
 <p className="text-[11px] font-medium text-zinc-400">{f("Font family")}</p><Dropdown label={f("Font family")} value={s.fontFamily} options={[...new Set([s.fontFamily,...CAPTION_FONTS])].map(font=>({value:font,label:font,description:captionFontAvailable(font)?undefined:'Unavailable — Arial used'}))} onChange={fontFamily=>update({fontFamily})}/>
 {!captionFontAvailable(s.fontFamily)&&<p role="status" className="text-xs text-amber-600">{s.fontFamily} is unavailable. Preview and burn-in use Arial. Install the font or choose another family.</p>}
 {number('fontSize','Font size',8,300)}
 <div className="flex gap-1">{([{key:'bold',label:'Bold',Icon:Bold},{key:'italic',label:'Italic',Icon:Italic},{key:'underline',label:'Underline',Icon:Underline},{key:'strike',label:'Strikethrough',Icon:Strikethrough}] as const).map(({key,label,Icon})=><Button key={key} title={f(label)} aria-label={f(label)} aria-pressed={s[key]} className={s[key]?'bg-zinc-100 dark:bg-zinc-800':''} onClick={()=>update({[key]:!s[key]})}><Icon size={15}/></Button>)}</div>
 {color('color','Text color')}{number('lineSpacing','Line spacing',1,2,.05)}
 <h3 className="border-t border-zinc-100 pt-3 text-xs font-medium dark:border-zinc-800">Effects</h3>
 {number('outline','Outline width',0,16)}{color('outlineColor','Outline color')}{number('shadow','Shadow',0,24)}{color('shadowColor','Shadow color')}
 {color('background','Background color')}{number('backgroundOpacity','Background opacity',0,1,.05)}{number('padding','Background padding',0,80)}
 <h3 className="border-t border-zinc-100 pt-3 text-xs font-medium dark:border-zinc-800">Safe zone</h3><p className="text-xs text-zinc-500">Margins are percentages of the video frame. Captions grow upward from the bottom margin. Guides never appear in exports.</p>
 <label className="flex gap-2 text-xs"><input type="checkbox" checked={s.guides} onChange={e=>update({guides:e.target.checked})}/>Safe-zone guides</label>
 <label className="flex gap-2 text-xs"><input type="checkbox" checked={s.syncH} onChange={e=>update({syncH:e.target.checked,...(e.target.checked?{right:s.left}:{})})}/>Horizontal sync (left/right)</label>
 <label className="flex gap-2 text-xs"><input type="checkbox" checked={s.syncV} onChange={e=>update({syncV:e.target.checked,...(e.target.checked?{bottom:s.top}:{})})}/>Vertical sync (top/bottom)</label>
 {(['left','right','top','bottom'] as const).map(key=>number(key,`${key[0].toUpperCase()+key.slice(1)} margin (%)`,0,45,.1,n=>margin(key,n)))}
 </div></PanelScrollArea>;
}
