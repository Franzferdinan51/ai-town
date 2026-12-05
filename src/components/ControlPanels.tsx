import { useCallback, useEffect, useState } from 'react';

export const CONTROL_URL = `http://${window.location.hostname}:5180`;

async function api(path: string, body?: any) {
  const r = await fetch(CONTROL_URL + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return r.json();
}

type LMModel = { id: string; type: string; displayName?: string; loaded: boolean; loadedIds: string[] };

function ModelSelect({ label, value, setValue, models }: any) {
  return (
    <label className="block mb-4">
      <span className="block text-sm uppercase tracking-widest text-amber-200/80 mb-1">{label}</span>
      <select
        className="w-full bg-brown-900 text-white p-2 rounded border border-amber-200/30 font-system text-sm"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      >
        <option value="">— pick a model —</option>
        {models.map((m: LMModel) => (
          <option key={m.id} value={m.loadedIds[0] || m.id}>
            {m.loaded ? '● LOADED — ' : ''}{m.id}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ModelsPanel() {
  const [models, setModels] = useState<LMModel[]>([]);
  const [chat, setChat] = useState('');
  const [emb, setEmb] = useState('');
  const [status, setStatus] = useState('');
  const load = useCallback(async () => {
    try {
      const [m, c] = await Promise.all([api('/api/lm-models'), api('/api/current')]);
      setModels(m.models || []);
      setChat(c.chatModel || '');
      setEmb(c.embeddingModel || '');
    } catch {
      setStatus('Control service unreachable on :5180');
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="font-system text-sm text-brown-100">
      <h2 className="text-2xl font-display mb-2">LM Studio Models</h2>
      <p className="mb-4 text-brown-200">Pick from the models LM Studio is serving. Loaded models are listed first. This never loads or unloads a model — load it in LM Studio first.</p>
      <ModelSelect label="Chat model (the town's brain)" value={chat} setValue={setChat} models={models.filter((m) => m.type !== 'embedding')} />
      <ModelSelect label="Embedding model (memory search)" value={emb} setValue={setEmb} models={models.filter((m) => m.type === 'embedding')} />
      <button
        className="bg-amber-500 text-black font-bold px-4 py-2 rounded mr-2"
        onClick={async () => {
          setStatus('Applying…');
          const r = await api('/api/set-model', { chatModel: chat, embeddingModel: emb });
          setStatus(r.ok ? 'Applied ✔' + (r.warnings?.length ? ' ⚠ ' + r.warnings.join(' ') : '') : 'Failed: ' + (r.step || r.error || 'unknown'));
        }}
      >Apply models</button>
      <button className="bg-brown-700 text-white px-4 py-2 rounded" onClick={load}>Refresh list</button>
      {status && <p className="mt-3 whitespace-pre-wrap">{status}</p>}
      <ul className="mt-4 space-y-1">
        {models.map((m) => (
          <li key={m.id} className="flex justify-between bg-brown-900/60 rounded px-2 py-1">
            <span>{m.id}</span>
            <span className={m.loaded ? 'text-green-400' : 'text-brown-300'}>{m.loaded ? 'loaded' : m.type}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

type Profile = { name: string; provider: string; model: string; persona: string };

export function ProfilesPanel() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [residents, setResidents] = useState<any[]>([]);
  const [fetchedAt, setFetchedAt] = useState('');
  const [status, setStatus] = useState('');
  const load = useCallback(async () => {
    try {
      const r = await api('/api/profiles');
      setProfiles(r.profiles || []);
      setResidents(r.assignments?.residents || []);
      setFetchedAt(r.fetchedAt || '');
    } catch { setStatus('Control service unreachable on :5180'); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const isResident = (name: string) => residents.find((x) => x.profile === name);
  return (
    <div className="font-system text-sm text-brown-100">
      <h2 className="text-2xl font-display mb-2">Hermes Profiles</h2>
      <p className="mb-3 text-brown-200">Check profiles to make them town residents (name + persona come from the profile's SOUL file, and their chat turns use that profile's model when LM Studio serves it). Applying residents wipes and reseeds the world — the button asks first.</p>
      <div className="flex gap-2 mb-4">
        <button className="bg-brown-700 text-white px-3 py-2 rounded" onClick={async () => {
          setStatus('Refreshing from the Mac…');
          const r = await api('/api/profiles/refresh', {});
          setStatus(r.ok ? `Refreshed ✔ ${r.count} profiles` : 'Refresh failed: ' + (r.error || 'is the Hermes Mac host set in Settings?'));
          load();
        }}>Refresh profiles</button>
        <button className="bg-red-700 text-white px-3 py-2 rounded" onClick={async () => {
          if (!window.confirm('Apply residents? This WIPES the current world and reseeds it with the checked Hermes profiles.')) return;
          setStatus('Applying residents (deploy + wipe + reseed)… this can take a minute.');
          const r = await api('/api/profiles/apply', {});
          setStatus(r.ok ? 'Applied ✔ Residents: ' + (r.residents || []).join(', ') : 'Failed at step ' + (r.step || '') + ': ' + (r.err || r.error || ''));
        }}>Apply residents (wipe &amp; reseed)</button>
      </div>
      {fetchedAt && <p className="text-xs text-brown-300 mb-2">Cached {fetchedAt}</p>}
      {status && <p className="mb-3 whitespace-pre-wrap">{status}</p>}
      <ul className="space-y-2">
        {profiles.map((p) => {
          const res = isResident(p.name);
          return (
            <li key={p.name} className="bg-brown-900/60 rounded p-3">
              <label className="flex items-start gap-2 cursor-pointer">
                <input type="checkbox" className="mt-1" checked={!!res} onChange={async (e) => {
                  const r = await api('/api/profiles/assign', { profile: p.name, resident: e.target.checked, characterName: p.name, model: p.model });
                  setResidents(r.assignments?.residents || []);
                }} />
                <span>
                  <span className="font-bold text-base">{p.name}</span>
                  <span className="block text-xs text-amber-200/80">{p.provider || 'no provider'} · model: {p.model || '(none set)'}</span>
                  <span className="block text-xs text-brown-200 mt-1">{p.persona?.slice(0, 160)}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function SettingsPanel() {
  const [health, setHealth] = useState<any>(null);
  const [lmBase, setLmBase] = useState('');
  const [hermesMac, setHermesMac] = useState('');
  const [chat, setChat] = useState('');
  const [emb, setEmb] = useState('');
  const [models, setModels] = useState<LMModel[]>([]);
  const [status, setStatus] = useState('');
  const loadHealth = useCallback(async () => {
    try { setHealth(await api('/api/health')); } catch { setHealth(null); }
  }, []);
  useEffect(() => {
    loadHealth();
    (async () => {
      try {
        const [s, c, m] = await Promise.all([api('/api/settings'), api('/api/current'), api('/api/lm-models')]);
        setLmBase(s.lmBase || '');
        setHermesMac(s.hermesMac || '');
        setChat(c.chatModel || '');
        setEmb(c.embeddingModel || '');
        setModels(m.models || []);
      } catch {}
    })();
  }, [loadHealth]);
  const town = async (path: string, label: string, confirmMsg?: string) => {
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    setStatus(label + '…');
    const r = await api(path, {});
    setStatus(r.ok ? label + ' ✔' : label + ' failed: ' + (r.err || r.error || JSON.stringify(r).slice(0, 200)));
    loadHealth();
  };
  return (
    <div className="font-system text-sm text-brown-100">
      <h2 className="text-2xl font-display mb-3">Settings</h2>
      <h3 className="text-xs uppercase tracking-widest text-amber-200/80 mb-2">Connection health</h3>
      {!health && <p>Control service unreachable on :5180 — nothing else on this page can work until it is running.</p>}
      {health?.items?.map((it: any) => (
        <div key={it.id} className="flex gap-2 items-start mb-1 bg-brown-900/60 rounded px-2 py-1">
          <span>{it.ok ? '🟢' : '🔴'}</span>
          <span><b>{it.label}</b><br /><span className="text-brown-200">{it.detail}</span></span>
        </div>
      ))}
      <button className="bg-brown-700 text-white px-3 py-1 rounded mt-1 mb-5" onClick={loadHealth}>Re-check</button>

      <h3 className="text-xs uppercase tracking-widest text-amber-200/80 mb-2">LM Studio connection</h3>
      <label className="block mb-2">API base URL (no trailing /v1)
        <input className="w-full bg-brown-900 text-white p-2 rounded border border-amber-200/30 mt-1" value={lmBase} onChange={(e) => setLmBase(e.target.value)} placeholder="http://127.0.0.1:1234" />
      </label>
      <div className="flex gap-2 mb-4">
        <button className="bg-brown-700 text-white px-3 py-2 rounded" onClick={async () => {
          setStatus('Testing…');
          const r = await api('/api/test-connection', { lmBase });
          setStatus(r.ok ? 'Test ✔ ' + r.detail : 'Test failed: ' + (r.detail || r.error));
        }}>Test connection</button>
        <button className="bg-amber-500 text-black font-bold px-3 py-2 rounded" onClick={async () => {
          await api('/api/settings', { lmBase });
          const r = await api('/api/set-model', { lmBase, chatModel: chat, embeddingModel: emb });
          setStatus(r.ok ? 'Saved ✔' + (r.warnings?.length ? ' ⚠ ' + r.warnings.join(' ') : '') : 'Save failed: ' + (r.step || r.error));
          loadHealth();
        }}>Save connection + models</button>
      </div>
      <ModelSelect label="Chat model" value={chat} setValue={setChat} models={models.filter((m) => m.type !== 'embedding')} />
      <ModelSelect label="Embedding model" value={emb} setValue={setEmb} models={models.filter((m) => m.type === 'embedding')} />
      <p className="text-xs text-brown-300 -mt-2 mb-5">Changing the embedding model changes the memory vector size (nomic-embed-text-v1.5 = 768). Old memories will not match — wipe &amp; reseed after changing it.</p>

      <h3 className="text-xs uppercase tracking-widest text-amber-200/80 mb-2">AI / town controls</h3>
      <div className="flex flex-wrap gap-2 mb-5">
        <button className="bg-red-700 text-white px-3 py-2 rounded" onClick={() => town('/api/town/stop', 'Pause agents')}>⏸ Pause agents (AI off, town stays up)</button>
        <button className="bg-green-700 text-white px-3 py-2 rounded" onClick={() => town('/api/town/resume', 'Resume agents')}>▶ Resume agents</button>
        <button className="bg-brown-700 text-white px-3 py-2 rounded" onClick={() => town('/api/town/kick', 'Kick engine')}>Kick engine</button>
      </div>

      <h3 className="text-xs uppercase tracking-widest text-amber-200/80 mb-2">Hermes profiles source</h3>
      <label className="block mb-2">Hermes Mac host (IP or tailnet name — stored only on this box, never in git)
        <input className="w-full bg-brown-900 text-white p-2 rounded border border-amber-200/30 mt-1" value={hermesMac} onChange={(e) => setHermesMac(e.target.value)} placeholder="100.x.x.x" />
      </label>
      <div className="flex gap-2 mb-5">
        <button className="bg-brown-700 text-white px-3 py-2 rounded" onClick={async () => { await api('/api/settings', { hermesMac }); setStatus('Hermes host saved ✔'); }}>Save host</button>
        <button className="bg-brown-700 text-white px-3 py-2 rounded" onClick={async () => {
          setStatus('Refreshing profiles…');
          const r = await api('/api/profiles/refresh', {});
          setStatus(r.ok ? `Profiles refreshed ✔ ${r.count}` : 'Refresh failed: ' + (r.error || ''));
          loadHealth();
        }}>Refresh profiles</button>
      </div>

      <h3 className="text-xs uppercase tracking-widest text-amber-200/80 mb-2">Town / world (destructive — always asks first)</h3>
      <div className="flex flex-wrap gap-2 mb-4">
        <button className="bg-brown-700 text-white px-3 py-2 rounded" onClick={() => town('/api/town/archive-init', 'Archive + fresh init', 'Archive the current world and start a fresh one? The old world is kept in the database but will no longer be the default.')}>Archive + fresh Init</button>
        <button className="bg-red-900 text-white px-3 py-2 rounded" onClick={() => town('/api/town/wipe-reseed', 'Wipe & reseed', 'WIPE all town tables and reseed from scratch? All agent memories and conversations are lost.')}>Wipe &amp; reseed</button>
      </div>
      {status && <p className="whitespace-pre-wrap bg-brown-900/60 rounded p-2">{status}</p>}
    </div>
  );
}
