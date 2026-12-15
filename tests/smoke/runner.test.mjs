import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import YAML from 'yaml';
import { chromium } from 'playwright';
import { chrome, minimalEnv } from '../../clone-any-website/scripts/safety.mjs';
import { loadConfig } from '../../clone-any-website/scripts/load-config.mjs';
import { captureStates } from '../../clone-any-website/scripts/capture-states.mjs';
import { run } from '../../clone-any-website/scripts/run-verification.mjs';

test('local clone comparison and blocking, without public requests', {timeout:90000}, async () => {
  const cwd = process.cwd();
  const work = await mkdtemp(path.join(tmpdir(), 'local-comparison-'));
  const fixture = new URL('../fixtures/clone-run.yaml', import.meta.url);
  const input = YAML.parse(await readFile(fixture, 'utf8'));
  let fail = false;
  const server = createServer((req, res) => {
    res.setHeader('Content-Type','text/html');
    res.end('<button aria-label="Open menu" onclick="document.querySelector(\'aside\').hidden=false">Menu</button><aside role="dialog" hidden>Panel</aside>' +
      (fail ? '<script>console.error("PRIVATE_MARKER");fetch("https://example.com/blocked")</script>' : ''));
  });
  let browser;
  try {
    await new Promise((resolve,reject) => server.on('error',reject).listen(0,'127.0.0.1',resolve));
    process.chdir(work);
    process.umask(0o077);
    const localOrigin = 'http://127.0.0.1:' + server.address().port;
    input.clone.url = localOrigin;
    await writeFile('test.yaml', YAML.stringify(input));
    const config = await loadConfig('test.yaml',{approvedOrigins:['https://example.com'],localOrigin});
    const outputDirectory = config.paths.output;
    assert.ok(chrome, 'Requires installed Chrome/Chromium');
    browser = await chromium.launch({executablePath:chrome,chromiumSandbox:true,env:{...minimalEnv,HOME:work},args:['--host-resolver-rules=MAP * ~NOTFOUND']});
    const baseline = await captureStates({browser, side:'clone', config, outputDirectory});
    assert.ok(baseline.states.every(s=>s.status==='captured'));
    await browser.close();
    browser = null;
    await cp(path.join(outputDirectory,'clone'),path.join(outputDirectory,'target'),{recursive:true});
    const args = ['--config','test.yaml','--local-origin',localOrigin,'--allow-origin','https://example.com','--clone-only'];
    assert.equal(await run(args),0);
    const report = () => readFile(path.join(outputDirectory,'report.json'),'utf8');
    assert.equal(JSON.parse(await report()).summary.states_passed,input.states.length);
    fail = true;
    assert.equal(await run(args),1);
    const result = await report();
    assert.ok(JSON.parse(result).summary.forbidden_target_requests > 0);
    assert.doesNotMatch(result,/PRIVATE_MARKER/);
  } finally {
    if (browser) await browser.close();
    server.close();
    process.chdir(cwd);
    await rm(work,{recursive:true,force:true});
  }
});
