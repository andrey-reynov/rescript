import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {ProjectFiles,sourceReference,type ProjectDocument,type ProjectData,validateProjectDocument} from '../electron/project-files';
import {activeTimelineVersionId,getProjectVersions} from '../lib/project-versions';

async function main(){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'rescript-versions-'));
  try{
    const mediaFile=path.join(root,'video.mp4');await fs.writeFile(mediaFile,Buffer.alloc(5000,3));
    const media=await sourceReference(mediaFile);
    const config=path.join(root,'library.json'),folder=path.join(root,'projects');
    let files=new ProjectFiles(config,folder);
    const data:ProjectData={id:'legacy',name:'Gameplay',mediaKind:'video',duration:120,source:'base',transcriptLanguage:'en',words:[{id:1,text:'Hello',start:1,end:2,speaker:0,deleted:false}],showDeleted:true,markers:[],manualCuts:[],agentInstructions:{brief:'Keep story',scope:'whole',hints:[]}};
    const legacy:ProjectDocument={format:'rescript-project',version:1,id:data.id,createdAt:1,updatedAt:2,revision:1,media,data};
    const file=path.join(root,'legacy.rescript'),bytes=JSON.stringify(legacy);await fs.writeFile(file,bytes);
    const registered=await files.register(file);
    assert.equal(activeTimelineVersionId(registered),'original');
    assert.equal(getProjectVersions(registered)[0].name,'Original');
    assert.equal(await fs.readFile(file,'utf8'),bytes,'Opening v1 must not migrate on disk');
    const cloned=await files.createVersion(data.id,'Draft');
    const draftId=activeTimelineVersionId(cloned);
    assert.equal(cloned.version,2);assert.equal(getProjectVersions(cloned).length,2);
    assert.equal(await fs.readFile(`${file}.before-versions-v1`,'utf8'),bytes);
    await files.save(data.id,{...cloned.data,words:[{...(cloned.data.words[0] as object),text:'Changed'}],manualCuts:[{id:1,start:8,end:12}],agentInstructions:{brief:'Draft brief',scope:'whole',hints:[]}},draftId);
    const original=await files.read(data.id,'original');assert.equal((original.data.words[0] as {text:string}).text,'Hello');assert.equal(original.data.agentInstructions?.brief,'Keep story');
    await files.selectVersion(data.id,'original');
    await files.save(data.id,{...(await files.read(data.id,draftId)).data,manualCuts:[{id:1,start:9,end:13}]},draftId);
    assert.equal(activeTimelineVersionId(await files.read(data.id)),'original','Late save must not change active version');
    assert.deepEqual((await files.read(data.id)).data.manualCuts,[],'Late save must not change another version');
    await files.renameVersion(data.id,draftId,'Renamed');
    files=new ProjectFiles(config,folder);
    assert.equal(getProjectVersions(await files.read(data.id))[1].name,'Renamed');
    assert.equal(activeTimelineVersionId(await files.read(data.id)),'original');
    const imported=await files.addVersions(data.id,[{name:'Agent result',data:{...data,manualCuts:[{id:2,start:30,end:40}]},origin:{kind:'agent',packageId:'test'}}],media,120);
    const importedId=activeTimelineVersionId(imported);
    assert.equal(getProjectVersions(imported).length,3);
    await assert.rejects(files.addVersions(data.id,[{name:'Wrong',data}],{...media,fingerprint:'wrong'},120),/different source/);
    await assert.rejects(files.addVersions(data.id,[{name:'Wrong',data}],media,119),/different source/);
    assert.equal(getProjectVersions(await files.read(data.id)).length,3,'Failed import must not partially commit');
    const copy=await files.clone(data.id,'copy','Independent copy');
    assert.equal(getProjectVersions(copy).length,3);assert.equal(copy.data.id,'copy');
    assert.ok(getProjectVersions(copy).every(v=>v.data.id==='copy'&&v.data.name==='Independent copy'));
    await files.deleteVersion(data.id,importedId);
    assert.equal(activeTimelineVersionId(await files.read(data.id)),draftId,'Deleting active selects previous');
    await assert.rejects(files.save(data.id,data,importedId),/no longer exists/);
    await files.deleteVersion(data.id,draftId);
    await assert.rejects(files.deleteVersion(data.id,'original'),/last timeline/);
    assert.equal(getProjectVersions(await files.read('copy')).length,3,'Copy remains independent');
    const snapshots=await files.snapshots(data.id);
    const previous=await files.restore(data.id,snapshots[0]);
    assert.equal(getProjectVersions(previous).length,2,'Recovery restores all versions');
    const invalid=structuredClone(copy);invalid.versions![1].id=invalid.versions![0].id;
    assert.throws(()=>validateProjectDocument(invalid),/Invalid timeline version/);
    console.log('PROJECT VERSION TESTS PASSED: v1 backup, isolated state, delayed saves, restart, import validation, clone, delete and recovery');
  }finally{
    if(path.dirname(root)!==path.resolve(os.tmpdir())||!path.basename(root).startsWith('rescript-versions-'))throw Error('Unsafe test cleanup');
    await fs.rm(root,{recursive:true,force:true});
  }
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
