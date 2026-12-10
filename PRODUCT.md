# OPESY Visualizer

## Purpose
An interactive, calm, low-stimulation educational simulator for Operating Systems (CSOPESY) CPU scheduling and memory management concepts. Built for students tracing discrete-tick scheduling problems, multi-core preemption, algorithm switching, paging (without backing store), and demand paging (with backing store).

## Audience & Usage Scene
CS undergraduate students studying OS lectures, checking homework traces, or reviewing exam problems on a laptop in a bright classroom or quiet study desk. The primary task is stepping tick-by-tick (`T = 0`, `T = 1`, `T = 2`, …) and understanding *why* each process runs, waits, gets preempted, allocates frames, or swaps pages to the backing store.

## Core Capabilities
- **CPU Scheduling**: FCFS, Non-Preemptive SJF, Preemptive SJF (SRTF), Round Robin (with arrival-before-preemption tie-breaking), Non-Preemptive Priority, Preemptive Priority (tie-breaker: Priority > Remaining Burst > Arrival), and **Algorithm Switching** (e.g., Preemptive SJF → Round Robin at `T = k`).
- **Multi-Core Scheduling**: 1-core and 2-core parallel execution with exact lowest-available-core dispatch and worst-running-core preemption rules.
- **Memory Management**:
  - **Paging (No Backing Store)**: Fixed pages per process, configurable free-frame FIFO queue, memory-gated execution, and tail reclamation on completion.
  - **Demand Paging (Backing Store Enabled)**: All pages loaded on dispatch, oldest-process page eviction in ascending page ID order, backing store tracking, and active-core page pinning in 2-core mode.
- **Visual `T = n` Tracing**: Explicit `T = n` tick ruler, discrete unit-subdivided execution blocks with remaining burst labels, interactive tick clicking/scrubbing, and cycle-by-cycle plain-English narration.

## Aesthetic & Tone Commitments
- Calm, non-stimulating study-sheet surface (warm alabaster light mode by default, quiet low-contrast dark mode toggle).
- Zero neon glow, zero decorative motion, zero card-inside-card clutter.
- Muted, WCAG AA-legible process tints paired with crisp tabular monospace numerals for `T = n` indicators, frame indices, page tables, and turnaround/waiting metrics.
