"use client";
import {useRef,useState,type ReactNode} from 'react';
import {Pencil,Scissors} from 'lucide-react';
import {isCompositionKey} from '@/lib/keyboard';
import ActionMenu from './ActionMenu';
import {useForkI18n} from './I18nProvider';

/** The displayed name becomes an input only while explicitly renaming. */
export default function ClipNameInput({value,fallback,label,onCommit,onMark,render}:{onMark?:()=>void;value:string;fallback:string;label:string;onCommit:(name:string)=>void;render?:(title:ReactNode,actions:ReactNode)=>ReactNode}){
 const f=useForkI18n();
 const [draft,setDraft]=useState<string|null>(null);
 const canceled=useRef(false);
 const begin=()=>{canceled.current=false;setDraft(value||fallback);};
 const title=draft===null?<button type="button" className="max-w-full truncate rounded text-left text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800" title={f('Rename clip')} onClick={begin}>{value||fallback}</button>:<input aria-label={label} autoFocus value={draft}
   onFocus={event=>event.currentTarget.select()}
   onChange={event=>setDraft(event.target.value)}
   onBlur={event=>{const name=event.currentTarget.value.trim();setDraft(null);if(!canceled.current&&name!==(value||fallback))onCommit(name);}}
   onKeyDown={event=>{event.stopPropagation();if(isCompositionKey(event.nativeEvent))return;if(event.key==='Enter'){event.preventDefault();event.currentTarget.blur();}else if(event.key==='Escape'){event.preventDefault();canceled.current=true;event.currentTarget.blur();}}}
   className="min-w-0 max-w-full rounded border border-indigo-400 bg-transparent px-1 text-xs outline-none"/>;
 const actions=<ActionMenu label={f("Clip options")} actions={[...(onMark?[{id:"mark",label:f("Mark for deletion"),icon:<Scissors size={13}/>,run:onMark}]:[]),{id:'rename',label:f('Rename clip'),icon:<Pencil size={13}/>,run:begin}]}/>;
 return render?render(title,actions):<div className="flex min-w-0 items-center gap-1">{title}{actions}</div>;
}
