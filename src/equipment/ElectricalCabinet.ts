import * as THREE from 'three';
import {
  CabinetComponentInfo,
  ColliderBox,
  ElectricalState,
  ModernizationMode,
  SafetyState,
} from '../core/Types';
import { ProceduralTextures } from '../scene/Textures';

export const CABINET_COMPONENTS: CabinetComponentInfo[] = [
  {
    id: 'qf1_breaker',
    nameKey: 'cab.comp.qf1.name',
    roleKey: 'cab.comp.qf1.role',
    modeVisibility: 'both',
    interactiveType: 'breaker',
  },
  {
    id: 'km1_contactor',
    nameKey: 'cab.comp.km1.name',
    roleKey: 'cab.comp.km1.role',
    modeVisibility: 'before',
    interactiveType: 'contactor',
  },
  {
    id: 'kk1_overload',
    nameKey: 'cab.comp.kk1.name',
    roleKey: 'cab.comp.kk1.role',
    modeVisibility: 'before',
    interactiveType: 'relay',
  },
  {
    id: 'vfd_drive',
    nameKey: 'cab.comp.vfd.name',
    roleKey: 'cab.comp.vfd.role',
    modeVisibility: 'after',
    interactiveType: 'vfd',
  },
  {
    id: 'empr_relay',
    nameKey: 'cab.comp.empr.name',
    roleKey: 'cab.comp.empr.role',
    modeVisibility: 'after',
    interactiveType: 'relay',
  },
  {
    id: 'x1_terminals',
    nameKey: 'cab.comp.x1.name',
    roleKey: 'cab.comp.x1.role',
    modeVisibility: 'both',
    interactiveType: 'terminal',
  },
  {
    id: 'pe_ground_bar',
    nameKey: 'cab.comp.pe.name',
    roleKey: 'cab.comp.pe.role',
    modeVisibility: 'both',
    interactiveType: 'ground',
  },
  {
    id: 'btn_start',
    nameKey: 'cab.comp.start.name',
    roleKey: 'cab.comp.start.role',
    modeVisibility: 'both',
    interactiveType: 'button_start',
  },
  {
    id: 'btn_stop',
    nameKey: 'cab.comp.stop.name',
    roleKey: 'cab.comp.stop.role',
    modeVisibility: 'both',
    interactiveType: 'button_stop',
  },
  {
    id: 'btn_estop',
    nameKey: 'cab.comp.estop.name',
    roleKey: 'cab.comp.estop.role',
    modeVisibility: 'both',
    interactiveType: 'button_estop',
  },
];

export class ElectricalCabinet {
  public readonly group = new THREE.Group();
  public readonly pickableMeshes: THREE.Object3D[] = [];

  private doorPivot = new THREE.Group();
  private doorAngle = 0;
  private targetDoorAngle = 0;
  private isOpen = false;

  private beforeGroup = new THREE.Group();
  private afterGroup = new THREE.Group();
  private breakerHandleGroup = new THREE.Group();
  private lotoPadlockGroup = new THREE.Group();

  private lampPowerMat: THREE.MeshStandardMaterial;
  private lampRunMat: THREE.MeshStandardMaterial;
  private lampFaultMat: THREE.MeshStandardMaterial;

  private vfdScreenCtx: CanvasRenderingContext2D;
  private vfdScreenTex: THREE.CanvasTexture;
  private doorGaugeCtx: CanvasRenderingContext2D;
  private doorGaugeTex: THREE.CanvasTexture;
  private lastDisplayUpdate = 0;

  private highlightedId: string | null = null;
  private componentMeshes = new Map<string, THREE.Mesh>();

  constructor(textures: ProceduralTextures, position: { x: number; y: number; z: number }) {
    this.group.position.set(position.x, position.y, position.z);
    this.group.rotation.y = 0.22; // Front panel & open door face walkway & Batyrzhan

    const concreteMat = new THREE.MeshStandardMaterial({ map: textures.concrete, roughness: 0.9 });
    const cabinetMat = new THREE.MeshStandardMaterial({ color: 0x626b75, roughness: 0.45, metalness: 0.55 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.5, metalness: 0.6 });
    const backplateMat = new THREE.MeshStandardMaterial({ map: textures.cabinetBackplate, roughness: 0.4, metalness: 0.7 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xc27038, roughness: 0.3, metalness: 0.85 });
    const dinRailMat = new THREE.MeshStandardMaterial({ color: 0xb6bec7, roughness: 0.35, metalness: 0.8 });

    // Concrete plinth & steel base
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 0.78), concreteMat);
    plinth.position.set(0, 0.11, 0);
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    this.group.add(plinth);

    const baseSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.18, 0.56), darkMat);
    baseSkirt.position.set(0, 0.31, 0);
    baseSkirt.castShadow = true;
    this.group.add(baseSkirt);

    // Main Cabinet Shell (open front)
    const cabH = 1.48;
    const cabW = 0.94;
    const cabD = 0.52;
    const yBase = 0.4;

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, 0.04), cabinetMat);
    backWall.position.set(0, yBase + cabH / 2, -cabD / 2 + 0.02);
    backWall.castShadow = true;
    this.group.add(backWall);

    for (const sx of [-cabW / 2 + 0.02, cabW / 2 - 0.02]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.04, cabH, cabD), cabinetMat);
      side.position.set(sx, yBase + cabH / 2, 0);
      side.castShadow = true;
      this.group.add(side);
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(cabW + 0.06, 0.06, cabD + 0.08), cabinetMat);
    roof.position.set(0, yBase + cabH + 0.02, 0.01);
    roof.castShadow = true;
    this.group.add(roof);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(cabW, 0.04, cabD), cabinetMat);
    floor.position.set(0, yBase + 0.02, 0);
    this.group.add(floor);

    // Side High-Voltage Sign
    const hvDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.24),
      new THREE.MeshStandardMaterial({ map: textures.highVoltageSign, roughness: 0.4 })
    );
    hvDecal.rotation.y = Math.PI / 2;
    hvDecal.position.set(cabW / 2 + 0.005, yBase + 1.05, 0);
    this.group.add(hvDecal);

    // Cable Glands at Bottom + Armored Conduits entering concrete
    for (let i = -2; i <= 2; i++) {
      const gland = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.08, 10), darkMat);
      gland.position.set(i * 0.14, yBase - 0.02, 0.04);
      this.group.add(gland);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.24, 8), darkMat);
      cable.position.set(i * 0.14, yBase - 0.14, 0.04);
      this.group.add(cable);
    }

    // Interior Mounting Plate & Cable Ducts & DIN Rails
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.32, 0.02), backplateMat);
    plate.position.set(0, yBase + cabH / 2, -cabD / 2 + 0.06);
    this.group.add(plate);

    for (const ry of [1.56, 1.18, 0.78]) {
      const din = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.035, 0.018), dinRailMat);
      din.position.set(0, ry, -cabD / 2 + 0.08);
      this.group.add(din);
    }

    // PVC Wire Ducts (Cable channels)
    const ductMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.6 });
    for (const dy of [1.72, 1.36, 0.96]) {
      const hDuct = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 0.055), ductMat);
      hDuct.position.set(0, dy, -cabD / 2 + 0.095);
      this.group.add(hDuct);
    }
    for (const dx of [-0.36, 0.36]) {
      const vDuct = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.18, 0.055), ductMat);
      vDuct.position.set(dx, 1.18, -cabD / 2 + 0.095);
      this.group.add(vDuct);
    }

    // Shared Component: Main Circuit Breaker QF1 (Top Left)
    const qf1Mesh = this.registerComponent(
      'qf1_breaker',
      new THREE.BoxGeometry(0.16, 0.22, 0.11),
      new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.4, metalness: 0.1 }),
      new THREE.Vector3(-0.22, 1.56, -0.13)
    );
    this.group.add(qf1Mesh);
    this.group.add(this.makeDecal('QF1 100A', 0.12, 0.04, new THREE.Vector3(-0.22, 1.64, -0.072)));

    // Breaker toggle handle
    this.breakerHandleGroup.position.set(-0.22, 1.56, -0.07);
    const handleStick = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.06), darkMat);
    this.breakerHandleGroup.add(handleStick);
    this.group.add(this.breakerHandleGroup);

    // LOTO Padlock & Red Tag (hidden unless LOTO applied)
    this.lotoPadlockGroup.position.set(-0.22, 1.51, -0.04);
    const padlockBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.06, 0.025),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3 })
    );
    const tag = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.11, 0.008),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.5 })
    );
    tag.position.set(0.04, -0.07, 0.01);
    this.lotoPadlockGroup.add(padlockBody, tag);
    this.lotoPadlockGroup.visible = false;
    this.group.add(this.lotoPadlockGroup);

    // Shared Component: Terminal Blocks X1 (Bottom DIN Rail)
    const x1Mesh = this.registerComponent(
      'x1_terminals',
      new THREE.BoxGeometry(0.46, 0.09, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.5 }),
      new THREE.Vector3(-0.08, 0.78, -0.15)
    );
    this.group.add(x1Mesh);
    this.group.add(this.makeDecal('X1: L1 L2 L3 | CTRL', 0.36, 0.045, new THREE.Vector3(-0.08, 0.78, -0.112)));

    // Shared Component: Grounding PE Busbar (Bottom Right)
    const peMesh = this.registerComponent(
      'pe_ground_bar',
      new THREE.BoxGeometry(0.22, 0.05, 0.04),
      copperMat,
      new THREE.Vector3(0.24, 0.64, -0.16)
    );
    this.group.add(peMesh);
    this.group.add(this.makeDecal('PE', 0.08, 0.036, new THREE.Vector3(0.24, 0.69, -0.15)));

    // Color-coded 3-phase power wires (L1 brown, L2 black, L3 grey/red)
    const phaseColors = [0x92400e, 0x111827, 0xb91c1c];
    for (let p = 0; p < 3; p++) {
      const wire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, 0.72, 6),
        new THREE.MeshStandardMaterial({ color: phaseColors[p], roughness: 0.5 })
      );
      wire.position.set(-0.26 + p * 0.035, 1.18, -0.12);
      this.group.add(wire);
    }

    // === BEFORE MODE COMPONENTS (Traditional DOL Contactor + Thermal Overload) ===
    this.group.add(this.beforeGroup);
    const km1 = this.registerComponent(
      'km1_contactor',
      new THREE.BoxGeometry(0.16, 0.19, 0.13),
      new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.45 }),
      new THREE.Vector3(0.08, 1.56, -0.12)
    );
    this.beforeGroup.add(km1);
    this.beforeGroup.add(this.makeDecal('KM1 380V', 0.13, 0.042, new THREE.Vector3(0.08, 1.61, -0.052)));

    const kk1 = this.registerComponent(
      'kk1_overload',
      new THREE.BoxGeometry(0.15, 0.16, 0.11),
      new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.45 }),
      new THREE.Vector3(0.08, 1.18, -0.13)
    );
    this.beforeGroup.add(kk1);
    this.beforeGroup.add(this.makeDecal('KK1 RELAY', 0.13, 0.04, new THREE.Vector3(0.08, 1.23, -0.072)));

    const resetBtn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.03, 10),
      new THREE.MeshStandardMaterial({ color: 0x2563eb })
    );
    resetBtn.rotation.x = Math.PI / 2;
    resetBtn.position.set(0.08, 1.18, -0.07);
    this.beforeGroup.add(resetBtn);

    // === AFTER MODE COMPONENTS (Modern VFD + Electronic Motor Protection Relay) ===
    this.group.add(this.afterGroup);
    const vfdMesh = this.registerComponent(
      'vfd_drive',
      new THREE.BoxGeometry(0.24, 0.38, 0.19),
      new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.35, metalness: 0.4 }),
      new THREE.Vector3(0.11, 1.46, -0.1)
    );
    this.afterGroup.add(vfdMesh);

    // Live VFD Digital Keypad Screen
    const vfdCanvas = document.createElement('canvas');
    vfdCanvas.width = 256;
    vfdCanvas.height = 160;
    this.vfdScreenCtx = vfdCanvas.getContext('2d')!;
    this.vfdScreenTex = new THREE.CanvasTexture(vfdCanvas);
    this.vfdScreenTex.colorSpace = THREE.SRGBColorSpace;
    const vfdScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 0.12),
      new THREE.MeshBasicMaterial({ map: this.vfdScreenTex })
    );
    vfdScreen.position.set(0.11, 1.54, 0.0);
    this.afterGroup.add(vfdScreen);

    const emprMesh = this.registerComponent(
      'empr_relay',
      new THREE.BoxGeometry(0.14, 0.16, 0.11),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.4 }),
      new THREE.Vector3(-0.18, 1.18, -0.13)
    );
    this.afterGroup.add(emprMesh);
    this.afterGroup.add(this.makeDecal('EMPR-E', 0.11, 0.04, new THREE.Vector3(-0.18, 1.21, -0.072)));

    this.afterGroup.visible = false;

    // === HINGED CABINET DOOR WITH CONTROLS & GAUGES ===
    this.doorPivot.position.set(-cabW / 2, yBase, cabD / 2);
    this.group.add(this.doorPivot);

    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, 0.035), cabinetMat);
    doorPanel.position.set(cabW / 2, cabH / 2, 0);
    doorPanel.castShadow = true;
    this.doorPivot.add(doorPanel);

    // Hinges on left edge
    for (const hy of [0.22, 0.74, 1.26]) {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 10), darkMat);
      hinge.position.set(0, hy, 0.02);
      this.doorPivot.add(hinge);
    }

    // Key lock handle on right side of door
    const doorLock = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.04), darkMat);
    doorLock.position.set(cabW - 0.08, cabH * 0.5, 0.025);
    this.doorPivot.add(doorLock);

    // Door Gauge Panel (Voltmeter + Ammeter canvas)
    const gCan = document.createElement('canvas');
    gCan.width = 256;
    gCan.height = 128;
    this.doorGaugeCtx = gCan.getContext('2d')!;
    this.doorGaugeTex = new THREE.CanvasTexture(gCan);
    this.doorGaugeTex.colorSpace = THREE.SRGBColorSpace;
    const gaugeScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.2),
      new THREE.MeshBasicMaterial({ map: this.doorGaugeTex })
    );
    gaugeScreen.position.set(cabW * 0.5, 1.15, 0.022);
    this.doorPivot.add(gaugeScreen);

    // Status Indicator Lights on Door
    this.lampPowerMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x1d4ed8, emissiveIntensity: 0.9 });
    this.lampRunMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x000000, emissiveIntensity: 0.0 });
    this.lampFaultMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x000000, emissiveIntensity: 0.0 });

    const lampGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.025, 12);
    for (const [lx, mat] of [
      [0.3, this.lampPowerMat],
      [0.47, this.lampRunMat],
      [0.64, this.lampFaultMat],
    ] as [number, THREE.MeshStandardMaterial][]) {
      const lamp = new THREE.Mesh(lampGeo, mat);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(lx, 0.96, 0.022);
      this.doorPivot.add(lamp);
    }

    // Door Pushbuttons: START, STOP, E-STOP (interactive!)
    const startBtn = this.registerComponent(
      'btn_start',
      new THREE.CylinderGeometry(0.028, 0.028, 0.03, 14),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.35 }),
      new THREE.Vector3(0.32, 0.82, 0.025)
    );
    startBtn.rotation.x = Math.PI / 2;
    this.doorPivot.add(startBtn);

    const stopBtn = this.registerComponent(
      'btn_stop',
      new THREE.CylinderGeometry(0.028, 0.028, 0.03, 14),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 }),
      new THREE.Vector3(0.47, 0.82, 0.025)
    );
    stopBtn.rotation.x = Math.PI / 2;
    this.doorPivot.add(stopBtn);

    const estopCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.012, 14),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
    );
    estopCollar.rotation.x = Math.PI / 2;
    estopCollar.position.set(0.64, 0.82, 0.02);
    this.doorPivot.add(estopCollar);

    const estopBtn = this.registerComponent(
      'btn_estop',
      new THREE.CylinderGeometry(0.036, 0.032, 0.04, 14),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.3 }),
      new THREE.Vector3(0.64, 0.82, 0.035)
    );
    estopBtn.rotation.x = Math.PI / 2;
    this.doorPivot.add(estopBtn);
  }

  private makeDecal(text: string, w: number, h: number, pos: THREE.Vector3): THREE.Mesh {
    const can = document.createElement('canvas');
    can.width = 192;
    can.height = 48;
    const ctx = can.getContext('2d')!;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 192, 48);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, 189, 45);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 96, 25);
    const tex = new THREE.CanvasTexture(can);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    mesh.position.copy(pos);
    return mesh;
  }

  private registerComponent(
    id: string,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: THREE.Vector3
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    mesh.userData.componentId = id;
    mesh.castShadow = true;
    this.pickableMeshes.push(mesh);
    this.componentMeshes.set(id, mesh);
    return mesh;
  }

  setOpen(open: boolean): void {
    this.isOpen = open;
    this.targetDoorAngle = open ? -Math.PI * 0.68 : 0;
  }

  getIsOpen(): boolean {
    return this.isOpen;
  }

  setModernizationMode(mode: ModernizationMode): void {
    this.beforeGroup.visible = mode === 'before';
    this.afterGroup.visible = mode === 'after';
  }

  setHighlightedComponent(id: string | null): void {
    if (this.highlightedId === id) return;
    if (this.highlightedId) {
      const prev = this.componentMeshes.get(this.highlightedId);
      if (prev && prev.material instanceof THREE.MeshStandardMaterial) {
        prev.material.emissive.setHex(0x000000);
      }
    }
    this.highlightedId = id;
    if (id) {
      const next = this.componentMeshes.get(id);
      if (next && next.material instanceof THREE.MeshStandardMaterial) {
        next.material.emissive.setHex(0x785000);
      }
    }
  }

  getInspectCameraTarget(): { eye: THREE.Vector3; lookAt: THREE.Vector3 } {
    this.group.updateMatrixWorld();
    const localEye = new THREE.Vector3(0.05, 1.24, 1.48);
    const localLook = new THREE.Vector3(0.0, 1.18, -0.08);
    return {
      eye: localEye.applyMatrix4(this.group.matrixWorld),
      lookAt: localLook.applyMatrix4(this.group.matrixWorld),
    };
  }

  update(
    dt: number,
    elec: Readonly<ElectricalState>,
    safety: Readonly<SafetyState>,
    timeSec: number
  ): void {
    // Smooth door swing
    this.doorAngle += (this.targetDoorAngle - this.doorAngle) * Math.min(1, dt * 6.5);
    this.doorPivot.rotation.y = this.doorAngle;

    // Breaker handle & LOTO padlock visibility
    this.breakerHandleGroup.rotation.x = elec.mainBreakerClosed ? -0.45 : 0.45;
    this.lotoPadlockGroup.visible = safety.lotoLockApplied;

    // Status lamps
    this.lampPowerMat.emissiveIntensity =
      elec.transformerSupplyAvailable && elec.mainBreakerClosed ? 1.1 : 0.05;
    this.lampRunMat.emissive.setHex(0x22c55e);
    this.lampRunMat.emissiveIntensity =
      elec.operatingState === 'RUNNING' || elec.operatingState === 'STARTING' ? 1.2 : 0.0;
    this.lampFaultMat.emissive.setHex(0xef4444);
    this.lampFaultMat.emissiveIntensity =
      elec.protectionTripped || elec.activeFault !== 'none' ? 1.4 : 0.0;

    // Update CanvasTextures at ~5 Hz for efficiency
    if (timeSec - this.lastDisplayUpdate > 0.2) {
      this.lastDisplayUpdate = timeSec;
      this.redrawDoorGauges(elec);
      if (this.afterGroup.visible) {
        this.redrawVfdDisplay(elec);
      }
    }
  }

  private redrawDoorGauges(elec: Readonly<ElectricalState>): void {
    const ctx = this.doorGaugeCtx;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 124);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('LINE VOLTAGE', 14, 28);
    ctx.fillText('MOTOR CURRENT', 138, 28);

    ctx.fillStyle = elec.mainBreakerClosed ? '#38bdf8' : '#64748b';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(`${elec.lineVoltageV.toFixed(0)} V`, 14, 66);

    ctx.fillStyle = elec.lineCurrentA > 75 ? '#f59e0b' : '#22c55e';
    ctx.fillText(`${elec.lineCurrentA.toFixed(1)} A`, 138, 66);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '13px monospace';
    ctx.fillText(`STATE: ${elec.operatingState}`, 14, 104);
    this.doorGaugeTex.needsUpdate = true;
  }

  private redrawVfdDisplay(elec: Readonly<ElectricalState>): void {
    const ctx = this.vfdScreenCtx;
    ctx.fillStyle = '#06202a';
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = '#14b8a6';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, 250, 154);

    ctx.fillStyle = '#5eead4';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('VFD DRIVE // ЧРП', 14, 26);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px monospace';
    ctx.fillText(`${elec.vfdActualFrequencyHz.toFixed(1)} Hz`, 14, 72);

    ctx.fillStyle = '#a7f3d0';
    ctx.font = '16px monospace';
    ctx.fillText(`I: ${elec.lineCurrentA.toFixed(1)}A   DC: ${elec.vfdDcBusV.toFixed(0)}V`, 14, 106);
    ctx.fillText(`RPM: ${elec.motorSpeedRpm.toFixed(0)}  T: ${elec.motorTemperatureC.toFixed(0)}C`, 14, 134);
    this.vfdScreenTex.needsUpdate = true;
  }

  getColliders(): ColliderBox[] {
    const p = this.group.position;
    return [
      {
        id: 'electrical_cabinet',
        minX: p.x - 0.85,
        maxX: p.x + 0.85,
        minZ: p.z - 0.85,
        maxZ: p.z + 0.85,
        maxY: 2.0,
      },
    ];
  }
}
