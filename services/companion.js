// Copyright (C) 2026 DirectBrew contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {LocalServer} from '@ps5-react/core';
import {APP_NAME, APP_VERSION} from './constants.js';
import {parseUrl} from './connectivity.js';

export function validatePin(pin) {
  const value = String(pin ?? '').trim();
  if (!/^\d{6}$/.test(value)) {
    return {ok: false, error: 'PIN must be exactly 6 digits.'};
  }
  if (/^(\d)\1{5}$/.test(value)) {
    return {ok: false, error: 'Avoid repeating the same digit (e.g. 111111).'};
  }
  const asc = '0123456789';
  const desc = '9876543210';
  if (asc.includes(value) || desc.includes(value)) {
    return {ok: false, error: 'Avoid sequential runs (e.g. 123456).'};
  }
  return {ok: true, pin: value};
}

export function buildCompanionHtml() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${APP_NAME} Companion</title>
<style>
  :root{--bg:#07050c;--card:#181124;--edge:#2f2144;--ink:#faf5ff;--muted:#b4a7c8;--accent:#f43f5e;--ok:#2dd4bf;--warn:#fbbf24;--bad:#fb7185}
  *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;padding:16px;max-width:760px;margin:auto}
  h1{font-size:20px;margin:0 0 4px}p.sub{color:var(--muted);margin:0 0 16px;font-size:13px}
  .card{background:var(--card);border:1px solid var(--edge);border-radius:14px;padding:14px;margin-bottom:12px}
  .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:space-between}
  input,button{font:inherit;border-radius:10px;border:1px solid var(--edge);padding:9px 12px;background:#110c19;color:var(--ink)}
  input{flex:1;min-width:160px}button{background:var(--accent);color:#09070e;border:0;font-weight:700;cursor:pointer}
  button.sec{background:#28193d;color:var(--ink);border:1px solid var(--edge)}button.bad{background:#7f1d1d;color:#fecaca}
  .badge{font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:#4c0519;color:#fecdd3}
  .bar{height:7px;background:#0b1220;border-radius:99px;overflow:hidden;margin:8px 0}.fill{height:100%;background:linear-gradient(90deg,var(--accent),var(--ok))}
  .muted{color:var(--muted);font-size:12px}#err{color:#fca5a5;margin-top:8px;font-size:13px}
</style>
</head>
<body>
<h1>${APP_NAME} ${APP_VERSION}</h1>
<p class="sub">Local PIN-protected phone companion • Single-storage PS5 homebrew manager</p>
<div id="login" class="card">
  <div class="row">
    <input id="pin" type="password" inputmode="numeric" maxlength="6" placeholder="6-digit PIN">
    <button onclick="signIn()">Unlock</button>
  </div>
  <div id="err"></div>
</div>
<div id="app" style="display:none">
  <div class="card">
    <strong>Queue a direct URL</strong>
    <div class="row" style="margin-top:8px">
      <input id="url" placeholder="https://example.org/app.exfat">
      <button onclick="queueUrl()">Queue</button>
    </div>
    <div id="qmsg" class="muted" style="margin-top:6px"></div>
  </div>
  <div class="card">
    <div class="row"><strong>Storage</strong><button class="sec" onclick="cleanup()">Make Room</button></div>
    <div id="drives" class="muted" style="margin-top:8px"></div>
  </div>
  <div class="card">
    <div class="row"><strong>Queue</strong><button class="sec" onclick="refresh()">Refresh</button></div>
    <div id="jobs" style="margin-top:8px"></div>
  </div>
</div>
<script>
const H={'X-JBH':'1','Content-Type':'application/json'};
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function fmt(b){if(!b)return '0 B';const u=['B','KiB','MiB','GiB'];let i=0;while(b>=1024&&i<3){b/=1024;i++;}return b.toFixed(i?1:0)+' '+u[i];}
async function signIn(){
  const r=await fetch('/auth',{method:'POST',headers:H,body:JSON.stringify({pin:pin.value})});
  if(r.ok){login.style.display='none';app.style.display='block';refresh();}
  else err.textContent='Invalid PIN or locked.';
}
async function api(path,method='GET',body){
  const r=await fetch(path,{method,headers:H,body:body?JSON.stringify(body):undefined});
  if(r.status===401||r.status===403){login.style.display='block';app.style.display='none';throw new Error('auth');}
  return r.json();
}
async function refresh(){
  const s=await api('/api/state');
  drives.innerHTML=(s.drives||[]).map(d=>'<div>'+esc(d.label)+': '+fmt(d.free)+' free / '+fmt(d.total)+'</div>').join('')||'No drive info';
  jobs.innerHTML=(s.jobs||[]).map(j=>{
    const pct=Math.round((j.progress||0)*100);
    return '<div style="border-top:1px solid #24344d;padding:10px 0"><div class="row"><strong>'+esc(j.title)+'</strong><span class="badge">'+esc(j.badge||j.state)+'</span></div>'
      +'<div class="muted">'+esc(j.detail||j.state)+' • '+pct+'% • '+fmt(j.speedBps)+'/s</div>'
      +'<div class="bar"><div class="fill" style="width:'+pct+'%"></div></div>'
      +'<div class="row">'
      +(j.state==='downloading'?'<button class="sec" data-op="pause" data-id="'+esc(j.id)+'">Pause</button>':'')
      +(j.state==='paused'?'<button class="sec" data-op="resume" data-id="'+esc(j.id)+'">Resume</button>':'')
      +(j.state==='failed'?'<button class="sec" data-op="retry" data-id="'+esc(j.id)+'">Retry</button>':'')
      +'<button class="bad" data-op="remove" data-id="'+esc(j.id)+'">Remove</button></div></div>';
  }).join('')||'<div class="muted">Queue is empty.</div>';
}
jobs.addEventListener('click',e=>{
  const b=e.target.closest('button[data-op]');
  if(b)act(b.dataset.op,b.dataset.id);
});
async function queueUrl(){
  const u=url.value.trim();if(!u)return;
  const r=await api('/api/queue','POST',{url:u});
  qmsg.textContent=r.ok?'Queued '+r.title:('Error: '+(r.error||'failed'));
  if(r.ok){url.value='';refresh();}
}
async function act(op,id){await api('/api/job','POST',{action:op,id});refresh();}
async function cleanup(){const r=await api('/api/cleanup','POST',{});qmsg.textContent='Cleaned '+(r.removed||0)+' orphan item(s).';refresh();}
</script>
</body>
</html>`;
}

export function createCompanionController({getState, onQueueUrl, onJobAction, onAddFeed, onCleanup, logger}) {
  let pollTimer = null;

  function handleRequest(req) {
    try {
      const path = req.path || '/';
      if (req.method === 'GET' && path === '/api/state') {
        LocalServer.respond(req.id, 200, 'application/json', JSON.stringify(getState()));
        return;
      }
      const body = req.body ? JSON.parse(req.body) : {};
      if (req.method === 'POST' && path === '/api/queue') {
        const parsed = parseUrl(body.url);
        if (!parsed) {
          LocalServer.respond(req.id, 400, 'application/json', JSON.stringify({ok: false, error: 'Only http(s) URLs are allowed.'}));
          return;
        }
        const job = onQueueUrl({url: parsed.href, title: body.title, filename: body.filename});
        LocalServer.respond(req.id, 200, 'application/json', JSON.stringify({ok: true, id: job.id, title: job.title}));
        return;
      }
      if (req.method === 'POST' && path === '/api/job') {
        if (!body.id || !['pause', 'resume', 'retry', 'remove'].includes(body.action)) {
          LocalServer.respond(req.id, 400, 'application/json', JSON.stringify({ok: false, error: 'Invalid job action.'}));
          return;
        }
        onJobAction(body.action, body.id);
        LocalServer.respond(req.id, 200, 'application/json', JSON.stringify({ok: true}));
        return;
      }
      if (req.method === 'POST' && path === '/api/feeds') {
        const parsed = parseUrl(body.url);
        if (!parsed) {
          LocalServer.respond(req.id, 400, 'application/json', JSON.stringify({ok: false, error: 'Invalid feed URL.'}));
          return;
        }
        const ok = onAddFeed(parsed.href);
        LocalServer.respond(req.id, 200, 'application/json', JSON.stringify({ok}));
        return;
      }
      if (req.method === 'POST' && path === '/api/cleanup') {
        const result = onCleanup();
        LocalServer.respond(req.id, 200, 'application/json', JSON.stringify({ok: true, ...result}));
        return;
      }
      LocalServer.respond(req.id, 404, 'application/json', JSON.stringify({ok: false, error: 'Not found'}));
    } catch (err) {
      LocalServer.respond(req.id, 500, 'application/json', JSON.stringify({ok: false, error: err?.message || 'Internal error'}));
    }
  }

  return {
    start({pin, port = 34277}) {
      const check = validatePin(pin);
      if (!check.ok) return check;
      try {
        LocalServer.start({ports: [port, 34278, 0], pin: check.pin, page: buildCompanionHtml()});
        if (!pollTimer) {
          pollTimer = setInterval(() => {
            try {
              const requests = LocalServer.poll();
              for (const req of requests) handleRequest(req);
            } catch {}
          }, 150);
        }
        logger?.info('companion', `Companion server starting on port ${port}`);
        return {ok: true};
      } catch (err) {
        logger?.error('companion', `Start failed: ${err?.message || err}`);
        return {ok: false, error: err?.message || String(err)};
      }
    },
    stop() {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      try { LocalServer.stop(); } catch {}
      logger?.info('companion', 'Companion server stopped.');
    },
    status() {
      try { return LocalServer.status(); } catch { return {state: 'stopped', error: '', port: 0, address: '', streams: 0}; }
    },
    pushState(state) {
      try {
        const s = LocalServer.status();
        if (s?.streams > 0) LocalServer.push('state', state);
      } catch {}
    },
  };
}
