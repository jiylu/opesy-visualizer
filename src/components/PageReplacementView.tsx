import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_PAGE_REPLACEMENT_ALGORITHMS,
  PAGE_REPLACEMENT_LABELS,
  PAGE_REPLACEMENT_PRESETS,
  PAGE_REPLACEMENT_RULES,
  PAGE_REPLACEMENT_SHORT,
  compareAllPageReplacementPolicies,
  simulatePageReplacement,
  type PageReplacementAlgorithm,
} from '../engine/pageReplacement';

function parseReferenceString(raw: string): number[] {
  return raw
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => Number.parseInt(s, 10))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 99);
}

const SPEEDS = [0.5, 1, 2, 4];

export function PageReplacementView() {
  const initialPreset = PAGE_REPLACEMENT_PRESETS[0];
  const [presetId, setPresetId] = useState(initialPreset.id);
  const [algorithm, setAlgorithm] = useState<PageReplacementAlgorithm>(
    initialPreset.defaultAlgorithm,
  );
  const [frameCount, setFrameCount] = useState<number>(initialPreset.frameCount);
  const [refDraft, setRefDraft] = useState<string>(
    initialPreset.references.join(', '),
  );
  const [references, setReferences] = useState<number[]>(
    initialPreset.references,
  );

  const [currentTick, setCurrentTick] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(1);
  const scrollRef = useRef<HTMLDivElement>(null);

  const result = useMemo(
    () => simulatePageReplacement(references, frameCount, algorithm),
    [references, frameCount, algorithm],
  );

  const comparison = useMemo(
    () => compareAllPageReplacementPolicies(references, frameCount),
    [references, frameCount],
  );

  const maxTick = Math.max(0, result.steps.length - 1);

  useEffect(() => {
    setCurrentTick((t) => Math.min(t, maxTick));
  }, [maxTick]);

  useEffect(() => {
    if (!isPlaying) return;
    if (currentTick >= maxTick) {
      setIsPlaying(false);
      return;
    }
    const intervalMs = Math.max(160, Math.round(720 / speed));
    const id = window.setInterval(() => {
      setCurrentTick((prev) => {
        if (prev >= maxTick) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isPlaying, speed, currentTick, maxTick]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || result.steps.length === 0) return;
    const colWidth = 52;
    const targetX = currentTick * colWidth;
    if (targetX < el.scrollLeft + colWidth) {
      el.scrollTo({ left: Math.max(0, targetX - colWidth * 2), behavior: 'smooth' });
    } else if (targetX > el.scrollLeft + el.clientWidth - colWidth * 3) {
      el.scrollTo({
        left: targetX - el.clientWidth + colWidth * 4,
        behavior: 'smooth',
      });
    }
  }, [currentTick, result.steps.length]);

  const applyPreset = (id: string) => {
    const found = PAGE_REPLACEMENT_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setPresetId(found.id);
    setAlgorithm(found.defaultAlgorithm);
    setFrameCount(found.frameCount);
    setReferences(found.references);
    setRefDraft(found.references.join(', '));
    setCurrentTick(0);
    setIsPlaying(false);
  };

  const commitRefDraft = (raw: string) => {
    setRefDraft(raw);
    const parsed = parseReferenceString(raw);
    setReferences(parsed);
    setPresetId('custom');
    setCurrentTick(0);
    setIsPlaying(false);
  };

  const safeTick = Math.min(currentTick, maxTick);
  const currentStep = result.steps[safeTick];

  // Fault/Hit counts up to currentTick (inclusive)
  const faultsSoFar = result.steps
    .slice(0, safeTick + 1)
    .filter((s) => s.outcome === 'FAULT').length;
  const hitsSoFar = safeTick + 1 - faultsSoFar;

  const minFaults = Math.min(...comparison.map((c) => c.faults));

  return (
    <div className="workspace">
      <aside className="sidebar" aria-label="Page replacement configuration">
        <section className="sidebar-section">
          <h2 className="section-heading">Preset</h2>
          <div className="field">
            <select
              aria-label="Page replacement preset"
              className="select"
              value={presetId}
              onChange={(e) => applyPreset(e.target.value)}
            >
              <option value="custom" disabled>
                Custom reference string
              </option>
              {PAGE_REPLACEMENT_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            {presetId !== 'custom' && (
              <span className="field-hint">
                {PAGE_REPLACEMENT_PRESETS.find((p) => p.id === presetId)?.description}
              </span>
            )}
          </div>
        </section>

        <section className="sidebar-section">
          <h2 className="section-heading">Replacement Policy</h2>

          <div className="field">
            <label htmlFor="pr-algo-select" className="field-label">
              Algorithm
            </label>
            <select
              id="pr-algo-select"
              className="select"
              value={algorithm}
              onChange={(e) => {
                setAlgorithm(e.target.value as PageReplacementAlgorithm);
                setIsPlaying(false);
              }}
            >
              {ALL_PAGE_REPLACEMENT_ALGORITHMS.map((a) => (
                <option key={a} value={a}>
                  {PAGE_REPLACEMENT_LABELS[a]}
                </option>
              ))}
            </select>
            <span className="field-hint">{PAGE_REPLACEMENT_RULES[algorithm]}</span>
          </div>

          <div className="field">
            <label htmlFor="pr-frames-input" className="field-label">
              Number of frames (1 – 10)
            </label>
            <input
              id="pr-frames-input"
              type="number"
              min={1}
              max={10}
              className="input mono"
              value={frameCount}
              onChange={(e) => {
                const v = Math.max(
                  1,
                  Math.min(10, Number.parseInt(e.target.value, 10) || 1),
                );
                setFrameCount(v);
                setPresetId('custom');
                setIsPlaying(false);
              }}
            />
          </div>
        </section>

        <section className="sidebar-section">
          <h2 className="section-heading">
            <span>Reference String</span>
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
              {references.length} refs
            </span>
          </h2>

          <div className="field">
            <textarea
              aria-label="Page reference string"
              className="input mono"
              style={{
                height: 76,
                padding: '7px 9px',
                resize: 'vertical',
                lineHeight: 1.45,
              }}
              value={refDraft}
              onChange={(e) => setRefDraft(e.target.value)}
              onBlur={(e) => commitRefDraft(e.target.value)}
              placeholder="e.g. 7, 0, 1, 2, 0, 3, 0, 4"
            />
            <span className="field-hint">
              Enter comma- or space-separated page IDs (0–99), then click outside
              to update.
            </span>
          </div>
        </section>
      </aside>

      <main className="main-stage">
        {/* Sticky T = n Playback Bar */}
        <div className="playback-bar" role="region" aria-label="Reference playback">
          <div className="playback-row">
            <div className="playback-left">
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentTick(0);
                }}
                disabled={safeTick === 0 && !isPlaying}
                title="Reset to T = 0"
                aria-label="Reset to T = 0"
              >
                <RotateCcw size={14} strokeWidth={1.7} />
              </button>
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentTick((t) => Math.max(0, t - 1));
                }}
                disabled={safeTick <= 0}
                title="Previous reference"
                aria-label="Step back one reference"
              >
                <ChevronLeft size={16} strokeWidth={1.8} />
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ minWidth: 92 }}
                onClick={() => {
                  if (safeTick >= maxTick) {
                    setCurrentTick(0);
                    setIsPlaying(true);
                  } else {
                    setIsPlaying((p) => !p);
                  }
                }}
                disabled={result.steps.length === 0}
              >
                {isPlaying ? (
                  <>
                    <Pause size={14} strokeWidth={1.9} />
                    Pause
                  </>
                ) : (
                  <>
                    <Play size={14} strokeWidth={1.9} />
                    {safeTick >= maxTick && result.steps.length > 0
                      ? 'Replay'
                      : 'Play'}
                  </>
                )}
              </button>
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentTick((t) => Math.min(maxTick, t + 1));
                }}
                disabled={safeTick >= maxTick}
                title="Next reference"
                aria-label="Step forward one reference"
              >
                <ChevronRight size={16} strokeWidth={1.8} />
              </button>
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentTick(maxTick);
                }}
                disabled={safeTick >= maxTick}
                title="Jump to end"
                aria-label="Jump to final reference"
              >
                <SkipForward size={14} strokeWidth={1.7} />
              </button>
            </div>

            <div className="playback-center">
              <span className="tick-badge mono">T = {safeTick}</span>
              <input
                type="range"
                className="scrubber"
                min={0}
                max={maxTick}
                step={1}
                value={safeTick}
                disabled={result.steps.length === 0}
                onChange={(e) => {
                  setIsPlaying(false);
                  setCurrentTick(Number.parseInt(e.target.value, 10));
                }}
                aria-label="Seek reference step"
              />
              <span className="tick-total mono">/ T = {maxTick}</span>
            </div>

            <div className="segmented" role="group" aria-label="Playback speed">
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`seg-btn mono ${speed === s ? 'is-active' : ''}`}
                  style={{ padding: '0 8px', fontSize: 11.5 }}
                  onClick={() => setSpeed(s)}
                >
                  {s}×
                </button>
              ))}
            </div>
          </div>

          <div className="narration-strip">
            <span className="narration-tick mono">T = {safeTick}</span>
            <span>
              {currentStep
                ? `Ref page ${currentStep.page} · ${currentStep.note}`
                : 'Enter a page reference string to begin.'}
            </span>
          </div>
        </div>

        <div className="stage-content">
          {/* T = n Page Replacement Matrix */}
          <section className="stage-panel" aria-label="Page replacement trace table">
            <div className="panel-header">
              <h2 className="panel-title">
                {PAGE_REPLACEMENT_LABELS[algorithm]} — Frame Trace
              </h2>
              <div className="panel-meta mono">
                <span className="stat-chip">
                  Faults {faultsSoFar}/{result.faults}
                </span>
                <span className="stat-chip">
                  Hits {hitsSoFar}/{result.hits}
                </span>
                <span className="stat-chip">
                  Fault rate {result.faultRate.toFixed(1)}%
                </span>
              </div>
            </div>

            <div className="panel-body" style={{ padding: '12px 16px 14px' }}>
              {result.steps.length === 0 ? (
                <p className="empty-note">No page references configured.</p>
              ) : (
                <div className="timeline-scroll" ref={scrollRef}>
                  <table className="pr-matrix mono">
                    <thead>
                      <tr>
                        <th className="pr-sticky-col">Time</th>
                        {result.steps.map((st) => (
                          <th
                            key={st.tick}
                            className={`pr-tick-th ${
                              st.tick === safeTick ? 'is-current' : ''
                            }`}
                          >
                            <button
                              type="button"
                              className="pr-tick-btn mono"
                              onClick={() => {
                                setIsPlaying(false);
                                setCurrentTick(st.tick);
                              }}
                            >
                              T={st.tick}
                            </button>
                          </th>
                        ))}
                      </tr>
                      <tr>
                        <th className="pr-sticky-col">Ref</th>
                        {result.steps.map((st) => (
                          <th
                            key={`ref-${st.tick}`}
                            className={`pr-ref-th ${
                              st.tick === safeTick ? 'is-current' : ''
                            } ${st.tick > safeTick ? 'is-future' : ''}`}
                          >
                            {st.page}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody>
                      {Array.from({ length: frameCount }, (_, fIdx) => (
                        <tr key={`frame-${fIdx}`}>
                          <td className="pr-sticky-col pr-frame-label">
                            F{fIdx}
                          </td>
                          {result.steps.map((st) => {
                            const cell = st.frames[fIdx];
                            const isFuture = st.tick > safeTick;
                            const isCurrent = st.tick === safeTick;
                            const hasClockHand =
                              algorithm === 'CLOCK' &&
                              st.clockHandAfter === fIdx;

                            let meta = '';
                            if (cell.page !== null) {
                              if (algorithm === 'CLOCK') {
                                meta = `R=${cell.refBit}`;
                              } else if (algorithm === 'LFU') {
                                meta = `×${cell.frequency}`;
                              } else if (
                                algorithm === 'LRU' ||
                                algorithm === 'MRU'
                              ) {
                                meta = `t${cell.lastUsedAt}`;
                              }
                            }

                            return (
                              <td
                                key={`cell-${fIdx}-${st.tick}`}
                                className={`pr-cell ${
                                  isCurrent ? 'is-current-col' : ''
                                } ${isFuture ? 'is-future' : ''} ${
                                  cell.isNew ? 'is-new' : ''
                                } ${cell.isHit ? 'is-hit' : ''}`}
                                onClick={() => {
                                  setIsPlaying(false);
                                  setCurrentTick(st.tick);
                                }}
                                title={
                                  cell.page === null
                                    ? `T=${st.tick} · F${fIdx}: empty`
                                    : `T=${st.tick} · F${fIdx}: Page ${cell.page}${
                                        meta ? ` (${meta})` : ''
                                      }`
                                }
                              >
                                <div className="pr-cell-inner">
                                  <span className="pr-cell-page">
                                    {cell.page !== null ? cell.page : '·'}
                                  </span>
                                  {(meta || hasClockHand) && (
                                    <span className="pr-cell-meta">
                                      {hasClockHand ? '▸' : ''}
                                      {meta}
                                    </span>
                                  )}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>

                    <tfoot>
                      <tr>
                        <td className="pr-sticky-col pr-frame-label">State</td>
                        {result.steps.map((st) => (
                          <td
                            key={`out-${st.tick}`}
                            className={`pr-outcome ${
                              st.outcome === 'HIT' ? 'is-hit' : 'is-fault'
                            } ${st.tick === safeTick ? 'is-current-col' : ''} ${
                              st.tick > safeTick ? 'is-future' : ''
                            }`}
                          >
                            {st.outcome === 'HIT' ? 'H' : 'F'}
                          </td>
                        ))}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          </section>

          {/* All-Policy Comparison Table */}
          <section
            className="stage-panel"
            aria-label="Comparison across page replacement policies"
          >
            <div className="panel-header">
              <h2 className="panel-title">
                Policy Comparison ({frameCount} frames · {references.length}{' '}
                references)
              </h2>
              <span className="panel-meta">Click any row to inspect trace</span>
            </div>

            <div className="metrics-table-wrap">
              <table className="metrics-table tabular">
                <thead>
                  <tr>
                    <th>Algorithm</th>
                    <th className="metrics-num">Page Faults</th>
                    <th className="metrics-num">Page Hits</th>
                    <th className="metrics-num">Fault Rate</th>
                    <th className="metrics-num">Hit Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {comparison.map((row) => {
                    const isSelected = row.algorithm === algorithm;
                    const isBest =
                      references.length > 0 && row.faults === minFaults;
                    return (
                      <tr
                        key={row.algorithm}
                        className={`clickable-row ${
                          isSelected ? 'is-selected-row' : ''
                        }`}
                        onClick={() => {
                          setAlgorithm(row.algorithm);
                          setIsPlaying(false);
                        }}
                      >
                        <td>
                          <strong>{PAGE_REPLACEMENT_SHORT[row.algorithm]}</strong>
                          <span
                            style={{
                              marginLeft: 8,
                              fontSize: 12,
                              color: 'var(--ink-muted)',
                            }}
                          >
                            {row.algorithm === 'CLOCK'
                              ? '(Second-Chance)'
                              : PAGE_REPLACEMENT_LABELS[row.algorithm].replace(
                                  /^[^(]+\(/,
                                  '(',
                                )}
                          </span>
                          {isBest && (
                            <span
                              className="stat-chip"
                              style={{
                                marginLeft: 8,
                                background: 'var(--status-ok-bg)',
                                color: 'var(--status-ok-ink)',
                              }}
                            >
                              Lowest faults
                            </span>
                          )}
                        </td>
                        <td className="metrics-num mono">{row.faults}</td>
                        <td className="metrics-num mono">{row.hits}</td>
                        <td className="metrics-num mono">
                          {row.faultRate.toFixed(2)}%
                        </td>
                        <td className="metrics-num mono">
                          {row.hitRate.toFixed(2)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
