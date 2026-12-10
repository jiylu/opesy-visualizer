import { Moon, Sun } from 'lucide-react';
import { PRESETS } from '../engine/presets';

export type WorkspaceTab = 'scheduler' | 'replacement' | 'translation';

interface HeaderProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  activePresetId: string;
  onSelectPreset: (presetId: string) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const GROUPS: Array<
  'CPU Scheduling' | 'Memory Management' | 'Practice Problems' | 'Combined'
> = ['CPU Scheduling', 'Memory Management', 'Practice Problems', 'Combined'];

const TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'scheduler', label: 'CPU + Paging' },
  { id: 'replacement', label: 'Page Replacement' },
  { id: 'translation', label: 'Address Translation' },
];

export function Header({
  activeTab,
  onSelectTab,
  activePresetId,
  onSelectPreset,
  theme,
  onToggleTheme,
}: HeaderProps) {
  return (
    <header className="app-header">
      <div className="header-left-group">
        <div className="header-brand">
          <h1 className="header-title">OPESY Visualizer</h1>
        </div>

        <nav className="segmented" aria-label="Visualizer modules">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`seg-btn ${activeTab === tab.id ? 'is-active' : ''}`}
              onClick={() => onSelectTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      <div className="header-controls">
        {activeTab === 'scheduler' && (
          <div className="preset-picker-wrap">
            <label htmlFor="preset-select" className="preset-label">
              Lecture preset
            </label>
            <select
              id="preset-select"
              className="select"
              style={{ width: 'auto', minWidth: 220 }}
              value={activePresetId}
              onChange={(e) => {
                if (e.target.value) onSelectPreset(e.target.value);
              }}
            >
              <option value="custom" disabled>
                Custom configuration
              </option>
              {GROUPS.map((group) => (
                <optgroup key={group} label={group}>
                  {PRESETS.filter((p) => p.group === group).map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
        )}

        <button
          type="button"
          className="btn btn-icon"
          onClick={onToggleTheme}
          title={
            theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'
          }
          aria-label={
            theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'
          }
        >
          {theme === 'light' ? (
            <Moon size={15} strokeWidth={1.7} />
          ) : (
            <Sun size={15} strokeWidth={1.7} />
          )}
        </button>
      </div>
    </header>
  );
}
