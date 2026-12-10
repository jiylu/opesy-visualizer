import { useEffect, useMemo, useState } from 'react';
import { AddressTranslationView } from './components/AddressTranslationView';
import { ConfigSidebar } from './components/ConfigSidebar';
import { Header, type WorkspaceTab } from './components/Header';
import { LiveStatePanel } from './components/LiveStatePanel';
import { MemoryPanel } from './components/MemoryPanel';
import { MetricsTable } from './components/MetricsTable';
import { PageReplacementView } from './components/PageReplacementView';
import { PlaybackBar } from './components/PlaybackBar';
import { TimelineChart } from './components/TimelineChart';
import { PRESETS, cloneConfig } from './engine/presets';
import { simulate } from './engine/scheduler';
import type { SimulationConfig } from './engine/types';

const DEFAULT_PRESET_ID = 'combined-2core-demand-paging';

function getInitialTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  const saved = window.localStorage.getItem('opesy-theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return 'light';
}

export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('scheduler');
  const [activePresetId, setActivePresetId] = useState<string>(DEFAULT_PRESET_ID);
  const [config, setConfig] = useState<SimulationConfig>(() => {
    const preset =
      PRESETS.find((p) => p.id === DEFAULT_PRESET_ID) ?? PRESETS[0];
    return cloneConfig(preset.config);
  });

  const result = useMemo(() => simulate(config), [config]);
  const [currentTick, setCurrentTick] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(1);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    window.localStorage.setItem('opesy-theme', theme);
  }, [theme]);

  // Clamp tick whenever simulation length shrinks
  useEffect(() => {
    setCurrentTick((prev) => Math.min(prev, result.totalTicks));
  }, [result.totalTicks]);

  // Pause scheduler playback when switching tabs
  useEffect(() => {
    if (activeTab !== 'scheduler') {
      setIsPlaying(false);
    }
  }, [activeTab]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying || activeTab !== 'scheduler') return;
    if (currentTick >= result.totalTicks) {
      setIsPlaying(false);
      return;
    }
    const intervalMs = Math.max(140, Math.round(720 / speed));
    const id = window.setInterval(() => {
      setCurrentTick((prev) => {
        if (prev >= result.totalTicks) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isPlaying, activeTab, speed, result.totalTicks, currentTick]);

  // Keyboard shortcuts when focus is not inside an input (on scheduler tab)
  useEffect(() => {
    if (activeTab !== 'scheduler') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentTick((prev) => Math.min(result.totalTicks, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentTick((prev) => Math.max(0, prev - 1));
      } else if (e.key === ' ') {
        e.preventDefault();
        if (result.totalTicks === 0) return;
        setCurrentTick((prev) => (prev >= result.totalTicks ? 0 : prev));
        setIsPlaying((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, result.totalTicks]);

  const handleSelectPreset = (presetId: string) => {
    const found = PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePresetId(found.id);
    setConfig(cloneConfig(found.config));
    setCurrentTick(0);
    setIsPlaying(false);
  };

  const handleConfigChange = (next: SimulationConfig) => {
    setActivePresetId('custom');
    setConfig(next);
    setIsPlaying(false);
    setCurrentTick(0);
  };

  const safeTick = Math.min(currentTick, result.snapshots.length - 1);
  const currentSnapshot = result.snapshots[Math.max(0, safeTick)];

  return (
    <div className="app-shell">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        activePresetId={activePresetId}
        onSelectPreset={handleSelectPreset}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
      />

      {activeTab === 'scheduler' && (
        <div className="workspace">
          <ConfigSidebar config={config} onChange={handleConfigChange} />

          <main className="main-stage">
            <PlaybackBar
              currentTick={safeTick}
              totalTicks={result.totalTicks}
              isPlaying={isPlaying}
              speed={speed}
              snapshot={currentSnapshot}
              warning={result.warning}
              onReset={() => {
                setIsPlaying(false);
                setCurrentTick(0);
              }}
              onStepBack={() => {
                setIsPlaying(false);
                setCurrentTick((t) => Math.max(0, t - 1));
              }}
              onTogglePlay={() => {
                if (safeTick >= result.totalTicks) {
                  setCurrentTick(0);
                  setIsPlaying(true);
                } else {
                  setIsPlaying((p) => !p);
                }
              }}
              onStepForward={() => {
                setIsPlaying(false);
                setCurrentTick((t) => Math.min(result.totalTicks, t + 1));
              }}
              onJumpEnd={() => {
                setIsPlaying(false);
                setCurrentTick(result.totalTicks);
              }}
              onSeek={(tick) => {
                setIsPlaying(false);
                setCurrentTick(tick);
              }}
              onSpeedChange={setSpeed}
            />

            <div className="stage-content">
              <TimelineChart
                result={result}
                currentTick={safeTick}
                onSelectTick={(tick) => {
                  setIsPlaying(false);
                  setCurrentTick(tick);
                }}
              />

              <LiveStatePanel config={config} snapshot={currentSnapshot} />

              <MemoryPanel config={config} snapshot={currentSnapshot} />

              <MetricsTable result={result} />
            </div>
          </main>
        </div>
      )}

      {activeTab === 'replacement' && <PageReplacementView />}

      {activeTab === 'translation' && <AddressTranslationView />}
    </div>
  );
}

export default App;
