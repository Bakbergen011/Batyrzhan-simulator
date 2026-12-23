# KUMKOL 3D — Industrial Electrical & Beam Pumping Unit Simulator

**Author:** Тұрсынтай Батыржан (Tursyntai Batyrzhan)  
**University:** Korkyt Ata Kyzylorda University  
**Enterprise Context:** Kumkol Service — Industrial Electrician (15-day rotational schedule)

> **Important Engineering Notice:**  
> All electrical values, motor nameplate defaults, energy figures, and thermal curves in this simulator are **simulated/illustrative educational models**, not measured field data from a specific Kumkol well. The 3D site is inspired by oilfield beam-pumping installations in Kazakhstan and does not claim to be an exact replica without verified site photographs and single-line diagrams.

## Key Capabilities

- **3D Oilfield Site (`src/environment/OilfieldEnvironment.ts`)**: Beam pumping unit on concrete foundation, 10/0.4 kV transformer substation with safety fence and overhead catenary drop leads, oil flowline with electrical heat tracing, copper grounding grid, safety board, maintenance workbench, field service pickup truck, and distant oilfield silhouettes.
- **Mechanically Synchronized Beam Pumping Unit (`src/equipment/BeamPumpingUnit.ts`, `src/simulation/MechanicalSimulation.ts`)**: Exact 4-bar linkage solver synchronizing electric motor shaft → belt pulleys → gearbox → cranks & counterweights → pitman connecting rods → walking beam → horsehead → polished rod.
- **Interactive Electrical Control Cabinet (`src/equipment/ElectricalCabinet.ts`)**: Hinged door, lock, LOTO padlock/tag visual, DIN rails, wire ducts, QF1 main breaker, X1 terminals, copper PE grounding busbar, live Voltmeter/Ammeter panel, START/STOP/E-STOP buttons, and hot-swappable **BEFORE (DOL KM1 + KK1)** vs **AFTER (VFD with live OLED screen + EMPR)** interior.
- **Coupled Electrical Simulation (`src/simulation/ElectricalSimulation.ts`)**: Models 3-phase supply, voltage sag during DOL locked-rotor inrush (~6.1×), VFD smooth frequency/voltage ramp (~1.2×), mechanical rod-load coupling, thermal heating, and 10 fault scenarios.
- **Industrial Safety & LOTO (`src/safety/SafetySystem.ts`)**: Enforces PPE inspection, work permit, breaker isolation, LOTO padlock/tag, and zero-voltage verification before maintenance repairs.
- **Modernization Proposal & Animated Charts (`src/modernization/ModernizationSystem.ts`, `src/ui/ComparisonChartCanvas.ts`)**: Side-by-side BEFORE vs AFTER comparison with editable motor nameplate parameters and animated startup current & torque charts.
- **10 Structured Training Missions + Free Exploration (`src/missions/MissionSystem.ts`)** and **10-Stage Live Cinematic Presentation Mode (`src/presentation/PresentationMode.ts`)** for demonstration to the university rector.
- **Bilingual Kazakh (`kk`) & Russian (`ru`) Localization (`src/i18n/`)** and **Procedural Web Audio (`src/audio/AudioEngine.ts`)**.

## Controls

| Key / Input | Action |
| :--- | :--- |
| `W A S D` | Move Batyrzhan |
| `Shift` | Run |
| `Mouse Drag` / `Wheel` | Orbit camera / Zoom |
| `E` | Interact with nearest equipment / Enter cabinet inspection |
| `F` | Toggle hard-hat headlamp |
| `V` | Switch 3rd-person / 1st-person camera |
| `Esc` | Exit inspection / presentation or toggle Main Menu |

## Development & Build Commands

```bash
npm install
npm run dev
npm run build
npm test
```

## Updating Batyrzhan's Appearance & Real Equipment Specifications

1. **Character Face / Appearance (`src/config/characterConfig.ts`)**:  
   Place a cropped portrait image under `public/assets/batyrzhan_face.jpg` and set `facePhotoUrl: '/assets/batyrzhan_face.jpg'` in `BATYRZHAN_CONFIG`. Colors for hard hat, workwear, gloves, and boots are configurable in the same file.
2. **Real Motor Nameplate & Site Parameters (`src/config/equipmentConfig.ts`)**:  
   Update `DEFAULT_BEFORE_MOTOR_SPEC`, `DEFAULT_AFTER_MOTOR_SPEC`, and `PUMPJACK_KINEMATICS` with verified values from Kumkol Service equipment passports, or edit power, rated current, and RPM live inside the **Modernization** comparison modal.
