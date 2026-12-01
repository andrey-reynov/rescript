"use client";
import {useEffect} from 'react';
import {AgentFrameRenderer} from '@/lib/agent-frame-renderer';
let started=false;
async function prepare(){
  const bridge=window.rescriptDesktop!.visualProcessing,renderer=new AgentFrameRenderer();
  try{while(true){const task=await bridge.take();if(!task)return;const image=await renderer.render(task);await bridge.checkpoint(image.id,image.jpeg,image.width,image.height);}}
  finally{renderer.dispose();}
}
export default function AgentFramesPage(){useEffect(()=>{if(started)return;started=true;void prepare().catch(error=>{void window.rescriptDesktop!.visualProcessing.fail(String(error));});},[]);return <main>Preparing visual context</main>;}
