import * as THREE from 'three';
import {
  CameraMode,
  ColliderBox,
  FaultType,
  GraphicsPreset,
  ModernizationMode,
  MotorNameplateSpec,
} from './Types';
import { SITE_LAYOUT, DEFAULT_BEFORE_MOTOR_SPEC, DEFAULT_AFTER_MOTOR_SPEC } from '../config/equipmentConfig';
import {
  detectInitialGraphicsPreset,
  GRAPHICS_PRESETS,
} from '../settings/GraphicsSettings';
import { createProceduralTextures, ProceduralTextures } from '../scene/Textures';
import { setupLighting, SceneLighting } from '../scene/Lighting';
import { OilfieldEnvironment } from '../environment/OilfieldEnvironment';
import { BeamPumpingUnit } from '../equipment/BeamPumpingUnit';
import { ElectricalCabinet } from '../equipment/ElectricalCabinet';
import { PowerYard } from '../equipment/PowerYard';
import { CharacterController } from '../character/CharacterController';
import { CameraController } from '../camera/CameraController';
import { InteractionSystem } from '../interaction/InteractionSystem';
import { ElectricalSimulation } from '../simulation/ElectricalSimulation';
import { MechanicalSimulation } from '../simulation/MechanicalSimulation';
import { SafetySystem } from '../safety/SafetySystem';
import { FaultSystem } from '../faults/FaultSystem';
import { DiagnosticTools } from '../diagnostics/DiagnosticTools';
import { ModernizationSystem } from '../modernization/ModernizationSystem';
import { MissionSystem } from '../missions/MissionSystem';
import { PresentationMode, PresentationStage } from '../presentation/PresentationMode';
import { AudioEngine } from '../audio/AudioEngine';
import { Localization } from '../i18n/Localization';
import { PerformanceMonitor } from '../ui/PerformanceMonitor';
import { UIManager } from '../ui/UIManager';
import { PowerPanel } from '../ui/PowerPanel';
import type { NetworkAction, PrimaryPreset, Section, SwitchId } from '../simulation/PowerNetwork';

export class Engine {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private textures: ProceduralTextures;
  private lighting: SceneLighting;

  private environment: OilfieldEnvironment;
  private pumpjack: BeamPumpingUnit;
  private cabinet: ElectricalCabinet;
  private yard: PowerYard;
  private character: CharacterController;
  private cameraCtrl: CameraController;
  private interaction: InteractionSystem;

  private elecSim = new ElectricalSimulation();
  private mechSim = new MechanicalSimulation();
  private safetySys = new SafetySystem();
  private faultSys = new FaultSystem();
  private diagTools = new DiagnosticTools();
  private modSys = new ModernizationSystem();
  private missionSys = new MissionSystem();
  private audio = new AudioEngine();
  private i18n = new Localization();
  private perfMon = new PerformanceMonitor();
  private presentation: PresentationMode;
  private ui: UIManager;
  private powerPanel: PowerPanel;
  private powerView: string | null = null;
  private cutaways = new Set<Section>();

  private preset: GraphicsPreset;
  private colliders: ColliderBox[] = [];
  private interactedTargets = new Set<string>();
  private inspectedComponents = new Set<string>();
  private cabinetEverInspected = false;
  private comparisonOpened = false;
  private reportOpened = false;
  private runningObserveSec = 0;

  private beforeSpecSnapshot: MotorNameplateSpec = { ...DEFAULT_BEFORE_MOTOR_SPEC };
  private afterSpecSnapshot: MotorNameplateSpec = { ...DEFAULT_AFTER_MOTOR_SPEC };

  private elapsedSec = 0;
  private lastHudRender = 0;
  private rafId = 0;
  private prevCameraModeBeforeInspect: CameraMode = 'third_person';
  private adaptiveScale = 1;
  private lastAdaptiveCheck = 0;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.canvas = canvas;
    this.preset = detectInitialGraphicsPreset();
    const gfx = GRAPHICS_PRESETS[this.preset];

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: gfx.antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = gfx.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.applyGraphicsPreset(this.preset, false);

    this.scene = new THREE.Scene();
    this.textures = createProceduralTextures();
    this.lighting = setupLighting(this.scene, gfx.shadowMapSize);

    // 3D World & Equipment
    this.environment = new OilfieldEnvironment(
      this.textures,
      gfx.ambientScrubCount,
      gfx.distantPumpjackCount
    );
    this.scene.add(this.environment.group);
    this.yard = new PowerYard(this.textures, this.elecSim.network);
    this.scene.add(this.yard.group);

    this.pumpjack = new BeamPumpingUnit(this.textures);
    this.scene.add(this.pumpjack.group);

    this.cabinet = new ElectricalCabinet(this.textures, SITE_LAYOUT.cabinetPosition);
    this.scene.add(this.cabinet.group);

    this.character = new CharacterController(SITE_LAYOUT.spawnPosition);
    this.scene.add(this.character.model.group);

    this.cameraCtrl = new CameraController(window.innerWidth / window.innerHeight);
    this.interaction = new InteractionSystem();

    this.colliders = [
      ...this.environment.getColliders(),
      ...this.yard.colliders,
      ...this.pumpjack.getColliders(),
      ...this.cabinet.getColliders(),
    ];
    this.character.setColliders(this.colliders);
    this.cameraCtrl.setColliders(this.colliders);

    this.presentation = new PresentationMode(
      (act) => this.handlePresentationAction(act),
      () => {
        this.cabinet.setCutaway(false);
        this.cameraCtrl.setMode('third_person');
        this.character.model.setFirstPersonVisibility(false);
        this.renderHudNow();
      }
    );

    this.ui = new UIManager(
      uiRoot,
      this.i18n,
      this.modSys,
      {
        onStartSimulator: () => {
          this.audio.resumeOnGesture();
          this.missionSys.setFreeMode(false);
          this.renderHudNow();
        },
        onStartFreeMode: () => {
          this.audio.resumeOnGesture();
          this.missionSys.setFreeMode(true);
          this.renderHudNow();
        },
        onSelectMission: (id) => {
          this.audio.resumeOnGesture();
          this.missionSys.selectMission(id);
          this.renderHudNow();
        },
        onSwitchModernization: (mode) => this.switchModernization(mode),
        onUpdateMotorSpec: (mode, partial) => {
          this.elecSim.updateMotorSpec(mode, partial);
          if (mode === 'before') Object.assign(this.beforeSpecSnapshot, partial);
          else Object.assign(this.afterSpecSnapshot, partial);
          this.refreshActiveModal();
        },
        onStartPresentation: () => this.startPresentation(),
        onPresPlayPause: () => {
          this.presentation.togglePause();
          this.renderHudNow();
        },
        onPresRestart: () => {
          this.presentation.restart();
          this.renderHudNow();
        },
        onPresPrev: () => {
          this.presentation.prevStage();
          this.renderHudNow();
        },
        onPresNext: () => {
          this.presentation.nextStage();
          this.renderHudNow();
        },
        onPresExit: () => this.presentation.stop(),
        onSetLanguage: (lang) => {
          this.i18n.setLanguage(lang);
          this.refreshActiveModal();
          this.renderHudNow();
        },
        onSetGraphicsPreset: (p) => this.applyGraphicsPreset(p, true),
        onTogglePerfHud: (show) => this.ui.setPerfHudVisible(show),
        onToggleAudio: (enabled) => {
          this.audio.setEnabled(enabled);
          this.ui.setAudioState(enabled);
        },
        onToggleCabinetDoor: () => this.toggleCabinetDoor(),
        onExitCabinetInspect: () => this.exitCabinetInspect(),
        onCommandStart: () => this.handleCommandStart(),
        onCommandStop: () => this.applyPowerAction('stop'),
        onToggleEstop: () => this.applyPowerAction(this.elecSim.network.emergencyStop ? 'release' : 'estop'),
        onToggleBreaker: () => this.handleToggleBreaker(),
        onResetProtection: () => this.applyPowerAction('reset'),
        onSetVfdFreq: (hz) => this.elecSim.setVfdTargetFrequency(hz),
        onSelectTool: (tool) => {
          this.audio.playBeep();
          this.diagTools.setActiveTool(tool);
          this.renderHudNow();
        },
        onToggleChecklist: (key) => {
          this.diagTools.toggleChecklistItem(key);
          this.renderHudNow();
        },
        onInspectPPE: () => {
          this.safetySys.inspectPPE();
          this.audio.playBeep();
          this.ui.showToast(this.i18n.t('safety.ok'), 'success');
          this.renderHudNow();
        },
        onIssuePermit: () => {
          const res = this.safetySys.issueWorkPermit();
          if (!res.allowed && res.warningKey) {
            this.audio.playWarning();
            this.ui.showToast(this.i18n.t(res.warningKey), 'warn');
          } else {
            this.audio.playBeep();
            this.ui.showToast(this.i18n.t('safety.permit') + ': ' + this.i18n.t('safety.ok'), 'success');
          }
          this.renderHudNow();
        },
        onToggleLoto: () => {
          const next = !this.safetySys.getState().lotoLockApplied;
          const res = this.safetySys.applyLotoLockAndTag(next);
          if (!res.allowed && res.warningKey) {
            this.audio.playWarning();
            this.ui.showToast(this.i18n.t(res.warningKey), 'warn');
          } else {
            this.elecSim.network.lockedOut = next;
            this.audio.playContactorClack();
          }
          this.renderHudNow();
        },
        onVerifyZeroVoltage: () => {
          const volts = this.elecSim.getState().lineVoltageV;
          const res = this.safetySys.verifyZeroVoltage(volts);
          if (!res.allowed && res.warningKey) {
            this.audio.playWarning();
            this.ui.showToast(this.i18n.t(res.warningKey), 'warn');
          } else {
            this.audio.playBeep();
            this.ui.showToast(this.i18n.t('safety.zero_v') + ': 0.0 V', 'success');
          }
          this.renderHudNow();
        },
        onInjectFault: (fault) => this.injectFault(fault),
        onDiagnoseFault: () => {
          const f = this.elecSim.getState().activeFault;
          if (f !== 'none') {
            this.faultSys.markDiagnosed(f);
            this.audio.playBeep();
            this.ui.showToast(this.i18n.t('fault.' + f + '.title') + ' — OK', 'success');
          }
          this.renderHudNow();
        },
        onRepairFault: () => this.handleRepairFault(),
        onTogglePipelineHeat: () => {
          this.elecSim.setPipelineHeat(!this.elecSim.getState().pipelineHeatActive);
          this.renderHudNow();
        },
        onReportOpened: () => {
          this.reportOpened = true;
          this.refreshActiveModal();
        },
        onComparisonOpened: () => {
          this.comparisonOpened = true;
          this.refreshActiveModal();
        },
        onOpenPower: () => {
          if (this.powerPanel.isDiagram) this.powerPanel.close();
          else this.powerPanel.open();
          this.character.clearKeys();
          this.renderHudNow();
        },
      },
      this.preset
    );
    this.powerPanel = new PowerPanel(this.elecSim.network, uiRoot, {
      focus: id => this.focusElectrical(id),
      exit: () => this.exitCabinetInspect(),
      action: id => this.applyPowerAction(id),
      door: section => this.togglePowerDoor(section),
      cutaway: section => this.toggleCutaway(section),
      voltage: kv => this.changePrimaryVoltage(kv),
      overlay: () => { this.yard.visualize = !this.yard.visualize; this.renderHudNow(); },
    });

    this.bindEvents();
    this.startLoop();
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => {
      this.cameraCtrl.resize(window.innerWidth / window.innerHeight);
      this.applyGraphicsPreset(this.preset, false);
    });

    window.addEventListener('keydown', (e) => {
      this.audio.resumeOnGesture();
      if (e.code === 'Escape') {
        if (this.presentation.isActive()) {
          this.presentation.stop();
          return;
        }
        if (this.powerPanel.isDiagram) {
          this.powerPanel.close();
          if (this.powerView) this.powerPanel.select(this.powerView);
          this.renderHudNow();
          return;
        }
        if (this.cameraCtrl.getMode() === 'cabinet_inspect') {
          this.exitCabinetInspect();
          return;
        }
        const cur = this.ui.getActiveModal();
        this.ui.setModal(cur === 'none' ? 'main_menu' : 'none');
        this.character.clearKeys();
        return;
      }

      if (this.ui.getActiveModal() !== 'none' || this.presentation.isActive() || this.powerPanel.isDiagram) return;

      this.character.setKey(e.code, true);

      if (e.code === 'KeyV' && !e.repeat) {
        if (this.cameraCtrl.getMode() !== 'cabinet_inspect') {
          const mode = this.cameraCtrl.togglePersonView();
          this.character.model.setFirstPersonVisibility(mode === 'first_person');
        }
      } else if (e.code === 'KeyF' && !e.repeat) {
        this.character.toggleHeadlamp();
        this.audio.playBeep();
      } else if (e.code === 'KeyE' && !e.repeat) {
        this.handleInteractKey();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.character.setKey(e.code, false);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.resumeOnGesture();
      if (this.cameraCtrl.getMode() === 'cabinet_inspect') {
        if (this.powerPanel.isDiagram || this.ui.getActiveModal() !== 'none') return;
        if (this.isCabinetView()) this.handleCabinetClick(e.clientX, e.clientY);
        else this.handleYardClick(e.clientX, e.clientY);
        return;
      }
      this.cameraCtrl.handlePointerDown(e.clientX, e.clientY);
    });

    window.addEventListener('pointermove', (e) => {
      if (this.cameraCtrl.getMode() === 'cabinet_inspect') {
        if (this.isCabinetView()) this.handleCabinetHover(e.clientX, e.clientY);
        return;
      }
      this.cameraCtrl.handlePointerMove(
        e.clientX,
        e.clientY,
        document.pointerLockElement === this.canvas,
        e.movementX,
        e.movementY
      );
    });

    window.addEventListener('pointerup', () => {
      this.cameraCtrl.handlePointerUp();
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        this.cameraCtrl.handleWheel(e.deltaY);
      },
      { passive: true }
    );
  }

  private handleInteractKey(): void {
    if (this.cameraCtrl.getMode() === 'cabinet_inspect') {
      this.exitCabinetInspect();
      return;
    }
    const target = this.interaction.getNearestTarget(this.character.position);
    if (!target) return;

    this.character.triggerInteract();
    this.interactedTargets.add(target.id);
    this.audio.playBeep();

    if (target.category === 'cabinet') {
      const safetyCheck = this.safetySys.canPerformLiveCabinetInspection();
      if (!safetyCheck.allowed && safetyCheck.warningKey) {
        this.audio.playWarning();
        this.ui.showToast(this.i18n.t(safetyCheck.warningKey), 'warn');
        return;
      }
      this.enterCabinetInspect();
    } else if (target.category === 'safety_sign') {
      this.safetySys.inspectPPE();
      this.safetySys.issueWorkPermit();
      this.ui.showToast(this.i18n.t('safety.ppe') + ' & ' + this.i18n.t('safety.permit') + ' — OK', 'success');
    } else if (target.category === 'motor') {
      this.interactedTargets.add('motor_inspected');
      this.focusElectrical('motor');
    } else if (target.category === 'transformer') {
      this.focusElectrical('ktp');
    } else if (target.category === 'power_yard') {
      this.focusElectrical(target.id);
    } else if (target.category === 'grounding') {
      this.ui.showToast(
        `${this.i18n.t('target.grounding.title')}: ${this.elecSim.getState().groundingResistanceOhm.toFixed(1)} Ω`,
        'success'
      );
    } else if (target.category === 'workbench') {
      this.diagTools.setActiveTool('checklist');
    } else if (target.category === 'pipeline_heater') {
      this.ui.showToast(
        `${this.i18n.t('target.pipeline_heater.title')}: ${this.elecSim.getState().pipelineHeatTempC.toFixed(1)} °C`,
        'success'
      );
    } else {
      this.ui.showToast(this.i18n.t(target.titleKey), 'success');
    }
    this.renderHudNow();
  }

  private enterCabinetInspect(): void {
    this.focusElectrical('mcc');
  }

  private isCabinetView(): boolean {
    return ['mcc', 'qf3', 'control', 'contactor', 'overload', 'terminal'].includes(this.powerView ?? '');
  }

  private focusElectrical(id: string): void {
    if (this.presentation.isActive()) return;
    if (this.cameraCtrl.getMode() !== 'cabinet_inspect') {
      this.prevCameraModeBeforeInspect = this.cameraCtrl.getMode() === 'first_person' ? 'first_person' : 'third_person';
    }
    this.powerView = id;
    if (id === 'ktp') {
      this.yard.cutaways.clear();
      this.cutaways = new Set(this.cabinet.getCutaway() ? ['mcc'] : []);
    }
    const cabinetView = this.isCabinetView();
    if (cabinetView) {
      this.cabinetEverInspected = true;
      const showInside = id !== 'mcc' && !this.elecSim.network.doors.mcc;
      this.cabinet.setCutaway(showInside);
      if (showInside) this.cutaways.add('mcc');
      else this.cutaways.delete('mcc');
    }
    const section = ['fuses', 'cable'].includes(id) ? 'hv'
      : ['bus', 'qf1', 'qf2', 'meter', 'neutral'].includes(id) || id.startsWith('aux') ? 'lv' : null;
    if (section && !this.elecSim.network.doors[section]) {
      this.cutaways.add(section);
      this.yard.cutaways.add(section);
    }
    const target = cabinetView ? this.cabinet.getInspectCameraTarget() : this.yard.view(id);
    this.cameraCtrl.setInspectTarget(target.eye, target.lookAt);
    this.character.clearKeys();
    this.character.model.setFirstPersonVisibility(false);
    this.character.setInspecting(true);
    this.powerPanel.select(id);
    this.renderHudNow();
  }

  private exitCabinetInspect(): void {
    this.powerView = null;
    this.powerPanel.close();
    this.cutaways.clear();
    this.yard.cutaways.clear();
    this.cabinet.setCutaway(false);
    this.cabinet.setHighlightedComponent(null);
    this.character.setInspecting(false);
    this.cameraCtrl.setMode(this.prevCameraModeBeforeInspect);
    this.character.model.setFirstPersonVisibility(this.prevCameraModeBeforeInspect === 'first_person');
    this.renderHudNow();
  }

  private toggleCabinetDoor(): void {
    this.togglePowerDoor('mcc');
  }

  private toggleCutaway(section: Section): void {
    const enabled = !this.cutaways.has(section);
    if (enabled) this.cutaways.add(section);
    else this.cutaways.delete(section);
    if (section === 'mcc') {
      this.cabinet.setCutaway(enabled);
      const target = this.cabinet.getInspectCameraTarget();
      this.cameraCtrl.setInspectTarget(target.eye, target.lookAt);
    } else if (enabled) this.yard.cutaways.add(section);
    else this.yard.cutaways.delete(section);
    this.renderHudNow();
  }

  private togglePowerDoor(section: Section): void {
    const n = this.elecSim.network;
    const opening = !n.doors[section];
    const safe = section === 'mcc' && opening
      ? this.safetySys.canPerformMaintenanceRepair(Boolean(n.voltage.feeder)) : { allowed: true, warningKey: undefined };
    const stopped = this.elecSim.getState().motorSpeedRpm === 0;
    const blocked = n.setDoor(section, opening, safe.allowed && stopped);
    if (blocked) {
      this.reportPowerBlock(safe.warningKey ?? `power.warning.${blocked}`);
      return;
    }
    if (this.cutaways.has(section)) this.toggleCutaway(section);
    if (section === 'mcc') {
      this.cabinet.setOpen(n.doors.mcc);
      const target = this.cabinet.getInspectCameraTarget();
      this.cameraCtrl.setInspectTarget(target.eye, target.lookAt);
    }
    this.audio.playContactorClack();
    this.renderHudNow();
  }

  private reportPowerBlock(key: string): void {
    this.audio.playWarning();
    this.ui.showToast(this.i18n.t(key), 'warn');
    if (key.startsWith('power.')) this.powerPanel.block(key);
    this.renderHudNow();
  }

  private changePrimaryVoltage(kv: PrimaryPreset): void {
    const blocked = this.elecSim.network.setPrimary(kv);
    if (blocked) {
      const select = document.getElementById('power-voltage') as HTMLSelectElement;
      if (select) select.value = String(this.elecSim.network.primaryKv);
      this.reportPowerBlock(`power.warning.${blocked}`);
    } else this.renderHudNow();
  }

  private applyPowerAction(id: NetworkAction, physical = false): void {
    const n = this.elecSim.network;
    const old = { running: n.contactor, vBus: n.voltage.bus, vFeeder: n.voltage.feeder };
    const safety = id === 'start' ? this.safetySys.canRestartEquipment() : { allowed: true, warningKey: undefined };
    if (!safety.allowed && safety.warningKey) {
      this.reportPowerBlock(safety.warningKey);
      return;
    }
    const blocked = this.elecSim.networkAction(id);
    if (blocked) { this.reportPowerBlock(blocked); return; }
    if (id === 'qf1') this.safetySys.setMainBreakerIsolated(n.position.qf1 === 'OFF');
    this.audio.playContactorClack();
    this.powerPanel.acted(id, old, physical);
    this.renderHudNow();
  }

  private handleYardClick(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const x = (clientX - rect.left) / rect.width * 2 - 1;
    const y = 1 - (clientY - rect.top) / rect.height * 2;
    const hit = this.interaction.raycastCabinetComponent(x, y, this.cameraCtrl.camera, this.yard.pickables);
    if (!hit) return;
    if (hit.startsWith('door:')) {
      const section = hit.slice(5) as Section;
      this.powerPanel.select(section);
      this.togglePowerDoor(section);
      return;
    }
    this.powerPanel.select(hit);
    if (hit === 'ground' || Object.hasOwn(this.elecSim.network.position, hit)) this.applyPowerAction(hit as NetworkAction, true);
    else this.renderHudNow();
  }

  private handleCabinetHover(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    const hitId = this.interaction.raycastCabinetComponent(
      ndcX,
      ndcY,
      this.cameraCtrl.camera,
      this.cabinet.pickableMeshes
    );
    this.cabinet.setHighlightedComponent(hitId);
  }

  private handleCabinetClick(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    const hitId = this.interaction.raycastCabinetComponent(
      ndcX,
      ndcY,
      this.cameraCtrl.camera,
      this.cabinet.pickableMeshes
    );
    if (!hitId) return;

    this.inspectedComponents.add(hitId);
    this.ui.setSelectedCabinetComponent(hitId);
    this.audio.playBeep();

    this.cabinet.press(hitId, this.elapsedSec);
    if (hitId === 'btn_start') this.applyPowerAction('start', true);
    else if (hitId === 'btn_stop') this.applyPowerAction('stop', true);
    else if (hitId === 'btn_estop') this.applyPowerAction(this.elecSim.network.emergencyStop ? 'release' : 'estop', true);
    else if (hitId === 'btn_reset') this.applyPowerAction('reset', true);
    else {
      const ids: Record<string, string> = {
        qf1_breaker: 'qf3', control_breaker: 'control', km1_contactor: 'contactor',
        kk1_overload: 'overload', empr_relay: 'overload', vfd_drive: 'contactor', pe_ground_bar: 'pe', x1_terminals: 'terminal',
      };
      if (ids[hitId]) this.powerPanel.select(ids[hitId]);
      if (hitId === 'qf1_breaker' || hitId === 'control_breaker') this.applyPowerAction(ids[hitId] as SwitchId, true);
    }
    this.renderHudNow();
  }

  private handleCommandStart(): void {
    this.applyPowerAction('start');
  }

  private handleToggleBreaker(): void {
    this.applyPowerAction('qf1');
  }

  private injectFault(fault: FaultType): void {
    this.mechSim.setExcessiveLoad(fault === 'excessive_mechanical_load');
    this.elecSim.injectFault(fault);
    if (fault !== 'none') {
      this.audio.playWarning();
    }
    this.renderHudNow();
  }

  private handleRepairFault(): void {
    const active = this.elecSim.getState().activeFault;
    if (active === 'none') return;
    const scenario = this.faultSys.getScenario(active);
    const isEnergized = Boolean(this.elecSim.network.voltage.feeder);

    if (scenario?.requiresLockoutToRepair) {
      const check = this.safetySys.canPerformMaintenanceRepair(isEnergized);
      if (!check.allowed && check.warningKey) {
        this.audio.playWarning();
        this.ui.showToast(this.i18n.t(check.warningKey), 'warn');
        return;
      }
    }

    this.mechSim.setExcessiveLoad(false);
    this.elecSim.injectFault('none');
    if (!this.elecSim.network.doors.mcc) this.elecSim.resetProtectionTrip();
    this.faultSys.markDiagnosed(active);
    this.faultSys.markResolved(active);
    this.audio.playBeep();
    this.ui.showToast(this.i18n.t('fault.resolved_msg'), 'success');
    this.renderHudNow();
  }

  private switchModernization(mode: ModernizationMode): void {
    this.elecSim.setMode(mode);
    this.pumpjack.setModernizationMode(mode);
    this.cabinet.setModernizationMode(mode);
    this.audio.playContactorClack();
    this.refreshActiveModal();
    this.renderHudNow();
  }

  private startPresentation(): void {
    this.audio.resumeOnGesture();
    if (this.powerView) this.exitCabinetInspect();
    else this.powerPanel.close();
    this.ui.setModal('none');
    this.character.model.setFirstPersonVisibility(false);
    this.cameraCtrl.setMode('presentation');
    this.presentation.start();
    this.renderHudNow();
  }

  private handlePresentationAction(act: PresentationStage['onEnterAction']): void {
    switch (act) {
      case 'reset_before':
        this.switchModernization('before');
        this.elecSim.injectFault('none');
        this.elecSim.commandStop();
        this.cabinet.setCutaway(false);
        break;
      case 'inspect_pump':
        this.cabinet.setCutaway(false);
        break;
      case 'open_cabinet':
        this.cabinet.setCutaway(true);
        break;
      case 'dol_start':
        this.switchModernization('before');
        this.elecSim.commandStart();
        this.audio.playContactorClack();
        break;
      case 'fault_demo':
        this.elecSim.injectFault('phase_loss');
        this.audio.playWarning();
        break;
      case 'switch_after_vfd':
        this.elecSim.injectFault('none');
        if (this.elecSim.network.motorProtection && !this.elecSim.resetProtectionTrip()) {
          this.elecSim.networkAction('qf3', 'ON');
        }
        this.switchModernization('after');
        this.cabinet.setCutaway(true);
        this.elecSim.commandStart();
        break;
      case 'open_comparison':
        this.cabinet.setCutaway(false);
        break;
    }
  }

  private applyGraphicsPreset(preset: GraphicsPreset, rebuildEnv: boolean): void {
    if (this.preset !== preset) this.adaptiveScale = 1;
    this.preset = preset;
    this.ui?.setGraphicsPresetState(preset);
    const gfx = GRAPHICS_PRESETS[preset];
    const pr = Math.min(window.devicePixelRatio || 1, gfx.pixelRatioMax) * gfx.renderScale * this.adaptiveScale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.lighting?.updateShadowResolution(gfx.shadowMapSize, gfx.shadowsEnabled);
    if (rebuildEnv && this.environment) {
      this.refreshActiveModal();
    }
  }

  private refreshActiveModal(): void {
    this.ui.renderModal(
      this.beforeSpecSnapshot,
      this.afterSpecSnapshot,
      this.elecSim.getState(),
      this.elecSim.getMode(),
      this.missionSys.getCompletedIds()
    );
  }

  private startLoop(): void {
    let previousFrame = performance.now();
    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      const frameDt = (now - previousFrame) / 1000;
      previousFrame = now;
      const dt = Math.min(0.05, frameDt);
      this.elapsedSec += dt;

      const modalOpen = this.ui.getActiveModal() !== 'none';
      const canMove =
        !modalOpen &&
        !this.powerPanel.isDiagram &&
        !this.presentation.isActive() &&
        this.cameraCtrl.getMode() !== 'cabinet_inspect';

      // 1. Character & Camera
      this.character.update(dt, this.cameraCtrl.getYaw(), canMove);

      if (this.presentation.isActive()) {
        const pose = this.presentation.update(dt);
        if (pose) {
          this.cameraCtrl.setPresentationPose(pose.eye, pose.lookAt);
        }
      }
      this.cameraCtrl.update(dt, this.character.position, this.character.yaw);

      // 2. Coupled Mechanical <-> Electrical Simulation
      const mechState = this.mechSim.getState();
      const { dynamicTorqueRatio } = this.mechSim.step(
        dt,
        this.elecSim.getState().motorSpeedRpm
      );
      this.elecSim.step(dt, mechState.mechanicalLoadFactor, dynamicTorqueRatio);

      const elecState = this.elecSim.getState();
      if (elecState.operatingState === 'RUNNING') {
        this.runningObserveSec += dt;
      }

      // 3. Update 3D Equipment & Environment
      this.pumpjack.update(this.mechSim, elecState.motorTemperatureC);
      this.cabinet.update(dt, elecState, this.elapsedSec, this.elecSim.network);
      this.yard.update(dt, this.elapsedSec, this.elecSim.network, elecState, this.i18n.getLanguage() === 'ru');
      this.environment.update(
        this.elapsedSec,
        elecState.pipelineHeatActive && Boolean(this.elecSim.network.voltage.aux1),
        elecState.activeFault === 'pipeline_heating_fault'
      );

      // 4. Audio
      this.audio.update(elecState, this.mechSim.getState());

      // 5. Mission Progression
      const { newlyCompleted } = this.missionSys.update({
        playerPos: this.character.position,
        electrical: elecState,
        mechanical: this.mechSim.getState(),
        safety: this.safetySys.getState(),
        mode: this.elecSim.getMode(),
        cabinetOpen: this.cabinet.getIsOpen() || this.cabinet.getCutaway(),
        cabinetInspected: this.cabinetEverInspected,
        inspectedComponentsCount: this.inspectedComponents.size,
        activeTool: this.diagTools.getActiveTool(),
        interactedTargets: this.interactedTargets,
        diagnosedFaultsCount: this.faultSys.getDiagnosedCount(),
        resolvedFaultsCount: this.faultSys.getResolvedCount(),
        comparisonOpened: this.comparisonOpened,
        reportOpened: this.reportOpened,
        runningObserveSec: this.runningObserveSec,
      });
      if (newlyCompleted) {
        this.audio.playBeep();
        this.ui.showToast(this.i18n.t(newlyCompleted.feedbackKey), 'success');
      }

      // 6. Render WebGL Frame
      this.renderer.render(this.scene, this.cameraCtrl.camera);

      // 7. Throttled HUD & Perf updates (~8 Hz)
      const perf = this.perfMon.update(Math.min(frameDt, 0.5), this.renderer);
      this.ui.updatePerfMetrics(perf);
      if (this.elapsedSec - this.lastAdaptiveCheck > 2.2 && this.preset !== 'high') {
        this.lastAdaptiveCheck = this.elapsedSec;
        const scale = perf.fps < 29 ? Math.max(0.72, this.adaptiveScale - 0.10)
          : perf.fps > 53 ? Math.min(1, this.adaptiveScale + 0.05) : this.adaptiveScale;
        if (scale !== this.adaptiveScale) {
          this.adaptiveScale = scale;
          this.applyGraphicsPreset(this.preset, false);
        }
      }
      if (this.elapsedSec - this.lastHudRender > 0.12) {
        this.lastHudRender = this.elapsedSec;
        this.renderHudNow();
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private renderHudNow(): void {
    const elec = this.elecSim.getState();
    const mech = this.mechSim.getState();
    this.ui.renderHUD({
      elec,
      mech,
      safety: this.safetySys.getState(),
      mode: this.elecSim.getMode(),
      cameraMode: this.powerView && !this.isCabinetView() ? 'third_person' : this.cameraCtrl.getMode(),
      cabinetOpen: this.cabinet.getIsOpen(),
      activeTool: this.diagTools.getActiveTool(),
      readings: this.diagTools.getReadings(elec, mech),
      checklist: this.diagTools.getChecklist(),
      nearestTarget: this.interaction.getNearestTarget(this.character.position),
      mission: this.missionSys.getCurrentMission(),
      isFreeMode: this.missionSys.isFreeMode(),
      completedCount: this.missionSys.getCompletedIds().size,
      presentationActive: this.presentation.isActive(),
      presStage: this.presentation.isActive() ? this.presentation.getCurrentStage() : undefined,
      presProgress: this.presentation.isActive() ? this.presentation.getProgressRatio() : 0,
      presPaused: this.presentation.isPaused(),
    });
    this.powerPanel.update(elec, this.i18n.getLanguage(),
      this.ui.getActiveModal() === 'none' && !this.presentation.isActive(), this.yard.visualize, this.cutaways);
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.textures.dispose();
    this.environment.dispose();
    this.renderer.dispose();
  }
}
