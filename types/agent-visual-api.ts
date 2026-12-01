import type {VisualFrame,VisualSettings,VisualSheet} from '../lib/agent-visual';
export interface VisualExportStatus {
  projectId:string;versionId?:string;status:'estimating'|'ready'|'running'|'paused'|'complete'|'error';
  phase:'samples'|'frames'|'overviews'|'complete';completed:number;total:number;progress:number;
  frameCount:number;sheetCount:number;estimate?:{low:number;expected:number;high:number};
  output?:string;message:string;settings:VisualSettings;
}
export type VisualTask=
  |{kind:'frame';sample:boolean;frame:VisualFrame;resolution:'720p'|'original';sourceUrl:string}
  |{kind:'sheet';sheet:VisualSheet;frames:Array<{time:number;purpose:string;jpeg:Uint8Array}>};
export interface DesktopVisualExport {
  read(id:string,versionId?:string):Promise<VisualExportStatus|null>;
  estimate(id:string,settings:VisualSettings,versionId?:string):Promise<VisualExportStatus>;
  start(id:string,versionId?:string):Promise<VisualExportStatus|null>;
  pause(id:string,versionId?:string):Promise<void>;
  reveal(id:string,versionId?:string):Promise<void>;
  onChanged(callback:(id:string)=>void):()=>void;
}
export interface VisualProcessing {
  take():Promise<VisualTask|null>;
  checkpoint(id:string,jpeg:Uint8Array,width:number,height:number):Promise<void>;
  fail(message:string):Promise<void>;
}
