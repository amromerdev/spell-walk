import { MotionConfig } from 'motion/react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { audio } from '../audio/manager';
import { PartyClient, savedSeat } from '../party/client';
import { cleanCode, CODE_LENGTH } from '../party/lobby-code';
import type { ErrorReason } from '../party/protocol';
import { Field } from './components/Board';
import { Inspect } from './components/Inspect';
import { Hand } from './components/Hand';
import { Bar, Context, Controls, Log, Overlays, StageCardView } from './components/Panels';
import { JoinForm, Phone } from './components/Phone';
import { Tv } from './components/Tv';
import { PartyStage } from './partyStage';
import { SoloStage, type Stage } from './stage';

type Route = 'solo' | 'tv' | 'join';

function Solo({ stage, go }: { stage: SoloStage; go: (route: Route) => void }) {
  const snap = useSyncExternalStore(stage.subscribe, stage.getSnapshot);
  return (
    <>
      <main className="app">
        <div className="col-main">
          <Bar player={1} snap={snap} />
          <Field snap={snap} stage={stage}><StageCardView snap={snap} /></Field>
          <Bar player={0} snap={snap} />
          <Hand snap={snap} stage={stage} />
        </div>
        <div className="col-side">
          <Context snap={snap} stage={stage} />
          <Log snap={snap} />
          <Controls snap={snap} stage={stage} />
        </div>
      </main>
      <Overlays snap={snap} stage={stage} go={go} />
    </>
  );
}

interface Line { client: PartyClient; stage: PartyStage }
const dial = (hello: ConstructorParameters<typeof PartyClient>[0]): Line => {
  const client = new PartyClient(hello);
  return { client, stage: new PartyStage(client, hello.as === 'host' ? 'tv' : 'player') };
};

const query = () => new URLSearchParams(location.search);
const routeNow = (): Route => (query().has('tv') ? 'tv' : query().has('join') ? 'join' : 'solo');

function TvRoute({ go, expose }: RouteProps) {
  const [{ client, stage }] = useState(() => dial({ as: 'host' }));
  useEffect(() => { expose(stage); return () => client.stop(); }, [client, stage, expose]);
  return <Tv client={client} stage={stage} onExit={() => go('solo')} />;
}

function JoinRoute({ go, expose }: RouteProps) {
  const [code] = useState(() => cleanCode(query().get('join')));
  const [error] = useState<ErrorReason | null>(null);
  const [line, setLine] = useState<Line | null>(() => {
    // Refreshed mid-party: walk straight back in.
    const saved = savedSeat();
    return saved && saved.code.length === CODE_LENGTH && saved.code === code ? dial({ as: 'player', code, name: saved.name }) : null;
  });
  useEffect(() => {
    if (line) expose(line.stage);
    return () => line?.client.stop();
  }, [line, expose]);
  if (!line) {
    return <JoinForm code={code} error={error} onExit={() => go('solo')} onJoin={(to, name) => {
      history.replaceState(null, '', `?join=${to}`);
      setLine(dial({ as: 'player', code: to, name }));
    }} />;
  }
  return <Phone client={line.client} stage={line.stage} onLeave={() => setLine(null)} />;
}

interface RouteProps { go: (route: Route) => void; expose: (stage: Stage) => void }

export function App({ solo, expose }: { solo: SoloStage; expose: (stage: Stage) => void }) {
  const [route, setRoute] = useState(routeNow);
  // Changes page without reloading, so the sound that a tap unlocked stays unlocked.
  const go = (next: Route) => {
    if (next !== 'solo') solo.stop();
    history.pushState(null, '', next === 'solo' ? location.pathname : `?${next}`);
    setRoute(next);
  };
  useEffect(() => {
    const back = () => setRoute(routeNow());
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);
  useEffect(() => {
    audio.setRole(route === 'join' ? 'phone' : 'main');
    document.documentElement.dataset.screen = route;
    if (route === 'solo') expose(solo);
  }, [route, solo, expose]);
  return (
    <MotionConfig reducedMotion="user">
      {route === 'solo' && <Solo stage={solo} go={go} />}
      {route === 'tv' && <TvRoute go={go} expose={expose} />}
      {route === 'join' && <JoinRoute go={go} expose={expose} />}
      <Inspect />
      <div className="fx" data-fx />
    </MotionConfig>
  );
}
