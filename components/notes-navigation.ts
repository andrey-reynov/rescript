"use client";
import {useEditorStore} from '@/lib/store';

export function selectNote(id:string,source:'marker'|'hint'='marker') {
  if(source==='marker')useEditorStore.getState().selectNote(id);
  else useEditorStore.setState({selectedAgentId:id,selectedMarkerId:null});
  useEditorStore.setState({captionStyleOpen:false});
  window.dispatchEvent(new Event('rescript:show-notes'));
}
export function addNote(start:number,end?:number){
  useEditorStore.getState().addNote(start,end);
  const id=useEditorStore.getState().selectedMarkerId;
  if(!id)return;
  selectNote(id);
  requestAnimationFrame(()=>window.dispatchEvent(new CustomEvent('rescript:edit-note',{detail:{id,source:'marker'}})));
}
export function addNoteAtPlayhead(){addNote(useEditorStore.getState().currentTime);}
