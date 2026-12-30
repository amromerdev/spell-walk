import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { audio } from '../../audio/manager';
import { RULES } from '../../engine';
import { Field } from '../components/Board';
import { CardBack, CardFace } from '../components/CardFace';
import { Hand } from '../components/Hand';
import { cx, Glyph, Lino } from '../components/Lino';
import { Bar, StageCardView } from '../components/Panels';
import { clock } from '../fx/clock';
import { DemoStage } from './DemoStage';
import { PAGES, type Page, type Scene } from './pages';

const SEEN = 'spell-walk:tutorial-seen';
export function tutorialSeen(): boolean {
  try { return localStorage.getItem(SEEN) === '1'; } catch { return false; }
}
function markSeen(): void {
  try { localStorage.setItem(SEEN, '1'); } catch { /* private mode: offer it again next time */ }
}

const slide = {
  enter: (dir: number) => ({ x: `${dir * 14}%`, opacity: 0 }),
  here: { x: 0, opacity: 1 },
  leave: (dir: number) => ({ x: `${dir * -14}%`, opacity: 0 }),
};
/** Demos wait for the slide to stop moving, because animations measure where things are. */
const SETTLE_MS = 420;

/**
 * The walkthrough. Opens over whatever is on screen and changes none of it.
 * `alert` is for a party phone: something happening behind it that cannot wait.
 */
export function Tutorial({ onClose, alert }: { onClose: (finished: boolean) => void; alert?: string | null }) {
  const [[index, dir], setPage] = useState<[number, number]>([0, 1]);
  const dialog = useRef<HTMLDialogElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const page = PAGES[index]!;
  const last = index === PAGES.length - 1;

  const close = (finished: boolean) => {
    markSeen();
    onClose(finished);
  };
  const go = (step: 1 | -1) => setPage(([at]) => {
    const to = at + step;
    return to < 0 || to >= PAGES.length ? [at, step] : [to, step];
  });

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    next.current?.focus();
    const keys = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', keys);
    return () => {
      window.removeEventListener('keydown', keys);
      el.close();
    };
  }, []);

  return (
    <dialog className="tutorial" ref={dialog} data-tutorial aria-label="How to play" onCancel={(e) => { e.preventDefault(); close(false); }}>
      <header>
        <ol className="dots" aria-hidden="true">{PAGES.map((p, i) => <li key={p.id} className={cx(i === index && 'is-here', i < index && 'is-past')} />)}</ol>
        <span className="page-count" aria-live="polite">{index + 1} of {PAGES.length}</span>
        <button className="btn small" onClick={() => close(false)}>Skip tutorial</button>
      </header>
      {alert && <p className="tutorial-alert" role="status">{alert}</p>}
      <div className="slides">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.section key={page.id} className="slide" custom={dir} variants={slide} initial="enter" animate="here" exit="leave" transition={{ duration: 0.18, ease: 'easeOut' }}>
            <div className="lesson">
              <h2>{page.title}</h2>
              <p>{page.text}</p>
              {page.id === 'actions' && <TurnLegend />}
            </div>
            {page.scene ? <Demo scene={page.scene} /> : <PartyDemo />}
          </motion.section>
        </AnimatePresence>
      </div>
      <nav>
        <button className="btn" disabled={index === 0} onClick={() => go(-1)}>Back</button>
        <button className="btn primary" ref={next} onClick={() => (last ? close(true) : go(1))}>{last ? 'Got it — Play' : 'Next'}</button>
      </nav>
      <div className="fx" data-fx />
    </dialog>
  );
}

function Pips({ n }: { n: number }) {
  return <span className="pips">{Array.from({ length: n }, (_, i) => <i className="pip" key={i}><Glyph id="ui-flame" /></i>)}</span>;
}

function TurnLegend() {
  return (
    <ul className="legend">
      <li><Pips n={RULES.firstTurnActions} />First turn</li>
      <li><Pips n={RULES.actionsPerTurn} />Every other turn</li>
      <li><span className="mini-card"><CardBack seed={5} /></span>+{RULES.secondPlayerBonus} going second</li>
    </ul>
  );
}

function Caption({ text, success = false, again }: { text: string; success?: boolean; again: (() => void) | null }) {
  return (
    <div className={cx('caption', success && 'is-success')}>
      <p role="status">{text}</p>
      {again && <button className="btn small" onClick={again}>Watch again</button>}
    </div>
  );
}

/** A board made of the game's own parts, showing only what the lesson is about. */
function Demo({ scene }: { scene: Scene }) {
  const [stage] = useState(() => new DemoStage(scene));
  const box = useRef<HTMLDivElement>(null);
  const snap = useSyncExternalStore(stage.subscribe, stage.getSnapshot);
  const { phase, caption, success } = stage.lesson;
  const { show, turn } = scene;

  useEffect(() => {
    stage.root = box.current!.closest('dialog');
    const timer = setTimeout(() => void stage.watch(), SETTLE_MS);
    return () => {
      clearTimeout(timer);
      stage.stop();
    };
  }, [stage]);

  const watching = phase === 'watch';
  return (
    <div className="demo-box" ref={box}>
      {/* Touching the board during the demo means "let me try". */}
      <div className={cx('demo', !show.rivalRow && 'is-mine-only', show.rivalRow && 'is-full', snap.view.sides[0].hand.length === 0 && 'is-empty-handed')} data-phase={phase} onPointerDown={watching && turn ? () => stage.offer() : undefined}>
        <div className="demo-board" inert={phase !== 'try'}>
          {show.rivalBar && <Bar player={1} snap={snap} />}
          <Field snap={snap} stage={stage} tilt={show.rivalRow ? 'hand' : 'half'}><StageCardView snap={snap} /></Field>
          {show.myBar && <Bar player={0} snap={snap} />}
          {show.hand && <Hand snap={snap} stage={stage} />}
          {show.rummage && (
            <button className="btn demo-rummage" data-rummage disabled={snap.busy || snap.view.sides[0].actions < RULES.rummageCost} onClick={() => stage.perform({ type: 'rummage' })}>
              Rummage <i className="pip"><Glyph id="ui-flame" /></i>
            </button>
          )}
        </div>
      </div>
      <Caption text={caption} success={success} again={watching ? null : () => void stage.watch()} />
    </div>
  );
}

const CODE = 'K4M9';
const HAND = ['bog-choir', 'moth-witch', 'potting-shed'];
const PARTY_STEPS = [
  { ms: 900, say: 'The big screen shows a room code.' },
  { ms: 1500, say: 'Type it on your phone.' },
  { ms: 1500, say: 'You are in.' },
  { ms: 0, say: 'Your cards on your phone. Only their backs on the big screen.' },
];

/** A big screen and a phone, side by side, with one hand of cards seen from each. */
function PartyDemo() {
  const [step, setStep] = useState(0);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let at = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setStep(at);
      if (at === 2) audio.play('join');
      if (at === 3) audio.play('draw');
      if (at < PARTY_STEPS.length - 1) timer = setTimeout(() => { at++; tick(); }, PARTY_STEPS[at]!.ms / clock.speed + (at === 0 ? SETTLE_MS : 0));
    };
    tick();
    return () => clearTimeout(timer);
  }, [round]);
  const dealt = step >= 3;
  const cards = (render: (id: string, i: number) => ReactNode) => HAND.map((id, i) => (
    <motion.span key={id} initial={{ y: 26, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.12, duration: 0.25 }}>{render(id, i)}</motion.span>
  ));
  return (
    <div className="demo-box">
      <div className="demo party-demo" role="img" aria-label="A big screen showing a room code and card backs, beside a phone showing the same cards face up">
        <Lino seed={801} radius={12} cuts={6} className="mock-tv" ink="mock-ink">
          <span className="mock-label">Big screen</span>
          <b className="mock-code">{CODE}</b>
          <span className={cx('mock-seat', step >= 2 && 'is-in')}>{step >= 2 ? 'Sam' : 'Empty seat'}</span>
          <span className="mock-cards backs">{dealt && cards((_, i) => <CardBack seed={i + 40} />)}</span>
        </Lino>
        <Lino seed={802} radius={14} cuts={5} className="mock-phone" ink="mock-ink">
          <span className="mock-label">Your phone</span>
          {dealt ? <span className="mock-cards faces">{cards((id) => <CardFace id={id} />)}</span>
            : <span className="mock-entry">{step === 0 ? <i>Room code</i> : [...CODE].map((c, i) => <motion.b key={c} initial={step === 1 ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ delay: 0.2 + i * 0.22, duration: 0.05 }}>{c}</motion.b>)}</span>}
        </Lino>
      </div>
      <Caption text={PARTY_STEPS[step]!.say} again={dealt ? () => setRound(round + 1) : null} />
    </div>
  );
}

export type { Page };
