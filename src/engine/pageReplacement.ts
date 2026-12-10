export type PageReplacementAlgorithm =
  | 'FIFO'
  | 'OPT'
  | 'LRU'
  | 'MRU'
  | 'LFU'
  | 'CLOCK';

export const PAGE_REPLACEMENT_LABELS: Record<PageReplacementAlgorithm, string> = {
  FIFO: 'FIFO (First-In, First-Out)',
  OPT: 'Optimal (Belady MIN)',
  LRU: 'LRU (Least Recently Used)',
  MRU: 'MRU (Most Recently Used)',
  LFU: 'LFU (Least Frequently Used)',
  CLOCK: 'Second-Chance (Clock)',
};

export const PAGE_REPLACEMENT_SHORT: Record<PageReplacementAlgorithm, string> = {
  FIFO: 'FIFO',
  OPT: 'Optimal',
  LRU: 'LRU',
  MRU: 'MRU',
  LFU: 'LFU',
  CLOCK: 'Clock',
};

export const PAGE_REPLACEMENT_RULES: Record<PageReplacementAlgorithm, string> = {
  FIFO: 'Evicts the page that has been in memory the longest.',
  OPT: 'Evicts the page that will not be used for the longest time in the future.',
  LRU: 'Evicts the page that has not been referenced for the longest time.',
  MRU: 'Evicts the page that was most recently referenced (useful for cyclic loops).',
  LFU: 'Evicts the page with the lowest reference count (tie-break: oldest loaded).',
  CLOCK: 'Circular hand clears R=1 for a second chance and evicts the first R=0 frame.',
};

export interface PageFrameCell {
  frameIndex: number;
  page: number | null;
  refBit: 0 | 1;
  frequency: number;
  lastUsedAt: number;
  loadedAt: number;
  isHit: boolean;
  isNew: boolean;
}

export interface PageReplacementStep {
  tick: number;
  page: number;
  outcome: 'HIT' | 'FAULT';
  targetFrame: number;
  evictedPage: number | null;
  clockHandAfter: number;
  frames: PageFrameCell[];
  note: string;
}

export interface PageReplacementResult {
  algorithm: PageReplacementAlgorithm;
  frameCount: number;
  references: number[];
  steps: PageReplacementStep[];
  faults: number;
  hits: number;
  faultRate: number;
  hitRate: number;
}

export interface PageReplacementPreset {
  id: string;
  label: string;
  description: string;
  frameCount: number;
  references: number[];
  defaultAlgorithm: PageReplacementAlgorithm;
}

export const PAGE_REPLACEMENT_PRESETS: PageReplacementPreset[] = [
  {
    id: 'silberschatz-classic',
    label: 'Classic Textbook String (3 frames)',
    description: '20 references · FIFO 15 faults, LRU 12 faults, Optimal 9 faults',
    frameCount: 3,
    references: [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1],
    defaultAlgorithm: 'LRU',
  },
  {
    id: 'belady-3',
    label: "Belady's Anomaly — 3 Frames",
    description: '12 references · FIFO gets 9 faults at 3 frames (compare with 4 frames!)',
    frameCount: 3,
    references: [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5],
    defaultAlgorithm: 'FIFO',
  },
  {
    id: 'belady-4',
    label: "Belady's Anomaly — 4 Frames",
    description: 'Same 12 references · FIFO faults increase to 10 at 4 frames',
    frameCount: 4,
    references: [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5],
    defaultAlgorithm: 'FIFO',
  },
  {
    id: 'mru-cyclic-loop',
    label: 'Cyclic Loop (MRU Advantage)',
    description: '12 references (1..4 loop in 3 frames) · MRU beats LRU & FIFO',
    frameCount: 3,
    references: [1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4],
    defaultAlgorithm: 'MRU',
  },
  {
    id: 'lfu-locality',
    label: 'Hot-Page Locality (LFU & Clock)',
    description: '14 references · Pages 1 & 2 accessed repeatedly amidst cold pages',
    frameCount: 3,
    references: [1, 2, 1, 2, 3, 4, 1, 2, 5, 1, 2, 6, 1, 2],
    defaultAlgorithm: 'LFU',
  },
];

interface InternalSlot {
  frameIndex: number;
  page: number | null;
  loadedAt: number;
  lastUsedAt: number;
  frequency: number;
  refBit: 0 | 1;
}

export function simulatePageReplacement(
  references: number[],
  frameCount: number,
  algorithm: PageReplacementAlgorithm,
): PageReplacementResult {
  const safeFrames = Math.max(1, Math.min(12, Math.floor(frameCount || 1)));
  const slots: InternalSlot[] = Array.from({ length: safeFrames }, (_, i) => ({
    frameIndex: i,
    page: null,
    loadedAt: -1,
    lastUsedAt: -1,
    frequency: 0,
    refBit: 0,
  }));

  const steps: PageReplacementStep[] = [];
  let clockHand = 0;
  let faults = 0;
  let hits = 0;

  for (let t = 0; t < references.length; t++) {
    const page = references[t];
    const hitSlot = slots.find((s) => s.page === page);

    if (hitSlot) {
      hits += 1;
      hitSlot.lastUsedAt = t;
      hitSlot.frequency += 1;
      hitSlot.refBit = 1;

      steps.push({
        tick: t,
        page,
        outcome: 'HIT',
        targetFrame: hitSlot.frameIndex,
        evictedPage: null,
        clockHandAfter: clockHand,
        frames: slots.map((s) => ({
          frameIndex: s.frameIndex,
          page: s.page,
          refBit: s.refBit,
          frequency: s.frequency,
          lastUsedAt: s.lastUsedAt,
          loadedAt: s.loadedAt,
          isHit: s.frameIndex === hitSlot.frameIndex,
          isNew: false,
        })),
        note: `Page ${page} is already in Frame ${hitSlot.frameIndex} — Hit`,
      });
      continue;
    }

    // Page Fault
    faults += 1;
    let targetSlot: InternalSlot;
    let evictedPage: number | null = null;
    let reason = '';

    const emptySlot = slots.find((s) => s.page === null);
    if (emptySlot) {
      targetSlot = emptySlot;
      if (algorithm === 'CLOCK') {
        clockHand = (emptySlot.frameIndex + 1) % safeFrames;
      }
      reason = `Loaded page ${page} into free Frame ${emptySlot.frameIndex}`;
    } else {
      // Need replacement
      if (algorithm === 'CLOCK') {
        let chosen: InternalSlot | null = null;
        const cleared: number[] = [];
        for (let step = 0; step < safeFrames * 2 + 1; step++) {
          const idx = clockHand % safeFrames;
          const candidate = slots[idx];
          clockHand = (idx + 1) % safeFrames;
          if (candidate.refBit === 1) {
            candidate.refBit = 0;
            cleared.push(candidate.page!);
          } else {
            chosen = candidate;
            break;
          }
        }
        targetSlot = chosen ?? slots[0];
        evictedPage = targetSlot.page;
        reason =
          cleared.length > 0
            ? `Second chance given to [${cleared.join(', ')}]; evicted page ${evictedPage} (R=0) from Frame ${targetSlot.frameIndex}`
            : `Evicted page ${evictedPage} (R=0) from Frame ${targetSlot.frameIndex}`;
      } else if (algorithm === 'OPT') {
        let farthestNext = -1;
        let chosen = slots[0];
        for (const s of slots) {
          let nextUse = Infinity;
          for (let future = t + 1; future < references.length; future++) {
            if (references[future] === s.page) {
              nextUse = future;
              break;
            }
          }
          if (
            nextUse > farthestNext ||
            (nextUse === farthestNext && s.loadedAt < chosen.loadedAt)
          ) {
            farthestNext = nextUse;
            chosen = s;
          }
        }
        targetSlot = chosen;
        evictedPage = targetSlot.page;
        reason =
          farthestNext === Infinity
            ? `Evicted page ${evictedPage} (never used again) from Frame ${targetSlot.frameIndex}`
            : `Evicted page ${evictedPage} (next used at T=${farthestNext}) from Frame ${targetSlot.frameIndex}`;
      } else if (algorithm === 'FIFO') {
        targetSlot = [...slots].sort(
          (a, b) => a.loadedAt - b.loadedAt || a.frameIndex - b.frameIndex,
        )[0];
        evictedPage = targetSlot.page;
        reason = `Evicted oldest loaded page ${evictedPage} (loaded at T=${targetSlot.loadedAt}) from Frame ${targetSlot.frameIndex}`;
      } else if (algorithm === 'LRU') {
        targetSlot = [...slots].sort(
          (a, b) => a.lastUsedAt - b.lastUsedAt || a.loadedAt - b.loadedAt,
        )[0];
        evictedPage = targetSlot.page;
        reason = `Evicted least recently used page ${evictedPage} (last used at T=${targetSlot.lastUsedAt}) from Frame ${targetSlot.frameIndex}`;
      } else if (algorithm === 'MRU') {
        targetSlot = [...slots].sort(
          (a, b) => b.lastUsedAt - a.lastUsedAt || b.loadedAt - a.loadedAt,
        )[0];
        evictedPage = targetSlot.page;
        reason = `Evicted most recently used page ${evictedPage} (last used at T=${targetSlot.lastUsedAt}) from Frame ${targetSlot.frameIndex}`;
      } else {
        // LFU (tie-break: oldest loaded FIFO)
        targetSlot = [...slots].sort(
          (a, b) => a.frequency - b.frequency || a.loadedAt - b.loadedAt,
        )[0];
        evictedPage = targetSlot.page;
        reason = `Evicted least frequently used page ${evictedPage} (count ${targetSlot.frequency}) from Frame ${targetSlot.frameIndex}`;
      }
    }

    targetSlot.page = page;
    targetSlot.loadedAt = t;
    targetSlot.lastUsedAt = t;
    targetSlot.frequency = 1;
    targetSlot.refBit = 1;

    steps.push({
      tick: t,
      page,
      outcome: 'FAULT',
      targetFrame: targetSlot.frameIndex,
      evictedPage,
      clockHandAfter: clockHand,
      frames: slots.map((s) => ({
        frameIndex: s.frameIndex,
        page: s.page,
        refBit: s.refBit,
        frequency: s.frequency,
        lastUsedAt: s.lastUsedAt,
        loadedAt: s.loadedAt,
        isHit: false,
        isNew: s.frameIndex === targetSlot.frameIndex,
      })),
      note: reason,
    });
  }

  const total = references.length;
  return {
    algorithm,
    frameCount: safeFrames,
    references,
    steps,
    faults,
    hits,
    faultRate: total > 0 ? (faults / total) * 100 : 0,
    hitRate: total > 0 ? (hits / total) * 100 : 0,
  };
}

export const ALL_PAGE_REPLACEMENT_ALGORITHMS: PageReplacementAlgorithm[] = [
  'FIFO',
  'OPT',
  'LRU',
  'MRU',
  'LFU',
  'CLOCK',
];

export function compareAllPageReplacementPolicies(
  references: number[],
  frameCount: number,
): PageReplacementResult[] {
  return ALL_PAGE_REPLACEMENT_ALGORITHMS.map((algo) =>
    simulatePageReplacement(references, frameCount, algo),
  );
}
