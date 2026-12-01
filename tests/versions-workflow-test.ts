import {test} from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {ProjectFiles,sourceReference,type ProjectData} from '../electron/project-files';
import {ProjectVersionImports} from '../electron/project-version-imports';
import {exportAgentPackage} from '../electron/agent-handoff-files';
import {PreparedMediaCache} from '../electron/prepared-media-cache';

test('creator workflow: two drafts, independent edits, agent return, restart and shared preparation',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rescript-version-workflow-'));
 try{
  const mediaFile=path.join(dir,'source.mp4');await fs.writeFile(mediaFile,'source identity fixture');
  const source=await sourceReference(mediaFile),config=path.join(dir,'library.json'),folder=path.join(dir,'projects');
  let projects=new ProjectFiles(config,folder);
  const data:ProjectData={id:'original',name:'Gameplay',duration:30,mediaKind:'video',source:'import',transcriptLanguage:'en',showDeleted:true,transcriptionComplete:true,words:[{id:1,text:'Hello',start:1,end:2,speaker:0,deleted:false}],manualCuts:[],markers:[],agentInstructions:{brief:'Keep story',scope:'whole',hints:[]}};
  const original=await projects.create(data,source),originalVersion=original.activeVersionId!;
  const cache=(await projects.fileFor(original.id))+'.cache';await fs.mkdir(cache);
  await fs.writeFile(path.join(cache,'audio.f32'),Buffer.alloc(16));
  await fs.writeFile(path.join(cache,'audio.json'),JSON.stringify({fingerprint:source.fingerprint,sampleCount:4}));
  await fs.writeFile(path.join(cache,'waveform.json'),JSON.stringify({sampleCount:4,bucketSize:2,min:[0,0],max:[1,1]}));
  const hashes=await Promise.all(['audio.f32','waveform.json'].map(name=>fs.readFile(path.join(cache,name))));
  const donors=[];
  for(let i=1;i<=2;i++){const donor=await projects.create({...structuredClone(data),id:`draft-${i}`,name:`Draft ${i}`,manualCuts:[{id:i,start:i*4,end:i*4+1}]},source);donors.push(await projects.fileFor(donor.id));}
  const donorBytes=await Promise.all(donors.map(file=>fs.readFile(file)));
  let imports=new ProjectVersionImports(projects,path.join(dir,'exports'));
  const preview=await imports.previewProjects(original.id,donors);
  const added=await imports.commitProjects(original.id,preview.token,preview.entries.map(e=>e.id));
  assert.equal(added.versions!.length,3);const editId=added.activeVersionId!;
  await projects.save(original.id,{...added.data,agentInstructions:{brief:'Only this version',scope:'whole',hints:[]}},editId);
  assert.equal((await projects.read(original.id,originalVersion)).data.agentInstructions?.brief,'Keep story');
  const response=path.join(dir,'return.rescript-ai');const bundle=await exportAgentPackage(await projects.read(original.id),path.join(dir,'exports'),response);
  bundle.proposals=[{id:'cut',type:'mark',start:20,end:21,reason:'Repetition'}];await fs.writeFile(response,JSON.stringify(bundle));
  const ai=await imports.previewAI(response);const result=await imports.commitAI(ai.token,{projectId:original.id});
  assert.equal(result.versions!.length,4);assert.equal((await projects.read(original.id,editId)).data.manualCuts!.length,1);
  projects=new ProjectFiles(config,folder);imports=new ProjectVersionImports(projects,path.join(dir,'exports'));
  const reopened=await projects.read(original.id);assert.equal(reopened.activeVersionId,result.activeVersionId);assert.equal(reopened.data.manualCuts!.length,2);
  for(const version of reopened.versions!){await projects.selectVersion(original.id,version.id);const prepared=await new PreparedMediaCache(projects).resolve(original.id);assert.equal(prepared?.directory,cache);}
  assert.deepEqual(await Promise.all(['audio.f32','waveform.json'].map(name=>fs.readFile(path.join(cache,name)))),hashes);
  assert.deepEqual(await Promise.all(donors.map(file=>fs.readFile(file))),donorBytes);
  const repeat=await imports.previewAI(response);assert.equal(repeat.compatibleProjects.find(p=>p.id===original.id)?.duplicate,true);
  await projects.deleteVersion(original.id,result.activeVersionId!);assert.equal((await projects.read(original.id)).versions!.length,3);
 }finally{assert.equal(path.dirname(dir),path.resolve(os.tmpdir()));assert.ok(path.basename(dir).startsWith('rescript-version-workflow-'));await fs.rm(dir,{recursive:true,force:true});}
});
