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
  - `OilfieldEnvironment.ts`: Terrain, well pad, 10/0.4 kV substation, overhead 3-phase catenary lines & bushing drops, cable conduits, heated flowline & trace box, copper grounding bus, workbench, service pickup truck, `InstancedMesh` desert scrub, and distant pumpjacks/storage tanks.
- `src/equipment/`
  - `BeamPumpingUnit.ts`: Multi-part mechanical beam pump synced to `MechanicalSimulation`.
  - `ElectricalCabinet.ts`: Interactive cabinet with raycast-pickable internal/front components, animated door/breaker/LOTO padlock, and live CanvasTexture meters + VFD screen.
- `src/character/` & `src/camera/` & `src/interaction/`
  - `BatyrzhanModel.ts` & `CharacterController.ts`: Articulated adult electrician mesh, procedural walk/run/idle/interact/inspect animations, headlamp spotlight, and AABB collision.
  - `CameraController.ts`: 3rd-person orbit with collider pullback, 1st-person eye camera, cabinet inspection framing, and presentation spline camera.
  - `InteractionSystem.ts`: Proximity target selection and cabinet component raycasting.
- `src/simulation/`, `src/safety/`, `src/faults/`, `src/diagnostics/`, `src/modernization/`, `src/missions/`, `src/presentation/`
  - Domain engines decoupled from DOM and Three.js rendering, unit-tested via Vitest (`src/simulation/Simulation.test.ts`).
- `src/audio/`, `src/i18n/`, `src/settings/`, `src/ui/`
  - Web Audio procedural synthesizer, Kazakh/Russian localization dictionaries, LOW/MEDIUM/HIGH graphics presets, performance monitor, HTML5 Canvas comparison charts, and non-detaching HUD manager (`UIManager.ts`).
