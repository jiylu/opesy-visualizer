import { ArrowRight } from 'lucide-react';
import type { SimulationConfig, TickSnapshot } from '../engine/types';

interface LiveStatePanelProps {
  config: SimulationConfig;
  snapshot: TickSnapshot;
}

export function LiveStatePanel({ config, snapshot }: LiveStatePanelProps) {
  const showPriority =
    snapshot.activeAlgorithm === 'PRIORITY_NP' ||
    snapshot.activeAlgorithm === 'PRIORITY_P';

  const processList = config.processes.map((p) => {
    const st = snapshot.processStates[p.id];
    return {
      input: p,
      state: st,
    };
  });

  return (
    <section className="stage-panel" aria-label="Live CPU and queue state">
      <div className="live-grid">
        {/* Active CPU Cores */}
        <div className="live-col">
          <h3 className="live-col-title">
            <span>CPU {config.cores > 1 ? 'Cores' : 'Core'}</span>
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
              T = {snapshot.tick}
            </span>
          </h3>

          <div className="core-slots">
            {snapshot.cores.map((core) => {
              const busy = core.processId !== null;
              return (
                <div
                  key={core.coreId}
                  className={`core-slot ${
                    busy ? `is-busy proc-${(core.colorIndex ?? 0) % 10}` : ''
                  }`}
                >
                  <div className="core-slot-left">
                    <span className="core-id mono">CPU {core.coreId + 1}</span>
                    {busy ? (
                      <span className="core-proc-name">{core.processName}</span>
                    ) : (
                      <span className="empty-note">Idle</span>
                    )}
                  </div>

                  {busy && (
                    <span className="core-meta mono">
                      rem {core.remainingAtTickStart}
                      {showPriority && core.priority !== null
                        ? ` · prio ${core.priority}`
                        : ''}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Ready Queue */}
        <div className="live-col">
          <h3 className="live-col-title">
            <span>Ready Queue</span>
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
              {snapshot.readyQueue.length} waiting
            </span>
          </h3>

          {snapshot.readyQueue.length === 0 ? (
            <span className="empty-note mono">RQ = [ ]</span>
          ) : (
            <div className="rq-list" aria-label="Ready queue items in order">
              {snapshot.readyQueue.map((entry, idx) => (
                <div
                  key={entry.processId}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  <span
                    className={`rq-chip proc-${entry.colorIndex % 10} ${
                      entry.blockedOnMemory ? 'is-blocked' : ''
                    }`}
                    title={
                      entry.blockedOnMemory
                        ? `${entry.name} waiting for free frames`
                        : `${entry.name} ready in queue`
                    }
                  >
                    <span>{entry.name}</span>
                    <span className="rq-chip-meta mono">
                      ({entry.remaining})
                      {showPriority ? ` P${entry.priority}` : ''}
                    </span>
                  </span>
                  {idx < snapshot.readyQueue.length - 1 && (
                    <ArrowRight
                      size={12}
                      strokeWidth={1.6}
                      style={{ color: 'var(--ink-muted)' }}
                      aria-hidden="true"
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Process Status Summary */}
        <div className="live-col">
          <h3 className="live-col-title">
            <span>Processes</span>
          </h3>

          {processList.length === 0 ? (
            <span className="empty-note">None configured</span>
          ) : (
            <div className="status-list">
              {processList.map(({ input, state }) => {
                if (!state) return null;
                let label = 'Waiting';
                let cls = '';
                if (state.status === 'DONE') {
                  label = 'Done';
                  cls = 'is-done';
                } else if (state.status === 'RUNNING') {
                  label =
                    config.cores > 1
                      ? `CPU ${(state.coreId ?? 0) + 1}`
                      : 'Running';
                } else if (state.status === 'WAITING_MEMORY') {
                  label = 'No Mem';
                  cls = 'is-blocked';
                } else if (state.status === 'READY') {
                  label = 'Ready';
                } else {
                  label = `AT ${input.arrival}`;
                }

                return (
                  <span key={input.id} className={`status-pill ${cls}`}>
                    <span
                      className={`proc-dot proc-${input.colorIndex % 10}`}
                      aria-hidden="true"
                    />
                    <span className="status-pill-name">{input.name}</span>
                    <span className="mono" style={{ fontSize: 11.5 }}>
                      {label}
                    </span>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
