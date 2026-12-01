"use client";
import type {ReactNode} from 'react';
import {useTimingLayout} from '@/lib/interface-preferences';
import './TranscriptPresentation.css';

/** The same source-time heading for transcript clips and chronological notes. */
export default function EntryHeading({number,title,time,actions}:{number:ReactNode;title:ReactNode;time:ReactNode;actions?:ReactNode}){
 const [layout]=useTimingLayout();
 return <div className="entry-heading-container min-w-0"><div data-entry-heading data-timing-layout={layout} className="entry-heading mb-2 grid min-w-0 grid-cols-[14px_minmax(0,1fr)_auto] items-center gap-x-2 text-xs">
  <span className="entry-number text-zinc-500 dark:text-zinc-400">{number}</span>
  <div className="entry-title min-w-0 font-medium text-zinc-800 dark:text-zinc-100">{title}</div>
  <div className="entry-time min-w-0 text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">{time}</div>
  <div className="entry-actions flex items-center justify-end">{actions}</div>
 </div></div>;
}
