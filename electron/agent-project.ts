import {validateAgentProjectMetadata} from '../lib/agent-metadata';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createHash, randomUUID} from 'node:crypto';
import type {ProjectDocument} from './project-files';
import {applyAgentBatch, type AgentBatch} from '../lib/agent-editing';

export async function readAgentProject(file: string) {
  const bytes = await fs.readFile(file);
  const doc = JSON.parse(bytes.toString('utf8')) as ProjectDocument;
  if (doc.format !== 'rescript-project' || doc.version !== 1 || !doc.id || doc.data?.id !== doc.id ||
      !Array.isArray(doc.data.words) || !doc.media?.path || !Number.isInteger(doc.revision) ||
      !Number.isFinite(doc.data.duration) || doc.data.duration <= 0) throw new Error('Invalid ReScript project.');
  validateAgentProjectMetadata(doc.data);
  return {doc, fingerprint: createHash('sha256').update(bytes).digest('hex')};
}

/** Publish a complete new project without ever replacing an existing project. */
export async function createAgentDraft(source: string, destination: string, expectedFingerprint: string, batch?: AgentBatch) {
  const input = await readAgentProject(source);
  if (input.fingerprint !== expectedFingerprint) throw new Error('Source project changed. Read it again before creating a draft.');
  const doc = structuredClone(input.doc);
  if (batch) doc.data = applyAgentBatch(doc.data, doc.revision, batch);
  const id = randomUUID(), now = Date.now();
  doc.id = id; doc.data.id = id; doc.revision = 1; doc.createdAt = now; doc.updatedAt = now;
  doc.data.name += ' — Agent draft';
  doc.media.path = path.resolve(path.dirname(path.resolve(source)), doc.media.path);
  const output = path.resolve(destination);
  await fs.mkdir(path.dirname(output), {recursive:true});
  const temporary = `${output}.${randomUUID()}.tmp`;
  try {
    const handle = await fs.open(temporary, 'wx');
    try { await handle.writeFile(JSON.stringify(doc)); await handle.sync(); } finally { await handle.close(); }
    // Hard-link publication is atomic and fails if destination already exists.
    // Filesystems without hard links fail safely instead of risking an overwrite.
    const current = await readAgentProject(source);
    if (current.fingerprint !== input.fingerprint) throw new Error('Source changed during preparation. Read it again.');
    await fs.link(temporary, output);
  } finally { await fs.rm(temporary, {force:true}); }
  return {file:output, id, revision:doc.revision, sourceProjectId:input.doc.id, sourceFingerprint:input.fingerprint};
}
