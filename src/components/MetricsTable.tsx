import { useState } from 'react';
import type { SimulationResult } from '../engine/types';

interface MetricsTableProps {
  result: SimulationResult;
}

function fmtAvg(n: number): string {
  return n.toFixed(2);
}

export function MetricsTable({ result }: MetricsTableProps) {
  const [showFormulas, setShowFormulas] = useState(false);

  if (result.processMetrics.length === 0) return null;

  return (
    <section className="stage-panel" aria-label="Scheduling metrics">
      <div className="panel-header">
        <h2 className="panel-title">Process Metrics</h2>

        <div className="panel-meta">
          <label className="toggle-row" style={{ gap: 6 }}>
            <input
              type="checkbox"
              className="toggle-checkbox"
              checked={showFormulas}
              onChange={(e) => setShowFormulas(e.target.checked)}
            />
            <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
              Show computation formulas
            </span>
          </label>
        </div>
      </div>

      <div className="metrics-table-wrap">
        <table className="metrics-table tabular">
          <thead>
            <tr>
              <th>Process</th>
              <th className="metrics-num">Arrival</th>
              <th className="metrics-num">Burst</th>
              <th className="metrics-num">Start</th>
              <th className="metrics-num">Finish</th>
              <th className="metrics-num">Turnaround</th>
              <th className="metrics-num">Waiting</th>
              <th className="metrics-num">Response</th>
            </tr>
          </thead>
          <tbody>
            {result.processMetrics.map((m) => (
              <tr key={m.processId}>
                <td>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                    <span
                      className={`proc-dot proc-${m.colorIndex % 10}`}
                      aria-hidden="true"
                    />
                    <strong className="mono">{m.name}</strong>
                  </span>
                </td>
                <td className="metrics-num mono">{m.arrival}</td>
                <td className="metrics-num mono">{m.burst}</td>
                <td className="metrics-num mono">{m.start}</td>
                <td className="metrics-num mono">{m.finish}</td>
                <td className="metrics-num mono">
                  {m.turnaround}
                  {showFormulas && (
                    <span className="formula-text">
                      ({m.finish}−{m.arrival})
                    </span>
                  )}
                </td>
                <td className="metrics-num mono">
                  {m.waiting}
                  {showFormulas && (
                    <span className="formula-text">
                      ({m.turnaround}−{m.burst})
                    </span>
                  )}
                </td>
                <td className="metrics-num mono">
                  {m.response}
                  {showFormulas && (
                    <span className="formula-text">
                      ({m.start}−{m.arrival})
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={5}>Average</td>
              <td className="metrics-num mono" style={{ color: 'var(--accent)' }}>
                {fmtAvg(result.averages.turnaround)}
              </td>
              <td className="metrics-num mono" style={{ color: 'var(--accent)' }}>
                {fmtAvg(result.averages.waiting)}
              </td>
              <td className="metrics-num mono" style={{ color: 'var(--ink-secondary)' }}>
                {fmtAvg(result.averages.response)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
