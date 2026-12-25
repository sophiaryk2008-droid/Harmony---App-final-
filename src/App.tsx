import { useEffect, useState } from 'react';
import HistoryView from './components/HistoryView';
import SolverView, { SolverInit } from './components/SolverView';
import TeacherView, { TeacherInit } from './components/TeacherView';
import { Icon } from './components/ui';
import { HistoryItem, clearHistory, loadHistory, removeHistory } from './lib/history';
import { Config, DEFAULT_CONFIG } from './state';
import { cn } from './utils/cn';

type Tab = 'solve' | 'teach' | 'history';

const CFG_KEY = 'harmony.config.v1';

function loadConfig(): Config {
  try {
    const raw = localStorage.getItem(CFG_KEY);
    if (raw) return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return DEFAULT_CONFIG;
}

function initialDark(): boolean {
  try {
    const t = localStorage.getItem('harmony.theme');
    if (t) return t === 'dark';
  } catch {
    /* ignore */
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

const TABS: { id: Tab; label: string; icon: 'music' | 'book' | 'clock' }[] = [
  { id: 'solve', label: 'Решатель', icon: 'music' },
  { id: 'teach', label: 'Педагог', icon: 'book' },
  { id: 'history', label: 'История', icon: 'clock' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('solve');
  const [dark, setDark] = useState(initialDark);
  const [config, setConfigState] = useState<Config>(loadConfig);
  const [history, setHistory] = useState<HistoryItem[]>(loadHistory);
  const [solveInit, setSolveInit] = useState<{ n: number; init?: SolverInit }>({ n: 0 });
  const [teachInit, setTeachInit] = useState<{ n: number; init?: TeacherInit }>({ n: 0 });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('harmony.theme', dark ? 'dark' : 'light');
    } catch {
      /* ignore */
    }
  }, [dark]);

  const setConfig = (c: Config) => {
    setConfigState(c);
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify(c));
    } catch {
      /* ignore */
    }
  };

  const open = (h: HistoryItem) => {
    setConfig(h.config);
    if (h.mode === 'solve') {
      setSolveInit((s) => ({ n: s.n + 1, init: { config: h.config, rows: h.rows } }));
      setTab('solve');
    } else {
      setTeachInit((s) => ({ n: s.n + 1, init: { config: h.config, rows: h.rows } }));
      setTab('teach');
    }
  };

  return (
    <div className="box-border flex min-h-[100dvh] w-full max-w-full flex-col overflow-x-hidden split:h-full split:min-h-0 split:overflow-hidden">
      <header
        className="sticky top-0 z-30 w-full shrink-0 border-b border-line bg-bg/90 backdrop-blur split:static"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="mx-auto flex min-h-[52px] w-full min-w-0 max-w-screen-2xl items-center gap-2 px-3 sm:gap-4 sm:px-5 split:min-h-[44px]">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-fg">
              <Icon name="music" className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[15px] font-semibold tracking-tight">Гармония</div>
              <div className="hidden truncate text-[11px] text-muted sm:block split:hidden xl:block">офлайн-решебник · российская школа</div>
            </div>
          </div>
          <nav className="ml-2 hidden min-w-0 gap-1 split:flex">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                aria-label={t.label}
                className={cn(
                  'flex min-h-[40px] items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                  tab === t.id ? 'bg-subtle text-fg' : 'text-muted hover:text-fg',
                )}
              >
                <Icon name={t.icon} className="h-4 w-4 shrink-0" /> <span className="hidden min-[640px]:inline">{t.label}</span>
              </button>
            ))}
          </nav>
          <button
            onClick={() => setDark(!dark)}
            aria-label="Переключить тему"
            className="ml-auto flex min-h-[40px] min-w-10 shrink-0 items-center justify-center rounded-lg border border-line text-muted hover:text-fg"
          >
            <Icon name={dark ? 'sun' : 'moon'} />
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full min-w-0 max-w-screen-2xl flex-1 flex-col px-3 pb-28 pt-4 sm:px-5 split:min-h-0 split:overflow-hidden split:pb-3 split:pt-3">
        <div className="mb-4 min-w-0 split:hidden">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            {tab === 'solve' ? 'Решатель задач по гармонии' : tab === 'teach' ? 'Проверка четырёхголосия' : 'История задач'}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted">
            {tab === 'solve'
              ? 'Гармонизация мелодии и баса, реализация цифрованного баса — три варианта с функциональными обозначениями.'
              : tab === 'teach'
                ? 'Введите своё решение — приложение найдёт нарушения правил и объяснит каждое по-русски.'
                : 'Всё хранится локально на устройстве. Регистрация и ключи не нужны.'}
          </p>
        </div>
        <div className={cn('min-w-0', tab === 'solve' ? 'split:min-h-0 split:flex-1' : 'hidden')}>
          <SolverView
            key={'s' + solveInit.n}
            dark={dark}
            config={config}
            setConfig={setConfig}
            init={solveInit.init}
            onSaved={() => setHistory(loadHistory())}
            onToTeacher={(c, rows) => {
              setConfig(c);
              setTeachInit((s) => ({ n: s.n + 1, init: { config: c, rows } }));
              setTab('teach');
            }}
          />
        </div>
        <div className={cn('min-w-0', tab === 'teach' ? 'split:min-h-0 split:flex-1' : 'hidden')}>
          <TeacherView key={'t' + teachInit.n} dark={dark} config={config} setConfig={setConfig} init={teachInit.init} onSaved={() => setHistory(loadHistory())} />
        </div>
        {tab === 'history' && (
          <div className="min-w-0 split:min-h-0 split:flex-1 split:overflow-y-auto split:pb-6">
            <HistoryView
              items={history}
              onOpen={open}
              onRemove={(id) => setHistory(removeHistory(id))}
              onClear={() => setHistory(clearHistory())}
            />
          </div>
        )}
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid w-full grid-cols-3 border-t border-line bg-bg/95 backdrop-blur split:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)', paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' }}
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn('flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium', tab === t.id ? 'text-accent' : 'text-muted')}
          >
            <Icon name={t.icon} /> {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
