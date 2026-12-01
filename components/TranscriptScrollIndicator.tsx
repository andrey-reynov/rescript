"use client";
import {useCallback,useMemo,type RefObject} from 'react';
import {useEditorStore} from '@/lib/store';
import ScrollIndicator, {type ScrollAnchor} from './ScrollIndicator';

/** Transcript-only adapter; other panels do not subscribe to words or IDs. */
export default function TranscriptScrollIndicator({scrollRef,contentRef,onUserScroll}:{
  scrollRef:RefObject<HTMLDivElement|null>;
  contentRef:RefObject<HTMLDivElement|null>;
  onUserScroll?:()=>void;
}) {
  const words=useEditorStore(s=>s.words);
  const starts=useMemo(()=>new Map(words.map(word=>[word.id,word.start])),[words]);
  const getAnchors=useCallback((content:HTMLElement,scroller:HTMLElement)=>{
    const measured:ScrollAnchor[]=[];
    const base=scroller.getBoundingClientRect().top;
    let lastTop=-1;
    for(const span of content.querySelectorAll<HTMLElement>('[data-wid]')) {
      const time=starts.get(Number(span.dataset.wid));
      if(time===undefined)continue;
      const top=span.getBoundingClientRect().top-base+scroller.scrollTop;
      if(top===lastTop)continue;
      lastTop=top;
      measured.push({top,time});
    }
    return measured;
  },[starts]);
  return <ScrollIndicator scrollRef={scrollRef} contentRef={contentRef} onUserScroll={onUserScroll} getAnchors={getAnchors}/>;
}
