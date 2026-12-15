import { lstat, readdir, realpath, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { BlockList, isIP } from 'node:net';
import { lookup } from 'node:dns/promises';
import https from 'node:https';
import http from 'node:http';

import { homedir } from 'node:os';
import { existsSync } from 'node:fs';

// Only search known installation locations, never the project or a YAML-supplied path.
const bundled = path.join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3');
const isolated = path.join(homedir(), '.local/share/clone-any-website/venv/bin/python3');
export const python = [isolated, bundled, '/opt/homebrew/bin/python3', '/usr/local/bin/python3', '/usr/bin/python3'].find(existsSync);
export const chrome = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  path.join(homedir(), 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
  '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium',
].find(existsSync);
export const minimalEnv = Object.freeze({ PATH: '/usr/bin:/bin', LANG: 'en_US.UTF-8' });
export function endpoint(value, local = false) {
  const u = new URL(value);
  if (u.username || u.password || u.hash || u.search || /[\r\n\\]/.test(value))
    throw Error('Only credential-free URLs without query or fragment are supported');
  if (local) {
    if (u.protocol !== 'http:' || u.hostname !== '127.0.0.1' || !(Number(u.port) >= 1024))
      throw Error('Use an explicitly approved HTTP development server on 127.0.0.1 with a high port');
  } else if (u.protocol !== 'https:' || u.port || isIP(u.hostname) || !/^[a-z0-9.-]+\.[a-z]{2,63}$/.test(u.hostname) || /\.(local|internal|lan|localhost|home|arpa|onion)$/.test(u.hostname)) {
    throw Error('Target must be a public HTTPS hostname on port 443');
  }
  return u;
}
const denied = new BlockList();
for (const range of ['0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16','172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24','192.168.0.0/16','198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/3']) {
  const [addr, bits] = range.split('/');
  denied.addSubnet(addr, Number(bits));
}
export const publicIP = ip => isIP(ip) === 4 && !denied.check(ip);
export async function pinnedHost(host) {
  const entries = await lookup(host, {family: 4, all: true});
  if (!entries.length || entries.some(e => !publicIP(e.address))) throw Error('Non-public address blocked');
  return entries[0].address;
}
// Fetch only approved GET/HEAD requests. Pin the socket to the checked address,
// preserve certificate and Host validation, and never follow redirects.
export async function readResource(u, method, headers, local) {
  const host = local ? '127.0.0.1' : await pinnedHost(u.hostname);
  const wire = { host: u.host, 'accept-encoding':'identity' };
  for (const k of ['accept','accept-language','range','user-agent','origin']) if (headers[k]) wire[k] = headers[k];
  return new Promise((resolve,reject) => {
    const req = (local ? http : https).request({
      hostname:host, port:u.port || 443, servername:u.hostname, method, agent:false,
      path:u.pathname + u.search, headers:wire, signal:AbortSignal.timeout(20000)
    }, res => {
      const code = res.statusCode;
      if ((code >= 300 && code < 400) || res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity') {
        res.destroy(); reject(Error('Redirect or unsupported encoding blocked')); return;
      }
      const safe = {};
      for (const k of ['content-type','access-control-allow-origin','cross-origin-resource-policy','content-security-policy','content-range','accept-ranges','x-content-type-options','cross-origin-opener-policy','cross-origin-embedder-policy']) {
        if (typeof res.headers[k] === 'string') safe[k] = res.headers[k];
      }
      const chunks = [];
      let size = 0;
      res.on('error',reject);
      res.on('data', data => {
        size += data.length;
        if (size > 32*1024*1024) { res.destroy(Error('Resource exceeds 32 MiB')); return; }
        chunks.push(data);
      });
      res.on('end',()=>resolve({ status:code,headers:safe,body:Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });
}
export async function safeFile(root, name) {
  if (!name || path.isAbsolute(name) || name.split('/').some(s=>!s || s==='..' || s==='.')) throw Error('Use a project-relative file');
  const file = path.join(root,name);
  if (await realpath(file) !== file || !(await lstat(file)).isFile()) throw Error('Unsafe file or link');
  return file;
}
export async function checkTree(directory) {
  const info = await lstat(directory);
  if (!info.isDirectory() || (info.mode & 0o077) || info.uid !== process.getuid()) throw Error('Output must be a private directory owned by the current user');
  for (const child of await readdir(directory)) {
    const file = path.join(directory,child);
    const st = await lstat(file);
    if (st.isDirectory()) await checkTree(file);
    else if (!st.isFile() || st.nlink !== 1 || st.uid !== process.getuid() || (st.mode & 0o077)) throw Error('Unsafe output entry');
  }
}
export async function outputPath(root, name) {
  if (!/^\.clone-any-website\/runs\/[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(name)) throw Error('Use .clone-any-website/runs/<run-id>');
  let dir=root;
  for (const part of name.split('/')) {
    dir=path.join(dir,part);
    try { await mkdir(dir,{mode:0o700}); } catch(e) { if(e.code!=='EEXIST') throw e; }
    const info=await lstat(dir);
    if (!info.isDirectory() || info.uid!==process.getuid() || (info.mode & 0o077)) throw Error('Unsafe output directory');
  }
  await checkTree(dir);
  return dir;
}
