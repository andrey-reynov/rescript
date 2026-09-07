"use client";
import {useLayoutEffect,useRef,useState,type CSSProperties} from 'react';
/** Keep compact menu rows; reveal clipped labels on hover or keyboard focus. */
export default function MenuLabel({text}:{text:string}){
 const ref=useRef<HTMLSpanElement>(null),[overflow,setOverflow]=useState(0);
 useLayoutEffect(()=>{const el=ref.current;if(!el)return;const measure=()=>setOverflow(Math.max(0,el.scrollWidth-el.clientWidth));measure();const observer=new ResizeObserver(measure);observer.observe(el);return()=>observer.disconnect();},[text]);
 return <span ref={ref} title={text} className="menu-label min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap" style={{'--label-shift':`-${overflow}px`,'--label-duration':`${Math.max(2,overflow/35)}s`} as CSSProperties}><span className={overflow?'menu-label-scroll inline-block':''}>{text}</span></span>;
}
