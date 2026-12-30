import { MotionConfig } from 'motion/react';
import { useSyncExternalStore } from 'react';
import { Field } from './components/Board';
import { Hand } from './components/Hand';
import { Bar, Context, Controls, Log, Overlays, StageCardView } from './components/Panels';
import type { Stage } from './stage';

export function App({ stage }: { stage: Stage }) {
  const snap = useSyncExternalStore(stage.subscribe, stage.getSnapshot);
  return (
    <MotionConfig reducedMotion="user">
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
      <div className="fx" data-fx />
      <Overlays snap={snap} stage={stage} />
    </MotionConfig>
  );
}
