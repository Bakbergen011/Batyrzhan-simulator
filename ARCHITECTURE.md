# KUMKOL 3D — Modular Architecture

The codebase separates 3D rendering, physics/electrical simulation, safety/fault logic, UI, and localization into independent TypeScript modules under `src/`:

- `src/core/`
  - `Types.ts`: Shared interfaces for electrical/mechanical states, faults, safety, diagnostics, missions, colliders, and performance metrics.
  - `EventBus.ts`: Lightweight typed pub/sub utility.
  - `Engine.ts`: Main loop coordinating Three.js renderer, input handling, coupled simulation stepping, mission evaluation, audio synthesis, and throttled HUD updates.
- `src/config/`
  - `equipmentConfig.ts`: Editable motor nameplate defaults, 4-bar pumpjack kinematics constants, and oilfield spatial layout.
  - `characterConfig.ts`: Configurable character identity, PPE palette, and `facePhotoUrl` hook.
- `src/scene/`
  - `Textures.ts`: Procedural `CanvasTexture` generator (desert steppe, crushed gravel, concrete, painted weathered steel, brushed metal, hazard stripes, Kazakh/Russian safety boards, galvanized cabinet mounting plate).
  - `Lighting.ts`: Steppe sky dome gradient, hemisphere fill, and shadow-mapped directional sunlight.
- `src/environment/`
  - `OilfieldEnvironment.ts` contains the terrain, well pad, heated flowline, protective grounding demonstrator, workbench, service pickup, and distant scenery.
- `src/equipment/`
  - `BeamPumpingUnit.ts`: Multi-part mechanical beam pump synced to `MechanicalSimulation`.
  - `PowerYard.ts` builds the overhead line, Q0, РЛНД, switchable earth, cable routes, and three КТП bays. It animates blades and doors from network state and provides 3D inspection targets.
  - `ElectricalCabinet.ts` builds the MCC interior, latched emergency stop, front controls, indicators, and live meters.
- `src/character/` & `src/camera/` & `src/interaction/`
  - `BatyrzhanModel.ts` & `CharacterController.ts`: Articulated adult electrician mesh, procedural walk/run/idle/interact/inspect animations, headlamp spotlight, and AABB collision.
  - `CameraController.ts`: 3rd-person orbit with collider pullback, 1st-person eye camera, cabinet inspection framing, and presentation spline camera.
  - `InteractionSystem.ts`: Proximity target selection and cabinet component raycasting.
- `src/simulation/`, `src/safety/`, `src/faults/`, `src/diagnostics/`, `src/modernization/`, `src/missions/`, `src/presentation/`
  - Domain engines decoupled from DOM and Three.js rendering, unit-tested via Vitest (`src/simulation/Simulation.test.ts`).
  - `PowerNetwork.ts` evaluates the directed edges, equipment positions, access interlocks, and motor run request. `ElectricalSimulation.ts` uses the network state to calculate motor operation, telemetry, and protection. `SafetySystem.ts` evaluates simulated work authorization and LOTO for access.
- `src/audio/`, `src/i18n/`, `src/settings/`, `src/ui/`
  - `PowerPanel.ts` connects the bilingual diagram, equipment inspector, and exercise completion criteria to the same state used by the scene. `AudioEngine.ts` plays the generated motor and switch effects alongside the existing audio beds. The performance HUD reports measured frame time, draw calls, triangles, and adaptive pixel ratio.
