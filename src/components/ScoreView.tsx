import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Renderer } from 'vexflow';
import { DARK_THEME, LIGHT_THEME, Mark, RenderInfo, drawScore, pitchFromY, planScore } from '../render/score';
import { Score } from '../theory/pitch';
import { cn } from '../utils/cn';

const MIN_W = 256; // 240 (min staff width) + 2 × margin; narrower containers scroll inside this block only

interface Props {
  score: Score;
  dark: boolean;
  marks?: Mark[];
  focusCol?: number | null;
  playingCol?: number | null;
  showLabels?: boolean;
  onStaffClick?: (clef: 'treble' | 'bass', d: number) => void;
  onColClick?: (col: number) => void;
}

export default function ScoreView({ score, dark, marks, focusCol, playingCol, showLabels = true, onStaffClick, onColClick }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [renderW, setRenderW] = useState(0);
  const [info, setInfo] = useState<RenderInfo | null>(null);
  const [tick, setTick] = useState(0);
  const [err, setErr] = useState('');

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.floor(el.clientWidth)));
    ro.observe(el);
    setWidth(Math.floor(el.clientWidth));
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    // музыкальные шрифты VexFlow подгружаются асинхронно — перерисовываем после загрузки
    void document.fonts?.ready.then(() => setTick((t) => t + 1));
    const a = window.setTimeout(() => setTick((t) => t + 1), 350);
    const b = window.setTimeout(() => setTick((t) => t + 1), 1500);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, []);

  useEffect(() => {
    const el = host.current;
    if (!el || width < 120) return;
    el.innerHTML = '';
    if (score.columns.length === 0) {
      setInfo(null);
      return;
    }
    try {
      // Рендерим по ширине контейнера; для очень узких экранов — минимум MIN_W (остаток прокручивается внутри блока)
      const rw = Math.max(width, MIN_W);
      setRenderW(rw);
      const plan = planScore(score, rw);
      const r = new Renderer(el as HTMLDivElement, Renderer.Backends.SVG);
      r.resize(rw, plan.height);
      const ctx = r.getContext();
      const inf = drawScore(ctx, { score, width: rw, theme: dark ? DARK_THEME : LIGHT_THEME, marks, showLabels });
      setInfo(inf);
      setErr('');
    } catch (e) {
      console.error(e);
      setErr('Не удалось отрисовать нотный текст: ' + (e instanceof Error ? e.message : String(e)));
    }
  }, [score, width, dark, marks, showLabels, tick]);

  const handleClick = (e: React.MouseEvent) => {
    if (!info || !host.current) return;
    const rect = host.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (onStaffClick) {
      for (const s of info.staves) {
        if (x >= s.x0 - 4 && x <= s.x1 && y >= s.topLineY - 30 && y <= s.topLineY + 40 + 30) {
          onStaffClick(s.clef, pitchFromY(s.clef, s.topLineY, y));
          return;
        }
      }
    } else if (onColClick) {
      let best = -1;
      let bd = 1e9;
      info.cols.forEach((c, i) => {
        if (!c) return;
        const sys = info.systems[c.sys];
        if (y < sys.y0 || y > sys.y1) return;
        const d = Math.abs(c.x - x);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      if (best >= 0 && bd < 40) onColClick(best);
    }
  };

  const band = (col: number | null | undefined, color: string, key: string) => {
    if (col === null || col === undefined || !info || !info.cols[col]) return null;
    const c = info.cols[col];
    const sys = info.systems[c.sys];
    return (
      <div
        key={key}
        className="pointer-events-none absolute rounded-md transition-all duration-150"
        style={{ left: c.x - 17, width: 34, top: sys.y0, height: sys.y1 - sys.y0 - 14, background: color }}
      />
    );
  };

  return (
    <div ref={wrap} className="relative w-full min-w-0 max-w-full overflow-x-auto overflow-y-hidden">
      <div className="relative" style={{ width: renderW || '100%' }}>
        {band(focusCol, 'color-mix(in srgb, var(--danger) 16%, transparent)', 'f')}
        {band(playingCol, 'color-mix(in srgb, var(--accent) 22%, transparent)', 'p')}
        <div
          ref={host}
          onClick={handleClick}
          className={cn('[&_svg]:block', onStaffClick ? 'cursor-crosshair' : onColClick ? 'cursor-pointer' : '')}
          style={{ minHeight: 120 }}
        />
      </div>
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
    </div>
  );
}
