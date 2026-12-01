"use client";
import {memo,useEffect,useMemo,useRef,useState,type PointerEvent,type MouseEvent} from 'react';
import type {TimeRange} from '@/lib/types';
import {cutCoverage,hitTimelineWord,needsWordOverview,type TimelineWord} from '@/lib/timeline-word-rendering';
import {isDisfluencyPlaceholder} from '@/lib/disfluencies';
import {useI18n,useForkI18n} from './I18nProvider';

type Props={words:TimelineWord[];cuts:TimeRange[];selectedWordSet:Set<number>;pps:number;scrollLeft:number;width:number;top:number;height:number;dark:boolean;showHandles:boolean;onWordPointerDown:(event:PointerEvent,word:TimelineWord)=>void;onWordContext:(event:MouseEvent,word?:TimelineWord)=>void;startWordDrag:(event:PointerEvent,word:TimelineWord,edge:'start'|'end')=>void};

/** Playback ticks do not reconcile the text lane. Dense views paint at screen
 * resolution; source words stay intact and are hit-tested before each action. */
export default memo(function TimelineWordLane({words,cuts,selectedWordSet,pps,scrollLeft,width,top:TEXT_TOP,height:WORDBAR_H,dark,showHandles,onWordPointerDown,onWordContext,startWordDrag}:Props){
  const {t}=useI18n(),f=useForkI18n();
  const [hoveredWordId,setHoveredWordId]=useState<number|null>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const isCut=useMemo(()=>cutCoverage(cuts),[cuts]);
  const overview=needsWordOverview(words.length,width);
  const chips=overview?words.filter(word=>word.id===hoveredWordId):words;
  useEffect(()=>{
    const element=canvas.current;if(!overview||!element)return;
    const dpr=window.devicePixelRatio||1;
    element.width=Math.round(width*dpr);element.height=Math.round((WORDBAR_H-10)*dpr);
    const ctx=element.getContext('2d');if(!ctx)return;ctx.scale(dpr,dpr);
    for(const word of words){
      const x=word.start*pps-scrollLeft,w=Math.max(1,(word.end-word.start)*pps-1);
      const cut=isCut(word),selected=word.memberIds.every(id=>selectedWordSet.has(id));
      const selectionColor=dark?'#6366f1':'#a5b4fc';
      ctx.fillStyle=cut?(dark?'#7f1d1d':'#fecaca'):selected?selectionColor
        :isDisfluencyPlaceholder(word.text)?(dark?'#92400e':'#fde68a'):(dark?'#52525b':'#d4d4d8');
      ctx.fillRect(x,0,w,WORDBAR_H-10);
      if(!cut&&!selected){ctx.fillStyle=selectionColor;for(const member of word.members)if(selectedWordSet.has(member.id))ctx.fillRect(member.start*pps-scrollLeft,0,Math.max(1,(member.end-member.start)*pps-1),WORDBAR_H-10);}

    }
  },[overview,words,pps,scrollLeft,width,WORDBAR_H,dark,isCut,selectedWordSet]);
  const hit=(event:PointerEvent|MouseEvent)=>hitTimelineWord(words,event.clientX-event.currentTarget.getBoundingClientRect().left+scrollLeft,pps);
  return <>
    {overview&&<canvas ref={canvas} data-timeline-overview aria-hidden="true" title={chips[0]?.text} className="absolute z-[3]" style={{left:scrollLeft,top:TEXT_TOP+5,width,height:WORDBAR_H-10}}
      onPointerMove={event=>{if(!event.currentTarget.hasPointerCapture(event.pointerId))setHoveredWordId(hit(event)?.id??null);}}
      onPointerLeave={event=>{if(!(event.relatedTarget instanceof Element)||!event.relatedTarget.closest('[data-timeline-word]'))setHoveredWordId(null);}}
      onPointerDown={event=>{const word=hit(event);if(word)onWordPointerDown(event,word);}}
      onContextMenu={event=>{const word=hit(event);if(word)onWordContext(event,word);}}/>}
            {chips.map((w) => {
              const wWidth = Math.max(6, (w.end - w.start) * pps - 1);
              const hovered = hoveredWordId === w.id;
              const cutOut = isCut(w);
              const selectedMembers=w.members.filter(member=>selectedWordSet.has(member.id));
              const wordSelected=selectedMembers.length===w.memberIds.length;
              const partiallySelected=selectedMembers.length>0&&!wordSelected;
              const placeholder = isDisfluencyPlaceholder(w.text);
              const displayText = w.text.trim() ? w.text : f("Empty text");
              const showWordHandles = showHandles && (hovered || wWidth > 28);
              return (
                <div
                  key={w.id}
                  data-timeline-word={w.id}
                  data-word-ids={w.memberIds.join(",")}
                  data-selection={wordSelected?"full":partiallySelected?"partial":"none"}
                  data-tl-interactive
                  className={`${overview&&(w.end-w.start)*pps<6?"pointer-events-none":""} tl-word absolute z-[3] flex items-center overflow-hidden rounded-md border text-[10px] leading-none transition-[box-shadow,background-color,border-color] duration-150 ${
                    cutOut
                      ? "border-red-200/90 bg-red-50/95 text-red-400 line-through dark:border-red-900/90 dark:bg-red-950/60 dark:text-red-400"
                      : wordSelected
                        ? "border-indigo-300 bg-indigo-100/70 text-zinc-800 dark:border-indigo-500/60 dark:bg-indigo-950/50 dark:text-zinc-100"
                        : placeholder
                          ? hovered
                            ? "border-amber-300/90 bg-amber-50 text-amber-800 shadow-sm shadow-amber-500/10 dark:border-amber-700/80 dark:bg-amber-950/50 dark:text-amber-300"
                            : "border-amber-200/90 bg-amber-50/90 text-amber-700/90 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-400/90"
                          : hovered
                            ? "border-neutral-300 bg-white text-zinc-700 shadow-sm shadow-neutral-500/10 dark:border-neutral-600 dark:bg-zinc-800 dark:text-zinc-200 dark:shadow-black/20"
                            : "border-zinc-200/90 bg-white/95 text-zinc-600 dark:border-zinc-700/90 dark:bg-zinc-800/95 dark:text-zinc-300"
                  } ${wordSelected ? "ring-1 ring-indigo-400/80" : ""}`}
                  style={{
                    left: w.start * pps,
                    top: TEXT_TOP + 5,
                    width: wWidth,
                    height: WORDBAR_H - 10,
                  }}
                  title={
                    placeholder
                      ? showHandles
                        ? t("timeline.hesitationAdjust")
                        : t("timeline.hesitationCut")
                      : showHandles
                        ? t("timeline.dragTiming", { word: displayText })
                        : displayText
                  }
                  onPointerEnter={() => setHoveredWordId(w.id)}
                  onPointerLeave={() =>
                    setHoveredWordId((id) => (id === w.id ? null : id))
                  }
                  onPointerDown={e=>onWordPointerDown(e,w)}
                >
                  {partiallySelected&&selectedMembers.map(member=><span key={member.id} className="pointer-events-none absolute inset-y-0 bg-indigo-400/25" style={{left:`${100*(member.start-w.start)/(w.end-w.start)}%`,width:`${100*(member.end-member.start)/(w.end-w.start)}%`}}/>)}
                  <span className="pointer-events-none relative min-w-0 flex-1 truncate px-1.5">
                    {displayText}
                  </span>
                  {showWordHandles && (
                    <>
                      <span
                        data-edge="start"
                        data-tl-interactive
                        onPointerDown={(e) => startWordDrag(e, w, "start")}
                        className="tl-word-handle absolute inset-y-0 left-0 z-10 w-1.5 cursor-ew-resize"
                      >
                        <span
                          className={`absolute inset-y-1 left-0 w-0.5 rounded-full transition-all duration-150 ${
                            cutOut
                              ? "bg-red-400/70"
                              : hovered
                                ? "bg-neutral-500 opacity-100 dark:bg-neutral-300"
                                : "bg-zinc-300 opacity-0 group-hover:opacity-100 dark:bg-zinc-600"
                          }`}
                          style={{ opacity: hovered ? 1 : 0.55 }}
                        />
                      </span>
                      <span
                        data-edge="end"
                        data-tl-interactive
                        onPointerDown={(e) => startWordDrag(e, w, "end")}
                        className="tl-word-handle absolute inset-y-0 right-0 z-10 w-1.5 cursor-ew-resize"
                      >
                        <span
                          className={`absolute inset-y-1 right-0 w-0.5 rounded-full transition-all duration-150 ${
                            cutOut
                              ? "bg-red-400/70"
                              : hovered
                                ? "bg-neutral-500 opacity-100 dark:bg-neutral-300"
                                : "bg-zinc-300 opacity-0 group-hover:opacity-100 dark:bg-zinc-600"
                          }`}
                          style={{ opacity: hovered ? 1 : 0.55 }}
                        />
                      </span>
                    </>
                  )}
                </div>
              );
            })}
  </>;
});
