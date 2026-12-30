import Phaser from 'phaser';
import { BoardScene, currentMatch, isPortrait } from './BoardScene';
import { landscape, portrait } from './layout';

const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
const start = isPortrait() ? portrait() : landscape();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: start.width * ratio,
  height: start.height * ratio,
  backgroundColor: '#10201f',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { mipmapFilter: 'LINEAR_MIPMAP_LINEAR' },
  callbacks: { preBoot: (g) => g.registry.set('ratio', ratio) },
  scene: [BoardScene],
});

// For poking at a match from the browser console while developing.
if (import.meta.env.DEV) Object.assign(window, { spellWalk: { game, match: currentMatch } });
