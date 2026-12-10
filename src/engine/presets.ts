import type { SimulationConfig } from './types';

export interface PresetDefinition {
  id: string;
  group: 'CPU Scheduling' | 'Memory Management' | 'Combined';
  label: string;
  description: string;
  config: SimulationConfig;
}

const defaultSwitch: SimulationConfig['algorithmSwitch'] = {
  enabled: false,
  switchAtTick: 6,
  nextAlgorithm: 'RR',
  nextTimeQuantum: 3,
  queuePolicy: 'RETAIN_ORDER',
};

const noMemory: SimulationConfig['memory'] = {
  model: 'NONE',
  totalFrames: 10,
  pagesPerProcess: 4,
  initialFreeFrames: [],
};

export const PRESETS: PresetDefinition[] = [
  {
    id: 'pdf1-fcfs',
    group: 'CPU Scheduling',
    label: 'FCFS (Lecture Example)',
    description: '5 processes · Non-preemptive arrival order (Avg TAT 15.2, WT 10.6)',
    config: {
      algorithm: 'FCFS',
      cores: 1,
      timeQuantum: 3,
      algorithmSwitch: { ...defaultSwitch },
      memory: { ...noMemory },
      processes: [
        { id: 'p1', name: 'P1', arrival: 0, burst: 7, priority: 1, colorIndex: 0 },
        { id: 'p2', name: 'P2', arrival: 1, burst: 8, priority: 1, colorIndex: 1 },
        { id: 'p3', name: 'P3', arrival: 2, burst: 4, priority: 1, colorIndex: 2 },
        { id: 'p4', name: 'P4', arrival: 3, burst: 3, priority: 1, colorIndex: 3 },
        { id: 'p5', name: 'P5', arrival: 4, burst: 1, priority: 1, colorIndex: 4 },
      ],
    },
  },
  {
    id: 'pdf1-sjf-p',
    group: 'CPU Scheduling',
    label: 'Preemptive SJF / SRTF',
    description: '5 processes · Shortest remaining burst (Avg TAT 10.0, WT 5.4)',
    config: {
      algorithm: 'SJF_P',
      cores: 1,
      timeQuantum: 3,
      algorithmSwitch: { ...defaultSwitch },
      memory: { ...noMemory },
      processes: [
        { id: 'p1', name: 'P1', arrival: 0, burst: 7, priority: 1, colorIndex: 0 },
        { id: 'p2', name: 'P2', arrival: 1, burst: 8, priority: 1, colorIndex: 1 },
        { id: 'p3', name: 'P3', arrival: 2, burst: 4, priority: 1, colorIndex: 2 },
        { id: 'p4', name: 'P4', arrival: 3, burst: 3, priority: 1, colorIndex: 3 },
        { id: 'p5', name: 'P5', arrival: 4, burst: 1, priority: 1, colorIndex: 4 },
      ],
    },
  },
  {
    id: 'pdf1-rr',
    group: 'CPU Scheduling',
    label: 'Round Robin (q = 3)',
    description: '5 processes · Time slice 3, arrivals before preemption (Avg TAT 16.4)',
    config: {
      algorithm: 'RR',
      cores: 1,
      timeQuantum: 3,
      algorithmSwitch: { ...defaultSwitch },
      memory: { ...noMemory },
      processes: [
        { id: 'p1', name: 'P1', arrival: 0, burst: 7, priority: 1, colorIndex: 0 },
        { id: 'p2', name: 'P2', arrival: 1, burst: 8, priority: 1, colorIndex: 1 },
        { id: 'p3', name: 'P3', arrival: 2, burst: 4, priority: 1, colorIndex: 2 },
        { id: 'p4', name: 'P4', arrival: 3, burst: 3, priority: 1, colorIndex: 3 },
        { id: 'p5', name: 'P5', arrival: 4, burst: 1, priority: 1, colorIndex: 4 },
      ],
    },
  },
  {
    id: 'pdf1-priority-p',
    group: 'CPU Scheduling',
    label: 'Preemptive Priority',
    description: '5 processes · Priority > Burst > Arrival (Avg TAT 7.8, WT 4.8)',
    config: {
      algorithm: 'PRIORITY_P',
      cores: 1,
      timeQuantum: 3,
      algorithmSwitch: { ...defaultSwitch },
      memory: { ...noMemory },
      processes: [
        { id: 'p1', name: 'P1', arrival: 0, burst: 4, priority: 3, colorIndex: 0 },
        { id: 'p2', name: 'P2', arrival: 1, burst: 2, priority: 2, colorIndex: 1 },
        { id: 'p3', name: 'P3', arrival: 2, burst: 3, priority: 2, colorIndex: 2 },
        { id: 'p4', name: 'P4', arrival: 3, burst: 5, priority: 1, colorIndex: 3 },
        { id: 'p5', name: 'P5', arrival: 4, burst: 1, priority: 3, colorIndex: 4 },
      ],
    },
  },
  {
    id: 'pdf1-multicore-sjf',
    group: 'CPU Scheduling',
    label: '2-Core Preemptive SJF',
    description: '7 processes · 2 CPU cores with parallel preemption (Avg TAT 6.29, WT 2.0)',
    config: {
      algorithm: 'SJF_P',
      cores: 2,
      timeQuantum: 3,
      algorithmSwitch: { ...defaultSwitch },
      memory: { ...noMemory },
      processes: [
        { id: 'p1', name: 'P1', arrival: 0, burst: 7, priority: 1, colorIndex: 0 },
        { id: 'p2', name: 'P2', arrival: 1, burst: 6, priority: 1, colorIndex: 1 },
        { id: 'p3', name: 'P3', arrival: 2, burst: 4, priority: 1, colorIndex: 2 },
        { id: 'p4', name: 'P4', arrival: 3, burst: 2, priority: 1, colorIndex: 3 },
        { id: 'p5', name: 'P5', arrival: 4, burst: 1, priority: 1, colorIndex: 4 },
        { id: 'p6', name: 'P6', arrival: 6, burst: 7, priority: 1, colorIndex: 5 },
        { id: 'p7', name: 'P7', arrival: 7, burst: 3, priority: 1, colorIndex: 6 },
      ],
    },
  },
  {
    id: 'pdf1-switch-sjf-rr',
    group: 'CPU Scheduling',
    label: 'Algorithm Switch: SJF → RR (T = 6)',
    description: '7 processes · Preemptive SJF switches to RR (q = 3) at T = 6',
    config: {
      algorithm: 'SJF_P',
      cores: 1,
      timeQuantum: 3,
      algorithmSwitch: {
        enabled: true,
        switchAtTick: 6,
        nextAlgorithm: 'RR',
        nextTimeQuantum: 3,
        queuePolicy: 'RETAIN_ORDER',
      },
      memory: { ...noMemory },
      processes: [
        { id: 'p1', name: 'P1', arrival: 0, burst: 7, priority: 1, colorIndex: 0 },
        { id: 'p2', name: 'P2', arrival: 1, burst: 6, priority: 1, colorIndex: 1 },
        { id: 'p3', name: 'P3', arrival: 2, burst: 4, priority: 1, colorIndex: 2 },
        { id: 'p4', name: 'P4', arrival: 3, burst: 2, priority: 1, colorIndex: 3 },
        { id: 'p5', name: 'P5', arrival: 4, burst: 1, priority: 1, colorIndex: 4 },
        { id: 'p6', name: 'P6', arrival: 6, burst: 7, priority: 1, colorIndex: 5 },
        { id: 'p7', name: 'P7', arrival: 7, burst: 3, priority: 1, colorIndex: 6 },
      ],
    },
  },
  {
    id: 'pdf2-paging-sjf',
    group: 'Memory Management',
    label: 'Paging + Preemptive SJF (No Swap)',
    description: '10 frames · 4 pages/proc · Custom free-frame queue',
    config: {
      algorithm: 'SJF_P',
      cores: 1,
      timeQuantum: 3,
      algorithmSwitch: { ...defaultSwitch },
      memory: {
        model: 'PAGING',
        totalFrames: 10,
        pagesPerProcess: 4,
        initialFreeFrames: [3, 8, 0, 2, 4, 6, 1, 9, 7, 5],
      },
      processes: [
        { id: 'p1', name: 'P1', arrival: 0, burst: 7, priority: 1, colorIndex: 0 },
        { id: 'p2', name: 'P2', arrival: 1, burst: 5, priority: 1, colorIndex: 1 },
        { id: 'p3', name: 'P3', arrival: 2, burst: 4, priority: 1, colorIndex: 2 },
        { id: 'p4', name: 'P4', arrival: 3, burst: 2, priority: 1, colorIndex: 3 },
        { id: 'p5', name: 'P5', arrival: 4, burst: 3, priority: 1, colorIndex: 4 },
      ],
    },
  },
  {
    id: 'pdf2-demand-paging-rr',
    group: 'Memory Management',
    label: 'Demand Paging + Round Robin (q = 3)',
    description: '12 frames · 5 pages/proc · Backing store & oldest-process eviction',
    config: {
      algorithm: 'RR',
      cores: 1,
      timeQuantum: 3,
      algorithmSwitch: { ...defaultSwitch },
      memory: {
        model: 'DEMAND_PAGING',
        totalFrames: 12,
        pagesPerProcess: 5,
        initialFreeFrames: [6, 2, 8, 0, 4, 10, 5, 11, 3, 1, 7, 9],
      },
      processes: [
        { id: 'p1', name: 'P1', arrival: 0, burst: 6, priority: 1, colorIndex: 0 },
        { id: 'p2', name: 'P2', arrival: 1, burst: 4, priority: 1, colorIndex: 1 },
        { id: 'p3', name: 'P3', arrival: 2, burst: 5, priority: 1, colorIndex: 2 },
        { id: 'p4', name: 'P4', arrival: 3, burst: 3, priority: 1, colorIndex: 3 },
      ],
    },
  },
  {
    id: 'combined-2core-demand-paging',
    group: 'Combined',
    label: '2-Core + Demand Paging (RR q = 3)',
    description: '2 CPU cores · 12 frames · 4 pages/proc · Active-core page pinning',
    config: {
      algorithm: 'RR',
      cores: 2,
      timeQuantum: 3,
      algorithmSwitch: { ...defaultSwitch },
      memory: {
        model: 'DEMAND_PAGING',
        totalFrames: 12,
        pagesPerProcess: 4,
        initialFreeFrames: [6, 2, 8, 0, 4, 10, 5, 11, 3, 1, 7, 9],
      },
      processes: [
        { id: 'p1', name: 'P1', arrival: 0, burst: 6, priority: 1, colorIndex: 0 },
        { id: 'p2', name: 'P2', arrival: 0, burst: 5, priority: 1, colorIndex: 1 },
        { id: 'p3', name: 'P3', arrival: 1, burst: 4, priority: 1, colorIndex: 2 },
        { id: 'p4', name: 'P4', arrival: 2, burst: 4, priority: 1, colorIndex: 3 },
        { id: 'p5', name: 'P5', arrival: 3, burst: 3, priority: 1, colorIndex: 4 },
      ],
    },
  },
];

export function cloneConfig(cfg: SimulationConfig): SimulationConfig {
  return {
    ...cfg,
    algorithmSwitch: { ...cfg.algorithmSwitch },
    memory: {
      ...cfg.memory,
      initialFreeFrames: [...cfg.memory.initialFreeFrames],
    },
    processes: cfg.processes.map((p) => ({ ...p })),
  };
}
