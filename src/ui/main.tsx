import '@fontsource/alfa-slab-one/latin-400.css';
import '@fontsource/zilla-slab/latin-500.css';
import '@fontsource/zilla-slab/latin-700.css';
import './styles/app.css';
import './styles/diorama.css';
import './styles/party.css';
import './styles/hud.css';
import './styles/lobby.css';
import './styles/tutorial.css';
import { createRoot } from 'react-dom/client';
import { audio } from '../audio/manager';
import { App } from './App';
import { SoloStage, type Stage } from './stage';
import { installTextures } from './textures';

installTextures();
audio.listenForGesture();
const solo = new SoloStage(Number(new URLSearchParams(location.search).get('seed')) || undefined);
// For poking at a match from the browser console while developing.
const expose = (stage: Stage) => { if (import.meta.env.DEV) Object.assign(window, { spellWalk: { stage, audio } }); };
createRoot(document.getElementById('root')!).render(<App solo={solo} expose={expose} />);
