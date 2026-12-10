import { Plus, RotateCcw, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CSOPESY_PRACTICE_TRANSLATION_PRESET,
  computeAddressTranslation,
  formatBytesPowerOfTwo,
  parseHexOrDec,
  type AddressTranslationConfig,
} from '../engine/addressTranslation';

function cloneTranslationConfig(
  cfg: AddressTranslationConfig,
): AddressTranslationConfig {
  return {
    ...cfg,
    pageTable: cfg.pageTable.map((r) => ({ ...r })),
    logicalAddresses: [...cfg.logicalAddresses],
  };
}

const LOGICAL_BIT_OPTIONS = [16, 18, 20, 22, 24, 26, 27, 28, 30, 32];
const PHYSICAL_BIT_OPTIONS = [16, 18, 20, 22, 24, 26, 28, 29, 30, 32];
const PAGE_BIT_OPTIONS = [8, 9, 10, 11, 12, 13, 14, 16];

export function AddressTranslationView() {
  const [config, setConfig] = useState<AddressTranslationConfig>(() =>
    cloneTranslationConfig(CSOPESY_PRACTICE_TRANSLATION_PRESET),
  );
  const [selectedRowIdx, setSelectedRowIdx] = useState<number>(0);

  const result = useMemo(() => computeAddressTranslation(config), [config]);
  const { specs, rows } = result;
  const activeRow = rows[Math.min(selectedRowIdx, Math.max(0, rows.length - 1))];

  const updatePageRow = (
    idx: number,
    patch: Partial<{ pageNumber: number; frameNumber: number; valid: boolean }>,
  ) => {
    setConfig((prev) => ({
      ...prev,
      pageTable: prev.pageTable.map((r, i) =>
        i === idx ? { ...r, ...patch } : r,
      ),
    }));
  };

  const addPageRow = () => {
    setConfig((prev) => {
      const maxP = prev.pageTable.reduce(
        (m, r) => Math.max(m, r.pageNumber),
        -1,
      );
      return {
        ...prev,
        pageTable: [
          ...prev.pageTable,
          { pageNumber: maxP + 1, frameNumber: 0x02, valid: true },
        ],
      };
    });
  };

  const removePageRow = (idx: number) => {
    setConfig((prev) => ({
      ...prev,
      pageTable: prev.pageTable.filter((_, i) => i !== idx),
    }));
  };

  const updateAddress = (idx: number, val: string) => {
    setConfig((prev) => ({
      ...prev,
      logicalAddresses: prev.logicalAddresses.map((a, i) =>
        i === idx ? val : a,
      ),
    }));
  };

  const addAddress = () => {
    setConfig((prev) => ({
      ...prev,
      logicalAddresses: [...prev.logicalAddresses, '0x00000000'],
    }));
  };

  const removeAddress = (idx: number) => {
    setConfig((prev) => ({
      ...prev,
      logicalAddresses: prev.logicalAddresses.filter((_, i) => i !== idx),
    }));
  };

  return (
    <div className="workspace">
      <aside className="sidebar" aria-label="Address translation configuration">
        {/* System Specifications */}
        <section className="sidebar-section">
          <div className="section-heading">
            <span>System Specifications</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ height: 24, padding: '0 6px', fontSize: 11.5 }}
              onClick={() => {
                setConfig(
                  cloneTranslationConfig(CSOPESY_PRACTICE_TRANSLATION_PRESET),
                );
                setSelectedRowIdx(0);
              }}
              title="Reset to CSOPESY Practice Problem"
            >
              <RotateCcw size={11} strokeWidth={1.7} />
              Practice preset
            </button>
          </div>

          <div className="field">
            <label htmlFor="la-space-select" className="field-label">
              Logical Address Space
            </label>
            <select
              id="la-space-select"
              className="select mono"
              value={config.logicalSpaceBits}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  logicalSpaceBits: Number.parseInt(e.target.value, 10),
                }))
              }
            >
              {LOGICAL_BIT_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {formatBytesPowerOfTwo(b)} (2^{b} bytes)
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="pa-space-select" className="field-label">
              Physical Memory Size
            </label>
            <select
              id="pa-space-select"
              className="select mono"
              value={config.physicalSpaceBits}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  physicalSpaceBits: Number.parseInt(e.target.value, 10),
                }))
              }
            >
              {PHYSICAL_BIT_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {formatBytesPowerOfTwo(b)} (2^{b} bytes)
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="page-size-select" className="field-label">
              Page / Frame Size
            </label>
            <select
              id="page-size-select"
              className="select mono"
              value={config.pageSizeBits}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  pageSizeBits: Number.parseInt(e.target.value, 10),
                }))
              }
            >
              {PAGE_BIT_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {formatBytesPowerOfTwo(b)} (2^{b} bytes)
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Editable Page Table */}
        <section className="sidebar-section">
          <div className="section-heading">
            <span>Page Table ({config.pageTable.length})</span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={addPageRow}
            >
              <Plus size={13} strokeWidth={1.8} />
              Add
            </button>
          </div>

          <table className="proc-table">
            <thead>
              <tr>
                <th style={{ width: 62 }}>Page</th>
                <th>Frame (Hex)</th>
                <th style={{ width: 46 }}>Bit</th>
                <th style={{ width: 26 }} aria-label="Remove" />
              </tr>
            </thead>
            <tbody>
              {config.pageTable.map((row, idx) => (
                <tr key={idx}>
                  <td>
                    <input
                      type="number"
                      min={0}
                      className="input input-compact mono"
                      aria-label={`Page number row ${idx}`}
                      value={row.pageNumber}
                      onChange={(e) =>
                        updatePageRow(idx, {
                          pageNumber: Math.max(
                            0,
                            Number.parseInt(e.target.value, 10) || 0,
                          ),
                        })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      className="input input-compact mono"
                      aria-label={`Frame hex for page ${row.pageNumber}`}
                      value={`0x${row.frameNumber
                        .toString(16)
                        .toUpperCase()
                        .padStart(2, '0')}`}
                      onChange={(e) => {
                        const parsed = parseHexOrDec(e.target.value);
                        if (parsed !== null) {
                          updatePageRow(idx, { frameNumber: parsed });
                        }
                      }}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`btn btn-sm mono ${
                        row.valid ? '' : 'is-invalid-bit-btn'
                      }`}
                      style={{ width: 38, height: 27, padding: 0 }}
                      onClick={() => updatePageRow(idx, { valid: !row.valid })}
                      title={
                        row.valid
                          ? 'Valid (in memory) — click to mark Invalid'
                          : 'Invalid (page fault) — click to mark Valid'
                      }
                    >
                      {row.valid ? 'V' : 'I'}
                    </button>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-danger-ghost"
                      onClick={() => removePageRow(idx)}
                      aria-label={`Remove page ${row.pageNumber}`}
                    >
                      <X size={13} strokeWidth={1.8} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Logical Addresses */}
        <section className="sidebar-section">
          <div className="section-heading">
            <span>Logical Addresses (Hex)</span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={addAddress}
            >
              <Plus size={13} strokeWidth={1.8} />
              Add
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {config.logicalAddresses.map((addr, idx) => (
              <div key={idx} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input
                  type="text"
                  className="input input-compact mono"
                  aria-label={`Logical address ${idx + 1}`}
                  value={addr}
                  onChange={(e) => updateAddress(idx, e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-danger-ghost"
                  onClick={() => removeAddress(idx)}
                  aria-label={`Remove address ${addr}`}
                >
                  <X size={13} strokeWidth={1.8} />
                </button>
              </div>
            ))}
          </div>
        </section>
      </aside>

      <main className="main-stage">
        <div className="stage-content">
          {/* Derived Memory Parameters */}
          <section className="stage-panel" aria-label="Derived paging parameters">
            <div className="panel-header">
              <h2 className="panel-title">Derived Paging Parameters</h2>
              <span className="panel-meta mono">
                LA {specs.logicalSpaceLabel} · RAM {specs.physicalSpaceLabel} ·
                Page {specs.pageSizeLabel}
              </span>
            </div>

            <div className="spec-strip">
              <div className="spec-cell">
                <span className="spec-label">Offset bits (d)</span>
                <span className="spec-value mono">{specs.offsetBits} bits</span>
                <span className="spec-formula mono">
                  log₂(2^{specs.offsetBits}) = {specs.offsetBits}
                </span>
              </div>
              <div className="spec-cell">
                <span className="spec-label">Total Logical Pages</span>
                <span className="spec-value mono">
                  {specs.totalLogicalPages.toLocaleString()}
                </span>
                <span className="spec-formula mono">
                  2^{config.logicalSpaceBits} / 2^{specs.offsetBits} = 2^
                  {specs.pageNumberBits}
                </span>
              </div>
              <div className="spec-cell">
                <span className="spec-label">Page Number bits (p)</span>
                <span className="spec-value mono">
                  {specs.pageNumberBits} bits
                </span>
                <span className="spec-formula mono">
                  p + d = {specs.pageNumberBits} + {specs.offsetBits} ={' '}
                  {config.logicalSpaceBits}
                </span>
              </div>
              <div className="spec-cell">
                <span className="spec-label">Total Physical Frames</span>
                <span className="spec-value mono">
                  {specs.totalPhysicalFrames.toLocaleString()}
                </span>
                <span className="spec-formula mono">
                  2^{config.physicalSpaceBits} / 2^{specs.offsetBits} = 2^
                  {specs.frameNumberBits}
                </span>
              </div>
              <div className="spec-cell">
                <span className="spec-label">Frame Number bits (f)</span>
                <span className="spec-value mono">
                  {specs.frameNumberBits} bits
                </span>
                <span className="spec-formula mono">
                  f + d = {specs.frameNumberBits} + {specs.offsetBits} ={' '}
                  {config.physicalSpaceBits}
                </span>
              </div>
            </div>
          </section>

          {/* Translation Table */}
          <section className="stage-panel" aria-label="Logical to physical translation results">
            <div className="panel-header">
              <h2 className="panel-title">
                Logical → Physical Address Translation
              </h2>
              <span className="panel-meta">
                Click any row to inspect binary bit-split below
              </span>
            </div>

            <div className="metrics-table-wrap">
              <table className="metrics-table tabular">
                <thead>
                  <tr>
                    <th>Logical Address (32-bit Hex)</th>
                    <th className="metrics-num">Page (P)</th>
                    <th className="metrics-num">Offset (d)</th>
                    <th className="metrics-num">Frame (F)</th>
                    <th className="metrics-num">Physical Address (PA)</th>
                    <th className="metrics-num">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => (
                    <tr
                      key={`${row.rawInput}-${idx}`}
                      className={`clickable-row ${
                        idx === selectedRowIdx ? 'is-selected-row' : ''
                      }`}
                      onClick={() => setSelectedRowIdx(idx)}
                    >
                      <td className="mono">
                        <strong>{row.laHex32}</strong>
                      </td>
                      <td className="metrics-num mono">{row.pageHex8}</td>
                      <td className="metrics-num mono">{row.offsetHex16}</td>
                      <td className="metrics-num mono">{row.frameHex8}</td>
                      <td className="metrics-num mono">{row.paHex32}</td>
                      <td className="metrics-num mono">
                        <span
                          className={`result-pill ${
                            row.result === 'H' ? 'is-hit' : 'is-trap'
                          }`}
                        >
                          {row.result === 'H' ? 'H (Hit)' : 'T (Trap)'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Step-by-Step Binary Split Inspector */}
          {activeRow && (
            <section className="stage-panel" aria-label="Binary bit-split inspector">
              <div className="panel-header">
                <h2 className="panel-title">
                  Bit-Split Breakdown —{' '}
                  <span className="mono">{activeRow.laHex32}</span>
                </h2>
                <span className="panel-meta">{activeRow.statusNote}</span>
              </div>

              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="bitsplit-row">
                  <div className="bitsplit-box proc-0">
                    <span className="bitsplit-title">
                      Upper bits → Page Number (P)
                    </span>
                    <span className="bitsplit-bin mono">{activeRow.pBinary}</span>
                    <span className="bitsplit-hex mono">
                      Hex: {activeRow.pageHex8} (dec {activeRow.pageNumber})
                    </span>
                  </div>

                  <div className="bitsplit-box proc-1">
                    <span className="bitsplit-title">
                      Lower {specs.offsetBits} bits → Offset (d)
                    </span>
                    <span className="bitsplit-bin mono">{activeRow.dBinary}</span>
                    <span className="bitsplit-hex mono">
                      Hex: {activeRow.offsetHex16} (dec {activeRow.offset})
                    </span>
                  </div>

                  <div
                    className={`bitsplit-box ${
                      activeRow.result === 'H' ? 'proc-4' : 'is-trap-box'
                    }`}
                  >
                    <span className="bitsplit-title">
                      Physical Address (PA = F ‖ d)
                    </span>
                    <span className="bitsplit-bin mono">
                      {activeRow.paBinaryGrouped}
                    </span>
                    <span className="bitsplit-hex mono">
                      {activeRow.result === 'H'
                        ? `Hex: ${activeRow.paHex32} (Frame ${activeRow.frameHex8})`
                        : 'N/A — Page Fault Trap (Invalid bit I)'}
                    </span>
                  </div>
                </div>

                <div className="narration-strip">
                  <span className="narration-tick mono">Decimal Check</span>
                  <span className="mono" style={{ fontSize: 12.5 }}>
                    {activeRow.decimalCheck}
                  </span>
                </div>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
