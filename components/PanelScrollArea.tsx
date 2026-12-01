"use client";
import {useRef,type ComponentProps} from 'react';
import ScrollIndicator from './ScrollIndicator';

/** Shared panel scroller: native wheel/keyboard scrolling plus the transcript rail. */
export default function PanelScrollArea({children,className='',...props}:ComponentProps<'div'>) {
  const scrollRef=useRef<HTMLDivElement>(null),contentRef=useRef<HTMLDivElement>(null);
  return <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
    <div {...props} ref={scrollRef} tabIndex={0} className="scrollbar-none min-h-0 flex-1 overflow-y-auto outline-none focus-visible:outline-2 focus-visible:outline-blue-500">
      <div ref={contentRef} className={className}>{children}</div>
    </div>
    <ScrollIndicator scrollRef={scrollRef} contentRef={contentRef}/>
  </div>;
}
