import { Lock } from 'lucide-react';
import type { SimulationConfig, TickSnapshot } from '../engine/types';

interface MemoryPanelProps {
  config: SimulationConfig;
  snapshot: TickSnapshot;
}

export function MemoryPanel({ config, snapshot }: MemoryPanelProps) {
  const { memory } = snapshot;
  if (memory.model === 'NONE') return null;

  const isDemand = memory.model === 'DEMAND_PAGING';
  const isSwapping = memory.model === 'SWAPPING';
  const hasBackingStore = isDemand || isSwapping;
  const usedCount = memory.frames.filter((f) => f.processId !== null).length;
  const headFreeFrame = memory.freeFrames[0] ?? null;

  const procById = new Map(config.processes.map((p) => [p.id, p]));
  const pageTableEntries = Object.entries(memory.pageTables);

  return (
    <section className="stage-panel" aria-label="Physical memory and paging state">
      <div className="panel-header">
        <h2 className="panel-title">
          {isDemand
            ? 'Physical Memory — Demand Paging'
            : isSwapping
              ? 'Physical Memory — Paging + Whole-Process Swapping'
              : 'Physical Memory — Paging (No Backing Store)'}
        </h2>

        <div className="panel-meta mono">
          <span className="stat-chip">
            Used {usedCount}/{memory.frames.length}
          </span>
          <span className="stat-chip">Free {memory.freeFrames.length}</span>
          {isDemand && (
            <>
              <span className="stat-chip">Page-ins {memory.pageIns}</span>
              <span className="stat-chip">Page-outs {memory.pageOuts}</span>
            </>
          )}
          {isSwapping && (
            <>
              <span className="stat-chip">Swap-ins {memory.pageIns}</span>
              <span className="stat-chip">Swap-outs {memory.pageOuts}</span>
            </>
          )}
        </div>
      </div>

      <div className="memory-layout">
        {/* Left: Physical Frames + Free-Frame Queue */}
        <div className="memory-col">
          <div className="sub-block">
            <h3 className="sub-block-title">
              <span>Frames (0..{Math.max(0, memory.frames.length - 1)})</span>
              {hasBackingStore && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 11.5,
                    fontWeight: 400,
                    color: 'var(--ink-muted)',
                  }}
                >
                  <Lock size={11} strokeWidth={1.7} />
                  Pinned on active core
                </span>
              )}
            </h3>

            <div className="frame-grid">
              {memory.frames.map((frame) => {
                const occupied = frame.processId !== null;
                const isNextFree =
                  !occupied && headFreeFrame === frame.frameIndex;

                return (
                  <div
                    key={frame.frameIndex}
                    className={`frame-tile ${
                      occupied
                        ? `is-occupied proc-${(frame.colorIndex ?? 0) % 10}`
                        : isNextFree
                          ? 'is-next-free'
                          : ''
                    } ${frame.justAllocated ? 'is-just-allocated' : ''}`}
                    title={
                      occupied
                        ? `Frame ${frame.frameIndex}: ${frame.processName}${
                            isDemand ? `[${frame.pageIndex}]` : ''
                          }${frame.pinned ? ' (pinned on active core)' : ''}`
                        : `Frame ${frame.frameIndex}: free${isNextFree ? ' (next to allocate)' : ''}`
                    }
                  >
                    <div className="frame-tile-top mono">
                      <span>F{frame.frameIndex}</span>
                      {occupied && frame.pinned && hasBackingStore && (
                        <Lock size={11} strokeWidth={1.8} aria-label="Pinned" />
                      )}
                      {isNextFree && (
                        <span style={{ color: 'var(--accent)', fontSize: 10 }}>
                          next
                        </span>
                      )}
                    </div>

                    {occupied ? (
                      <div className="frame-tile-val mono">
                        {frame.processName}
                        {isDemand && frame.pageIndex !== null
                          ? `[${frame.pageIndex}]`
                          : ''}
                      </div>
                    ) : (
                      <div className="frame-tile-empty">Free</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="sub-block">
            <h3 className="sub-block-title">
              <span>Free-Frame Queue (front → tail)</span>
            </h3>
            {memory.freeFrames.length === 0 ? (
              <span className="empty-note mono">{'{ }'} (empty)</span>
            ) : (
              <div className="free-queue-row">
                {memory.freeFrames.map((f, idx) => (
                  <span
                    key={`${f}-${idx}`}
                    className={`free-frame-pill mono ${idx === 0 ? 'is-head' : ''}`}
                    title={idx === 0 ? 'Next free frame to be allocated' : undefined}
                  >
                    {f}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Page Tables & Backing Store */}
        <div className="memory-col">
          <div className="sub-block">
            <h3 className="sub-block-title">
              <span>
                {isDemand ? 'Page Tables (page → frame)' : 'Allocated Frames'}
              </span>
            </h3>

            {pageTableEntries.length === 0 ? (
              <span className="empty-note">No processes resident in RAM.</span>
            ) : (
              <div className="page-table-list">
                {pageTableEntries.map(([pid, entries]) => {
                  const proc = procById.get(pid);
                  const lastUsed = memory.processLastUsed[pid];
                  return (
                    <div key={pid} className="page-table-row">
                      <span
                        className={`proc-dot proc-${(proc?.colorIndex ?? 0) % 10}`}
                        style={{ marginTop: 3 }}
                        aria-hidden="true"
                      />
                      <span className="page-table-proc mono">
                        {proc?.name ?? pid}
                      </span>
                      <div className="page-table-entries mono">
                        {isDemand
                          ? entries.map((e) => (
                              <span
                                key={e.pageIndex}
                                className={`pt-entry ${!e.valid ? 'is-swapped' : ''}`}
                              >
                                {e.pageIndex}:{e.valid ? e.frameIndex : 'disk'}
                              </span>
                            ))
                          : entries
                              .filter((e) => e.valid && e.frameIndex !== null)
                              .map((e) => (
                                <span key={e.pageIndex} className="pt-entry">
                                  F{e.frameIndex}
                                </span>
                              ))}
                        {isSwapping && lastUsed !== undefined && (
                          <span
                            className="pt-entry is-swapped"
                            title="Last-used time (load time if unexecuted, else most recent CPU tick)"
                          >
                            last used T={lastUsed}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {isSwapping && (
            <div className="sub-block">
              <h3 className="sub-block-title">
                <span>Backing Store (Swapped-Out Processes)</span>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                  {memory.swappedOutProcesses.length} process
                  {memory.swappedOutProcesses.length === 1 ? '' : 'es'}
                </span>
              </h3>
              <div className="backing-tray">
                {memory.swappedOutProcesses.length === 0 ? (
                  <span className="empty-note">Empty — no processes swapped out</span>
                ) : (
                  memory.swappedOutProcesses.map((entry) => (
                    <span
                      key={entry.processId}
                      className={`bs-chip mono proc-${entry.colorIndex % 10}`}
                    >
                      {entry.processName} (swapped out)
                    </span>
                  ))
                )}
              </div>
            </div>
          )}

          {isDemand && (
            <div className="sub-block">
              <h3 className="sub-block-title">
                <span>Backing Store (Swapped-Out Pages)</span>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                  {memory.backingStore.length} pages
                </span>
              </h3>
              <div className="backing-tray">
                {memory.backingStore.length === 0 ? (
                  <span className="empty-note">Empty — no pages swapped out</span>
                ) : (
                  memory.backingStore.map((entry) => (
                    <span
                      key={`${entry.processId}-${entry.pageIndex}`}
                      className={`bs-chip mono proc-${entry.colorIndex % 10}`}
                    >
                      {entry.processName}[{entry.pageIndex}]
                    </span>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
