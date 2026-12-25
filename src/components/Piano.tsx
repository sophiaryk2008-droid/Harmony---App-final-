import { useEffect, useRef } from 'react';
import { cn } from '../utils/cn';

const LOW = 36; // C2
const HIGH = 96; // C7
const WHITE = [0, 2, 4, 5, 7, 9, 11];
const isWhite = (m: number) => WHITE.includes(((m % 12) + 12) % 12);
const KW = 38;

interface Props {
  onKey: (midi: number) => void;
  focusMidi?: number;
  marked?: number[];
}

export default function Piano({ onKey, focusMidi = 60, marked = [] }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const whites: number[] = [];
  for (let m = LOW; m <= HIGH; m++) if (isWhite(m)) whites.push(m);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const idx = whites.findIndex((m) => m >= focusMidi);
    el.scrollLeft = Math.max(0, idx * KW - el.clientWidth / 2 + KW * 3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusMidi]);

  const down = (m: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    onKey(m);
  };

  return (
    <div ref={scroller} className="w-full min-w-0 max-w-full overflow-x-auto overflow-y-hidden rounded-lg border border-line bg-subtle p-2 pb-3" style={{ touchAction: 'pan-x' }}>
      <div className="relative" style={{ width: whites.length * KW, height: 128 }}>
        {whites.map((m, i) => (
          <button
            key={m}
            onPointerDown={down(m)}
            className={cn(
              'absolute top-0 flex items-end justify-center rounded-b-md border border-line bg-white pb-1.5 text-[10px] text-neutral-400 hover:bg-neutral-100 active:bg-accent-soft',
              marked.includes(m) && 'ring-2 ring-accent',
            )}
            style={{ left: i * KW, width: KW - 2, height: 128 }}
            aria-label={`Нота ${m}`}
          >
            {m % 12 === 0 ? `C${Math.floor(m / 12) - 1}` : ''}
          </button>
        ))}
        {whites.map((m, i) => {
          const next = m + 1;
          if (next > HIGH || isWhite(next)) return null;
          return (
            <button
              key={next}
              onPointerDown={down(next)}
              className={cn('absolute top-0 z-10 rounded-b-md bg-neutral-800 hover:bg-neutral-600 active:bg-accent', marked.includes(next) && 'ring-2 ring-accent')}
              style={{ left: i * KW + KW * 0.66, width: KW * 0.62, height: 78 }}
              aria-label={`Нота ${next}`}
            />
          );
        })}
      </div>
    </div>
  );
}
