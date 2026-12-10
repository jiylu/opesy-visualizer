import { Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  ALGORITHM_LABELS,
  ALGORITHM_RULES,
  DEMAND_POLICY_LABELS,
  SWAPPING_POLICY_LABELS,
  type AllocationTiming,
  type DemandReplacementPolicy,
  type MemoryModel,
  type ProcessInput,
  type SchedulingAlgorithm,
  type SimulationConfig,
  type SwappingPolicy,
  type SwitchQueuePolicy,
} from '../engine/types';

interface ConfigSidebarProps {
  config: SimulationConfig;
  onChange: (next: SimulationConfig) => void;
}

const ALGORITHMS: SchedulingAlgorithm[] = [
  'FCFS',
  'SJF_NP',
  'SJF_P',
  'RR',
  'PRIORITY_NP',
  'PRIORITY_P',
];

const DEMAND_POLICIES: DemandReplacementPolicy[] = [
  'OLDEST_PROCESS',
  'FIFO',
  'LRU',
  'MRU',
  'LFU',
  'CLOCK',
];

const SWAPPING_POLICIES: SwappingPolicy[] = [
  'OLDEST_WAITING',
  'LRU_PROCESS',
  'MRU_PROCESS',
  'FIFO_LOADED',
];

function parseFreeFramesText(text: string, totalFrames: number): number[] {
  const nums = text
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => Number.parseInt(s, 10))
    .filter((n) => Number.isInteger(n) && n >= 0 && n < totalFrames);
  return Array.from(new Set(nums));
}

export function ConfigSidebar({ config, onChange }: ConfigSidebarProps) {
  const [freeListDraft, setFreeListDraft] = useState(
    config.memory.initialFreeFrames.join(','),
  );

  useEffect(() => {
    setFreeListDraft(config.memory.initialFreeFrames.join(','));
  }, [config.memory.initialFreeFrames]);

  const showPriority =
    config.algorithm === 'PRIORITY_NP' ||
    config.algorithm === 'PRIORITY_P' ||
    (config.algorithmSwitch.enabled &&
      (config.algorithmSwitch.nextAlgorithm === 'PRIORITY_NP' ||
        config.algorithmSwitch.nextAlgorithm === 'PRIORITY_P'));

  const showQuantum = config.algorithm === 'RR';
  const showNextQuantum =
    config.algorithmSwitch.enabled &&
    config.algorithmSwitch.nextAlgorithm === 'RR';

  const updateProcess = (
    id: string,
    patch: Partial<Omit<ProcessInput, 'id'>>,
  ) => {
    onChange({
      ...config,
      processes: config.processes.map((p) =>
        p.id === id ? { ...p, ...patch } : p,
      ),
    });
  };

  const addProcess = () => {
    const nextIdx = config.processes.length;
    const maxArrival = config.processes.reduce(
      (max, p) => Math.max(max, p.arrival),
      -1,
    );
    const id = `p-${Date.now()}-${nextIdx}`;
    const newProc: ProcessInput = {
      id,
      name: `P${nextIdx + 1}`,
      arrival: maxArrival + 1,
      burst: 4,
      priority: 1,
      colorIndex: nextIdx % 10,
    };
    onChange({
      ...config,
      processes: [...config.processes, newProc],
    });
  };

  const removeProcess = (id: string) => {
    onChange({
      ...config,
      processes: config.processes.filter((p) => p.id !== id),
    });
  };

  const clearProcesses = () => {
    onChange({
      ...config,
      processes: [],
    });
  };

  const commitFreeFrames = (raw: string) => {
    setFreeListDraft(raw);
    const parsed = parseFreeFramesText(raw, config.memory.totalFrames);
    onChange({
      ...config,
      memory: {
        ...config.memory,
        initialFreeFrames: parsed,
      },
    });
  };

  return (
    <aside className="sidebar" aria-label="Simulation configuration">
      {/* Scheduling Section */}
      <section className="sidebar-section">
        <h2 className="section-heading">Scheduling</h2>

        <div className="field">
          <label htmlFor="algo-select" className="field-label">
            Algorithm
          </label>
          <select
            id="algo-select"
            className="select"
            value={config.algorithm}
            onChange={(e) =>
              onChange({
                ...config,
                algorithm: e.target.value as SchedulingAlgorithm,
              })
            }
          >
            {ALGORITHMS.map((algo) => (
              <option key={algo} value={algo}>
                {ALGORITHM_LABELS[algo]}
              </option>
            ))}
          </select>
          <span className="field-hint">{ALGORITHM_RULES[config.algorithm]}</span>
        </div>

        <div className="field">
          <span className="field-label">CPU Cores</span>
          <div className="segmented full" role="group" aria-label="CPU Cores">
            <button
              type="button"
              className={`seg-btn ${config.cores === 1 ? 'is-active' : ''}`}
              onClick={() => onChange({ ...config, cores: 1 })}
            >
              1 Core
            </button>
            <button
              type="button"
              className={`seg-btn ${config.cores === 2 ? 'is-active' : ''}`}
              onClick={() => onChange({ ...config, cores: 2 })}
            >
              2 Cores
            </button>
          </div>
        </div>

        {showQuantum && (
          <div className="field">
            <label htmlFor="quantum-input" className="field-label">
              Time slice (ticks)
            </label>
            <input
              id="quantum-input"
              type="number"
              min={1}
              max={20}
              className="input mono"
              value={config.timeQuantum}
              onChange={(e) =>
                onChange({
                  ...config,
                  timeQuantum: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                })
              }
            />
          </div>
        )}

        {/* Algorithm Switching */}
        <label className="toggle-row" style={{ marginTop: 4 }}>
          <span className="field-label" style={{ color: 'var(--ink-primary)' }}>
            Switch algorithm mid-run
          </span>
          <input
            type="checkbox"
            className="toggle-checkbox"
            checked={config.algorithmSwitch.enabled}
            onChange={(e) =>
              onChange({
                ...config,
                algorithmSwitch: {
                  ...config.algorithmSwitch,
                  enabled: e.target.checked,
                },
              })
            }
          />
        </label>

        {config.algorithmSwitch.enabled && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="field-row">
              <div className="field">
                <label htmlFor="switch-tick" className="field-label">
                  Switch at T =
                </label>
                <input
                  id="switch-tick"
                  type="number"
                  min={1}
                  max={100}
                  className="input mono"
                  value={config.algorithmSwitch.switchAtTick}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      algorithmSwitch: {
                        ...config.algorithmSwitch,
                        switchAtTick: Math.max(
                          1,
                          Number.parseInt(e.target.value, 10) || 1,
                        ),
                      },
                    })
                  }
                />
              </div>
              {showNextQuantum && (
                <div className="field">
                  <label htmlFor="next-quantum" className="field-label">
                    Next time slice
                  </label>
                  <input
                    id="next-quantum"
                    type="number"
                    min={1}
                    max={20}
                    className="input mono"
                    value={config.algorithmSwitch.nextTimeQuantum}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        algorithmSwitch: {
                          ...config.algorithmSwitch,
                          nextTimeQuantum: Math.max(
                            1,
                            Number.parseInt(e.target.value, 10) || 1,
                          ),
                        },
                      })
                    }
                  />
                </div>
              )}
            </div>

            <div className="field">
              <label htmlFor="next-algo" className="field-label">
                Next algorithm
              </label>
              <select
                id="next-algo"
                className="select"
                value={config.algorithmSwitch.nextAlgorithm}
                onChange={(e) =>
                  onChange({
                    ...config,
                    algorithmSwitch: {
                      ...config.algorithmSwitch,
                      nextAlgorithm: e.target.value as SchedulingAlgorithm,
                    },
                  })
                }
              >
                {ALGORITHMS.map((algo) => (
                  <option key={algo} value={algo}>
                    {ALGORITHM_LABELS[algo]}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="queue-policy" className="field-label">
                Ready queue on switch
              </label>
              <select
                id="queue-policy"
                className="select"
                value={config.algorithmSwitch.queuePolicy}
                onChange={(e) =>
                  onChange({
                    ...config,
                    algorithmSwitch: {
                      ...config.algorithmSwitch,
                      queuePolicy: e.target.value as SwitchQueuePolicy,
                    },
                  })
                }
              >
                <option value="RETAIN_ORDER">
                  Retain existing RQ order (Slide 81)
                </option>
                <option value="SORT_ARRIVAL">Re-sort RQ by arrival time</option>
              </select>
            </div>
          </div>
        )}
      </section>

      {/* Memory Section */}
      <section className="sidebar-section">
        <h2 className="section-heading">Memory Management</h2>

        <div className="field">
          <span className="field-label">Model</span>
          <div className="segmented full" role="group" aria-label="Memory Model">
            {(
              [
                ['NONE', 'None'],
                ['PAGING', 'Paging'],
                ['SWAPPING', 'Swap'],
                ['DEMAND_PAGING', 'Demand'],
              ] as Array<[MemoryModel, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`seg-btn ${config.memory.model === val ? 'is-active' : ''}`}
                style={{ padding: '0 6px' }}
                onClick={() =>
                  onChange({
                    ...config,
                    memory: { ...config.memory, model: val },
                  })
                }
              >
                {label}
              </button>
            ))}
          </div>
          <span className="field-hint">
            {config.memory.model === 'NONE' &&
              'CPU scheduling only (no frame limits).'}
            {config.memory.model === 'PAGING' &&
              'No swapping · Processes wait if free frames are insufficient.'}
            {config.memory.model === 'SWAPPING' &&
              `Whole-process swapping · ${
                SWAPPING_POLICY_LABELS[
                  config.memory.swappingPolicy ?? 'OLDEST_WAITING'
                ]
              }.`}
            {config.memory.model === 'DEMAND_PAGING' &&
              `Page-level demand paging · Active-core pages pinned · ${
                DEMAND_POLICY_LABELS[
                  config.memory.replacementPolicy ?? 'OLDEST_PROCESS'
                ]
              }.`}
          </span>
        </div>

        {config.memory.model !== 'NONE' && (
          <>
            {(config.memory.model === 'PAGING' ||
              config.memory.model === 'SWAPPING') && (
              <div className="field">
                <span className="field-label">Frame allocation timing</span>
                <div
                  className="segmented full"
                  role="group"
                  aria-label="Frame allocation timing"
                >
                  {(
                    [
                      ['ON_DISPATCH', 'On Dispatch'],
                      ['ON_ARRIVAL', 'On Arrival'],
                    ] as Array<[AllocationTiming, string]>
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      className={`seg-btn ${
                        (config.memory.allocationTiming ?? 'ON_DISPATCH') === val
                          ? 'is-active'
                          : ''
                      }`}
                      onClick={() =>
                        onChange({
                          ...config,
                          memory: { ...config.memory, allocationTiming: val },
                        })
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {config.memory.model === 'SWAPPING' && (
              <div className="field">
                <label htmlFor="swap-policy-select" className="field-label">
                  Swapping victim policy
                </label>
                <select
                  id="swap-policy-select"
                  className="select"
                  value={config.memory.swappingPolicy ?? 'OLDEST_WAITING'}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      memory: {
                        ...config.memory,
                        swappingPolicy: e.target.value as SwappingPolicy,
                      },
                    })
                  }
                >
                  {SWAPPING_POLICIES.map((pol) => (
                    <option key={pol} value={pol}>
                      {SWAPPING_POLICY_LABELS[pol]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {config.memory.model === 'DEMAND_PAGING' && (
              <div className="field">
                <label htmlFor="demand-policy-select" className="field-label">
                  Replacement policy
                </label>
                <select
                  id="demand-policy-select"
                  className="select"
                  value={config.memory.replacementPolicy ?? 'OLDEST_PROCESS'}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      memory: {
                        ...config.memory,
                        replacementPolicy: e.target
                          .value as DemandReplacementPolicy,
                      },
                    })
                  }
                >
                  {DEMAND_POLICIES.map((pol) => (
                    <option key={pol} value={pol}>
                      {DEMAND_POLICY_LABELS[pol]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="field-row">
              <div className="field">
                <label htmlFor="total-frames" className="field-label">
                  Total frames
                </label>
                <input
                  id="total-frames"
                  type="number"
                  min={1}
                  max={32}
                  className="input mono"
                  value={config.memory.totalFrames}
                  onChange={(e) => {
                    const nextTotal = Math.max(
                      1,
                      Math.min(32, Number.parseInt(e.target.value, 10) || 1),
                    );
                    const filtered = config.memory.initialFreeFrames.filter(
                      (f) => f < nextTotal,
                    );
                    onChange({
                      ...config,
                      memory: {
                        ...config.memory,
                        totalFrames: nextTotal,
                        initialFreeFrames: filtered,
                      },
                    });
                  }}
                />
              </div>

              <div className="field">
                <label htmlFor="pages-per-proc" className="field-label">
                  Pages / process
                </label>
                <input
                  id="pages-per-proc"
                  type="number"
                  min={1}
                  max={16}
                  className="input mono"
                  value={config.memory.pagesPerProcess}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      memory: {
                        ...config.memory,
                        pagesPerProcess: Math.max(
                          1,
                          Math.min(16, Number.parseInt(e.target.value, 10) || 1),
                        ),
                      },
                    })
                  }
                />
              </div>
            </div>

            <div className="field">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <label htmlFor="free-frames-input" className="field-label">
                  Free-frame queue order
                </label>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ height: 22, padding: '0 6px', fontSize: 11.5 }}
                  onClick={() => commitFreeFrames('')}
                  title="Reset to 0, 1, 2, ..."
                >
                  <RotateCcw size={11} strokeWidth={1.7} />
                  0..{config.memory.totalFrames - 1}
                </button>
              </div>
              <input
                id="free-frames-input"
                type="text"
                className="input mono"
                style={{ fontSize: 12, letterSpacing: '-0.02em' }}
                placeholder={`auto (0..${config.memory.totalFrames - 1})`}
                value={freeListDraft}
                onChange={(e) => setFreeListDraft(e.target.value)}
                onBlur={(e) => commitFreeFrames(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commitFreeFrames((e.target as HTMLInputElement).value);
                  }
                }}
              />
            </div>
          </>
        )}
      </section>

      {/* Processes Section */}
      <section className="sidebar-section">
        <div className="section-heading">
          <span>Processes ({config.processes.length})</span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={addProcess}
            >
              <Plus size={13} strokeWidth={1.8} />
              Add
            </button>
            {config.processes.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={clearProcesses}
                title="Clear all processes"
              >
                <Trash2 size={13} strokeWidth={1.7} />
              </button>
            )}
          </div>
        </div>

        {config.processes.length === 0 ? (
          <p className="empty-note" style={{ margin: '4px 0' }}>
            No processes yet. Add a process or choose a lecture preset above.
          </p>
        ) : (
          <table className="proc-table">
            <thead>
              <tr>
                <th style={{ width: 20 }} aria-label="Color" />
                <th>Name</th>
                <th style={{ width: 54 }}>AT</th>
                <th style={{ width: 54 }}>Burst</th>
                {showPriority && <th style={{ width: 50 }}>Prio</th>}
                <th style={{ width: 26 }} aria-label="Remove" />
              </tr>
            </thead>
            <tbody>
              {config.processes.map((proc) => (
                <tr key={proc.id}>
                  <td>
                    <span
                      className={`proc-dot proc-${proc.colorIndex % 10}`}
                      aria-hidden="true"
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      className="input input-compact"
                      aria-label={`${proc.name} name`}
                      value={proc.name}
                      onChange={(e) =>
                        updateProcess(proc.id, { name: e.target.value })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      className="input input-compact mono"
                      aria-label={`${proc.name} arrival time`}
                      value={proc.arrival}
                      onChange={(e) =>
                        updateProcess(proc.id, {
                          arrival: Math.max(
                            0,
                            Number.parseInt(e.target.value, 10) || 0,
                          ),
                        })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      className="input input-compact mono"
                      aria-label={`${proc.name} CPU burst`}
                      value={proc.burst}
                      onChange={(e) =>
                        updateProcess(proc.id, {
                          burst: Math.max(
                            1,
                            Number.parseInt(e.target.value, 10) || 1,
                          ),
                        })
                      }
                    />
                  </td>
                  {showPriority && (
                    <td>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        className="input input-compact mono"
                        aria-label={`${proc.name} priority`}
                        value={proc.priority}
                        onChange={(e) =>
                          updateProcess(proc.id, {
                            priority: Math.max(
                              1,
                              Number.parseInt(e.target.value, 10) || 1,
                            ),
                          })
                        }
                      />
                    </td>
                  )}
                  <td>
                    <button
                      type="button"
                      className="btn btn-danger-ghost"
                      onClick={() => removeProcess(proc.id)}
                      aria-label={`Remove ${proc.name}`}
                      title={`Remove ${proc.name}`}
                    >
                      <X size={13} strokeWidth={1.8} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </aside>
  );
}
