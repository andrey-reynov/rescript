import type {ProjectData, ProjectDocument} from '../electron/project-files';

export interface TimelineVersionOrigin {
  kind: 'clone' | 'agent' | 'project';
  projectId?: string;
  versionId?: string;
  revision?: number;
  packageId?: string;
  resultHash?: string;
}
export interface TimelineVersion {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  revision: number;
  data: ProjectData;
  origin?: TimelineVersionOrigin;
}
export interface NewTimelineVersion {
  name: string;
  data: ProjectData;
  origin?: TimelineVersionOrigin;
}

/** Legacy files have a stable in-memory version without rewriting the file. */
export function getProjectVersions(doc: ProjectDocument): TimelineVersion[] {
  if(doc.version === 2) return doc.versions!;
  return [{id:'original',name:'Original',createdAt:doc.createdAt,updatedAt:doc.updatedAt,revision:doc.revision,data:doc.data}];
}
export function activeTimelineVersionId(doc: ProjectDocument): string {
  return doc.version === 2 ? doc.activeVersionId! : 'original';
}
/** Read a version projection without changing the project's persisted selection. */
export function projectForVersion(doc: ProjectDocument, versionId: string): ProjectDocument {
  const selected=getProjectVersions(doc).find(version=>version.id===versionId);
  if(!selected) throw Error('Timeline version no longer exists.');
  return {...doc,activeVersionId:versionId,data:selected.data};
}
