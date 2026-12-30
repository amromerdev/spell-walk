import react from '@vitejs/plugin-react';
import type { Server } from 'node:http';
import { defineConfig, type Plugin } from 'vite';

/** Party rooms while developing. `npm run party` uses server/index.ts instead. */
const party: Plugin = {
  name: 'spell-walk-party',
  async configureServer(vite) {
    if (process.env.VITEST) return;
    const { attachParty } = await vite.ssrLoadModule('/server/attach.ts') as typeof import('./server/attach');
    if (vite.httpServer) attachParty(vite.httpServer as Server);
  },
};

export default defineConfig({
  base: './',
  plugins: [react(), party],
});
