import { useEffect, useRef, useState } from 'react';
import { PlayHandle, playScore } from '../audio/piano';
import { Score, VOICE_NAMES, VOICE_SHORT } from '../theory/pitch';
import { cn } from '../utils/cn';
import { Btn, Icon } from './ui';

export default function PlayerBar({ score, onColumn }: { score: Score; onColumn: (i: number | null) => void }) {
  const [mode, setMode] = useState<'all' | 0 | 1 | 2 | 3 | null>(null);
  const [bpm, setBpm] = useState(76);
  const handle = useRef<PlayHandle | null>(null);

  const stop = () => {
    handle.current?.stop();
    handle.current = null;
  };

  useEffect(() => stop, []);
  useEffect(() => {
    stop();
    setMode(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [score]);

  const play = (m: 'all' | 0 | 1 | 2 | 3) => {
    stop();
    setMode(m);
    const voices = [0, 1, 2, 3].map((v) => m === 'all' || m === v);
    handle.current = playScore(score, {
      bpm,
      voices,
      onColumn,
      onEnd: () => setMode(null),
    });
  };

  return (
    <div className="flex w-full min-w-0 flex-wrap items-center gap-2">
      {mode === null ? (
        <Btn variant="primary" size="sm" onClick={() => play('all')}>
          <Icon name="play" className="h-4 w-4" /> Слушать всё
        </Btn>
      ) : (
        <Btn variant="soft" size="sm" onClick={stop}>
          <Icon name="stop" className="h-4 w-4" /> Стоп
        </Btn>
      )}
      <div className="flex flex-wrap gap-1">
        {[0, 1, 2, 3].map((v) => (
          <button
            key={v}
            title={`Только голос: ${VOICE_NAMES[v]}`}
            onClick={() => play(v as 0 | 1 | 2 | 3)}
            className={cn(
              'min-h-[40px] min-w-10 rounded-md border px-2 text-[13px] font-semibold',
              mode === v ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:text-fg',
            )}
          >
            {VOICE_SHORT[v]}
          </button>
        ))}
      </div>
      <label className="flex w-full min-w-0 items-center gap-3 text-[12px] text-muted sm:ml-auto sm:w-auto">
        <span className="shrink-0">♩ = {bpm}</span>
        <input type="range" min={40} max={160} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} className="min-h-[40px] w-full min-w-0 flex-1 accent-[var(--accent)] sm:w-32 sm:flex-none" />
      </label>
    </div>
  );
}
