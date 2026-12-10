# OPESY Visualizer — Design System

## Visual Direction
**Calm Study-Sheet Workbench** (Operate mode). Designed for long study sessions tracing OS scheduling and paging without visual fatigue: warm alabaster canvas, crisp white reading panes separated by 1px hairlines, muted stone configuration rail, and desaturated WCAG AA-accessible pastel tints for processes. No neon fills, no glow shadows, no nested card-in-card clutter.

## Typography
- **UI Sans**: `Source Sans 3`, `system-ui`, `-apple-system`, sans-serif (14px base, tight 1.15–1.25 scale for compact product clarity).
- **Measurement & Data Mono**: `JetBrains Mono`, `ui-monospace`, monospace with `font-variant-numeric: tabular-nums` for `T = n` markers, frame IDs, page tables, and turnaround/waiting metrics.

## Color Tokens

| Role | Light Mode | Dark Mode |
| --- | --- | --- |
| Canvas (`--bg-canvas`) | `#F7F7F4` | `#141517` |
| Primary Surface (`--bg-surface`) | `#FFFFFF` | `#1B1D20` |
| Config Sidebar (`--bg-sidebar`) | `#F2F2EE` | `#17191C` |
| Hairline Border (`--border-subtle`) | `#E4E4DD` | `#2A2D33` |
| Primary Ink (`--ink-primary`) | `#1D1F23` | `#E4E7EC` |
| Secondary Ink (`--ink-secondary`) | `#565B63` | `#A2A8B3` |
| Primary Accent (`--accent`) | `#3B5BDB` | `#6C87F0` |
| Algorithm Switch Marker (`--switch-line`) | `#8C6239` | `#C9A173` |

## Process Tints (10-Swatch Muted Palette)
Each process uses a low-saturation tinted fill paired with a matching muted border and high-contrast ink (`--p0-*` through `--p9-*`: Slate Blue, Sage, Warm Ochre, Dusty Rose, Muted Lavender, Mist Teal, Sand Clay, Olive Mist, Steel Violet, Soft Plum).

## Signature Interaction
**Interactive `T = n` Tick-Block Timeline**: Every discrete CPU cycle sits in a fixed-width `46px` column with explicit `T=0`, `T=1`, … ruler buttons, internal 1-tick dotted subdivisions inside contiguous execution blocks, dynamic remaining-burst indicators, and direct click-to-jump seeking synced to the narration bar, Ready Queue, Physical Frames, and Backing Store.
