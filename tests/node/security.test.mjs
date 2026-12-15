import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,symlinkSync,mkdtempSync,rmSync} from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import YAML from 'yaml';
import {validateConfigObject,loadConfig} from '../../clone-any-website/scripts/load-config.mjs';
import {publicIP,safeFile,endpoint,outputPath} from '../../clone-any-website/scripts/safety.mjs';
import {installOriginPolicy,createAudit,redactUrl,redactText} from '../../clone-any-website/scripts/audit-runtime.mjs';

test('reject unsafe input, secrets, alternate origins, private IPs and output links', async () => {
  const a = fileURLToPath(new URL('../../clone-any-website',import.meta.url));
  const source=readFileSync(a+'/clone-run.example.yaml','utf8');
  const conf=YAML.parse(source);
  const temp=mkdtempSync(path.join(tmpdir(),'skill-security-'));
  const cwd=process.cwd();
  const previous=process.umask(0o077);
  try {
  process.chdir(temp);
  writeFileSync('clone-run.yaml',source);
  for(const dir of [a]){
   const m=YAML.parse(readFileSync(dir+'/agents/openai.yaml','utf8'));
   assert.equal(m.policy.allow_implicit_invocation,false);
   assert(m.interface.default_prompt.includes('$'+'clone-any-website'));
  }
  const opts={approvedOrigins:['https://example.com'],localOrigin:'http://127.0.0.1:4173'};
  const good=await loadConfig('clone-run.yaml',opts);
  for(const [section,k,v] of [['clone','start_command','test'],['clone','working_directory','../'],['clone','url','https://example.com'],['network','target_capture_origin_policy','report_only'],['network','forbid_target_origin_in_clone_runtime',false],['target','url','https://example.com/?token=FAKE']]){
   const bad=structuredClone(conf);bad[section][k]=v;await assert.rejects(validateConfigObject(bad));
  }
  await assert.rejects(loadConfig('clone-run.yaml',{}));await assert.rejects(loadConfig('clone-run.yaml',{...opts,localOrigin:'http://127.0.0.1:3001'}));
  for(const ip of ['127.0.0.1','::1','169.254.169.254','10.1.1.1','224.1.2.3','192.168.1.1','172.25.0.2'])assert(!publicIP(ip));
  assert(publicIP('93.184.216.34'));
  for(const value of ['https://127.1/','https://[::1]/','https://user:pwd@example.org','https://foo.local','http://example.org','https://example.org/#foo'])assert.throws(()=>endpoint(value));
  assert.equal(redactUrl('https://example.org/abc?token=xyz#abc'),'https://example.org');assert(!redactText('FAKE').includes('FAKE'));
  await assert.rejects(outputPath(temp,'../out'));await assert.rejects(safeFile(temp,'../check.mjs'));
  symlinkSync(temp,good.paths.output+'/link');await assert.rejects(outputPath(temp,conf.output.directory));
  for(const side of ['target','clone']){
   let handler,ws;const ctx={route:(_,cb)=>handler=cb,routeWebSocket:(_,cb)=>ws=cb}; const audit=createAudit(side,good);
   await installOriginPolicy(ctx,side,good,audit);
   for(const [url,method] of [['https://other.invalid/','GET'],['https://example.com','POST'],['http://127.0.0.1:8081/','GET']]){
   let aborted=false;
   await handler({request:()=>({url:()=>url,method:()=>method,resourceType:()=>'fetch'}),abort:async()=>{aborted=true}});
   assert(aborted);
   }
   let closed=false;await ws({close:()=>closed=true});assert(closed);
  }
  } finally {
    process.umask(previous);
    process.chdir(cwd);
    rmSync(temp,{recursive:true,force:true});
  }
});
