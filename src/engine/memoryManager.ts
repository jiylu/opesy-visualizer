import type {
  BackingStoreEntry,
  DemandReplacementPolicy,
  FrameSnapshot,
  MemoryConfig,
  MemorySnapshot,
  PageTableEntry,
  ProcessInput,
  SwappingPolicy,
} from './types';

interface FrameSlot {
  frameIndex: number;
  processId: string | null;
  pageIndex: number | null;
  loadedAt: number;
  loadedSeq: number;
  lastUsedAt: number;
  useCount: number;
  refBit: 0 | 1;
}

export class MemoryManager {
  private readonly config: MemoryConfig;
  private readonly processMap: Map<string, ProcessInput>;
  private readonly processOrder: Map<string, number>;
  private frames: FrameSlot[];
  private freeFrames: number[];
  /** processId -> map of pageIndex -> frameIndex (for pages currently in RAM) */
  private residentPages: Map<string, Map<number, number>>;
  /** Whole-process metadata for SWAPPING mode */
  private processLoadedAt: Map<string, number>;
  private processLoadedSeq: Map<string, number>;
  private processLastUsedAt: Map<string, number>;
  private swappedOutProcesses: string[];
  /** Pages currently sitting in backing store (DEMAND_PAGING) */
  private backingStore: Array<{ processId: string; pageIndex: number }>;
  private pageIns = 0;
  private pageOuts = 0;
  private loadSeqCounter = 0;
  private clockHand = 0;
  private readonly policy: DemandReplacementPolicy;
  private readonly swappingPolicy: SwappingPolicy;

  constructor(config: MemoryConfig, processes: ProcessInput[]) {
    this.config = config;
    this.policy = config.replacementPolicy ?? 'OLDEST_PROCESS';
    this.swappingPolicy = config.swappingPolicy ?? 'OLDEST_WAITING';
    this.processMap = new Map(processes.map((p) => [p.id, p]));
    this.processOrder = new Map(processes.map((p, idx) => [p.id, idx]));

    const total = Math.max(0, Math.floor(config.totalFrames));
    this.frames = Array.from({ length: total }, (_, i) => ({
      frameIndex: i,
      processId: null,
      pageIndex: null,
      loadedAt: -1,
      loadedSeq: 0,
      lastUsedAt: -1,
      useCount: 0,
      refBit: 0,
    }));

    this.freeFrames = this.normalizeInitialFreeFrames(
      total,
      config.initialFreeFrames,
    );
    this.residentPages = new Map();
    this.processLoadedAt = new Map();
    this.processLoadedSeq = new Map();
    this.processLastUsedAt = new Map();
    this.swappedOutProcesses = [];
    this.backingStore = [];
  }

  private normalizeInitialFreeFrames(total: number, provided: number[]): number[] {
    if (total <= 0) return [];
    const seen = new Set<number>();
    const valid: number[] = [];
    for (const f of provided) {
      if (Number.isInteger(f) && f >= 0 && f < total && !seen.has(f)) {
        seen.add(f);
        valid.push(f);
      }
    }
    for (let i = 0; i < total; i++) {
      if (!seen.has(i)) {
        valid.push(i);
      }
    }
    return valid;
  }

  public getFreeFrameCount(): number {
    return this.freeFrames.length;
  }

  public isFullyResident(processId: string): boolean {
    if (this.config.model === 'NONE') return true;
    const pages = this.residentPages.get(processId);
    return (pages?.size ?? 0) >= this.config.pagesPerProcess;
  }

  public getMissingPageIndices(processId: string): number[] {
    if (this.config.model === 'NONE') return [];
    const pages = this.residentPages.get(processId);
    const missing: number[] = [];
    for (let p = 0; p < this.config.pagesPerProcess; p++) {
      if (!pages || !pages.has(p)) {
        missing.push(p);
      }
    }
    return missing;
  }

  /**
   * Checks whether `processId` can be made fully resident without evicting
   * any process in `pinnedProcessIds`.
   */
  public canEnsureLoaded(
    processId: string,
    pinnedProcessIds: Set<string>,
  ): { ok: boolean; reason?: string } {
    if (this.config.model === 'NONE') return { ok: true };

    const missingCount = this.getMissingPageIndices(processId).length;
    if (missingCount === 0) return { ok: true };

    if (this.config.pagesPerProcess > this.config.totalFrames) {
      return {
        ok: false,
        reason: `needs ${this.config.pagesPerProcess} frames, but system only has ${this.config.totalFrames}`,
      };
    }

    if (this.config.model === 'PAGING') {
      if (this.freeFrames.length >= missingCount) {
        return { ok: true };
      }
      return {
        ok: false,
        reason: `needs ${missingCount} free frames (only ${this.freeFrames.length} available)`,
      };
    }

    if (this.config.model === 'SWAPPING') {
      let swappableFrames = 0;
      for (const [pid, pageMap] of this.residentPages.entries()) {
        if (pid === processId || pinnedProcessIds.has(pid)) continue;
        swappableFrames += pageMap.size;
      }
      const totalAvailable = this.freeFrames.length + swappableFrames;
      if (totalAvailable >= missingCount) {
        return { ok: true };
      }
      const pinnedNames = Array.from(pinnedProcessIds)
        .map((id) => this.processMap.get(id)?.name ?? id)
        .join(', ');
      return {
        ok: false,
        reason: `needs ${missingCount} frames; only ${totalAvailable} unpinned frames available (${pinnedNames || 'active core'} pinned)`,
      };
    }

    // DEMAND_PAGING: free frames + frames belonging to non-pinned other processes
    let evictable = 0;
    for (const [pid, pageMap] of this.residentPages.entries()) {
      if (pid === processId || pinnedProcessIds.has(pid)) continue;
      evictable += pageMap.size;
    }

    const totalAvailable = this.freeFrames.length + evictable;
    if (totalAvailable >= missingCount) {
      return { ok: true };
    }

    const pinnedNames = Array.from(pinnedProcessIds)
      .map((id) => this.processMap.get(id)?.name ?? id)
      .join(', ');
    return {
      ok: false,
      reason: `needs ${missingCount} frames; only ${totalAvailable} unpinned frames available (${pinnedNames || 'active core'} pinned)`,
    };
  }

  /** Marks all resident frames of an actively executing process as used at tick `t`. */
  public touchProcess(processId: string, tick: number): void {
    if (this.config.model === 'NONE') return;
    this.processLastUsedAt.set(processId, tick);
    const pageMap = this.residentPages.get(processId);
    if (!pageMap) return;
    for (const frameIdx of pageMap.values()) {
      const slot = this.frames[frameIdx];
      slot.lastUsedAt = tick;
      slot.useCount += 1;
      slot.refBit = 1;
    }
  }

  /**
   * Ensures all pages of `processId` are loaded in RAM.
   * Returns newly allocated frame indices and human-readable event notes.
   */
  public ensureLoaded(
    processId: string,
    pinnedProcessIds: Set<string>,
    tick = 0,
  ): { allocatedFrames: number[]; events: string[] } {
    const events: string[] = [];
    const allocatedFrames: number[] = [];

    if (this.config.model === 'NONE') {
      return { allocatedFrames, events };
    }

    const procName = this.processMap.get(processId)?.name ?? processId;
    const missing = this.getMissingPageIndices(processId);
    if (missing.length === 0) {
      return { allocatedFrames, events };
    }

    let pageMap = this.residentPages.get(processId);
    if (!pageMap) {
      pageMap = new Map();
      this.residentPages.set(processId, pageMap);
    }

    if (this.config.model === 'PAGING') {
      for (const pageIdx of missing) {
        const frameIdx = this.freeFrames.shift();
        if (frameIdx === undefined) break;
        this.frames[frameIdx].processId = processId;
        this.frames[frameIdx].pageIndex = pageIdx;
        this.frames[frameIdx].loadedAt = tick;
        this.frames[frameIdx].loadedSeq = ++this.loadSeqCounter;
        this.frames[frameIdx].lastUsedAt = tick;
        this.frames[frameIdx].useCount = 1;
        this.frames[frameIdx].refBit = 1;
        pageMap.set(pageIdx, frameIdx);
        allocatedFrames.push(frameIdx);
      }
      this.processLoadedAt.set(processId, tick);
      this.processLoadedSeq.set(processId, this.loadSeqCounter);
      this.processLastUsedAt.set(processId, tick);
      events.push(
        `${procName} allocated frames {${allocatedFrames.join(', ')}}`,
      );
      return { allocatedFrames, events };
    }

    if (this.config.model === 'SWAPPING') {
      const wasSwappedOut = this.swappedOutProcesses.includes(processId);
      if (wasSwappedOut) {
        this.swappedOutProcesses = this.swappedOutProcesses.filter(
          (id) => id !== processId,
        );
        this.pageIns += 1;
      }

      // Swap out whole waiting processes until enough free frames exist
      while (this.freeFrames.length < missing.length) {
        const victimPid = this.selectSwappingVictimProcess(
          processId,
          pinnedProcessIds,
        );
        if (!victimPid) {
          throw new Error(
            `Whole-process swapping could not find unpinned victim for ${procName}`,
          );
        }
        const victimName = this.processMap.get(victimPid)?.name ?? victimPid;
        const victimPages = this.residentPages.get(victimPid)!;
        const sortedPages = Array.from(victimPages.keys()).sort((a, b) => a - b);
        const freed: number[] = [];
        for (const pIdx of sortedPages) {
          const fIdx = victimPages.get(pIdx)!;
          this.frames[fIdx].processId = null;
          this.frames[fIdx].pageIndex = null;
          this.frames[fIdx].refBit = 0;
          this.frames[fIdx].useCount = 0;
          this.frames[fIdx].loadedAt = -1;
          this.frames[fIdx].lastUsedAt = -1;
          this.freeFrames.push(fIdx);
          freed.push(fIdx);
        }
        this.residentPages.delete(victimPid);
        const prevLastUsed = this.processLastUsedAt.get(victimPid);
        this.processLoadedAt.delete(victimPid);
        this.processLoadedSeq.delete(victimPid);
        this.processLastUsedAt.delete(victimPid);
        if (!this.swappedOutProcesses.includes(victimPid)) {
          this.swappedOutProcesses.push(victimPid);
        }
        this.pageOuts += 1;

        const reasonTag =
          this.swappingPolicy === 'LRU_PROCESS'
            ? ` [LRU, last used T=${prevLastUsed ?? 0}]`
            : this.swappingPolicy === 'MRU_PROCESS'
              ? ` [MRU, last used T=${prevLastUsed ?? 0}]`
              : this.swappingPolicy === 'FIFO_LOADED'
                ? ' [FIFO]'
                : ' [oldest waiting]';
        events.push(
          `Swapped out ${victimName}${reasonTag} → Backing Store (freed {${freed.join(', ')}})`,
        );
      }

      for (const pageIdx of missing) {
        const frameIdx = this.freeFrames.shift();
        if (frameIdx === undefined) break;
        this.frames[frameIdx].processId = processId;
        this.frames[frameIdx].pageIndex = pageIdx;
        this.frames[frameIdx].loadedAt = tick;
        this.frames[frameIdx].loadedSeq = ++this.loadSeqCounter;
        this.frames[frameIdx].lastUsedAt = tick;
        this.frames[frameIdx].useCount = 1;
        this.frames[frameIdx].refBit = 1;
        pageMap.set(pageIdx, frameIdx);
        allocatedFrames.push(frameIdx);
      }

      this.processLoadedAt.set(processId, tick);
      this.processLoadedSeq.set(processId, this.loadSeqCounter);
      this.processLastUsedAt.set(processId, tick);

      events.push(
        wasSwappedOut
          ? `${procName} swapped back in → frames {${allocatedFrames.join(', ')}}`
          : `${procName} allocated frames {${allocatedFrames.join(', ')}}`,
      );
      return { allocatedFrames, events };
    }

    // DEMAND_PAGING
    const fromFree: number[] = [];
    const swappedInPages: number[] = [];
    const evictedByProcess = new Map<string, { pages: number[]; frames: number[] }>();

    for (const pageIdx of missing) {
      // Remove from backing store if it was previously swapped out
      const bsIndex = this.backingStore.findIndex(
        (e) => e.processId === processId && e.pageIndex === pageIdx,
      );
      if (bsIndex !== -1) {
        this.backingStore.splice(bsIndex, 1);
        this.pageIns += 1;
        swappedInPages.push(pageIdx);
      }

      let frameIdx: number | undefined;
      if (this.freeFrames.length > 0) {
        frameIdx = this.freeFrames.shift()!;
        fromFree.push(frameIdx);
      } else {
        const victim = this.selectVictimPage(processId, pinnedProcessIds);
        if (!victim) {
          throw new Error(
            `Demand paging could not find evictable frame for ${procName}[${pageIdx}]`,
          );
        }
        frameIdx = victim.frameIndex;
        // Evict victim page to backing store
        const victimMap = this.residentPages.get(victim.processId)!;
        victimMap.delete(victim.pageIndex);
        this.frames[frameIdx].processId = null;
        this.frames[frameIdx].pageIndex = null;
        this.frames[frameIdx].refBit = 0;
        this.frames[frameIdx].useCount = 0;

        this.backingStore.push({
          processId: victim.processId,
          pageIndex: victim.pageIndex,
        });
        this.pageOuts += 1;

        let record = evictedByProcess.get(victim.processId);
        if (!record) {
          record = { pages: [], frames: [] };
          evictedByProcess.set(victim.processId, record);
        }
        record.pages.push(victim.pageIndex);
        record.frames.push(frameIdx);
      }

      this.frames[frameIdx].processId = processId;
      this.frames[frameIdx].pageIndex = pageIdx;
      this.frames[frameIdx].loadedAt = tick;
      this.frames[frameIdx].loadedSeq = ++this.loadSeqCounter;
      this.frames[frameIdx].lastUsedAt = tick;
      this.frames[frameIdx].useCount = 1;
      this.frames[frameIdx].refBit = 1;
      pageMap.set(pageIdx, frameIdx);
      allocatedFrames.push(frameIdx);
    }

    // Emit crisp, slide-style narration
    const policyTag =
      this.policy === 'OLDEST_PROCESS' ? '' : ` [${this.policy}]`;
    for (const [victimPid, info] of evictedByProcess.entries()) {
      const vName = this.processMap.get(victimPid)?.name ?? victimPid;
      events.push(
        `Evicted${policyTag} ${vName} page${info.pages.length > 1 ? 's' : ''} [${info.pages.join(', ')}] → Backing Store (freed frames ${info.frames.join(', ')})`,
      );
    }

    if (swappedInPages.length > 0) {
      events.push(
        `${procName} swapped in page${swappedInPages.length > 1 ? 's' : ''} [${swappedInPages.join(', ')}] → frames {${allocatedFrames.join(', ')}}`,
      );
    } else if (allocatedFrames.length > 0) {
      events.push(
        `${procName} loaded ${allocatedFrames.length} pages → frames {${allocatedFrames.join(', ')}}`,
      );
    }

    return { allocatedFrames, events };
  }

  private selectSwappingVictimProcess(
    requestingProcessId: string,
    pinnedProcessIds: Set<string>,
  ): string | null {
    const candidates = Array.from(this.residentPages.entries())
      .filter(
        ([pid, pages]) =>
          pid !== requestingProcessId &&
          !pinnedProcessIds.has(pid) &&
          pages.size > 0,
      )
      .map(([pid]) => pid);

    if (candidates.length === 0) return null;

    candidates.sort((pidA, pidB) => {
      const procA = this.processMap.get(pidA);
      const procB = this.processMap.get(pidB);
      const arrDiff = (procA?.arrival ?? 0) - (procB?.arrival ?? 0);
      const ordDiff =
        (this.processOrder.get(pidA) ?? 0) - (this.processOrder.get(pidB) ?? 0);

      switch (this.swappingPolicy) {
        case 'OLDEST_WAITING':
          return arrDiff || ordDiff;
        case 'FIFO_LOADED':
          return (
            (this.processLoadedSeq.get(pidA) ?? 0) -
              (this.processLoadedSeq.get(pidB) ?? 0) ||
            arrDiff ||
            ordDiff
          );
        case 'LRU_PROCESS':
          return (
            (this.processLastUsedAt.get(pidA) ?? 0) -
              (this.processLastUsedAt.get(pidB) ?? 0) ||
            (this.processLoadedSeq.get(pidA) ?? 0) -
              (this.processLoadedSeq.get(pidB) ?? 0) ||
            arrDiff ||
            ordDiff
          );
        case 'MRU_PROCESS':
          return (
            (this.processLastUsedAt.get(pidB) ?? 0) -
              (this.processLastUsedAt.get(pidA) ?? 0) ||
            (this.processLoadedSeq.get(pidB) ?? 0) -
              (this.processLoadedSeq.get(pidA) ?? 0) ||
            ordDiff
          );
      }
    });

    return candidates[0];
  }

  private selectVictimPage(
    requestingProcessId: string,
    pinnedProcessIds: Set<string>,
  ): { processId: string; pageIndex: number; frameIndex: number } | null {
    if (this.policy === 'OLDEST_PROCESS') {
      return this.selectOldestEvictablePage(requestingProcessId, pinnedProcessIds);
    }

    const evictableFrames = this.frames.filter(
      (f) =>
        f.processId !== null &&
        f.pageIndex !== null &&
        f.processId !== requestingProcessId &&
        !pinnedProcessIds.has(f.processId),
    );
    if (evictableFrames.length === 0) return null;

    if (this.policy === 'CLOCK') {
      const n = this.frames.length;
      for (let step = 0; step < n * 2 + 1; step++) {
        const idx = this.clockHand % n;
        const slot = this.frames[idx];
        this.clockHand = (idx + 1) % n;
        if (
          slot.processId === null ||
          slot.pageIndex === null ||
          slot.processId === requestingProcessId ||
          pinnedProcessIds.has(slot.processId)
        ) {
          continue;
        }
        if (slot.refBit === 1) {
          slot.refBit = 0;
          continue;
        }
        return {
          processId: slot.processId,
          pageIndex: slot.pageIndex,
          frameIndex: slot.frameIndex,
        };
      }
      // Fallback if all refBits were cleared in the sweep
      const first = evictableFrames[0];
      return {
        processId: first.processId!,
        pageIndex: first.pageIndex!,
        frameIndex: first.frameIndex,
      };
    }

    const sorted = [...evictableFrames].sort((a, b) => {
      switch (this.policy) {
        case 'FIFO':
          return a.loadedSeq - b.loadedSeq || a.frameIndex - b.frameIndex;
        case 'LRU':
          return (
            a.lastUsedAt - b.lastUsedAt ||
            (a.pageIndex ?? 0) - (b.pageIndex ?? 0) ||
            a.loadedSeq - b.loadedSeq
          );
        case 'MRU':
          return (
            b.lastUsedAt - a.lastUsedAt ||
            (a.pageIndex ?? 0) - (b.pageIndex ?? 0) ||
            b.loadedSeq - a.loadedSeq
          );
        case 'LFU':
          return (
            a.useCount - b.useCount ||
            a.lastUsedAt - b.lastUsedAt ||
            (a.pageIndex ?? 0) - (b.pageIndex ?? 0) ||
            a.loadedSeq - b.loadedSeq
          );
        default:
          return a.loadedSeq - b.loadedSeq;
      }
    });

    const chosen = sorted[0];
    return {
      processId: chosen.processId!,
      pageIndex: chosen.pageIndex!,
      frameIndex: chosen.frameIndex,
    };
  }

  private selectOldestEvictablePage(
    requestingProcessId: string,
    pinnedProcessIds: Set<string>,
  ): { processId: string; pageIndex: number; frameIndex: number } | null {
    // Oldest process = smallest arrival time, tie-broken by input order
    const candidates = Array.from(this.residentPages.entries())
      .filter(
        ([pid, pages]) =>
          pid !== requestingProcessId &&
          !pinnedProcessIds.has(pid) &&
          pages.size > 0,
      )
      .sort(([pidA], [pidB]) => {
        const procA = this.processMap.get(pidA);
        const procB = this.processMap.get(pidB);
        const arrDiff = (procA?.arrival ?? 0) - (procB?.arrival ?? 0);
        if (arrDiff !== 0) return arrDiff;
        return (
          (this.processOrder.get(pidA) ?? 0) -
          (this.processOrder.get(pidB) ?? 0)
        );
      });

    if (candidates.length === 0) return null;
    const [victimPid, victimPages] = candidates[0];
    // Evict in ascending order of page ID (0, 1, 2, ...)
    const sortedPages = Array.from(victimPages.keys()).sort((a, b) => a - b);
    const pageIndex = sortedPages[0];
    const frameIndex = victimPages.get(pageIndex)!;
    return { processId: victimPid, pageIndex, frameIndex };
  }

  /**
   * Reclaims all frames held by `processId` in ascending page ID order,
   * appending them to the tail of the free-frame queue.
   */
  public reclaim(processId: string): string | null {
    if (this.config.model === 'NONE') return null;

    const procName = this.processMap.get(processId)?.name ?? processId;
    const pageMap = this.residentPages.get(processId);
    const reclaimed: number[] = [];

    if (pageMap && pageMap.size > 0) {
      const sortedPages = Array.from(pageMap.keys()).sort((a, b) => a - b);
      for (const pageIdx of sortedPages) {
        const frameIdx = pageMap.get(pageIdx)!;
        this.frames[frameIdx].processId = null;
        this.frames[frameIdx].pageIndex = null;
        this.frames[frameIdx].refBit = 0;
        this.frames[frameIdx].useCount = 0;
        this.frames[frameIdx].loadedAt = -1;
        this.frames[frameIdx].lastUsedAt = -1;
        this.freeFrames.push(frameIdx);
        reclaimed.push(frameIdx);
      }
      this.residentPages.delete(processId);
    }

    this.processLoadedAt.delete(processId);
    this.processLoadedSeq.delete(processId);
    this.processLastUsedAt.delete(processId);
    this.swappedOutProcesses = this.swappedOutProcesses.filter(
      (id) => id !== processId,
    );

    // Clear any backing store pages for this finished process
    this.backingStore = this.backingStore.filter(
      (e) => e.processId !== processId,
    );

    if (reclaimed.length === 0) return null;
    return `${procName} finished · reclaimed frames {${reclaimed.join(', ')}} to free list`;
  }

  public snapshot(
    pinnedProcessIds: Set<string>,
    justAllocatedFrames: Set<number>,
  ): MemorySnapshot {
    const frames: FrameSnapshot[] = this.frames.map((slot) => {
      const proc = slot.processId ? this.processMap.get(slot.processId) : null;
      return {
        frameIndex: slot.frameIndex,
        processId: slot.processId,
        processName: proc?.name ?? null,
        colorIndex: proc?.colorIndex ?? null,
        pageIndex: slot.pageIndex,
        pinned: slot.processId ? pinnedProcessIds.has(slot.processId) : false,
        justAllocated: justAllocatedFrames.has(slot.frameIndex),
      };
    });

    const pageTables: Record<string, PageTableEntry[]> = {};
    for (const [pid, pageMap] of this.residentPages.entries()) {
      const hasInBacking = this.backingStore.some((b) => b.processId === pid);
      if (pageMap.size === 0 && !hasInBacking) continue;
      const entries: PageTableEntry[] = [];
      for (let p = 0; p < this.config.pagesPerProcess; p++) {
        const f = pageMap.get(p);
        entries.push({
          pageIndex: p,
          frameIndex: f ?? null,
          valid: f !== undefined,
        });
      }
      pageTables[pid] = entries;
    }

    // Also include processes whose pages are ALL in the backing store
    for (const bs of this.backingStore) {
      if (!pageTables[bs.processId]) {
        const entries: PageTableEntry[] = [];
        for (let p = 0; p < this.config.pagesPerProcess; p++) {
          entries.push({ pageIndex: p, frameIndex: null, valid: false });
        }
        pageTables[bs.processId] = entries;
      }
    }

    const backingStore: BackingStoreEntry[] = this.backingStore.map((b) => {
      const proc = this.processMap.get(b.processId);
      return {
        processId: b.processId,
        processName: proc?.name ?? b.processId,
        colorIndex: proc?.colorIndex ?? 0,
        pageIndex: b.pageIndex,
      };
    });

    const processLastUsed: Record<string, number> = {};
    for (const [pid, tUsed] of this.processLastUsedAt.entries()) {
      processLastUsed[pid] = tUsed;
    }

    const swappedOutProcesses = this.swappedOutProcesses.map((pid) => {
      const proc = this.processMap.get(pid);
      return {
        processId: pid,
        processName: proc?.name ?? pid,
        colorIndex: proc?.colorIndex ?? 0,
      };
    });

    return {
      model: this.config.model,
      frames,
      freeFrames: [...this.freeFrames],
      pageTables,
      processLastUsed,
      swappedOutProcesses,
      backingStore,
      pageIns: this.pageIns,
      pageOuts: this.pageOuts,
    };
  }
}
