import { Moon, Sun } from 'lucide-react';
import { PRESETS } from '../engine/presets';

interface HeaderProps {
  activePresetId: string;
  onSelectPreset: (presetId: string) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const GROUPS: Array<'CPU Scheduling' | 'Memory Management' | 'Combined'> = [
  'CPU Scheduling',
  'Memory Management',
  'Combined',
];

export function Header({
  activePresetId,
  onSelectPreset,
  theme,
  onToggleTheme,
}: HeaderProps) {
  return (
    <header className="app-header">
      <div className="header-brand">
        <h1 className="header-title">OPESY Visualizer</h1>
        <span className="header-subtitle">
          CPU Scheduling &amp; Memory Management
        </span>
      </div>

      <div className="header-controls">
        <div className="preset-picker-wrap">
          <label htmlFor="preset-select" className="preset-label">
            Lecture preset
          </label>
          <select
            id="preset-select"
            className="select"
            style={{ width: 'auto', minWidth: 230 }}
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
