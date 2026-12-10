import { describe, expect, it } from 'vitest';
import { PRESETS, cloneConfig } from '../presets';
import { simulate } from '../scheduler';

function presetById(id: string) {
  const found = PRESETS.find((p) => p.id === id);
  if (!found) throw new Error(`Preset ${id} not found`);
  return cloneConfig(found.config);
}

describe('CSOPESY Lecture Slides — CPU Scheduling Engine', () => {
  it('PDF 1 (Slides 3-14): FCFS matches exact timeline and averages', () => {
    const res = simulate(presetById('pdf1-fcfs'));
    expect(res.totalTicks).toBe(23);
    expect(
      res.coreSegments[0].map((s) => `${s.processName}:${s.startTick}-${s.endTick}`),
    ).toEqual(['P1:0-7', 'P2:7-15', 'P3:15-19', 'P4:19-22', 'P5:22-23']);

    expect(res.averages.turnaround).toBeCloseTo(15.2, 2);
    expect(res.averages.waiting).toBeCloseTo(10.6, 2);
  });

  it('PDF 1 (Slides 16-27): Preemptive SJF matches tie-keep-running & averages', () => {
    const res = simulate(presetById('pdf1-sjf-p'));
    expect(res.totalTicks).toBe(23);
    expect(
      res.coreSegments[0].map((s) => `${s.processName}:${s.startTick}-${s.endTick}`),
    ).toEqual([
      'P1:0-2',
      'P3:2-4',
      'P5:4-5',
      'P3:5-7',
      'P4:7-10',
      'P1:10-15',
      'P2:15-23',
    ]);

    // Slide 20: At T=3, P3 (rem 3) continues over newly arrived P4 (rem 3)
    expect(res.snapshots[3].cores[0].processName).toBe('P3');
    expect(res.snapshots[3].readyQueue.map((r) => `${r.name}(${r.remaining})`)).toEqual([
      'P4(3)',
      'P1(5)',
      'P2(8)',
    ]);

    expect(res.averages.turnaround).toBeCloseTo(10.0, 2);
    expect(res.averages.waiting).toBeCloseTo(5.4, 2);
  });

  it('PDF 1 (Slides 28-44): Round Robin (q=3) puts arrivals ahead of preempted process', () => {
    const res = simulate(presetById('pdf1-rr'));
    expect(res.totalTicks).toBe(23);

    // Slide 33: At T=3, P1 slice expires AND P4 arrives -> RQ = [P3(4), P4(3), P1(4)]
    expect(res.snapshots[3].cores[0].processName).toBe('P2');
    expect(res.snapshots[3].readyQueue.map((r) => `${r.name}(${r.remaining})`)).toEqual([
      'P3(4)',
      'P4(3)',
      'P1(4)',
    ]);

    // Slide 44 exact metrics
    const byName = Object.fromEntries(res.processMetrics.map((m) => [m.name, m]));
    expect(byName.P1.turnaround).toBe(21);
    expect(byName.P1.waiting).toBe(14);
    expect(byName.P2.turnaround).toBe(22);
    expect(byName.P2.waiting).toBe(14);
    expect(byName.P3.turnaround).toBe(18);
    expect(byName.P3.waiting).toBe(14);
    expect(byName.P4.turnaround).toBe(9);
    expect(byName.P4.waiting).toBe(6);
    expect(byName.P5.turnaround).toBe(12);
    expect(byName.P5.waiting).toBe(11);
    expect(res.averages.turnaround).toBeCloseTo(16.4, 2);
    expect(res.averages.waiting).toBeCloseTo(11.8, 2);
  });

  it('PDF 1 (Slides 46-56): Preemptive Priority matches Priority > SJF > FCFS tie-breaking', () => {
    const res = simulate(presetById('pdf1-priority-p'));
    expect(res.totalTicks).toBe(15);
    expect(
      res.coreSegments[0].map((s) => `${s.processName}:${s.startTick}-${s.endTick}`),
    ).toEqual([
      'P1:0-1',
      'P2:1-3',
      'P4:3-8',
      'P3:8-11',
      'P5:11-12',
      'P1:12-15',
    ]);

    expect(res.averages.turnaround).toBeCloseTo(7.8, 2);
    expect(res.averages.waiting).toBeCloseTo(4.8, 2);
  });

  it('PDF 1 (Slides 58-72): 2-Core Preemptive SJF matches exact dual-core traces', () => {
    const res = simulate(presetById('pdf1-multicore-sjf'));
    expect(res.totalTicks).toBe(17);

    expect(
      res.coreSegments[0].map((s) => `${s.processName}:${s.startTick}-${s.endTick}`),
    ).toEqual([
      'P1:0-2',
      'P3:2-4',
      'P5:4-5',
      'P3:5-7',
      'P7:7-10',
      'P6:10-17',
    ]);

    expect(
      res.coreSegments[1].map(
        (s) => `${s.processName ?? 'IDLE'}:${s.startTick}-${s.endTick}`,
      ),
    ).toEqual([
      'IDLE:0-1',
      'P2:1-3',
      'P4:3-5',
      'P2:5-9',
      'P1:9-14',
      'IDLE:14-17',
    ]);

    expect(res.averages.turnaround).toBeCloseTo(6.29, 2);
    expect(res.averages.waiting).toBeCloseTo(2.0, 2);
  });

  it('PDF 1 (Slides 74-90): Switching Algorithms (SJF -> RR at T=6) matches slides', () => {
    const res = simulate(presetById('pdf1-switch-sjf-rr'));
    expect(res.totalTicks).toBe(30);

    // Slide 81: At T=6, RR starts with P3, RQ=[P1(5), P2(6), P6(7)]
    expect(res.snapshots[6].activeAlgorithm).toBe('RR');
    expect(res.snapshots[6].cores[0].processName).toBe('P3');
    expect(res.snapshots[6].readyQueue.map((r) => `${r.name}(${r.remaining})`)).toEqual([
      'P1(5)',
      'P2(6)',
      'P6(7)',
    ]);

    expect(res.averages.turnaround).toBeCloseTo(13.86, 2);
    expect(res.averages.waiting).toBeCloseTo(9.57, 2);
  });
});

describe('CSOPESY Lecture Slides — Memory Management Engine', () => {
  it('PDF 2 (Slides 2-25): Paging + Preemptive SJF (No Backing Store)', () => {
    const res = simulate(presetById('pdf2-paging-sjf'));
    expect(res.totalTicks).toBe(21);

    // Slide 4: T=0, P1 gets {3, 8, 0, 2}, free = {4, 6, 1, 9, 7, 5}
    expect(res.snapshots[0].memory.freeFrames).toEqual([4, 6, 1, 9, 7, 5]);

    // Slide 5: T=1, P2 preempts P1 and gets {4, 6, 1, 9}, free = {7, 5}
    expect(res.snapshots[1].cores[0].processName).toBe('P2');
    expect(res.snapshots[1].memory.freeFrames).toEqual([7, 5]);

    // Slide 7: T=3, P4 arrives (rem 2 < P2 rem 3), blocked by lack of free frames -> P2 continues
    expect(res.snapshots[3].cores[0].processName).toBe('P2');
    expect(res.snapshots[3].processStates.p4.status).toBe('WAITING_MEMORY');

    // Slide 10: T=6, P2 finishes -> P4 gets {7, 5, 4, 6}, free = {1, 9}
    expect(res.snapshots[6].cores[0].processName).toBe('P4');
    expect(res.snapshots[6].memory.freeFrames).toEqual([1, 9]);

    // Slide 12: T=8, P4 finishes -> P5 gets {1, 9, 7, 5}, free = {4, 6}
    expect(res.snapshots[8].cores[0].processName).toBe('P5');
    expect(res.snapshots[8].memory.freeFrames).toEqual([4, 6]);

    // Slide 15: T=11, P5 finishes -> P3 gets {4, 6, 1, 9}, free = {7, 5}
    expect(res.snapshots[11].cores[0].processName).toBe('P3');
    expect(res.snapshots[11].memory.freeFrames).toEqual([7, 5]);

    // Slide 25: T=21, all finished, free list = [7, 5, 4, 6, 1, 9, 3, 8, 0, 2]
    expect(res.snapshots[21].isFinished).toBe(true);
    expect(res.snapshots[21].memory.freeFrames).toEqual([7, 5, 4, 6, 1, 9, 3, 8, 0, 2]);
  });

  it('PDF 2 (Slides 26-39): Demand Paging + Round Robin (q=3)', () => {
    const res = simulate(presetById('pdf2-demand-paging-rr'));
    expect(res.totalTicks).toBe(18);

    // Slide 28: T=0, P1 gets {0:6, 1:2, 2:8, 3:0, 4:4}
    expect(
      res.snapshots[0].memory.pageTables.p1.map((e) => e.frameIndex),
    ).toEqual([6, 2, 8, 0, 4]);

    // Slide 34: T=6, P3 loaded; P1[0,1,2] evicted to Backing Store
    expect(res.snapshots[6].cores[0].processName).toBe('P3');
    expect(
      res.snapshots[6].memory.pageTables.p3.map((e) => e.frameIndex),
    ).toEqual([7, 9, 6, 2, 8]);
    expect(
      res.snapshots[6].memory.backingStore.map((b) => `${b.processName}[${b.pageIndex}]`),
    ).toEqual(['P1[0]', 'P1[1]', 'P1[2]']);

    // Slide 35: T=9, P4 loaded; P1[3,4] and P2[0,1,2] evicted
    expect(
      res.snapshots[9].memory.pageTables.p4.map((e) => e.frameIndex),
    ).toEqual([0, 4, 10, 5, 11]);
    expect(
      res.snapshots[9].memory.backingStore.map((b) => `${b.processName}[${b.pageIndex}]`),
    ).toEqual([
      'P1[0]',
      'P1[1]',
      'P1[2]',
      'P1[3]',
      'P1[4]',
      'P2[0]',
      'P2[1]',
      'P2[2]',
    ]);

    // Slide 36: T=12, P4 finishes, P1 swapped back in -> frames {0, 4, 10, 5, 11}
    expect(
      res.snapshots[12].memory.pageTables.p1.map((e) => e.frameIndex),
    ).toEqual([0, 4, 10, 5, 11]);
    expect(
      res.snapshots[12].memory.backingStore.map((b) => `${b.processName}[${b.pageIndex}]`),
    ).toEqual(['P2[0]', 'P2[1]', 'P2[2]']);

    // Slide 37: T=15, P1 finishes, P2 swaps in pages 0,1,2 -> free = [5, 11]
    expect(res.snapshots[15].memory.freeFrames).toEqual([5, 11]);
    expect(res.snapshots[15].memory.backingStore).toEqual([]);

    // Slide 39: T=18, finished -> free = [5, 11, 0, 4, 10, 3, 1, 7, 9, 6, 2, 8]
    expect(res.snapshots[18].memory.freeFrames).toEqual([
      5, 11, 0, 4, 10, 3, 1, 7, 9, 6, 2, 8,
    ]);
  });

  it('2-Core + Demand Paging pins active cores and gracefully idles Core 2 when frames < 2*pages', () => {
    const combined = presetById('combined-2core-demand-paging');
    const res = simulate(combined);
    expect(res.warning).toBeNull();
    expect(res.processMetrics).toHaveLength(5);

    // Every tick where 2 cores run simultaneously must have both processes fully resident & pinned
    for (const snap of res.snapshots) {
      for (const c of snap.cores) {
        if (!c.processId) continue;
        const pt = snap.memory.pageTables[c.processId];
        expect(pt).toBeDefined();
        expect(pt.every((e) => e.valid)).toBe(true);
        const procFrames = snap.memory.frames.filter(
          (f) => f.processId === c.processId,
        );
        expect(procFrames.length).toBe(4);
        expect(procFrames.every((f) => f.pinned)).toBe(true);
      }
    }

    // Tight memory case: 6 frames total, 4 pages/proc -> only 1 core can run at a time
    const tight = cloneConfig(combined);
    tight.memory.totalFrames = 6;
    tight.memory.initialFreeFrames = [0, 1, 2, 3, 4, 5];
    const tightRes = simulate(tight);
    expect(tightRes.warning).toBeNull();
    expect(tightRes.processMetrics).toHaveLength(5);
    // At T=0, CPU 1 runs P1 (pinned 4 frames), only 2 unpinned frames left -> CPU 2 stays idle!
    expect(tightRes.snapshots[0].cores[0].processName).toBe('P1');
    expect(tightRes.snapshots[0].cores[1].processId).toBeNull();
  });
});
