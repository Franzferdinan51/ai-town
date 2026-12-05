import Game from './components/Game.tsx';

import { ToastContainer } from 'react-toastify';
import { useState } from 'react';
import ReactModal from 'react-modal';
import MusicButton from './components/buttons/MusicButton.tsx';
import InteractButton from './components/buttons/InteractButton.tsx';
import FreezeButton from './components/FreezeButton.tsx';
import { MAX_HUMAN_PLAYERS } from '../convex/constants.ts';
import { ModelsPanel, ProfilesPanel, SettingsPanel } from './components/ControlPanels.tsx';

type Tab = 'town' | 'models' | 'profiles' | 'settings';

export default function Home() {
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('town');
  const [panelOpen, setPanelOpen] = useState(true);
  return (
    <main className="h-screen w-screen flex flex-col bg-neutral-900 text-white font-system overflow-hidden">
      <ReactModal
        isOpen={helpModalOpen}
        onRequestClose={() => setHelpModalOpen(false)}
        style={modalStyles}
        contentLabel="Help"
        ariaHideApp={false}
      >
        <div className="font-system text-sm leading-relaxed">
          <h1 className="text-xl font-semibold mb-2">How AI Town works</h1>
          <p>
            AI characters live in the town, walk around, and talk to each other using your LM
            Studio models. You mostly watch.
          </p>
          <h2 className="font-semibold mt-4 mb-1">Watching</h2>
          <p>
            Drag to pan the map, scroll to zoom. Click a character to see who they are and what
            they've been saying — their panel slides over the map.
          </p>
          <h2 className="font-semibold mt-4 mb-1">Joining in</h2>
          <p>
            Use the Interact button in the side panel and your character appears on the map. Click
            an agent, then "Start conversation" to talk to them. The town supports{' '}
            {MAX_HUMAN_PLAYERS} humans at a time; idle humans are removed after five minutes.
          </p>
          <button
            className="mt-4 px-3 py-1.5 rounded bg-white/10 hover:bg-white/20"
            onClick={() => setHelpModalOpen(false)}
          >
            Close
          </button>
        </div>
      </ReactModal>

      {/* Slim header */}
      <header className="h-12 shrink-0 flex items-center gap-3 px-4 bg-neutral-900 border-b border-white/10">
        <h1 className="text-lg font-semibold tracking-wide">AI Town</h1>
        <span className="text-sm text-white/50 hidden sm:inline">
          AI characters, powered by your LM Studio
        </span>
        <div className="ml-auto flex items-center gap-2">
          <button
            className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-sm"
            onClick={() => setHelpModalOpen(true)}
          >
            Help
          </button>
          <button
            className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-sm"
            onClick={() => setPanelOpen(!panelOpen)}
          >
            {panelOpen ? 'Hide panel' : 'Show panel'}
          </button>
        </div>
      </header>

      {/* Body: map fills everything the panel doesn't take */}
      <div className="flex flex-1 min-h-0">
        <section className="flex-1 relative min-w-0">
          <Game />
        </section>
        {panelOpen && (
          <aside className="w-[400px] max-w-[92vw] shrink-0 flex flex-col bg-neutral-900 border-l border-white/10 min-h-0">
            <div className="flex items-center gap-2 px-3 py-2 border-b border-white/10 flex-wrap">
              <FreezeButton />
              <MusicButton />
              <InteractButton />
            </div>
            <nav className="flex text-center text-sm border-b border-white/10">
              {(
                [
                  ['town', 'Town'],
                  ['models', 'Models'],
                  ['profiles', 'Profiles'],
                  ['settings', 'Settings'],
                ] as [Tab, string][]
              ).map(([t, label]) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`flex-1 py-2.5 px-2 ${
                    tab === t
                      ? 'bg-amber-500 text-black font-semibold'
                      : 'text-white/70 hover:bg-white/10'
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>
            <div className="overflow-y-auto p-4 flex-1 text-sm">
              {tab === 'town' && (
                <div className="space-y-3 text-white/85">
                  <h2 className="text-base font-semibold text-white">Town</h2>
                  <p>Click a character on the map to see who they are, their memories, and their conversations.</p>
                  <p>
                    <b className="text-white">Models</b> — pick which LM Studio models the town
                    thinks and remembers with.
                  </p>
                  <p>
                    <b className="text-white">Profiles</b> — turn your Hermes profiles into town
                    residents, each with its own persona and model.
                  </p>
                  <p>
                    <b className="text-white">Settings</b> — check connections, pause the agents,
                    or reseed the world.
                  </p>
                </div>
              )}
              {tab === 'models' && <ModelsPanel />}
              {tab === 'profiles' && <ProfilesPanel />}
              {tab === 'settings' && <SettingsPanel />}
            </div>
          </aside>
        )}
      </div>
      <ToastContainer position="bottom-right" autoClose={2000} closeOnClick theme="dark" />
    </main>
  );
}

const modalStyles = {
  overlay: {
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    zIndex: 30,
  },
  content: {
    top: '50%',
    left: '50%',
    right: 'auto',
    bottom: 'auto',
    marginRight: '-50%',
    transform: 'translate(-50%, -50%)',
    width: 'min(560px, 92vw)',
    border: '1px solid rgba(255,255,255,0.15)',
    borderRadius: '8px',
    background: '#1c1c1e',
    color: 'white',
  },
};
