# KUMKOL 3D — Industrial Electrical & Beam Pumping Unit Simulator

**Author:** Тұрсынтай Батыржан (Tursyntai Batyrzhan)  
**University:** Korkyt Ata Kyzylorda University  
**Enterprise Context:** Kumkol Service — Industrial Electrician (15-day rotational schedule)

> **Important Engineering Notice:**  
> All electrical values, motor nameplate defaults, energy figures, and thermal curves in this simulator are **simulated/illustrative educational models**, not measured field data from a specific Kumkol well. The 3D site is inspired by oilfield beam-pumping installations in Kazakhstan and does not claim to be an exact replica without verified site photographs and single-line diagrams.

## Key Capabilities

- **3D Oilfield Site** includes the beam pumping unit, heated flowline, workbench, service truck, and connected electrical yard. The yard contains an overhead three-phase line, Q0, the three-pole РЛНД and its earthing blades, and a three-compartment КТП with selectable 6/0.4 and 10/0.4 kV profiles.
- **Mechanically Synchronized Beam Pumping Unit (`src/equipment/BeamPumpingUnit.ts`, `src/simulation/MechanicalSimulation.ts`)**: Exact 4-bar linkage solver synchronizing electric motor shaft → belt pulleys → gearbox → cranks & counterweights → pitman connecting rods → walking beam → horsehead → polished rod.
- **Interactive Motor Control Cabinet** has QF3, QFC, X1, PE, a live meter, five status lamps, and 3D START, STOP, E-STOP and RESET pushbuttons. Its virtual cutaway supports **BEFORE (DOL)** and **AFTER (VFD)** inspection. The QF1 incoming breaker and QF2 pump feeder are in the КТП distribution bay.
- **Connected Electrical Simulation** drives the single-line diagram and couples DOL/VFD starting, protection, coast-down, motor heating, and the mechanical solver.
- **Industrial Safety & LOTO (`src/safety/SafetySystem.ts`)**: Enforces PPE inspection, work permit, breaker isolation, LOTO padlock/tag, and zero-voltage verification before maintenance repairs.
- **Modernization Proposal & Animated Charts (`src/modernization/ModernizationSystem.ts`, `src/ui/ComparisonChartCanvas.ts`)**: Side-by-side BEFORE vs AFTER comparison with editable motor nameplate parameters and animated startup current & torque charts.
- **Training** includes the original missions, free exploration and presentation, plus ten electrical exercises that evaluate equipment states and player actions.
- **Kazakh and Russian** are available throughout the interface. The physical pushbuttons and motor use generated sound effects.

## Controls

| Key / Input | Action |
| :--- | :--- |
| `W A S D` | Move Batyrzhan |
| `Shift` | Run |
| `Mouse Drag` / `Wheel` | Orbit camera / Zoom |
| `E` | Inspect nearby equipment |
| `F` | Toggle hard-hat headlamp |
| `V` | Switch 3rd-person / 1st-person camera |
| `Esc` | Exit inspection / presentation or toggle Main Menu |
| **Бір сызықты сұлба / Однолинейная схема** | Open the live diagram, locate equipment in 3D, or select electrical exercises |

Use the virtual cutaway control to see a compartment while its physical door stays closed. The electrical overlay colors conductors by their simulated state. The exercises include virtual grid interruption and protection faults.

## Development & Build Commands

```bash
npm install
npm run dev
npm run build
npm test
```

Run `node scripts/verify-power-browser.mjs` while the development server is running. Set `CHROME_PATH` if Chrome is in a custom location. The test saves images to [screenshots/power](screenshots/power/). See the [engineering report](ENGINEERING_REPORT.md) for assumptions and verification.

## Updating Batyrzhan's Appearance & Real Equipment Specifications

1. **Character Face / Appearance (`src/config/characterConfig.ts`)**:  
   Place a cropped portrait image under `public/assets/batyrzhan_face.jpg` and set `facePhotoUrl: '/assets/batyrzhan_face.jpg'` in `BATYRZHAN_CONFIG`. Colors for hard hat, workwear, gloves, and boots are configurable in the same file.
2. **Real Motor Nameplate & Site Parameters (`src/config/equipmentConfig.ts`)**:  
   Update `DEFAULT_BEFORE_MOTOR_SPEC`, `DEFAULT_AFTER_MOTOR_SPEC`, and `PUMPJACK_KINEMATICS` with verified values from Kumkol Service equipment passports, or edit power, rated current, and RPM live inside the **Modernization** comparison modal.
