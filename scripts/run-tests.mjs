import {spawnSync} from 'node:child_process';
import {mkdirSync,readdirSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const require=createRequire(import.meta.url);
const suite=process.argv[2]??'versions';
const versions=[
 'project-files','project-versions','project-version-imports','versions-workflow',
 'versions-session','autosave','autosave-version','timeline-version-jobs',
 'job-service-lifecycle','prepared-media-reuse','agent-handoff','agent-proposals-v2',
 'agent-project','agent-visual',
].map(name=>`${name}-test.ts`);
if(!['versions','all'].includes(suite))throw Error('Use run-tests.mjs versions or all.');
const files=suite==='all'?readdirSync(path.join(root,'tests')).filter(name=>name.endsWith('-test.ts')).sort():versions;
const results=[];
for(const file of files){
 const started=Date.now();
 const run=spawnSync(process.execPath,[require.resolve('tsx/cli'),path.join(root,'tests',file)],{
  cwd:root,encoding:'utf8',timeout:120_000,maxBuffer:16*1024*1024,env:process.env,
 });
 const output=(run.stdout??'')+(run.stderr??'');
 const skipped=/\bSKIP:|# SKIP\b/.test(output);
 const passed=run.status===0&&!run.error&&!skipped;
 results.push({file,passed,exitCode:run.status,signal:run.signal,skipped,durationMs:Date.now()-started,error:run.error?.message,output});
 console.log(`${passed?'PASS':'FAIL'} ${file}`);
 if(!passed)console.error(run.error?.message??'',output);
}
const report={suite,passed:results.filter(r=>r.passed).length,total:results.length,results};
mkdirSync(path.join(root,'test-results'),{recursive:true});
writeFileSync(path.join(root,'test-results',`${suite}.json`),JSON.stringify(report,null,2));
console.log(`${report.passed}/${report.total} test files passed. Report: test-results/${suite}.json`);
if(report.passed!==report.total)process.exitCode=1;
