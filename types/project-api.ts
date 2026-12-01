import type {TimelineVersion} from '../lib/project-versions';
import type {AgentImportPreview,AgentImportOptions,ProjectVersionsPreview} from '../electron/project-version-imports';
export type {AgentImportPreview,AgentImportOptions,ProjectVersionsPreview};
import type { ProjectData, ProjectDocument, ProjectSummary } from "../electron/project-files";

export interface DesktopProjects {
  listVersions(id:string):Promise<{activeVersionId:string;versions:Array<Omit<TimelineVersion,'data'>>}>;
  createVersion(id:string,name:string):Promise<ProjectDocument>;
  renameVersion(id:string,versionId:string,name:string):Promise<ProjectDocument>;
  deleteVersion(id:string,versionId:string):Promise<ProjectDocument>;
  selectVersion(id:string,versionId:string):Promise<ProjectDocument>;
  previewAIImport():Promise<AgentImportPreview|null>;
  commitAIImport(token:string,options:AgentImportOptions):Promise<ProjectDocument>;
  previewProjectVersions(id:string):Promise<ProjectVersionsPreview|null>;
  commitProjectVersions(id:string,token:string,entryIds:string[]):Promise<ProjectDocument>;
  exportAI(id:string,versionId?:string):Promise<string|null>;
  importAI():Promise<string|null>;
  folder(): Promise<string>;
  chooseFolder(): Promise<string | null>;
  list(): Promise<ProjectSummary[]>;
  create(data: ProjectData, file: File): Promise<ProjectDocument>;
  migrate(data:ProjectData,source:{name:string;size:number;fingerprint:string}):Promise<ProjectDocument|null>;
  save(id: string, data: ProjectData, versionId?:string): Promise<ProjectDocument>;
  read(id: string,versionId?:string): Promise<ProjectDocument & {filePath:string}>;
  media(id: string): Promise<string>;
  open(): Promise<string | null>;
  saveAs(id: string, data: ProjectData): Promise<ProjectDocument | null>;
  relink(id: string): Promise<ProjectDocument | null>;
  snapshots(id: string): Promise<string[]>;
  restore(id: string, snapshot: string): Promise<ProjectDocument>;
  show(id: string): Promise<void>;
}
