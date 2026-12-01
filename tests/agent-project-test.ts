import {test} from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createAgentDraft,readAgentProject} from '../electron/agent-project';

test('independent drafts preserve original bytes, media references and unknown settings; stale or existing outputs fail',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rescript-agent-test-'));
  try {
    const source=path.join(dir,'original.rescript'),output=path.join(dir,'draft','project.rescript');
    const original=JSON.stringify({format:'rescript-project',version:1,id:'p',revision:2,createdAt:1,updatedAt:2,
      media:{path:'source.mp4',name:'source.mp4',size:12,modifiedAt:1,fingerprint:'source'},
      data:{id:'p',name:'VOD',duration:20,mediaKind:'video',source:'base',transcriptLanguage:'ru',showDeleted:true,words:[],customSetting:{retain:true}}});
    await fs.writeFile(source,original);
    const input=await readAgentProject(source);
    const created=await createAgentDraft(source,output,input.fingerprint);
    const result=await readAgentProject(output);
    assert.notEqual(created.id,'p'); assert.equal(result.doc.data.id,created.id);
    assert.equal(result.doc.media.path,path.join(dir,'source.mp4'));
    assert.deepEqual(result.doc.data.customSetting,{retain:true});
    assert.equal(await fs.readFile(source,'utf8'),original);
    await assert.rejects(createAgentDraft(source,output,input.fingerprint),/EEXIST/);
    await fs.writeFile(source,original+'\n');
    await assert.rejects(createAgentDraft(source,path.join(dir,'stale.rescript'),input.fingerprint),/changed/);
    assert.equal((await readAgentProject(output)).fingerprint,result.fingerprint);
  } finally {await fs.rm(dir,{recursive:true,force:true});}
});

test('versioned CLI reads and drafts only the active timeline without copying other versions',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rescript-agent-version-test-'));
  try{
    const source=path.join(dir,'source.rescript'),output=path.join(dir,'draft.rescript');
    const data={id:'p',name:'VOD',duration:20,mediaKind:'video',source:'base',transcriptLanguage:'ru',showDeleted:true,words:[],markers:[],manualCuts:[]};
    const first={id:'original',name:'Original',createdAt:1,updatedAt:2,revision:1,data:{...data,privateNote:'Not part of this draft'}};
    const second={id:'second',name:'Short edit',createdAt:1,updatedAt:2,revision:3,data:{...data,manualCuts:[{id:1,start:5,end:9}]}};
    const original=JSON.stringify({format:'rescript-project',version:2,id:'p',revision:4,createdAt:1,updatedAt:2,
      media:{path:'source.mp4',name:'source.mp4',size:12,modifiedAt:1,fingerprint:'source'},data:first.data,versions:[first,second],activeVersionId:'second'});
    await fs.writeFile(source,original);
    const input=await readAgentProject(source);
    assert.deepEqual(input.doc.data.manualCuts,second.data.manualCuts,'Authoritative selected version overrides stale compatibility projection');
    const created=await createAgentDraft(source,output,input.fingerprint);
    const result=await readAgentProject(output);
    assert.equal(result.doc.version,2);
    assert.equal(result.doc.versions?.length,1);
    assert.deepEqual(result.doc.data.manualCuts,second.data.manualCuts);
    assert.equal(result.doc.versions?.[0].origin?.versionId,'second');
    assert.equal(result.doc.versions?.[0].origin?.revision,3);
    assert.equal(created.sourceVersionId,'second');
    assert.equal((await fs.readFile(output,'utf8')).includes('privateNote'),false,'Unselected version leaked into external draft');
    assert.equal(await fs.readFile(source,'utf8'),original);
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});
