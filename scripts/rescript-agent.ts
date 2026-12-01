#!/usr/bin/env node
import {activeTimelineVersionId,getProjectVersions} from '../lib/project-versions';
import {exportAgentTimeline} from './agent-export';
import {extractEvidence} from '../electron/agent-evidence';
import {promises as fs} from 'node:fs';
import {readAgentProject, createAgentDraft} from '../electron/agent-project';
import {applyAgentBatch} from '../lib/agent-editing';
import type {Word} from '../lib/types';

const help = {
  usage: [
    'rescript-agent inspect PROJECT',
    'rescript-agent export PROJECT OUTPUT.xml FRAME_RATE',
    'rescript-agent frame PROJECT SECONDS OUTPUT.png',
    'rescript-agent audio PROJECT START END OUTPUT.wav',
    'rescript-agent transcript PROJECT START END [SEARCH]',
    'rescript-agent validate PROJECT BATCH.json',
    'rescript-agent draft PROJECT DESTINATION EXPECTED_SHA256 [BATCH.json]',
  ],
  timing: 'All ranges use original source seconds.',
  versions: 'Commands read the currently selected timeline version. Select another version in ReScript and save before running the CLI. Draft exports only that selected version.',
  writes: 'Draft always creates a new independent project; existing destinations are never overwritten.',
};
async function main() {
  const [command, file, ...args] = process.argv.slice(2);
  if (!command || command === 'help' || command === '--help') return help;
  if (!file) throw new Error('Provide a project file. Use --help for commands.');
  const {doc,fingerprint} = await readAgentProject(file);
  if(command==='export')return exportAgentTimeline(file,args[0],args[1]);
  if(command==='frame')return extractEvidence(file,'frame',Number(args[0]),Number(args[0]),args[1]);
  if(command==='audio')return extractEvidence(file,'audio',Number(args[0]),Number(args[1]),args[2]);
  if (command === 'inspect') return {id:doc.id, name:doc.data.name, revision:doc.revision, fingerprint,
    versionId:activeTimelineVersionId(doc),versionName:getProjectVersions(doc).find(v=>v.id===activeTimelineVersionId(doc))!.name,versionRevision:getProjectVersions(doc).find(v=>v.id===activeTimelineVersionId(doc))!.revision,
    duration:doc.data.duration, media:doc.media, wordCount:doc.data.words.length, markers:doc.data.markers ?? [],agentInstructions:doc.data.agentInstructions,decisionFeedback:doc.data.decisionFeedback??{},
    phrases:doc.data.phrases ?? [], manualCuts:doc.data.manualCuts ?? [], sceneBoundaries:doc.data.sceneBoundaries ?? []};
  if (command === 'transcript') {
    const start=Number(args[0]), end=Number(args[1]), query=args[2]?.toLocaleLowerCase();
    if (!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>doc.data.duration) throw new Error('Provide a valid source range.');
    const words=(doc.data.words as Word[]).filter(w=>w.end>start&&w.start<end&&(!query||w.text.toLocaleLowerCase().includes(query)));
    return {revision:doc.revision,fingerprint,words:words.slice(0,1000),truncated:words.length>1000};
  }
  if (command === 'validate') {
    const batch=JSON.parse(await fs.readFile(args[0],'utf8'));
    const result=applyAgentBatch(doc.data,doc.revision,batch);
    return {valid:true,revision:doc.revision,fingerprint,manualCuts:result.manualCuts,markers:result.markers};
  }
  if (command === 'draft') {
    if (!args[0] || !args[1]) throw new Error('Provide destination and expected project fingerprint.');
    const batch=args[2]?JSON.parse(await fs.readFile(args[2],'utf8')):undefined;
    return createAgentDraft(file,args[0],args[1],batch);
  }
  throw new Error('Unknown command. Use --help.');
}
main().then(result=>process.stdout.write(JSON.stringify({ok:true,result})+'\n')).catch(error=>{
  process.stderr.write(JSON.stringify({ok:false,error:error instanceof Error?error.message:String(error)})+'\n'); process.exitCode=1;
});
