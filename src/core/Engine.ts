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

export class Engine {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private textures: ProceduralTextures;
  private lighting: SceneLighting;

  private environment: OilfieldEnvironment;
  private pumpjack: BeamPumpingUnit;
  private cabinet: ElectricalCabinet;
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

  private clock = new THREE.Clock();
  private elapsedSec = 0;
  private lastHudRender = 0;
  private rafId = 0;
  private prevCameraModeBeforeInspect: CameraMode = 'third_person';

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
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
      ...this.pumpjack.getColliders(),
      ...this.cabinet.getColliders(),
    ];
    this.character.setColliders(this.colliders);
    this.cameraCtrl.setColliders(this.colliders);

    this.presentation = new PresentationMode(
      (act) => this.handlePresentationAction(act),
      () => {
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
        onCommandStop: () => {
          this.audio.playContactorClack();
          this.elecSim.commandStop();
          this.renderHudNow();
        },
        onToggleEstop: () => {
          const active = this.elecSim.getState().activeFault === 'emergency_stop_active';
          this.elecSim.setEmergencyStop(!active);
          this.audio.playContactorClack();
          this.renderHudNow();
        },
        onToggleBreaker: () => this.handleToggleBreaker(),
        onResetProtection: () => {
          this.elecSim.resetProtectionTrip();
          this.audio.playBeep();
          this.renderHudNow();
        },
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
      },
      this.preset
    );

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
        if (this.cameraCtrl.getMode() === 'cabinet_inspect') {
          this.exitCabinetInspect();
          return;
        }
        const cur = this.ui.getActiveModal();
        this.ui.setModal(cur === 'none' ? 'main_menu' : 'none');
        this.character.clearKeys();
        return;
      }

      if (this.ui.getActiveModal() !== 'none' || this.presentation.isActive()) return;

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
        this.handleCabinetClick(e.clientX, e.clientY);
        return;
      }
      this.cameraCtrl.handlePointerDown(e.clientX, e.clientY);
    });

    window.addEventListener('pointermove', (e) => {
      if (this.cameraCtrl.getMode() === 'cabinet_inspect') {
        this.handleCabinetHover(e.clientX, e.clientY);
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
      this.ui.showToast(
        `${this.i18n.t('target.motor.title')}: ${this.elecSim.getState().motorTemperatureC.toFixed(1)} °C`,
        'success'
      );
    } else if (target.category === 'transformer') {
      this.ui.showToast(
        `${this.i18n.t('target.transformer.title')}: 10 / 0.4 kV — ${this.elecSim.getState().transformerSecondaryV.toFixed(0)} V`,
        'success'
      );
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
    this.prevCameraModeBeforeInspect =
      this.cameraCtrl.getMode() === 'first_person' ? 'first_person' : 'third_person';
    this.cabinet.setOpen(true);
    this.cabinetEverInspected = true;
    const target = this.cabinet.getInspectCameraTarget();
    this.cameraCtrl.setInspectTarget(target.eye, target.lookAt);
    this.character.model.setFirstPersonVisibility(false);
    this.character.setInspecting(true);
    this.renderHudNow();
  }

  private exitCabinetInspect(): void {
    this.cabinet.setHighlightedComponent(null);
    this.character.setInspecting(false);
    this.cameraCtrl.setMode(this.prevCameraModeBeforeInspect);
    this.character.model.setFirstPersonVisibility(this.prevCameraModeBeforeInspect === 'first_person');
    this.renderHudNow();
  }

  private toggleCabinetDoor(): void {
    this.cabinet.setOpen(!this.cabinet.getIsOpen());
    this.cabinetEverInspected = true;
    this.audio.playContactorClack();
    this.renderHudNow();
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

    if (hitId === 'btn_start') this.handleCommandStart();
    else if (hitId === 'btn_stop') {
      this.audio.playContactorClack();
      this.elecSim.commandStop();
    } else if (hitId === 'btn_estop') {
      const active = this.elecSim.getState().activeFault === 'emergency_stop_active';
      this.elecSim.setEmergencyStop(!active);
      this.audio.playContactorClack();
    } else if (hitId === 'qf1_breaker') {
      this.handleToggleBreaker();
    }
    this.renderHudNow();
  }

  private handleCommandStart(): void {
    const safetyRes = this.safetySys.canRestartEquipment();
    if (!safetyRes.allowed && safetyRes.warningKey) {
      this.audio.playWarning();
      this.ui.showToast(this.i18n.t(safetyRes.warningKey), 'warn');
      return;
    }
    const res = this.elecSim.commandStart();
    if (!res.accepted && res.reasonKey) {
      this.audio.playWarning();
      this.ui.showToast(this.i18n.t(res.reasonKey), 'warn');
    } else {
      this.audio.playContactorClack();
    }
    this.renderHudNow();
  }

  private handleToggleBreaker(): void {
    const current = this.elecSim.getState().mainBreakerClosed;
    if (!current && this.safetySys.getState().lotoLockApplied) {
      this.audio.playWarning();
      this.ui.showToast(this.i18n.t('safety.warn.remove_loto_before_start'), 'warn');
      return;
    }
    this.elecSim.setMainBreaker(!current);
    this.safetySys.setMainBreakerIsolated(current); // if it was closed, now isolated
    this.audio.playContactorClack();
    this.renderHudNow();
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
    const isEnergized = this.elecSim.getState().mainBreakerClosed;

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
    this.elecSim.resetProtectionTrip();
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
        this.elecSim.setMainBreaker(true);
        this.elecSim.commandStop();
        this.cabinet.setOpen(false);
        break;
      case 'inspect_pump':
        this.cabinet.setOpen(false);
        break;
      case 'open_cabinet':
        this.cabinet.setOpen(true);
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
        this.elecSim.resetProtectionTrip();
        this.switchModernization('after');
        this.cabinet.setOpen(true);
        this.elecSim.commandStart();
        break;
      case 'open_comparison':
        this.cabinet.setOpen(false);
        break;
    }
  }

  private applyGraphicsPreset(preset: GraphicsPreset, rebuildEnv: boolean): void {
    this.preset = preset;
    this.ui?.setGraphicsPresetState(preset);
    const gfx = GRAPHICS_PRESETS[preset];
    const pr = Math.min(window.devicePixelRatio || 1, gfx.pixelRatioMax) * gfx.renderScale;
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
    const tick = () => {
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, this.clock.getDelta());
      this.elapsedSec += dt;

      const modalOpen = this.ui.getActiveModal() !== 'none';
      const canMove =
        !modalOpen &&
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
      this.cabinet.update(dt, elecState, this.safetySys.getState(), this.elapsedSec);
      this.environment.update(
        this.elapsedSec,
        elecState.pipelineHeatActive,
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
        cabinetOpen: this.cabinet.getIsOpen(),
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
      const perf = this.perfMon.update(dt, this.renderer);
      this.ui.updatePerfMetrics(perf);
      if (this.elapsedSec - this.lastHudRender > 0.12) {
        this.lastHudRender = this.elapsedSec;
        this.renderHudNow();
      }
    };
    tick();
  }

  private renderHudNow(): void {
    const elec = this.elecSim.getState();
    const mech = this.mechSim.getState();
    this.ui.renderHUD({
      elec,
      mech,
      safety: this.safetySys.getState(),
      mode: this.elecSim.getMode(),
      cameraMode: this.cameraCtrl.getMode(),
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
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.textures.dispose();
    this.environment.dispose();
    this.renderer.dispose();
  }
}
