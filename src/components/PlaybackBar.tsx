import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
} from 'lucide-react';
import type { TickSnapshot } from '../engine/types';

interface PlaybackBarProps {
  currentTick: number;
  totalTicks: number;
  isPlaying: boolean;
  speed: number;
  snapshot: TickSnapshot;
  warning: string | null;
  onReset: () => void;
  onStepBack: () => void;
  onTogglePlay: () => void;
  onStepForward: () => void;
  onJumpEnd: () => void;
  onSeek: (tick: number) => void;
  onSpeedChange: (speed: number) => void;
}

const SPEEDS = [0.5, 1, 2, 4];

export function PlaybackBar({
  currentTick,
  totalTicks,
  isPlaying,
  speed,
  snapshot,
  warning,
  onReset,
  onStepBack,
  onTogglePlay,
  onStepForward,
  onJumpEnd,
  onSeek,
  onSpeedChange,
}: PlaybackBarProps) {
  const narration = warning ?? snapshot.events.join(' · ');

  return (
    <div className="playback-bar" role="region" aria-label="Playback controls">
      <div className="playback-row">
        <div className="playback-left">
          <button
            type="button"
            className="btn btn-icon"
            onClick={onReset}
            disabled={currentTick === 0 && !isPlaying}
            title="Reset to T = 0"
            aria-label="Reset to T = 0"
          >
            <RotateCcw size={14} strokeWidth={1.7} />
          </button>

          <button
            type="button"
            className="btn btn-icon"
            onClick={onStepBack}
            disabled={currentTick <= 0}
            title="Step back (Left Arrow)"
            aria-label="Step back one tick"
          >
            <ChevronLeft size={16} strokeWidth={1.8} />
          </button>

          <button
            type="button"
            className="btn btn-primary"
            style={{ minWidth: 92 }}
            onClick={onTogglePlay}
            disabled={totalTicks === 0}
          >
            {isPlaying ? (
              <>
                <Pause size={14} strokeWidth={1.9} />
                Pause
              </>
            ) : (
              <>
                <Play size={14} strokeWidth={1.9} />
                {currentTick >= totalTicks && totalTicks > 0 ? 'Replay' : 'Play'}
              </>
            )}
          </button>

          <button
            type="button"
            className="btn btn-icon"
            onClick={onStepForward}
            disabled={currentTick >= totalTicks}
            title="Step forward (Right Arrow)"
            aria-label="Step forward one tick"
          >
            <ChevronRight size={16} strokeWidth={1.8} />
          </button>

          <button
            type="button"
            className="btn btn-icon"
            onClick={onJumpEnd}
            disabled={currentTick >= totalTicks}
            title="Jump to finish"
            aria-label="Jump to final tick"
          >
            <SkipForward size={14} strokeWidth={1.7} />
          </button>
        </div>

        <div className="playback-center">
          <span className="tick-badge mono" aria-live="polite">
            T = {currentTick}
          </span>

          <input
            type="range"
            className="scrubber"
            min={0}
            max={Math.max(0, totalTicks)}
            step={1}
            value={currentTick}
            disabled={totalTicks === 0}
            onChange={(e) => onSeek(Number.parseInt(e.target.value, 10))}
            aria-label="Seek simulation tick"
          />

          <span className="tick-total mono">/ T = {totalTicks}</span>
        </div>

        <div className="segmented" role="group" aria-label="Playback speed">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              className={`seg-btn mono ${speed === s ? 'is-active' : ''}`}
              style={{ padding: '0 8px', fontSize: 11.5 }}
              onClick={() => onSpeedChange(s)}
            >
              {s}×
            </button>
          ))}
        </div>
      </div>

      <div className={`narration-strip ${warning ? 'is-warning' : ''}`}>
        <span className="narration-tick mono">T = {currentTick}</span>
        <span>{narration}</span>
      </div>
    </div>
  );
}
