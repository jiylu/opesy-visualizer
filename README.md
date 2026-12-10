# OPESY Visualizer

A calm, minimalist React + TypeScript visualizer for Operating Systems (CSOPESY) CPU scheduling and memory management concepts.

**Live site:** https://jiylu.github.io/opesy-visualizer/

## Features

- **CPU Scheduling Algorithms**: FCFS, Non-Preemptive SJF, Preemptive SJF (SRTF), Round Robin (arrivals before preemption tie-breaker), Non-Preemptive Priority, and Preemptive Priority (`Priority > Remaining Burst > Arrival`).
- **Multi-Core Scheduling**: 1-core and 2-core execution with parallel dispatch and worst-running-core preemption.
- **Algorithm Switching**: Switch algorithms mid-simulation at any tick `T = k` (e.g., Preemptive SJF → Round Robin at `T = 6`) with configurable Ready Queue retention or arrival-time re-sorting.
- **Memory Management, Whole-Process Swapping & Demand Paging Policies**:
  - **Paging (No Swap)**: Fixed pages per process, configurable free-frame FIFO queue, selectable **On Dispatch** vs **On Arrival** frame allocation timing, and tail reclamation on completion.
  - **Whole-Process Swapping (`Swap`)**: Swaps out entire waiting processes to Backing Store when memory is full using selectable policies (**Oldest Waiting Process**, **LRU Process** using load time or last CPU tick, **MRU Process**, **FIFO Loaded**).
  - **Demand Paging (`Demand`)**: Partial page-by-page replacement with selectable policies (`Oldest Process`, `FIFO`, `LRU`, `MRU`, `LFU`, `Second-Chance / Clock`), live Backing Store view, Page Tables, and active-core page pinning in 2-core mode.
- **Page Replacement Reference-String Visualizer**: Step-by-step `T = n` frame matrix for `FIFO`, `Optimal (OPT)`, `LRU`, `MRU`, `LFU`, and `Second-Chance (Clock)`, including Belady's Anomaly presets and an all-policy fault/hit comparison table.
- **Address Translation & Paging Calculator**: Interactive `d`, `p`, `f`, total pages/frames derivation, editable Page Table (`V`/`I`), hex Logical → Physical Address translation (`Hit` / `Trap`), binary `P | d` bit-split breakdown, and decimal check.
- **Explicit `T = n` Tracing**: Clickable `T = n` tick ruler, unit-subdivided execution blocks with remaining burst indicators, step-by-step narration, keyboard shortcuts (`←` / `→` / `Space`), and Light/Dark mode.

## Local Development

```bash
npm install
npm run dev
```

## Verification

```bash
npm test      # Verifies all CSOPESY lecture slide examples
npm run build # Type-checks and builds production bundle
```
