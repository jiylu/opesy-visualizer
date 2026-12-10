export type SchedulingAlgorithm =
  | 'FCFS'
  | 'SJF_NP'
  | 'SJF_P'
  | 'RR'
  | 'PRIORITY_NP'
  | 'PRIORITY_P';

export type MemoryModel = 'NONE' | 'PAGING' | 'SWAPPING' | 'DEMAND_PAGING';

export type AllocationTiming = 'ON_DISPATCH' | 'ON_ARRIVAL';

export type SwappingPolicy =
  | 'OLDEST_WAITING'
  | 'LRU_PROCESS'
  | 'MRU_PROCESS'
  | 'FIFO_LOADED';

export type DemandReplacementPolicy =
  | 'OLDEST_PROCESS'
  | 'FIFO'
  | 'LRU'
  | 'MRU'
  | 'LFU'
  | 'CLOCK';

export type SwitchQueuePolicy = 'RETAIN_ORDER' | 'SORT_ARRIVAL';

export interface ProcessInput {
  id: string;
  name: string;
  arrival: number;
  burst: number;
  priority: number;
  colorIndex: number;
}

export interface AlgorithmSwitchConfig {
  enabled: boolean;
  switchAtTick: number;
  nextAlgorithm: SchedulingAlgorithm;
  nextTimeQuantum: number;
  queuePolicy: SwitchQueuePolicy;
}

export interface MemoryConfig {
  model: MemoryModel;
  totalFrames: number;
  pagesPerProcess: number;
  /** Optional custom initial FIFO order of free frame IDs. */
  initialFreeFrames: number[];
  /** When to allocate frames for PAGING / SWAPPING (default: ON_DISPATCH). */
  allocationTiming?: AllocationTiming;
  /** Victim selection policy when model === 'SWAPPING' (whole-process swap). */
  swappingPolicy?: SwappingPolicy;
  /** Eviction policy used when model === 'DEMAND_PAGING'. */
  replacementPolicy?: DemandReplacementPolicy;
}

export interface SimulationConfig {
  algorithm: SchedulingAlgorithm;
  cores: 1 | 2;
  timeQuantum: number;
  algorithmSwitch: AlgorithmSwitchConfig;
  memory: MemoryConfig;
  processes: ProcessInput[];
}

export type ProcessLifecycleStatus =
  | 'NOT_ARRIVED'
  | 'READY'
  | 'RUNNING'
  | 'WAITING_MEMORY'
  | 'DONE';

export interface CoreTickState {
  coreId: number;
  processId: string | null;
  processName: string | null;
  colorIndex: number | null;
  remainingAtTickStart: number;
  remainingAfterTick: number;
  priority: number | null;
  sliceUsedBeforeTick: number;
}

export interface ReadyQueueEntry {
  processId: string;
  name: string;
  remaining: number;
  priority: number;
  colorIndex: number;
  blockedOnMemory: boolean;
}

export interface ProcessTickState {
  processId: string;
  name: string;
  colorIndex: number;
  status: ProcessLifecycleStatus;
  remaining: number;
  coreId: number | null;
  startTick: number | null;
  finishTick: number | null;
}

export interface FrameSnapshot {
  frameIndex: number;
  processId: string | null;
  processName: string | null;
  colorIndex: number | null;
  pageIndex: number | null;
  pinned: boolean;
  justAllocated: boolean;
}

export interface PageTableEntry {
  pageIndex: number;
  frameIndex: number | null;
  valid: boolean;
}

export interface BackingStoreEntry {
  processId: string;
  processName: string;
  colorIndex: number;
  pageIndex: number;
}

export interface MemorySnapshot {
  model: MemoryModel;
  frames: FrameSnapshot[];
  freeFrames: number[];
  pageTables: Record<string, PageTableEntry[]>;
  /** For SWAPPING / DEMAND_PAGING: processId -> lastUsed tick (load time or last CPU tick) */
  processLastUsed: Record<string, number>;
  /** Whole processes currently swapped out to backing store (SWAPPING mode) */
  swappedOutProcesses: Array<{
    processId: string;
    processName: string;
    colorIndex: number;
  }>;
  backingStore: BackingStoreEntry[];
  pageIns: number;
  pageOuts: number;
}

export interface TickSnapshot {
  tick: number;
  isFinished: boolean;
  activeAlgorithm: SchedulingAlgorithm;
  phaseLabel: string | null;
  cores: CoreTickState[];
  readyQueue: ReadyQueueEntry[];
  processStates: Record<string, ProcessTickState>;
  memory: MemorySnapshot;
  events: string[];
}

export interface TimelineSegment {
  coreId: number;
  processId: string | null;
  processName: string | null;
  colorIndex: number | null;
  startTick: number;
  endTick: number;
  remainingAtStart: number;
  remainingAtEnd: number;
  phaseLabel: string | null;
}

export interface ProcessMetric {
  processId: string;
  name: string;
  colorIndex: number;
  arrival: number;
  burst: number;
  priority: number;
  start: number;
  finish: number;
  turnaround: number;
  waiting: number;
  response: number;
}

export interface SimulationResult {
  config: SimulationConfig;
  snapshots: TickSnapshot[];
  totalTicks: number;
  coreSegments: Record<number, TimelineSegment[]>;
  processMetrics: ProcessMetric[];
  averages: {
    turnaround: number;
    waiting: number;
    response: number;
  };
  warning: string | null;
}

export const ALGORITHM_LABELS: Record<SchedulingAlgorithm, string> = {
  FCFS: 'First Come First Serve (FCFS)',
  SJF_NP: 'Shortest Job First (Non-Preemptive)',
  SJF_P: 'Preemptive SJF (SRTF)',
  RR: 'Round Robin (RR)',
  PRIORITY_NP: 'Priority (Non-Preemptive)',
  PRIORITY_P: 'Priority (Preemptive)',
};

export const ALGORITHM_SHORT_LABELS: Record<SchedulingAlgorithm, string> = {
  FCFS: 'FCFS',
  SJF_NP: 'SJF (NP)',
  SJF_P: 'Preemptive SJF',
  RR: 'Round Robin',
  PRIORITY_NP: 'Priority (NP)',
  PRIORITY_P: 'Preemptive Priority',
};

export const SWAPPING_POLICY_LABELS: Record<SwappingPolicy, string> = {
  OLDEST_WAITING: 'Oldest Waiting Process (Arrival)',
  LRU_PROCESS: 'LRU (Least Recently Used Process)',
  MRU_PROCESS: 'MRU (Most Recently Used Process)',
  FIFO_LOADED: 'FIFO (Earliest Loaded Process)',
};

export const DEMAND_POLICY_LABELS: Record<DemandReplacementPolicy, string> = {
  OLDEST_PROCESS: 'Oldest Process (Lecture FIFO)',
  FIFO: 'FIFO (Oldest Loaded Frame)',
  LRU: 'LRU (Least Recently Used)',
  MRU: 'MRU (Most Recently Used)',
  LFU: 'LFU (Least Frequently Used)',
  CLOCK: 'Second-Chance (Clock)',
};

export const ALGORITHM_RULES: Record<SchedulingAlgorithm, string> = {
  FCFS: 'Non-preemptive · Ready Queue sorted by Arrival Time',
  SJF_NP: 'Non-preemptive · Picks shortest burst when core is free',
  SJF_P: 'Preemptive · Remaining Burst > Arrival Time (ties keep running)',
  RR: 'Time-sliced FIFO · Arrivals at a preemption tick enter RQ first',
  PRIORITY_NP: 'Non-preemptive · Lower number = higher priority',
  PRIORITY_P: 'Preemptive · Priority > Remaining Burst > Arrival Time',
};
