import { MemoryManager } from './memoryManager';
import {
  ALGORITHM_SHORT_LABELS,
  type CoreTickState,
  type ProcessInput,
  type ProcessMetric,
  type ProcessTickState,
  type ReadyQueueEntry,
  type SchedulingAlgorithm,
  type SimulationConfig,
  type SimulationResult,
  type TickSnapshot,
  type TimelineSegment,
} from './types';

interface RuntimeProcess {
  input: ProcessInput;
  order: number;
  remaining: number;
  startTick: number | null;
  finishTick: number | null;
  arrived: boolean;
}

interface CoreSlot {
  coreId: number;
  processId: string | null;
  sliceUsed: number;
}

const MAX_SIMULATION_TICKS = 500;

function compareForAlgorithm(
  algo: SchedulingAlgorithm,
  a: RuntimeProcess,
  b: RuntimeProcess,
): number {
  switch (algo) {
    case 'FCFS':
      return a.input.arrival - b.input.arrival || a.order - b.order;
    case 'SJF_NP':
    case 'SJF_P':
      return (
        a.remaining - b.remaining ||
        a.input.arrival - b.input.arrival ||
        a.order - b.order
      );
    case 'PRIORITY_NP':
    case 'PRIORITY_P':
      return (
        a.input.priority - b.input.priority ||
        a.remaining - b.remaining ||
        a.input.arrival - b.input.arrival ||
        a.order - b.order
      );
    case 'RR':
      return 0;
  }
}

/**
 * Returns true if `candidate` strictly beats `running` for preemption.
 * Ties always stay with the already-running process (matching CSOPESY slides).
 */
function strictlyBeatsRunning(
  algo: SchedulingAlgorithm,
  candidate: RuntimeProcess,
  running: RuntimeProcess,
): boolean {
  if (algo === 'SJF_P') {
    return candidate.remaining < running.remaining;
  }
  if (algo === 'PRIORITY_P') {
    if (candidate.input.priority !== running.input.priority) {
      return candidate.input.priority < running.input.priority;
    }
    return candidate.remaining < running.remaining;
  }
  return false;
}

/**
 * Picks the worst running core to preempt among all busy cores.
 * Tie-breaker: lowest core index (CPU 1 before CPU 2), matching PDF 1 Slide 61.
 */
function findWorstBusyCore(
  algo: SchedulingAlgorithm,
  cores: CoreSlot[],
  procById: Map<string, RuntimeProcess>,
): CoreSlot | null {
  let worst: CoreSlot | null = null;
  let worstProc: RuntimeProcess | null = null;

  for (const core of cores) {
    if (!core.processId) continue;
    const p = procById.get(core.processId)!;
    if (!worst || !worstProc) {
      worst = core;
      worstProc = p;
      continue;
    }

    if (algo === 'SJF_P') {
      if (p.remaining > worstProc.remaining) {
        worst = core;
        worstProc = p;
      }
    } else if (algo === 'PRIORITY_P') {
      if (
        p.input.priority > worstProc.input.priority ||
        (p.input.priority === worstProc.input.priority &&
          p.remaining > worstProc.remaining)
      ) {
        worst = core;
        worstProc = p;
      }
    }
  }

  return worst;
}

function buildCoreSegments(
  snapshots: TickSnapshot[],
  coreCount: number,
): Record<number, TimelineSegment[]> {
  const result: Record<number, TimelineSegment[]> = {};
  for (let c = 0; c < coreCount; c++) {
    result[c] = [];
  }

  // Only consider ticks where work is executing (exclude final finished snapshot)
  const execSnapshots = snapshots.filter((s) => !s.isFinished);

  for (let c = 0; c < coreCount; c++) {
    const segs = result[c];
    for (const snap of execSnapshots) {
      const cs = snap.cores[c];
      const prev = segs[segs.length - 1];

      // Merge contiguous ticks of the same process (or idle) within the same phase
      // and without a context switch/re-dispatch interruption.
      const sameRun =
        prev &&
        prev.processId === cs.processId &&
        prev.endTick === snap.tick &&
        prev.phaseLabel === snap.phaseLabel &&
        (cs.processId === null || cs.sliceUsedBeforeTick > 0);

      if (sameRun) {
        prev.endTick = snap.tick + 1;
        prev.remainingAtEnd = cs.remainingAfterTick;
      } else {
        segs.push({
          coreId: c,
          processId: cs.processId,
          processName: cs.processName,
          colorIndex: cs.colorIndex,
          startTick: snap.tick,
          endTick: snap.tick + 1,
          remainingAtStart: cs.remainingAtTickStart,
          remainingAtEnd: cs.remainingAfterTick,
          phaseLabel: snap.phaseLabel,
        });
      }
    }
  }

  return result;
}

export function simulate(config: SimulationConfig): SimulationResult {
  const validProcesses = config.processes.filter((p) => p.burst > 0);

  if (validProcesses.length === 0) {
    const emptyMem = new MemoryManager(config.memory, []).snapshot(
      new Set(),
      new Set(),
    );
    const initialCores: CoreTickState[] = Array.from(
      { length: config.cores },
      (_, coreId) => ({
        coreId,
        processId: null,
        processName: null,
        colorIndex: null,
        remainingAtTickStart: 0,
        remainingAfterTick: 0,
        priority: null,
        sliceUsedBeforeTick: 0,
      }),
    );

    return {
      config,
      snapshots: [
        {
          tick: 0,
          isFinished: true,
          activeAlgorithm: config.algorithm,
          phaseLabel: null,
          cores: initialCores,
          readyQueue: [],
          processStates: {},
          memory: emptyMem,
          events: ['Add at least one process to begin tracing.'],
        },
      ],
      totalTicks: 0,
      coreSegments: Object.fromEntries(
        Array.from({ length: config.cores }, (_, c) => [c, []]),
      ),
      processMetrics: [],
      averages: { turnaround: 0, waiting: 0, response: 0 },
      warning: null,
    };
  }

  let warning: string | null = null;
  if (
    config.memory.model !== 'NONE' &&
    config.memory.pagesPerProcess > config.memory.totalFrames
  ) {
    warning = `Configuration impossible: each process requires ${config.memory.pagesPerProcess} pages, but physical memory only has ${config.memory.totalFrames} frames.`;
  }

  const runtimeProcs: RuntimeProcess[] = validProcesses.map((p, idx) => ({
    input: { ...p },
    order: idx,
    remaining: Math.max(1, Math.floor(p.burst)),
    startTick: null,
    finishTick: null,
    arrived: false,
  }));
  const procById = new Map(runtimeProcs.map((rp) => [rp.input.id, rp]));

  const memManager = new MemoryManager(config.memory, validProcesses);
  const cores: CoreSlot[] = Array.from({ length: config.cores }, (_, i) => ({
    coreId: i,
    processId: null,
    sliceUsed: 0,
  }));

  let activeAlgo: SchedulingAlgorithm = config.algorithm;
  let activeQuantum = Math.max(1, Math.floor(config.timeQuantum || 1));
  let hasSwitched = false;
  let readyQueue: string[] = [];

  const snapshots: TickSnapshot[] = [];
  let t = 0;

  const getPhaseLabel = (): string | null => {
    if (!config.algorithmSwitch.enabled) return null;
    return hasSwitched
      ? `${ALGORITHM_SHORT_LABELS[activeAlgo]} Phase`
      : `${ALGORITHM_SHORT_LABELS[config.algorithm]} Phase`;
  };

  const getActivePinnedSet = (excludeCoreId?: number): Set<string> => {
    const pinned = new Set<string>();
    for (const c of cores) {
      if (c.coreId === excludeCoreId) continue;
      if (c.processId) pinned.add(c.processId);
    }
    return pinned;
  };

  const allDone = () => runtimeProcs.every((p) => p.remaining <= 0);

  while (t <= MAX_SIMULATION_TICKS) {
    const events: string[] = [];
    const justAllocatedFrames = new Set<number>();
    const blockedReasons = new Map<string, string>();

    // 1. Check completions and RR quantum expirations from the previous tick
    const rrPreemptedThisTick: string[] = [];
    for (const core of cores) {
      if (!core.processId) continue;
      const proc = procById.get(core.processId)!;
      if (proc.remaining <= 0) {
        proc.finishTick = t;
        const reclaimNote = memManager.reclaim(proc.input.id);
        if (reclaimNote) {
          events.push(reclaimNote);
        } else {
          events.push(`${proc.input.name} completed on CPU ${core.coreId + 1}`);
        }
        core.processId = null;
        core.sliceUsed = 0;
      } else if (activeAlgo === 'RR' && core.sliceUsed >= activeQuantum) {
        rrPreemptedThisTick.push(proc.input.id);
        events.push(
          `${proc.input.name} time slice (${activeQuantum}) expired on CPU ${core.coreId + 1}`,
        );
        core.processId = null;
        core.sliceUsed = 0;
      }
    }

    // 2. Check algorithm switch at tick t
    if (
      config.algorithmSwitch.enabled &&
      !hasSwitched &&
      t === config.algorithmSwitch.switchAtTick
    ) {
      hasSwitched = true;
      const prevLabel = ALGORITHM_SHORT_LABELS[activeAlgo];
      activeAlgo = config.algorithmSwitch.nextAlgorithm;
      activeQuantum = Math.max(
        1,
        Math.floor(
          config.algorithmSwitch.nextTimeQuantum || config.timeQuantum || 1,
        ),
      );
      const nextLabel = ALGORITHM_SHORT_LABELS[activeAlgo];

      // Put any still-running processes back into the ready queue
      const returnedFromCores: string[] = [];
      for (const core of cores) {
        if (core.processId) {
          returnedFromCores.push(core.processId);
          core.processId = null;
          core.sliceUsed = 0;
        }
      }
      // Also merge any RR-preempted processes from this same tick
      if (rrPreemptedThisTick.length > 0) {
        returnedFromCores.push(...rrPreemptedThisTick);
        rrPreemptedThisTick.length = 0;
      }

      if (returnedFromCores.length > 0) {
        readyQueue = [...returnedFromCores, ...readyQueue];
      }

      if (config.algorithmSwitch.queuePolicy === 'SORT_ARRIVAL') {
        readyQueue.sort((idA, idB) => {
          const a = procById.get(idA)!;
          const b = procById.get(idB)!;
          return a.input.arrival - b.input.arrival || a.order - b.order;
        });
        events.push(
          `Switched ${prevLabel} → ${nextLabel} (RQ re-sorted by arrival time)`,
        );
      } else {
        events.push(
          `Switched ${prevLabel} → ${nextLabel} (existing RQ order retained)`,
        );
      }
    }

    // 3. Process arrivals at tick t (BEFORE RR-preempted processes per Slide 28 & 33)
    const arrivalsThisTick = runtimeProcs
      .filter((p) => !p.arrived && p.input.arrival <= t)
      .sort((a, b) => a.input.arrival - b.input.arrival || a.order - b.order);

    for (const p of arrivalsThisTick) {
      p.arrived = true;
      readyQueue.push(p.input.id);
    }
    if (arrivalsThisTick.length > 0 && t > 0) {
      const arrivedNames = arrivalsThisTick.map((p) => p.input.name).join(', ');
      events.push(`${arrivedNames} arrived`);
    }

    // 4. Re-enqueue RR quantum-expired processes AFTER arrivals at the same tick
    for (const pid of rrPreemptedThisTick) {
      readyQueue.push(pid);
    }

    // 5. Sort ready queue when algorithm is non-RR
    const sortReadyQueue = () => {
      if (activeAlgo === 'RR') return;
      readyQueue.sort((idA, idB) =>
        compareForAlgorithm(
          activeAlgo,
          procById.get(idA)!,
          procById.get(idB)!,
        ),
      );
    };
    sortReadyQueue();

    // 5b. Load-on-Arrival allocation (for PAGING / SWAPPING when configured)
    if (
      (config.memory.model === 'PAGING' || config.memory.model === 'SWAPPING') &&
      config.memory.allocationTiming === 'ON_ARRIVAL'
    ) {
      const pinnedNow = getActivePinnedSet();
      // First admit newly arrived processes in arrival order
      for (const p of arrivalsThisTick) {
        if (memManager.isFullyResident(p.input.id)) continue;
        const check = memManager.canEnsureLoaded(p.input.id, pinnedNow);
        if (check.ok) {
          const loadRes = memManager.ensureLoaded(p.input.id, pinnedNow, t);
          for (const f of loadRes.allocatedFrames) justAllocatedFrames.add(f);
          events.push(...loadRes.events);
        } else if (check.reason) {
          blockedReasons.set(p.input.id, check.reason);
        }
      }

      // Under PAGING (no swap), if free frames opened up, admit waiting RQ processes
      if (config.memory.model === 'PAGING') {
        for (const pid of readyQueue) {
          if (memManager.isFullyResident(pid)) continue;
          const check = memManager.canEnsureLoaded(pid, pinnedNow);
          if (check.ok) {
            const loadRes = memManager.ensureLoaded(pid, pinnedNow, t);
            for (const f of loadRes.allocatedFrames) justAllocatedFrames.add(f);
            events.push(...loadRes.events);
          } else if (check.reason && !blockedReasons.has(pid)) {
            blockedReasons.set(pid, check.reason);
          }
        }
      }
    }

    // If all processes are finished, record final completed snapshot and break!
    if (allDone()) {
      const memSnap = memManager.snapshot(new Set(), justAllocatedFrames);
      const processStates: Record<string, ProcessTickState> = {};
      for (const rp of runtimeProcs) {
        processStates[rp.input.id] = {
          processId: rp.input.id,
          name: rp.input.name,
          colorIndex: rp.input.colorIndex,
          status: 'DONE',
          remaining: 0,
          coreId: null,
          startTick: rp.startTick,
          finishTick: rp.finishTick,
        };
      }
      events.push('All processes finished');
      snapshots.push({
        tick: t,
        isFinished: true,
        activeAlgorithm: activeAlgo,
        phaseLabel: getPhaseLabel(),
        cores: cores.map((c) => ({
          coreId: c.coreId,
          processId: null,
          processName: null,
          colorIndex: null,
          remainingAtTickStart: 0,
          remainingAfterTick: 0,
          priority: null,
          sliceUsedBeforeTick: 0,
        })),
        readyQueue: [],
        processStates,
        memory: memSnap,
        events,
      });
      break;
    }

    // 6a. Fill idle cores (first available core: CPU 1, then CPU 2)
    for (const core of cores) {
      if (core.processId !== null) continue;
      if (readyQueue.length === 0) break;

      const pinned = getActivePinnedSet(core.coreId);
      let chosenIdx = -1;

      for (let i = 0; i < readyQueue.length; i++) {
        const pid = readyQueue[i];
        const check = memManager.canEnsureLoaded(pid, pinned);
        if (check.ok) {
          chosenIdx = i;
          break;
        } else if (check.reason) {
          blockedReasons.set(pid, check.reason);
        }
      }

      if (chosenIdx !== -1) {
        const [chosenId] = readyQueue.splice(chosenIdx, 1);
        const proc = procById.get(chosenId)!;
        const loadRes = memManager.ensureLoaded(chosenId, pinned, t);
        for (const f of loadRes.allocatedFrames) justAllocatedFrames.add(f);
        events.push(...loadRes.events);

        core.processId = chosenId;
        core.sliceUsed = 0;
        if (proc.startTick === null) {
          proc.startTick = t;
        }
      }
    }

    // 6b. Preemption check for preemptive algorithms when all cores are busy
    if (
      (activeAlgo === 'SJF_P' || activeAlgo === 'PRIORITY_P') &&
      readyQueue.length > 0 &&
      cores.every((c) => c.processId !== null)
    ) {
      let preemptedAny = true;
      while (preemptedAny && readyQueue.length > 0) {
        preemptedAny = false;
        sortReadyQueue();

        const worstCore = findWorstBusyCore(activeAlgo, cores, procById);
        if (!worstCore || !worstCore.processId) break;
        const worstProc = procById.get(worstCore.processId)!;

        // Scan sorted RQ for the highest-ranked candidate that strictly beats worstProc
        for (let i = 0; i < readyQueue.length; i++) {
          const candId = readyQueue[i];
          const candProc = procById.get(candId)!;

          if (!strictlyBeatsRunning(activeAlgo, candProc, worstProc)) {
            break; // RQ is sorted, so no later entry can beat worstProc
          }

          // Other cores remain pinned; the core we are preempting will not be running
          const pinned = getActivePinnedSet(worstCore.coreId);
          const check = memManager.canEnsureLoaded(candId, pinned);
          if (!check.ok) {
            if (check.reason && !blockedReasons.has(candId)) {
              blockedReasons.set(candId, check.reason);
              events.push(
                `${candProc.input.name} (rem ${candProc.remaining}) cannot preempt ${worstProc.input.name}: ${check.reason}`,
              );
            }
            continue;
          }

          // Perform preemption!
          readyQueue.splice(i, 1);
          const loadRes = memManager.ensureLoaded(candId, pinned, t);
          for (const f of loadRes.allocatedFrames) justAllocatedFrames.add(f);

          readyQueue.push(worstProc.input.id);
          sortReadyQueue();

          worstCore.processId = candId;
          worstCore.sliceUsed = 0;
          if (candProc.startTick === null) {
            candProc.startTick = t;
          }

          events.push(
            `${candProc.input.name} preempted ${worstProc.input.name} on CPU ${worstCore.coreId + 1}`,
          );
          events.push(...loadRes.events);
          preemptedAny = true;
          break;
        }
      }
    }

    // Surface memory-blocked reasons if a core remained idle despite waiting processes
    if (
      cores.some((c) => c.processId === null) &&
      blockedReasons.size > 0
    ) {
      for (const [pid, reason] of blockedReasons.entries()) {
        const name = procById.get(pid)?.input.name ?? pid;
        const alreadyMentioned = events.some((e) => e.includes(reason));
        if (!alreadyMentioned) {
          events.push(`${name} waiting for memory: ${reason}`);
        }
      }
    }

    // Safety deadlock detection: all processes arrived, all cores idle, none finished
    const anyRunning = cores.some((c) => c.processId !== null);
    const anyFutureArrival = runtimeProcs.some((p) => !p.arrived);
    if (!anyRunning && !anyFutureArrival && readyQueue.length > 0) {
      warning =
        warning ??
        'Simulation halted: remaining processes cannot fit in available physical memory frames.';
      const memSnap = memManager.snapshot(new Set(), justAllocatedFrames);
      const processStates: Record<string, ProcessTickState> = {};
      for (const rp of runtimeProcs) {
        processStates[rp.input.id] = {
          processId: rp.input.id,
          name: rp.input.name,
          colorIndex: rp.input.colorIndex,
          status: rp.remaining <= 0 ? 'DONE' : 'WAITING_MEMORY',
          remaining: rp.remaining,
          coreId: null,
          startTick: rp.startTick,
          finishTick: rp.finishTick,
        };
      }
      snapshots.push({
        tick: t,
        isFinished: true,
        activeAlgorithm: activeAlgo,
        phaseLabel: getPhaseLabel(),
        cores: cores.map((c) => ({
          coreId: c.coreId,
          processId: null,
          processName: null,
          colorIndex: null,
          remainingAtTickStart: 0,
          remainingAfterTick: 0,
          priority: null,
          sliceUsedBeforeTick: 0,
        })),
        readyQueue: readyQueue.map((pid) => {
          const rp = procById.get(pid)!;
          return {
            processId: pid,
            name: rp.input.name,
            remaining: rp.remaining,
            priority: rp.input.priority,
            colorIndex: rp.input.colorIndex,
            blockedOnMemory: true,
          };
        }),
        processStates,
        memory: memSnap,
        events: [warning],
      });
      break;
    }

    // 7. Capture tick snapshot BEFORE decrementing burst (matches slides: Time t shows remaining at start of tick t)
    const activePinned = getActivePinnedSet();
    const coreSnapshots: CoreTickState[] = cores.map((core) => {
      if (!core.processId) {
        return {
          coreId: core.coreId,
          processId: null,
          processName: null,
          colorIndex: null,
          remainingAtTickStart: 0,
          remainingAfterTick: 0,
          priority: null,
          sliceUsedBeforeTick: 0,
        };
      }
      const rp = procById.get(core.processId)!;
      return {
        coreId: core.coreId,
        processId: rp.input.id,
        processName: rp.input.name,
        colorIndex: rp.input.colorIndex,
        remainingAtTickStart: rp.remaining,
        remainingAfterTick: Math.max(0, rp.remaining - 1),
        priority: rp.input.priority,
        sliceUsedBeforeTick: core.sliceUsed,
      };
    });

    const runningCoreByProc = new Map<string, number>();
    for (const c of cores) {
      if (c.processId) runningCoreByProc.set(c.processId, c.coreId);
    }

    const processStates: Record<string, ProcessTickState> = {};
    for (const rp of runtimeProcs) {
      let status: ProcessTickState['status'];
      const runningCore = runningCoreByProc.get(rp.input.id) ?? null;
      if (rp.remaining <= 0) {
        status = 'DONE';
      } else if (!rp.arrived) {
        status = 'NOT_ARRIVED';
      } else if (runningCore !== null) {
        status = 'RUNNING';
      } else if (blockedReasons.has(rp.input.id)) {
        status = 'WAITING_MEMORY';
      } else {
        status = 'READY';
      }

      processStates[rp.input.id] = {
        processId: rp.input.id,
        name: rp.input.name,
        colorIndex: rp.input.colorIndex,
        status,
        remaining: rp.remaining,
        coreId: runningCore,
        startTick: rp.startTick,
        finishTick: rp.finishTick,
      };
    }

    const rqSnapshot: ReadyQueueEntry[] = readyQueue.map((pid) => {
      const rp = procById.get(pid)!;
      return {
        processId: pid,
        name: rp.input.name,
        remaining: rp.remaining,
        priority: rp.input.priority,
        colorIndex: rp.input.colorIndex,
        blockedOnMemory: blockedReasons.has(pid),
      };
    });

    const memSnap = memManager.snapshot(activePinned, justAllocatedFrames);

    if (events.length === 0) {
      const runningDesc = cores
        .filter((c) => c.processId !== null)
        .map((c) => {
          const rp = procById.get(c.processId!)!;
          return config.cores > 1
            ? `CPU ${c.coreId + 1}: ${rp.input.name} (rem ${rp.remaining})`
            : `${rp.input.name} executing (rem ${rp.remaining})`;
        })
        .join(' · ');
      events.push(runningDesc || 'CPU idle — waiting for next arrival');
    }

    snapshots.push({
      tick: t,
      isFinished: false,
      activeAlgorithm: activeAlgo,
      phaseLabel: getPhaseLabel(),
      cores: coreSnapshots,
      readyQueue: rqSnapshot,
      processStates,
      memory: memSnap,
      events,
    });

    // Execute 1 tick on busy cores
    for (const core of cores) {
      if (!core.processId) continue;
      const rp = procById.get(core.processId)!;
      memManager.touchProcess(rp.input.id, t);
      rp.remaining -= 1;
      core.sliceUsed += 1;
    }

    t += 1;
  }

  const totalTicks = snapshots[snapshots.length - 1]?.tick ?? 0;
  const coreSegments = buildCoreSegments(snapshots, config.cores);

  const processMetrics: ProcessMetric[] = runtimeProcs
    .filter((rp) => rp.finishTick !== null && rp.startTick !== null)
    .map((rp) => {
      const finish = rp.finishTick!;
      const start = rp.startTick!;
      const turnaround = finish - rp.input.arrival;
      const waiting = turnaround - rp.input.burst;
      const response = start - rp.input.arrival;
      return {
        processId: rp.input.id,
        name: rp.input.name,
        colorIndex: rp.input.colorIndex,
        arrival: rp.input.arrival,
        burst: rp.input.burst,
        priority: rp.input.priority,
        start,
        finish,
        turnaround,
        waiting,
        response,
      };
    });

  const count = processMetrics.length;
  const averages =
    count > 0
      ? {
          turnaround:
            processMetrics.reduce((acc, m) => acc + m.turnaround, 0) / count,
          waiting:
            processMetrics.reduce((acc, m) => acc + m.waiting, 0) / count,
          response:
            processMetrics.reduce((acc, m) => acc + m.response, 0) / count,
        }
      : { turnaround: 0, waiting: 0, response: 0 };

  return {
    config,
    snapshots,
    totalTicks,
    coreSegments,
    processMetrics,
    averages,
    warning,
  };
}
