import { useEffect, useRef, useState } from 'react';
import {
  ALGORITHM_SHORT_LABELS,
  type SimulationResult,
  type TimelineSegment,
} from '../engine/types';

interface TimelineChartProps {
  result: SimulationResult;
  currentTick: number;
  onSelectTick: (tick: number) => void;
}

const TICK_WIDTH = 46;

export function TimelineChart({
  result,
  currentTick,
  onSelectTick,
}: TimelineChartProps) {
  const [viewMode, setViewMode] = useState<'cores' | 'processes'>('cores');
  const scrollRef = useRef<HTMLDivElement>(null);

  const { config, snapshots, totalTicks, coreSegments } = result;
  const switchTick = config.algorithmSwitch.enabled
    ? config.algorithmSwitch.switchAtTick
    : null;
  const switchLabel = config.algorithmSwitch.enabled
    ? `Switch → ${ALGORITHM_SHORT_LABELS[config.algorithmSwitch.nextAlgorithm]}`
    : null;

  // Keep the active T = n column gently in view as the user steps or plays
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || totalTicks === 0) return;
    const labelOffset = 78;
    const targetX = currentTick * TICK_WIDTH;
    const viewLeft = el.scrollLeft;
    const viewRight = viewLeft + el.clientWidth - labelOffset;

    if (targetX < viewLeft + TICK_WIDTH) {
      el.scrollTo({
        left: Math.max(0, targetX - TICK_WIDTH * 2),
        behavior: 'smooth',
      });
    } else if (targetX > viewRight - TICK_WIDTH * 2) {
      el.scrollTo({
        left: targetX - el.clientWidth + labelOffset + TICK_WIDTH * 3,
        behavior: 'smooth',
      });
    }
  }, [currentTick, totalTicks]);

  const trackWidth = Math.max(totalTicks, 1) * TICK_WIDTH + TICK_WIDTH;
  const ticks = Array.from({ length: totalTicks }, (_, i) => i);

  // Build per-process execution blocks when viewing Per Process mode
  const processTracks = config.processes.map((proc) => {
    const blocks: Array<{
      startTick: number;
      endTick: number;
      coreId: number;
      remainingAtEnd: number;
    }> = [];

    for (let t = 0; t < totalTicks; t++) {
      const snap = snapshots[t];
      if (!snap || snap.isFinished) continue;
      const coreMatch = snap.cores.find((c) => c.processId === proc.id);
      if (!coreMatch) continue;

      const prev = blocks[blocks.length - 1];
      if (
        prev &&
        prev.endTick === t &&
        prev.coreId === coreMatch.coreId
      ) {
        prev.endTick = t + 1;
        prev.remainingAtEnd = coreMatch.remainingAfterTick;
      } else {
        blocks.push({
          startTick: t,
          endTick: t + 1,
          coreId: coreMatch.coreId,
          remainingAtEnd: coreMatch.remainingAfterTick,
        });
      }
    }

    return { proc, blocks };
  });

  const getDynamicRemainingForSegment = (seg: TimelineSegment): number => {
    if (seg.processId === null) return 0;
    if (currentTick >= seg.endTick) return seg.remainingAtEnd;
    if (currentTick >= seg.startTick) {
      const snap = snapshots[currentTick];
      const core = snap?.cores[seg.coreId];
      if (core && core.processId === seg.processId) {
        return core.remainingAtTickStart;
      }
    }
    return seg.remainingAtStart;
  };

  return (
    <section className="stage-panel" aria-label="Execution timeline">
      <div className="panel-header">
        <div className="panel-title">
          <span>Execution Timeline</span>
          {snapshots[currentTick]?.phaseLabel && (
            <span className="stat-chip">{snapshots[currentTick].phaseLabel}</span>
          )}
        </div>

        <div className="panel-meta">
          <span>Click any T = n block to jump</span>
          <div className="segmented" role="group" aria-label="Timeline view mode">
            <button
              type="button"
              className={`seg-btn ${viewMode === 'cores' ? 'is-active' : ''}`}
              onClick={() => setViewMode('cores')}
            >
              {config.cores === 2 ? 'CPU Cores (2)' : 'CPU Core'}
            </button>
            <button
              type="button"
              className={`seg-btn ${viewMode === 'processes' ? 'is-active' : ''}`}
              onClick={() => setViewMode('processes')}
            >
              Per Process
            </button>
          </div>
        </div>
      </div>

      <div className="panel-body" style={{ padding: '12px 16px 14px' }}>
        {totalTicks === 0 ? (
          <p className="empty-note" style={{ margin: '12px 0' }}>
            Add processes in the left panel or choose a lecture preset to render
            the T = n timeline.
          </p>
        ) : (
          <div className="timeline-scroll" ref={scrollRef}>
            <div className="timeline-canvas">
              {/* Algorithm Switch Milestone Row (never overlaps execution blocks) */}
              {switchTick !== null && switchTick <= totalTicks && switchLabel && (
                <div className="timeline-milestone-row">
                  <div className="timeline-track-label mono">Phase</div>
                  <div
                    className="timeline-milestone-area"
                    style={{ width: trackWidth }}
                  >
                    <div className="tick-grid-bg">
                      {ticks.map((t) => (
                        <div
                          key={t}
                          className={`tick-grid-col ${
                            switchTick === t ? 'is-switch' : ''
                          }`}
                          style={{
                            width: TICK_WIDTH,
                            borderLeftColor:
                              switchTick === t ? undefined : 'transparent',
                          }}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      className="switch-badge mono"
                      style={{ left: switchTick * TICK_WIDTH }}
                      onClick={() => onSelectTick(switchTick)}
                      title={`Jump to algorithm switch at T = ${switchTick}`}
                    >
                      T={switchTick} · {switchLabel}
                    </button>
                  </div>
                </div>
              )}

              {/* T = n Top Ruler */}
              <div className="timeline-ruler-row">
                <div className="timeline-track-label mono">Time</div>
                <div
                  className="timeline-ruler-cells"
                  style={{ width: trackWidth }}
                >
                  {ticks.map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`ruler-tick ${currentTick === t ? 'is-current' : ''}`}
                      style={{ width: TICK_WIDTH }}
                      onClick={() => onSelectTick(t)}
                      title={`Jump to T = ${t}`}
                    >
                      T={t}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`ruler-end-tick ${currentTick === totalTicks ? 'is-current' : ''}`}
                    onClick={() => onSelectTick(totalTicks)}
                    title={`Jump to completion (T = ${totalTicks})`}
                  >
                    T={totalTicks}
                  </button>
                </div>
              </div>

              {/* Core Timeline Tracks */}
              {viewMode === 'cores' &&
                Array.from({ length: config.cores }, (_, coreId) => {
                  const segments = coreSegments[coreId] ?? [];
                  return (
                    <div key={coreId} className="timeline-track-row">
                      <div className="timeline-track-label mono">
                        CPU {coreId + 1}
                      </div>
                      <div
                        className="timeline-track-area"
                        style={{ width: trackWidth }}
                      >
                        {/* Vertical Tick Gridlines */}
                        <div className="tick-grid-bg">
                          {ticks.map((t) => (
                            <div
                              key={t}
                              className={`tick-grid-col ${
                                currentTick === t ? 'is-current' : ''
                              } ${switchTick === t ? 'is-switch' : ''}`}
                              style={{ width: TICK_WIDTH }}
                            />
                          ))}
                          <div
                            className={`tick-grid-col ${
                              currentTick === totalTicks ? 'is-current' : ''
                            }`}
                            style={{ width: TICK_WIDTH }}
                          />
                        </div>

                        {/* Execution Time Blocks */}
                        {segments.map((seg) => {
                          const duration = seg.endTick - seg.startTick;
                          const left = seg.startTick * TICK_WIDTH + 2;
                          const width = duration * TICK_WIDTH - 4;
                          const isFuture = currentTick < seg.startTick;
                          const isActive =
                            currentTick >= seg.startTick &&
                            currentTick < seg.endTick;
                          const remDisplay = getDynamicRemainingForSegment(seg);
                          const isIdle = seg.processId === null;

                          return (
                            <button
                              key={`${coreId}-${seg.startTick}-${seg.endTick}`}
                              type="button"
                              className={`time-block ${
                                isIdle
                                  ? 'is-idle'
                                  : `proc-${(seg.colorIndex ?? 0) % 10}`
                              } ${isFuture ? 'is-future' : ''} ${
                                isActive ? 'is-active' : ''
                              }`}
                              style={{ left, width }}
                              onClick={() => onSelectTick(seg.startTick)}
                              title={
                                isIdle
                                  ? `CPU ${coreId + 1} idle · T=${seg.startTick} to T=${seg.endTick}`
                                  : `${seg.processName} on CPU ${coreId + 1} · T=${seg.startTick}→${seg.endTick} · rem ${remDisplay}`
                              }
                            >
                              {duration > 1 && (
                                <div className="time-block-subgrid">
                                  {Array.from({ length: duration }, (_, u) => (
                                    <div key={u} className="time-block-unit" />
                                  ))}
                                </div>
                              )}

                              <div className="time-block-main">
                                <span className="time-block-name">
                                  {isIdle ? 'Idle' : seg.processName}
                                </span>
                                {!isIdle && duration >= 2 && (
                                  <span className="time-block-rem mono">
                                    ({remDisplay})
                                  </span>
                                )}
                              </div>

                              {duration >= 2 && (
                                <span className="time-block-span mono">
                                  T={seg.startTick}→{seg.endTick}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

              {/* Per-Process Gantt Tracks */}
              {viewMode === 'processes' &&
                processTracks.map(({ proc, blocks }) => (
                  <div key={proc.id} className="timeline-track-row">
                    <div className="timeline-track-label">
                      <span
                        className={`proc-dot proc-${proc.colorIndex % 10}`}
                        aria-hidden="true"
                      />
                      <span className="mono">{proc.name}</span>
                    </div>
                    <div
                      className="timeline-track-area"
                      style={{ width: trackWidth }}
                    >
                      <div className="tick-grid-bg">
                        {ticks.map((t) => (
                          <div
                            key={t}
                            className={`tick-grid-col ${
                              currentTick === t ? 'is-current' : ''
                            } ${switchTick === t ? 'is-switch' : ''}`}
                            style={{ width: TICK_WIDTH }}
                          />
                        ))}
                        <div
                          className={`tick-grid-col ${
                            currentTick === totalTicks ? 'is-current' : ''
                          }`}
                          style={{ width: TICK_WIDTH }}
                        />
                      </div>

                      {blocks.map((b) => {
                        const duration = b.endTick - b.startTick;
                        const left = b.startTick * TICK_WIDTH + 2;
                        const width = duration * TICK_WIDTH - 4;
                        const isFuture = currentTick < b.startTick;
                        const isActive =
                          currentTick >= b.startTick &&
                          currentTick < b.endTick;

                        return (
                          <button
                            key={`${proc.id}-${b.startTick}`}
                            type="button"
                            className={`time-block proc-${proc.colorIndex % 10} ${
                              isFuture ? 'is-future' : ''
                            } ${isActive ? 'is-active' : ''}`}
                            style={{ left, width }}
                            onClick={() => onSelectTick(b.startTick)}
                            title={`${proc.name} · CPU ${b.coreId + 1} · T=${b.startTick}→${b.endTick}`}
                          >
                            {duration > 1 && (
                              <div className="time-block-subgrid">
                                {Array.from({ length: duration }, (_, u) => (
                                  <div key={u} className="time-block-unit" />
                                ))}
                              </div>
                            )}
                            <div className="time-block-main">
                              <span className="time-block-name mono">
                                {config.cores > 1
                                  ? `C${b.coreId + 1}`
                                  : `${duration}t`}
                              </span>
                              {duration >= 2 && (
                                <span className="time-block-rem mono">
                                  ({b.remainingAtEnd})
                                </span>
                              )}
                            </div>
                            {duration >= 2 && (
                              <span className="time-block-span mono">
                                T={b.startTick}→{b.endTick}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
