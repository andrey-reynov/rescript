"use client";
import {useEffect,useId,useRef,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import Button from './Button';
import {useForkI18n} from './I18nProvider';

/** Native modal focus containment keeps editing shortcuts out of review dialogs. */
export default function AgentModal({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}) {
  const f=useForkI18n(),ref=useRef<HTMLDialogElement>(null),id=useId();
  useEffect(()=>{const dialog=ref.current,previous=document.activeElement as HTMLElement|null;dialog?.showModal();return()=>{dialog?.close();previous?.focus({preventScroll:true});};},[]);
  return createPortal(<dialog ref={ref} aria-labelledby={id} onCancel={event=>{event.preventDefault();onClose();}} onKeyDown={event=>event.stopPropagation()} className="m-auto max-h-[85dvh] w-[min(32rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-zinc-200 bg-white p-0 text-zinc-900 shadow-xl backdrop:bg-black/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
    <div className="flex max-h-[85dvh] flex-col">
      <header className="flex shrink-0 items-center justify-between gap-3 px-5 pb-2 pt-4"><h2 id={id} className="text-[15px] font-medium">{title}</h2><Button variant="icon" aria-label={f('Close')} onClick={onClose}><X size={16}/></Button></header>
      <div className="min-h-0 overflow-y-auto px-6 pb-5 pt-1">{children}</div>
    </div>
  </dialog>,document.body);
}
