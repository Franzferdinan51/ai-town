import Game from './components/Game.tsx';

import { ToastContainer } from 'react-toastify';
import a16zImg from '../assets/a16z.png';
import convexImg from '../assets/convex.svg';
import starImg from '../assets/star.svg';
import helpImg from '../assets/help.svg';
import { useState } from 'react';
import ReactModal from 'react-modal';
import MusicButton from './components/buttons/MusicButton.tsx';
import Button from './components/buttons/Button.tsx';
import InteractButton from './components/buttons/InteractButton.tsx';
import FreezeButton from './components/FreezeButton.tsx';
import { MAX_HUMAN_PLAYERS } from '../convex/constants.ts';
import PoweredByConvex from './components/PoweredByConvex.tsx';
import { ModelsPanel, ProfilesPanel, SettingsPanel } from './components/ControlPanels.tsx';

type Tab = 'town' | 'models' | 'profiles' | 'settings';

export default function Home() {
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('town');
  return (
    <main className="relative flex min-h-screen flex-col font-body game-background">
      <PoweredByConvex />
      <ReactModal
        isOpen={helpModalOpen}
        onRequestClose={() => setHelpModalOpen(false)}
        style={modalStyles}
        contentLabel="Help modal"
        ariaHideApp={false}
      >
        <div className="font-body">
          <h1 className="text-center text-6xl font-bold font-display game-title">Help</h1>
          <p>
            Welcome to AI town. AI town supports both anonymous <i>spectators</i> and logged in{' '}
            <i>interactivity</i>.
          </p>
          <h2 className="text-4xl mt-4">Spectating</h2>
          <p>
            Click and drag to move around the town, and scroll in and out to zoom. You can click on
            an individual character to view its chat history.
          </p>
          <h2 className="text-4xl mt-4">Interactivity</h2>
          <p>
            Click the "Interact" button, and your character will appear somewhere on the map. To
            talk to an agent, click on them and then click "Start conversation."
          </p>
          <p className="mt-4">
            AI town only supports {MAX_HUMAN_PLAYERS} humans at a time. If you're idle for five
            minutes, you'll be automatically removed from the simulation.
          </p>
        </div>
      </ReactModal>

      <div className="w-full h-screen relative isolate overflow-hidden flex flex-col">
        {/* Header bar */}
        <header className="flex items-center gap-4 px-5 py-3 flex-wrap">
          <h1 className="text-4xl sm:text-5xl font-bold font-display leading-none tracking-wide game-title">
            AI Town
          </h1>
          <p className="text-white/90 text-base sm:text-lg shadow-solid px-2">
            A virtual town where AI characters live, chat and socialize — powered by your LM Studio.
          </p>
          <div className="flex gap-3 ml-auto items-center flex-wrap">
            <FreezeButton />
            <MusicButton />
            <InteractButton />
            <Button href="https://github.com/a16z-infra/ai-town" imgUrl={starImg}>Star</Button>
            <Button imgUrl={helpImg} onClick={() => setHelpModalOpen(true)}>Help</Button>
            <a href="https://a16z.com"><img className="w-7 h-7" src={a16zImg} alt="a16z" /></a>
            <a href="https://convex.dev/c/ai-town"><img className="w-16 h-7" src={convexImg} alt="Convex" /></a>
          </div>
        </header>

        {/* Main split: game gets the room, panels get a real sidebar */}
        <div className="flex flex-1 min-h-0 flex-col xl:flex-row gap-4 px-4 pb-4">
          <section className="flex-1 min-w-0 min-h-[55vh] xl:min-h-0 flex">
            <Game />
          </section>
          <aside className="xl:w-[430px] shrink-0 flex flex-col bg-brown-800/95 border-4 border-brown-900 shadow-2xl overflow-hidden">
            <nav className="flex text-center font-display text-lg">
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
                  className={`flex-1 py-3 px-2 ${tab === t ? 'bg-amber-500 text-black' : 'bg-brown-900 text-brown-100 hover:bg-brown-700'}`}
                >
                  {label}
                </button>
              ))}
            </nav>
            <div className="overflow-y-auto p-5 flex-1">
              {tab === 'town' && (
                <div className="font-system text-sm text-brown-100 space-y-3">
                  <h2 className="text-2xl font-display">Town</h2>
                  <p>Click a character in the town to see who they are, their memories and their conversations — that panel opens right inside the town view.</p>
                  <p>Use the <b>Models</b> tab to pick which LM Studio models the town thinks and remembers with.</p>
                  <p>Use the <b>Profiles</b> tab to turn your Hermes profiles into town residents, each with its own persona and model.</p>
                  <p>Use <b>Settings</b> to check every connection, pause the agents without closing the town, or reseed the world.</p>
                </div>
              )}
              {tab === 'models' && <ModelsPanel />}
              {tab === 'profiles' && <ProfilesPanel />}
              {tab === 'settings' && <SettingsPanel />}
            </div>
          </aside>
        </div>
        <ToastContainer position="bottom-right" autoClose={2000} closeOnClick theme="dark" />
      </div>
    </main>
  );
}

const modalStyles = {
  overlay: {
    backgroundColor: 'rgb(0, 0, 0, 75%)',
    zIndex: 12,
  },
  content: {
    top: '50%',
    left: '50%',
    right: 'auto',
    bottom: 'auto',
    marginRight: '-50%',
    transform: 'translate(-50%, -50%)',
    maxWidth: '50%',

    border: '10px solid rgb(23, 20, 33)',
    borderRadius: '0',
    background: 'rgb(35, 38, 58)',
    color: 'white',
    fontFamily: '"Upheaval Pro", "sans-serif"',
  },
};
