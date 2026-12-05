// AI Town control service: LM Studio proxy, model picker, Hermes profiles,
// settings + town controls. No dependencies (Node >= 18, global fetch).
// Runtime state (config, profile cache, assignments) lives OUTSIDE the repo
// in AI_TOWN_RUNTIME (default ~/ai-town-runtime) and is never committed.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';

const PORT = Number(process.env.CONTROL_PORT || 5180);
const HOST = process.env.CONTROL_HOST || '0.0.0.0';
const TOWN_DIR = process.env.AI_TOWN_DIR || path.join(os.homedir(), 'ai-town');
const RUNTIME = process.env.AI_TOWN_RUNTIME || path.join(os.homedir(), 'ai-town-runtime');
fs.mkdirSync(RUNTIME, { recursive: true });

const CONFIG_FILE = path.join(RUNTIME, 'config.json');
const PROFILES_FILE = path.join(RUNTIME, 'profiles.json');
const ASSIGN_FILE = path.join(RUNTIME, 'assignments.json');

const KNOWN_EMBEDDING_DIMS = {
  'text-embedding-nomic-embed-text-v1.5': 768,
  'nomic-embed-text-v1.5': 768,
  'text-embedding-ada-002': 1536,
  'mxbai-embed-large': 1024,
};

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}
function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}
function getConfig() {
  return {
    lmBase: 'http://127.0.0.1:1234',
    hermesMac: '',
    hermesUser: 'duckets',
    ...readJson(CONFIG_FILE, {}),
  };
}
function stripV1(u) {
  return (u || '').replace(/\/+$/, '').replace(/\/v1$/, '');
}
function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { cwd: TOWN_DIR, timeout: opts.timeout || 120000, env: { ...process.env, ...(opts.env || {}) } });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', (e) => resolve({ ok: false, out, err: String(e) }));
    p.on('close', (code) => resolve({ ok: code === 0, code, out: out.slice(-4000), err: err.slice(-2000) }));
  });
}
async function convexEnvList() {
  const r = await run('npx', ['convex', 'env', 'list'], { timeout: 60000 });
  const env = {};
  for (const line of r.out.split('\n')) {
    const i = line.indexOf('=');
    if (i > 0) env[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return env;
}
async function convexEnvSet(name, value) {
  return run('npx', ['convex', 'env', 'set', name, value], { timeout: 60000 });
}
async function lmModels(base) {
  const b = stripV1(base || getConfig().lmBase);
  const r = await fetch(b + '/api/v1/models');
  if (!r.ok) throw new Error('LM Studio /api/v1/models -> ' + r.status);
  const j = await r.json();
  return (j.models || []).map((m) => ({
    id: m.key,
    type: m.type,
    displayName: m.display_name,
    loaded: (m.loaded_instances || []).length > 0,
    loadedIds: (m.loaded_instances || []).map((i) => i.id),
  }));
}

const MAC_EXTRACTOR = `
import yaml, glob, os, json
out = []
for d in sorted(glob.glob(os.path.expanduser('~/.hermes/profiles/*'))):
    name = os.path.basename(d)
    cfg = {}
    try:
        cfg = yaml.safe_load(open(os.path.join(d, 'config.yaml'))) or {}
    except Exception:
        cfg = {}
    m = cfg.get('model', {}) if isinstance(cfg, dict) else {}
    if not isinstance(m, dict):
        m = {}
    soul = ''
    sp = os.path.join(d, 'SOUL.md')
    if os.path.exists(sp):
        txt = open(sp, errors='ignore').read()
        lines = [ln.strip('# ').strip() for ln in txt.splitlines() if ln.strip() and 'synced from' not in ln and 'auto-generated' not in ln]
        soul = ' '.join(lines[:3])[:400]
    out.append({'name': name, 'provider': m.get('provider', ''), 'model': m.get('default', ''), 'persona': soul})
print(json.dumps(out))
`;

async function refreshProfiles() {
  const cfg = getConfig();
  if (!cfg.hermesMac) throw new Error('Hermes Mac host is not set in Settings (runtime config).');
  const target = (cfg.hermesUser || 'duckets') + '@' + cfg.hermesMac;
  const profiles = await new Promise((resolve, reject) => {
    const p = spawn('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', target, 'python3 -'], { timeout: 60000 });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', reject);
    p.on('close', (code) => {
      if (code !== 0) return reject(new Error('ssh to Hermes Mac failed: ' + err.slice(-300)));
      try {
        resolve(JSON.parse(out));
      } catch (e) {
        reject(new Error('Bad profile data from Mac: ' + out.slice(0, 200)));
      }
    });
    p.stdin.write(MAC_EXTRACTOR);
    p.stdin.end();
  });
  const data = { fetchedAt: new Date().toISOString(), profiles };
  writeJson(PROFILES_FILE, data);
  return data;
}

function getAssignments() {
  return readJson(ASSIGN_FILE, { residents: [] });
}

async function applyResidents() {
  const { residents } = getAssignments();
  const cache = readJson(PROFILES_FILE, { profiles: [] });
  const byName = Object.fromEntries((cache.profiles || []).map((p) => [p.name, p]));
  const sprites = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'];
  const descs = [];
  const agentModels = {};
  residents.forEach((r, i) => {
    const prof = byName[r.profile] || {};
    const display = r.characterName || r.profile;
    const identity = (prof.persona || display + ' is a Hermes agent profile resident in AI Town.').slice(0, 900);
    descs.push({ name: display, character: sprites[i % sprites.length], identity, plan: 'You want to help the town and chat with the other residents.' });
    const model = r.model || prof.model;
    if (model) agentModels[display] = model;
  });
  const file = '// GENERATED by the AI Town control service from selected Hermes profiles.\n// The committed stub exports an empty list; this generated copy is local-only.\n' +
    'export const HermesDescriptions = ' + JSON.stringify(descs, null, 2) + ';\n';
  fs.writeFileSync(path.join(TOWN_DIR, 'data/hermesDescriptions.ts'), file);
  let r = await run('npx', ['convex', 'dev', '--once'], { timeout: 180000 });
  if (!r.ok) return { ok: false, step: 'deploy', ...r };
  r = await convexEnvSet('AGENT_MODELS_JSON', JSON.stringify(agentModels));
  if (!r.ok) return { ok: false, step: 'env', ...r };
  r = await run('npx', ['convex', 'run', 'testing:wipeAllTables'], { timeout: 120000 });
  if (!r.ok) return { ok: false, step: 'wipe', ...r };
  await new Promise((res) => setTimeout(res, 4000));
  r = await run('npm', ['run', 'predev'], { timeout: 180000 });
  if (!r.ok) return { ok: false, step: 'init', ...r };
  return { ok: true, residents: descs.map((d) => d.name), agentModels };
}

async function health() {
  const cfg = getConfig();
  const b = stripV1(cfg.lmBase);
  const items = [];
  const push = (id, label, ok, detail) => items.push({ id, label, ok, detail });
  let models = null;
  try {
    const r = await fetch(b + '/v1/models');
    push('tunnel', 'LM Studio tunnel reachable', r.ok, r.ok ? 'Tunnel answers on ' + b : 'No answer from ' + b);
    if (r.ok) models = (await r.json()).data || [];
  } catch (e) {
    push('tunnel', 'LM Studio tunnel reachable', false, 'Cannot reach LM Studio at ' + b + ' — is the tunnel service running?');
  }
  push('lmApi', 'LM Studio API answers', !!models, models ? models.length + ' models in the catalog' : 'LM Studio API did not return a model list.');
  let loaded = [];
  try {
    loaded = (await lmModels()).filter((m) => m.loaded);
  } catch {}
  const env = await convexEnvList().catch(() => ({}));
  const chatModel = env.LLM_MODEL || '';
  push('chatLoaded', 'A chat model is loaded', loaded.some((m) => m.loadedIds.includes(chatModel) || m.id === chatModel), loaded.length ? 'Loaded: ' + loaded.flatMap((m) => m.loadedIds).join(', ') : 'No model shows as loaded in LM Studio.');
  try {
    const r = await fetch(b + '/v1/embeddings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: env.LLM_EMBEDDING_MODEL || '', input: 'health check' }) });
    const j = await r.json();
    const dim = j.data && j.data[0] && j.data[0].embedding ? j.data[0].embedding.length : 0;
    push('embedding', 'Embedding model answers', r.ok && dim > 0, r.ok ? 'Test embedding returned ' + dim + ' dimensions' : 'Embedding call failed (' + r.status + ')');
  } catch (e) {
    push('embedding', 'Embedding model answers', false, 'Embedding test call failed — check the embedding model in LM Studio.');
  }
  try {
    const r = await fetch('http://127.0.0.1:3210/version');
    push('convex', 'Convex backend up', r.ok, r.ok ? 'Backend answers on :3210' : 'Backend returned ' + r.status);
  } catch {
    push('convex', 'Convex backend up', false, 'Convex backend is not answering on :3210 — is the docker compose backend running?');
  }
  try {
    const r = await run('npx', ['convex', 'run', 'world:defaultWorldStatus'], { timeout: 30000 });
    const running = r.out.includes('"running"');
    push('engine', 'Town engine running / agents active', running, running ? 'Default world status is running' : 'World is not running (it pauses when nobody is watching, or it was stopped).');
  } catch {
    push('engine', 'Town engine running / agents active', false, 'Could not read the world status from Convex.');
  }
  const cache = readJson(PROFILES_FILE, null);
  push('hermes', 'Hermes profiles source reachable', !!cache, cache ? cache.profiles.length + ' profiles cached ' + (cache.fetchedAt || '') : 'No profile cache yet — set the Hermes Mac host in Settings and press Refresh profiles.');
  return { items, env };
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.end();
  const send = (code, obj) => {
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(obj));
  };
  const body = await new Promise((resolve) => {
    let d = '';
    req.on('data', (c) => (d += c));
    req.on('end', () => {
      try { resolve(JSON.parse(d || '{}')); } catch { resolve({}); }
    });
  });
  try {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    if (p === '/api/health') return send(200, await health());
    if (p === '/api/lm-models') {
      const models = await lmModels();
      models.sort((a, b2) => Number(b2.loaded) - Number(a.loaded));
      return send(200, { models });
    }
    if (p === '/api/current') {
      const env = await convexEnvList();
      const cfg = getConfig();
      return send(200, {
        lmBase: cfg.lmBase,
        convexUrl: env.LLM_API_URL || '',
        chatModel: env.LLM_MODEL || '',
        embeddingModel: env.LLM_EMBEDDING_MODEL || '',
        agentModels: env.AGENT_MODELS_JSON ? JSON.parse(env.AGENT_MODELS_JSON) : {},
        embeddingDims: KNOWN_EMBEDDING_DIMS,
      });
    }
    if (p === '/api/test-connection' && req.method === 'POST') {
      const b = stripV1(body.lmBase || getConfig().lmBase);
      const r = await fetch(b + '/v1/models');
      if (!r.ok) return send(200, { ok: false, detail: 'HTTP ' + r.status + ' from ' + b + '/v1/models' });
      const j = await r.json();
      return send(200, { ok: true, detail: 'Connected. ' + (j.data || []).length + ' models visible at ' + b, count: (j.data || []).length });
    }
    if (p === '/api/set-model' && req.method === 'POST') {
      const cfg = getConfig();
      const warnings = [];
      if (body.lmBase) {
        cfg.lmBase = body.lmBase;
        writeJson(CONFIG_FILE, cfg);
        const r = await convexEnvSet('LLM_API_URL', stripV1(body.lmBase));
        if (!r.ok) return send(500, { ok: false, step: 'LLM_API_URL', ...r });
      }
      if (body.chatModel) {
        const r = await convexEnvSet('LLM_MODEL', body.chatModel);
        if (!r.ok) return send(500, { ok: false, step: 'LLM_MODEL', ...r });
      }
      if (body.embeddingModel) {
        const cur = await convexEnvList();
        if (cur.LLM_EMBEDDING_MODEL && cur.LLM_EMBEDDING_MODEL !== body.embeddingModel) {
          const dim = KNOWN_EMBEDDING_DIMS[body.embeddingModel];
          warnings.push('Embedding model changed. ' + (dim ? 'Known dimension: ' + dim + '. ' : 'Unknown dimension — EMBEDDING_DIMENSION in convex/util/llm.ts must match this model. ') + 'Existing memories were embedded with the old model: wipe & reseed the world before relying on memory search.');
        }
        const r = await convexEnvSet('LLM_EMBEDDING_MODEL', body.embeddingModel);
        if (!r.ok) return send(500, { ok: false, step: 'LLM_EMBEDDING_MODEL', ...r });
      }
      return send(200, { ok: true, warnings });
    }
    if (p === '/api/profiles' && req.method === 'GET') {
      const cache = readJson(PROFILES_FILE, { profiles: [], fetchedAt: null });
      return send(200, { ...cache, assignments: getAssignments() });
    }
    if (p === '/api/profiles/refresh' && req.method === 'POST') {
      const data = await refreshProfiles();
      return send(200, { ok: true, count: data.profiles.length, fetchedAt: data.fetchedAt });
    }
    if (p === '/api/profiles/assign' && req.method === 'POST') {
      const a = getAssignments();
      const idx = a.residents.findIndex((r) => r.profile === body.profile);
      if (body.resident) {
        const entry = { profile: body.profile, characterName: body.characterName || body.profile, model: body.model || '' };
        if (idx >= 0) a.residents[idx] = entry; else a.residents.push(entry);
      } else if (idx >= 0) a.residents.splice(idx, 1);
      writeJson(ASSIGN_FILE, a);
      return send(200, { ok: true, assignments: a });
    }
    if (p === '/api/profiles/apply' && req.method === 'POST') {
      const r = await applyResidents();
      return send(r.ok ? 200 : 500, r);
    }
    if (p === '/api/town/stop' && req.method === 'POST') return send(200, await run('npx', ['convex', 'run', 'testing:stop'], { timeout: 60000 }));
    if (p === '/api/town/resume' && req.method === 'POST') return send(200, await run('npx', ['convex', 'run', 'testing:resume'], { timeout: 60000 }));
    if (p === '/api/town/kick' && req.method === 'POST') return send(200, await run('npx', ['convex', 'run', 'testing:kick'], { timeout: 60000 }));
    if (p === '/api/town/archive-init' && req.method === 'POST') {
      await run('npx', ['convex', 'run', 'testing:stop'], { timeout: 60000 });
      const a = await run('npx', ['convex', 'run', 'testing:archive'], { timeout: 60000 });
      if (!a.ok) return send(500, { ok: false, step: 'archive', ...a });
      const i = await run('npm', ['run', 'predev'], { timeout: 180000 });
      return send(i.ok ? 200 : 500, { ok: i.ok, step: 'init', ...i });
    }
    if (p === '/api/town/wipe-reseed' && req.method === 'POST') {
      const w = await run('npx', ['convex', 'run', 'testing:wipeAllTables'], { timeout: 120000 });
      if (!w.ok) return send(500, { ok: false, step: 'wipe', ...w });
      await new Promise((r) => setTimeout(r, 4000));
      const i = await run('npm', ['run', 'predev'], { timeout: 180000 });
      return send(i.ok ? 200 : 500, { ok: i.ok, step: 'init', ...i });
    }
    if (p === '/api/settings' && req.method === 'GET') return send(200, getConfig());
    if (p === '/api/settings' && req.method === 'POST') {
      const cfg = { ...getConfig(), ...body };
      writeJson(CONFIG_FILE, cfg);
      return send(200, { ok: true, config: cfg });
    }
    send(404, { error: 'not found', path: p });
  } catch (e) {
    send(500, { ok: false, error: String(e && e.message ? e.message : e) });
  }
});
server.listen(PORT, HOST, () => console.log('ai-town control service on ' + HOST + ':' + PORT + ' runtime=' + RUNTIME));
