import {test} from 'node:test';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {sourceReference} from '../electron/project-files';
import {exportAgentTimeline} from '../scripts/agent-export';

test('older projects export actual stereo source layout and matching format, without changing the project',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rescript-agent-export-'));
  try{
    // Generate public synthetic media: a clean checkout must not need a user's recording.
    const source=path.join(dir,'stereo.mp4');
    await promisify(execFile)(process.env.RESCRIPT_FFMPEG||'ffmpeg',[
      '-nostdin','-v','error','-n','-f','lavfi','-i','color=c=black:s=1280x720:r=30',
      '-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-t','14',
      '-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-c:a','aac','-shortest',source,
    ],{timeout:60000,maxBuffer:1024*1024,windowsHide:true});
    const media=await sourceReference(source);
    const doc={format:'rescript-project',version:1,id:'export',revision:1,createdAt:1,updatedAt:1,media,
      data:{id:'export',name:'Export',duration:14,mediaKind:'video',source:'base',transcriptLanguage:'en',showDeleted:true,words:[],manualCuts:[{id:1,start:10,end:12}]}};
    const project=path.join(dir,'project.rescript');const original=JSON.stringify(doc);await fs.writeFile(project,original);
    const result=await exportAgentTimeline(project,path.join(dir,'timeline.xml'),'30');
    assert.equal(path.extname(result.file),'.fcpxml');
    const xml=await fs.readFile(result.file,'utf8');assert.match(xml,/audioLayout="stereo"/);assert.match(xml,/srcCh="1,2"/);assert.match(xml,/width="1280" height="720"/);
    assert.equal(await fs.readFile(project,'utf8'),original);
    await assert.rejects(exportAgentTimeline(project,path.join(dir,'wrong.xml'),'25'),/frame rate differs/);
    await assert.rejects(exportAgentTimeline(project,path.join(dir,'timeline.xml'),'30'),/EEXIST/);
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});
