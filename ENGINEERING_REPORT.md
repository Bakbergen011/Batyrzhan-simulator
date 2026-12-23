# KUMKOL 3D — Engineering Report, Testing & Asset Licenses

## 1. Engineering Assumptions & Simulated Values

All numerical models are designed for educational consistency rather than representing certified field measurements:

- **Supply & Motor Defaults**: 10 / 0.4 kV step-down transformer supplying 382 V nominal 3-phase line-to-line voltage to a 30 kW, 4-pole, 380 V, 50 Hz induction motor (`58.5 A` DOL baseline; `54.2 A`, 94.1% illustrative IE3/IE4 efficiency in modernized mode).
- **Startup Behavior**:
  - **BEFORE (DOL)**: ~6.1× rated locked-rotor inrush (~357 A peak) with ~9% illustrative supply voltage sag over 2.6 s.
  - **AFTER (VFD)**: Controlled frequency ramp (4 Hz → target 25–55 Hz over 6.0 s) limiting starting current to ~1.24× rated (~67–70 A).
- **Mechanical Kinematics**: 4-bar crank-rocker linkage solved analytically per frame with `crankLength = 0.78 m`, `pitmanLength = 2.83 m`, `beamRearArm = 2.45 m`, `beamFrontArm = 2.95 m`, `pulleyRatio = 3.4`, `gearboxRatio = 28.5`.
- **Thermal & Fault Models**: Stator, cabinet, transformer oil, gearbox, and pipeline heat-tracing temperatures respond dynamically to load current, active faults, and ambient temperature (`27 °C`).

## 2. Asset & Dependency Licenses

- **Three.js (`three`)**: MIT License (runtime 3D WebGL rendering).
- **Vite (`vite`), TypeScript (`typescript`), Vitest (`vitest`), Playwright Core (`playwright-core`)**: MIT / Apache-2.0 development & testing tools (not bundled into runtime except Three.js).
- **3D Geometry, Textures, and Audio**: 100% procedurally generated in-browser via Three.js geometry primitives, HTML5 2D `CanvasTexture`, and Web Audio API synthesizers — **zero external paid or copyrighted asset dependencies**.

## 3. Automated Testing & Verification Report

### Unit Tests (`npm test` — Vitest)
- `src/simulation/Simulation.test.ts`: 4/4 tests passing:
  1. DOL startup inrush peak (>250 A) vs VFD controlled startup (<120 A).
  2. Synchronized 4-bar linkage kinematics maintaining pitman pin geometry across crank rotation.
  3. SafetySystem blocking live/un-locked maintenance repairs until PPE, permit, QF1 isolation, LOTO lock/tag, and 0 V verification complete.
  4. ModernizationSystem startup profile generation.

### Production Build (`npm run build`)
- `tsc && vite build` passed cleanly (`0` TypeScript errors), outputting bundled assets into `dist/`.

### Browser Verification (`scripts/verify-browser.mjs` — Headless Chrome + WebGL)
- **Console Errors**: `0`
- **Page Errors**: `0`
- **Verified Flows**:
  - Kazakh (`kk`) and Russian (`ru`) main menu & live HUD switching.
  - 3D oilfield rendering, Batyrzhan movement (`WASD` + `Shift`), camera toggle (`V`), headlamp (`F`).
  - Cabinet close-up inspection opening, 3D component picking, BEFORE (DOL) 356.2 A inrush startup with Clamp Meter readings, and AFTER (VFD) 69.9 A ramp with live VFD OLED display and Thermal Camera readings.
  - Fault injection (`motor_overload`), unsafe repair rejection toast (`ТЫЙЫМ САЛЫНҒАН!`), full LOTO workflow, and safe repair confirmation.
  - Modernization comparison modal with animated Canvas charts and BEFORE/AFTER switching.
  - 10-stage Presentation Mode camera transitions and playback controls.

### Measured Performance (Headless Chrome with Software SwiftShader WebGL, 1440×900, Medium Preset)
- **Draw Calls**: `248–348`
- **Triangles**: `16,372–22,780`
- **Pixel Ratio**: `1.00`
- **Software SwiftShader Frame Time**: `50 ms` (~`20 FPS` under CPU-only SwiftShader; hardware-accelerated desktop/laptop GPUs expected to run substantially faster — native hardware FPS was not measured in this headless session).

## 4. Known Limitations

- In this headless environment without a hardware GPU DevTools session, WebGL ran via ANGLE SwiftShader (`20 FPS` measured in software rendering).
- Default motor nameplate specs and Batyrzhan's face texture use procedural/illustrative placeholders until real Kumkol Service specs and portrait photos are placed in `src/config/`.
- Pipeline heating, transformer oil, and insulation values are simulated behavioral models rather than physical FEA/CFD thermal solvers.
