import '@fontsource/alfa-slab-one/latin-400.css';
import '@fontsource/zilla-slab/latin-500.css';
import '@fontsource/zilla-slab/latin-700.css';
import './styles/app.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Stage } from './stage';
import { installTextures } from './textures';

installTextures();
const stage = new Stage(Number(new URLSearchParams(location.search).get('seed')) || undefined);
createRoot(document.getElementById('root')!).render(<App stage={stage} />);

// For poking at a match from the browser console while developing.
if (import.meta.env.DEV) Object.assign(window, { spellWalk: { stage } });
