import { describe, expect, it } from 'vitest';
import {
  CSOPESY_PRACTICE_TRANSLATION_PRESET,
  computeAddressTranslation,
} from '../addressTranslation';
import {
  compareAllPageReplacementPolicies,
  simulatePageReplacement,
} from '../pageReplacement';
import { PRESETS, cloneConfig } from '../presets';
import { simulate } from '../scheduler';
import type { DemandReplacementPolicy } from '../types';

describe('CSOPESY Practice Problems PDF — Address Translation', () => {
  it('computes exact Q1–Q5 paging parameters and Q6 hex translations', () => {
    const res = computeAddressTranslation(CSOPESY_PRACTICE_TRANSLATION_PRESET);

    // Q1–Q5
    expect(res.specs.offsetBits).toBe(11);
    expect(res.specs.totalLogicalPages).toBe(65536);
    expect(res.specs.pageNumberBits).toBe(16);
    expect(res.specs.totalPhysicalFrames).toBe(262144);
    expect(res.specs.frameNumberBits).toBe(18);

    // Q6
    expect(
      res.rows.map((r) => ({
        la: r.laHex32,
        p: r.pageHex8,
        d: r.offsetHex16,
        f: r.frameHex8,
        pa: r.paHex32,
        res: r.result,
      })),
    ).toEqual([
      { la: '0x00001004', p: '02', d: '0004', f: '0C', pa: '00006004', res: 'H' },
      { la: '0x00002805', p: '05', d: '0005', f: 'I', pa: 'N/A', res: 'T' },
      { la: '0x00000800', p: '01', d: '0000', f: '14', pa: '0000A000', res: 'H' },
      { la: '0x00003804', p: '07', d: '0004', f: '01', pa: '00000804', res: 'H' },
    ]);
  });
});

describe('Page Replacement Reference-String Engine (FIFO, OPT, LRU, MRU, LFU, Clock)', () => {
  it('matches classic textbook fault counts on 20-reference string (3 frames)', () => {
    const refs = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1];
    expect(simulatePageReplacement(refs, 3, 'FIFO').faults).toBe(15);
    expect(simulatePageReplacement(refs, 3, 'OPT').faults).toBe(9);
    expect(simulatePageReplacement(refs, 3, 'LRU').faults).toBe(12);

    const all = compareAllPageReplacementPolicies(refs, 3);
    expect(all).toHaveLength(6);
    for (const r of all) {
      expect(r.faults + r.hits).toBe(refs.length);
    }
  });

  it("reproduces Belady's Anomaly on FIFO (3 frames -> 9 faults, 4 frames -> 10 faults) while LRU improves", () => {
    const belady = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5];
    expect(simulatePageReplacement(belady, 3, 'FIFO').faults).toBe(9);
    expect(simulatePageReplacement(belady, 4, 'FIFO').faults).toBe(10);

    expect(simulatePageReplacement(belady, 3, 'LRU').faults).toBe(10);
    expect(simulatePageReplacement(belady, 4, 'LRU').faults).toBe(8);
  });

  it('shows MRU outperforming LRU and FIFO on cyclic 4-page loop in 3 frames', () => {
    const loop = [1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4];
    const mru = simulatePageReplacement(loop, 3, 'MRU');
    const lru = simulatePageReplacement(loop, 3, 'LRU');
    const fifo = simulatePageReplacement(loop, 3, 'FIFO');

    expect(lru.faults).toBe(12);
    expect(fifo.faults).toBe(12);
    expect(mru.faults).toBeLessThan(lru.faults);
  });

  it('tracks LFU frequency and Clock second-chance reference bits accurately', () => {
    const refs = [1, 2, 1, 2, 3, 4, 1, 2];
    const lfu = simulatePageReplacement(refs, 3, 'LFU');
    // At T=5 (page 4 arrives), pages 1 & 2 have freq=2, page 3 has freq=1 -> page 3 evicted
    expect(lfu.steps[5].evictedPage).toBe(3);

    const clock = simulatePageReplacement([1, 2, 3, 1, 4], 3, 'CLOCK');
    // At T=4 (page 4 arrives): hand starts at frame 0 (page 1, R=1 -> clears to 0),
    // clears page 2 (R=1->0), clears page 3 (R=1->0), wraps back to frame 0 (page 1, now R=0) -> evicts 1
    expect(clock.steps[4].outcome).toBe('FAULT');
    expect(clock.steps[4].evictedPage).toBe(1);
  });
});

describe('2-Core Demand Paging with Selectable Eviction Policies', () => {
  it('completes cleanly and preserves active-core pinning across all 6 policies', () => {
    const base = PRESETS.find((p) => p.id === 'combined-2core-demand-paging')!;
    const policies: DemandReplacementPolicy[] = [
      'OLDEST_PROCESS',
      'FIFO',
      'LRU',
      'MRU',
      'LFU',
      'CLOCK',
    ];

    for (const policy of policies) {
      const cfg = cloneConfig(base.config);
      cfg.memory.replacementPolicy = policy;
      const res = simulate(cfg);

      expect(res.warning).toBeNull();
      expect(res.processMetrics).toHaveLength(5);

      for (const snap of res.snapshots) {
        for (const core of snap.cores) {
          if (!core.processId) continue;
          const procFrames = snap.memory.frames.filter(
            (f) => f.processId === core.processId,
          );
          expect(procFrames.length).toBe(4);
          expect(procFrames.every((f) => f.pinned)).toBe(true);
        }
      }
    }
  });
});
