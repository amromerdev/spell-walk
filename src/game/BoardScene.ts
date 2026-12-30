import Phaser from 'phaser';
import {
  attackOf, CARDS, getCard, getCreature, healthOf, RULES,
  type Action, type Card, type GameEvent, type Terrain,
} from '../engine';
import { landscape, portrait, type Box, type Layout } from './layout';
import { Match } from './match';
import { laneKey, optionsFor, type Options, type Selection } from './options';

const FONT = 'Trebuchet MS, Verdana, sans-serif';
const C = {
  night: 0x10201f, panel: 0x1b3230, card: 0x24423f, line: 0x47706a,
  cream: '#f6eeda', dim: '#a9c2b8', glow: 0xffd45e, attack: 0xf2a65a, health: 0xee7785, frost: 0x9fc7ff,
};
const TERRAIN: Record<Terrain, { label: string; fill: number; accent: number }> = {
  compost: { label: 'Compost', fill: 0x4a3526, accent: 0xd39a66 },
  glasshouse: { label: 'Glasshouse', fill: 0x23505a, accent: 0x86dbe6 },
  bramble: { label: 'Bramble', fill: 0x4b2947, accent: 0xe093cf },
  pond: { label: 'Pond', fill: 0x233f70, accent: 0x86b0f5 },
};
const KIND = { building: 0xd8c48a, spell: 0xc9a6ff };

const HELP = [
  'Bring the rival gardener from 25 health to 0.',
  'Plant creatures on their own terrain. They arrive drowsy and wake next turn.',
  'Walk one creature a turn to the lane beside it, for free.',
  'A creature on its own terrain has +1 attack.',
  'Spark uses a creature\'s ability instead of its attack.',
  'End your turn and your creatures attack the lane opposite. An empty lane hurts the gardener.',
];

const accentOf = (card: Card) => (card.type === 'creature' ? TERRAIN[card.terrain].accent : KIND[card.type]);
const newSeed = () => Math.floor(Math.random() * 2 ** 31);

let match: Match | null = null;
let showHelp = true;

export class BoardScene extends Phaser.Scene {
  private view!: Layout;
  private ratio = 1;
  private root!: Phaser.GameObjects.Container;
  private creatures = new Map<string, Phaser.GameObjects.Container>();
  private healthText: Phaser.GameObjects.Text[] = [];
  private selected: Selection | null = null;
  private busy = false;
  /** Goes up on every restart so animations from the old scene stop. */
  private run = 0;

  constructor() {
    super('board');
  }

  preload(): void {
    for (const key of [...CARDS.map((c) => c.id), 'ui-attack', 'ui-health', 'ui-drowsy']) {
      const size = key.startsWith('ui-') ? 64 : 256;
      if (!this.textures.exists(key)) this.load.svg(key, `icons/${key}.svg`, { width: size, height: size });
    }
  }

  create(): void {
    this.run++;
    this.busy = false;
    this.selected = null;
    this.ratio = this.game.registry.get('ratio') as number;
    this.view = isPortrait() ? portrait() : landscape();
    this.scale.setGameSize(this.view.width * this.ratio, this.view.height * this.ratio);
    this.cameras.main.setZoom(this.ratio).centerOn(this.view.width / 2, this.view.height / 2);
    this.cameras.main.setBackgroundColor(C.night);

    const fromUrl = Number(new URLSearchParams(location.search).get('seed'));
    match ??= new Match(fromUrl || newSeed());
    this.root = this.add.container();
    this.render();

    const onResize = () => {
      if (isPortrait() !== this.view.portrait) this.scene.restart();
    };
    window.addEventListener('resize', onResize);
    this.events.once('shutdown', () => window.removeEventListener('resize', onResize));
    if (!showHelp) void this.botTurns();
  }

  // ------------------------------------------------------------ playing

  private async perform(action: Action): Promise<void> {
    if (this.busy || !match) return;
    this.busy = true;
    this.selected = null;
    const run = this.run;
    this.render();
    await this.animate(match.apply(action));
    if (run !== this.run) return;
    this.busy = false;
    this.render();
    await this.botTurns();
  }

  private async botTurns(): Promise<void> {
    const run = this.run;
    while (match && match.state.active === 1 && match.state.winner === null && !this.busy) {
      this.busy = true;
      this.render();
      await this.wait(650);
      if (run !== this.run) return;
      await this.animate(match.apply(match.botAction()));
      if (run !== this.run) return;
      this.busy = false;
      this.render();
    }
  }

  private select(next: Selection | null): void {
    if (this.busy) return;
    this.selected = next;
    this.render();
  }

  private tapLane(player: 0 | 1, lane: number, options: Options): void {
    const action = options.lanes.get(laneKey(player, lane));
    if (action) void this.perform(action);
    else {
      const l = match!.state.players[player].lanes[lane]!;
      this.select(l.creature || l.building ? { kind: 'lane', player, lane } : null);
    }
  }

  // ------------------------------------------------------------ drawing

  private render(): void {
    if (!match) return;
    this.root.removeAll(true);
    this.creatures.clear();
    const { state } = match;
    const options = this.busy ? { lanes: new Map() } as Options : optionsFor(state, this.selected);

    for (const player of [1, 0] as const) {
      this.drawBar(player);
      this.view.lanes[player].forEach((box, lane) => this.drawLane(player, lane, box, options));
    }
    state.players[0].hand.forEach((id, i) => this.drawHandCard(id, i, this.view.hand[i]!));
    this.drawDetail(options);
    this.drawLog();
    this.drawButtons();
    if (state.winner !== null && !this.busy) this.drawGameOver();
    else if (showHelp) this.drawHelp();
  }

  private drawBar(player: 0 | 1): void {
    const b = this.view.bars[player];
    const p = match!.state.players[player];
    const size = this.view.portrait ? 24 : 21;
    const mid = b.y + b.h / 2;
    this.text(b.x + 4, mid, player === 0 ? 'You' : 'Rival', size, C.cream, true).setOrigin(0, 0.5);
    this.icon('ui-health', b.x + 92, mid, 26, C.health);
    this.healthText[player] = this.text(b.x + 110, mid, String(Math.max(0, p.health)), size + 3, C.cream, true).setOrigin(0, 0.5);
    const facts = player === 0
      ? `Actions ${p.actions}   Walks ${p.walks}   Deck ${p.deck.length}`
      : `Hand ${p.hand.length}   Deck ${p.deck.length}`;
    this.text(b.x + b.w - 4, mid, facts, size, C.dim).setOrigin(1, 0.5);
  }

  private drawLane(player: 0 | 1, lane: number, box: Box, options: Options): void {
    const l = match!.state.players[player].lanes[lane]!;
    const look = TERRAIN[l.terrain];
    const action = options.lanes.get(laneKey(player, lane));
    const isSelected = this.selected?.kind === 'lane' && this.selected.player === player && this.selected.lane === lane;
    const cx = box.x + box.w / 2;
    this.panel(box, look.fill, action ? C.glow : isSelected ? 0xffffff : look.accent, action || isSelected ? 4 : 1.5,
      () => this.tapLane(player, lane, options));
    this.text(box.x + 10, box.y + 7, look.label, 18, hex(look.accent), true);

    if (l.building) {
      this.icon(l.building, box.x + 20, box.y + box.h - 19, 26, KIND.building);
      this.text(box.x + 38, box.y + box.h - 19, getCard(l.building).name, 18, hex(KIND.building)).setOrigin(0, 0.5);
    }
    if (!l.creature) return;

    const card = getCreature(l.creature.cardId);
    const resting = l.creature.drowsy || l.creature.sparked;
    const name = this.text(0, 31, card.name, 18, C.cream, true).setOrigin(0.5);
    name.setScale(Math.min(1, (box.w - 16) / name.width));
    const parts: Phaser.GameObjects.GameObject[] = [
      this.icon(card.id, 0, -30, 96, look.accent === accentOf(card) ? 0xffffff : 0xdfe8e2).setAlpha(resting ? 0.5 : 1),
      name,
      this.icon('ui-attack', -56, 62, 26, C.attack),
      this.text(-38, 62, String(attackOf(l)), 26, C.cream, true).setOrigin(0, 0.5),
      this.icon('ui-health', 20, 62, 26, C.health),
      this.text(38, 62, String(healthOf(l.creature)), 26, l.creature.damage ? '#ffb3ba' : C.cream, true).setOrigin(0, 0.5),
    ];
    if (l.creature.drowsy) parts.push(this.icon('ui-drowsy', box.w / 2 - 24, -86, 30, C.frost));
    if (l.creature.sparked) parts.push(this.text(box.w / 2 - 10, -86, 'Sparked', 16, '#ffd45e').setOrigin(1, 0.5));
    const c = this.add.container(cx, box.y + 116, parts);
    this.root.add(c);
    this.creatures.set(laneKey(player, lane), c);
  }

  private drawHandCard(id: string, index: number, box: Box): void {
    const card = getCard(id);
    const { state } = match!;
    const usable = state.active === 0 && !this.busy && card.cost <= state.players[0].actions;
    const isSelected = this.selected?.kind === 'hand' && this.selected.index === index;
    const alpha = usable ? 1 : 0.5;
    const cx = box.x + box.w / 2;
    this.panel(box, C.card, isSelected ? C.glow : accentOf(card), isSelected ? 4 : 2,
      () => this.select(isSelected ? null : { kind: 'hand', index }));
    const wide = this.view.portrait;
    this.icon(id, cx, box.y + (wide ? 44 : 60), wide ? 62 : 72, accentOf(card)).setAlpha(alpha);
    this.text(box.x + 10, box.y + 6, String(card.cost), 24, '#ffd45e', true);
    this.text(cx, box.y + (wide ? 98 : 122), card.name, wide ? 19 : 17, C.cream, true, box.w - 10).setOrigin(0.5).setAlpha(alpha);
    const foot = card.type === 'creature' ? `${card.attack} / ${card.health}` : card.type === 'building' ? 'Building' : 'Spell';
    this.text(cx, box.y + box.h - 16, foot, 18, C.dim).setOrigin(0.5).setAlpha(alpha);
  }

  private drawDetail(options: Options): void {
    const b = this.view.detail;
    this.panel(b, C.panel, C.line, 1.5);
    const size = this.view.portrait ? 22 : 19;
    const { state } = match!;
    const sel = this.selected;
    const x = b.x + 16;
    const w = b.w - 32;

    if (!sel) {
      const mine = state.active === 0;
      this.text(x, b.y + 14, mine ? 'Your turn' : 'Rival\'s turn', size + 6, C.cream, true);
      const last = match!.log.slice(-3).join('\n');
      const hint = mine ? 'Tap a card to play it, or a creature to walk or Spark.' : 'The rival is thinking...';
      this.text(x, b.y + 54, this.view.portrait ? `${hint}\n\n${last}` : hint, size, C.dim, false, w);
      return;
    }

    const lane = sel.kind === 'lane' ? state.players[sel.player].lanes[sel.lane]! : null;
    const id = sel.kind === 'hand' ? state.players[0].hand[sel.index]! : lane!.creature?.cardId ?? lane!.building!;
    const card = getCard(id);
    this.text(x, b.y + 14, card.name, size + 6, hex(accentOf(card)), true);
    const kind = card.type === 'creature' ? `${TERRAIN[card.terrain].label} creature` : card.type === 'building' ? 'Building, any lane' : 'Spell';
    this.text(x, b.y + 48, `${kind}   Cost ${card.cost}`, size - 1, C.dim);
    const body = [card.text];
    if (lane?.creature && lane.building) body.push(`${getCard(lane.building).name}: ${getCard(lane.building).text}`);
    this.text(x, b.y + 78, body.join('\n'), size, C.cream, false, w);

    const hint = this.hintFor(card, options);
    const row = { x, y: b.y + b.h - 60, w, h: 48 };
    const buttons: [string, Action][] = [];
    if (options.walkLeft) buttons.push(['Walk left', options.walkLeft]);
    if (options.spark) buttons.push(['Spark', options.spark]);
    if (options.cast) buttons.push(['Cast', options.cast]);
    if (options.walkRight) buttons.push(['Walk right', options.walkRight]);
    const bw = (w - 8 * (buttons.length - 1)) / Math.max(1, buttons.length);
    buttons.forEach(([label, action], i) =>
      this.button({ ...row, x: x + i * (bw + 8), w: bw }, label, true, () => void this.perform(action), label === 'Spark' || label === 'Cast'));
    if (hint) this.text(x, row.y - (buttons.length ? 8 : -48), hint, size - 2, '#ffd45e', false, w).setOrigin(0, 1);
  }

  private hintFor(card: Card, options: Options): string {
    const { state } = match!;
    if (state.active !== 0 || this.busy) return '';
    if (this.selected?.kind === 'hand') {
      if (card.cost > state.players[0].actions) return 'Not enough actions.';
      if (options.cast) return '';
      if (options.lanes.size === 0) return 'No creature to target.';
      if (card.type === 'spell') return 'Tap a glowing creature.';
      const lane = [...options.lanes.values()].some((a) => {
        const l = a.type === 'play' ? state.players[0].lanes[a.lane!]! : null;
        return card.type === 'creature' ? l?.creature : l?.building;
      });
      return lane ? 'Tap a glowing lane. It replaces what is there.' : 'Tap a glowing lane.';
    }
    if (this.selected?.kind === 'lane' && this.selected.player === 0) {
      const creature = state.players[0].lanes[this.selected.lane]!.creature;
      if (creature?.drowsy) return 'Drowsy: cannot attack or Spark this turn.';
      if ([...options.lanes.values()].some((a) => a.type === 'spark')) return 'Tap a glowing rival creature to Spark.';
    }
    return '';
  }

  private drawLog(): void {
    const b = this.view.log;
    if (!b) return;
    this.panel(b, C.panel, C.line, 1.5);
    this.text(b.x + 16, b.y + 12, match!.log.slice(-10).join('\n'), 18, C.dim);
  }

  private drawButtons(): void {
    const b = this.view.buttons;
    const { state } = match!;
    const mine = state.active === 0 && !this.busy && state.winner === null;
    const canRummage = mine && state.players[0].actions >= RULES.rummageCost && state.players[0].deck.length > 0;
    const h = (b.h - 10) / 2;
    const half = (b.w - 10) / 2;
    this.button({ x: b.x, y: b.y, w: b.w, h }, 'End turn and attack', mine, () => void this.perform({ type: 'endTurn' }), true);
    this.button({ x: b.x, y: b.y + h + 10, w: half, h }, 'Rummage (1)', canRummage, () => void this.perform({ type: 'rummage' }));
    this.button({ x: b.x + half + 10, y: b.y + h + 10, w: half, h }, 'How to play', !this.busy, () => {
      showHelp = true;
      this.render();
    });
  }

  private drawHelp(): void {
    const body = HELP.join('\n\n');
    const credit = 'Placeholder icons: Lorc, Delapouite, Skoll and Caro Asercion, game-icons.net, CC BY 3.0';
    this.overlay('Spell Walk', body, 'Play', () => {
      showHelp = false;
      this.render();
      void this.botTurns();
    }, credit);
  }

  private drawGameOver(): void {
    const { winner, turn } = match!.state;
    const title = winner === 0 ? 'You win!' : winner === 1 ? 'The rival wins' : 'A draw';
    this.overlay(title, `The match took ${turn} turns.`, 'Play again', () => {
      match = new Match(newSeed());
      this.scene.restart();
    });
  }

  private overlay(title: string, body: string, label: string, go: () => void, credit = ''): void {
    const { width: W, height: H } = this.view;
    const shade = this.add.rectangle(0, 0, W, H, 0x060d0d, 0.82).setOrigin(0).setInteractive();
    this.root.add(shade);
    const w = Math.min(W - 40, 660);
    const h = credit ? 640 : 260;
    const b = { x: (W - w) / 2, y: (H - h) / 2, w, h };
    this.panel(b, C.panel, C.glow, 2);
    this.text(W / 2, b.y + 48, title, 40, C.cream, true).setOrigin(0.5);
    this.text(b.x + 32, b.y + 92, body, 22, C.cream, false, w - 64).setLineSpacing(2);
    if (credit) this.text(W / 2, b.y + h - 98, credit, 15, C.dim, false, w - 64).setOrigin(0.5, 1).setAlign('center');
    this.button({ x: W / 2 - 120, y: b.y + h - 84, w: 240, h: 60 }, label, true, go, true);
  }

  // ------------------------------------------------------------ pieces

  private text(x: number, y: number, value: string, size: number, color: string, bold = false, wrap = 0): Phaser.GameObjects.Text {
    const t = this.add.text(x, y, value, {
      fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal', resolution: this.ratio,
      ...(wrap ? { wordWrap: { width: wrap }, align: 'left' } : {}),
    });
    this.root.add(t);
    return t;
  }

  private icon(key: string, x: number, y: number, size: number, tint: number): Phaser.GameObjects.Image {
    const i = this.add.image(x, y, key).setDisplaySize(size, size).setTint(tint);
    this.root.add(i);
    return i;
  }

  private panel(b: Box, fill: number, stroke: number, line: number, tap?: () => void): void {
    const g = this.add.graphics();
    g.fillStyle(fill, 1).fillRoundedRect(b.x, b.y, b.w, b.h, 12);
    g.lineStyle(line, stroke, 1).strokeRoundedRect(b.x, b.y, b.w, b.h, 12);
    this.root.add(g);
    if (tap) this.tapZone(b, tap);
  }

  private tapZone(b: Box, tap: () => void): void {
    const zone = this.add.zone(b.x, b.y, b.w, b.h).setOrigin(0).setInteractive({ useHandCursor: true });
    zone.on('pointerup', tap);
    this.root.add(zone);
  }

  private button(b: Box, label: string, enabled: boolean, go: () => void, primary = false): void {
    const fill = !enabled ? 0x1d2f2d : primary ? C.glow : 0x35605a;
    this.panel(b, fill, enabled ? 0xffffff : C.line, enabled ? 0 : 1, enabled ? go : undefined);
    const color = !enabled ? '#7f9a92' : primary ? '#1d1a10' : C.cream;
    this.text(b.x + b.w / 2, b.y + b.h / 2, label, this.view.portrait ? 24 : 21, color, true).setOrigin(0.5);
  }

  // ------------------------------------------------------------ animation

  /** Real time, not Phaser's clock, which slows right down when frames drop. */
  private wait(ms: number): Promise<void> {
    return new Promise((done) => setTimeout(done, ms));
  }

  private float(x: number, y: number, value: string, color: string): void {
    const t = this.text(x, y, value, 38, color, true).setOrigin(0.5).setStroke('#0b1413', 7);
    this.tweens.add({ targets: t, y: y - 46, alpha: 0, duration: 900, ease: 'Cubic.In' });
  }

  /** Plays events over the board as it looked before them. The caller redraws afterwards. */
  private async animate(events: GameEvent[]): Promise<void> {
    const run = this.run;
    for (const e of events) {
      if (run !== this.run) return;
      if (!('player' in e)) continue;
      const box = 'lane' in e && e.lane !== undefined ? this.view.lanes[e.player][e.lane] : undefined;
      const x = box ? box.x + box.w / 2 : 0;
      const y = box ? box.y + box.h / 2 - 20 : 0;
      const sprite = 'lane' in e && e.lane !== undefined ? this.creatures.get(laneKey(e.player, e.lane)) : undefined;
      switch (e.type) {
        case 'attacked':
          if (sprite) this.tweens.add({ targets: sprite, y: sprite.y + (e.player === 0 ? -34 : 34), duration: 120, yoyo: true });
          await this.wait(170);
          break;
        case 'sparked':
          if (sprite) this.tweens.add({ targets: sprite, scale: 1.15, duration: 140, yoyo: true });
          await this.wait(260);
          break;
        case 'creatureDamaged': this.float(x, y, `-${e.amount}`, '#ff8f9b'); await this.wait(120); break;
        case 'creatureHealed': this.float(x, y, `+${e.amount}`, '#9fe8a8'); await this.wait(120); break;
        case 'creatureBoosted': this.float(x, y, `+${e.amount} attack`, '#ffc27d'); await this.wait(120); break;
        case 'creatureDrowsy': this.float(x, y, 'Drowsy', '#9fc7ff'); await this.wait(120); break;
        case 'creatureDied':
          if (sprite) this.tweens.add({ targets: sprite, alpha: 0, scale: 0.6, duration: 260 });
          await this.wait(200);
          break;
        case 'playerDamaged':
        case 'playerHealed': {
          const bar = this.view.bars[e.player];
          const label = this.healthText[e.player]!;
          const change = e.type === 'playerDamaged' ? -e.amount : e.amount;
          label.setText(String(Math.max(0, Number(label.text) + change)));
          this.float(bar.x + 170, bar.y + bar.h / 2 + 20, change > 0 ? `+${change}` : String(change), change > 0 ? '#9fe8a8' : '#ff8f9b');
          await this.wait(220);
          break;
        }
        case 'turnStarted': await this.wait(300); break;
      }
    }
    await this.wait(200);
  }
}

export const isPortrait = () => window.innerHeight > window.innerWidth;
export const currentMatch = () => match;
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
