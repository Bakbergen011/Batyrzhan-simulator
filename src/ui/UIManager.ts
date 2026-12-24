import {
  CameraMode,
  DiagnosticToolId,
  ElectricalState,
  FaultType,
  GraphicsPreset,
  InteractiveTarget,
  Language,
  MechanicalState,
  ModernizationMode,
  MotorNameplateSpec,
  PerformanceMetrics,
  SafetyState,
} from '../core/Types';
import { Localization } from '../i18n/Localization';
import { CABINET_COMPONENTS } from '../equipment/ElectricalCabinet';
import { FAULT_SCENARIOS } from '../faults/FaultSystem';
import { DiagnosticReading } from '../diagnostics/DiagnosticTools';
import { MISSIONS, MissionDefinition } from '../missions/MissionSystem';
import { ModernizationSystem } from '../modernization/ModernizationSystem';
import { PresentationStage } from '../presentation/PresentationMode';
import { drawComparisonChart } from './ComparisonChartCanvas';

export type ActiveModal =
  | 'none'
  | 'main_menu'
  | 'missions'
  | 'modernization'
  | 'settings'
  | 'about';

export interface UICallbacks {
  onStartSimulator: () => void;
  onStartFreeMode: () => void;
  onSelectMission: (id: number) => void;
  onSwitchModernization: (mode: ModernizationMode) => void;
  onUpdateMotorSpec: (mode: ModernizationMode, partial: Partial<MotorNameplateSpec>) => void;
  onStartPresentation: () => void;
  onPresPlayPause: () => void;
  onPresRestart: () => void;
  onPresPrev: () => void;
  onPresNext: () => void;
  onPresExit: () => void;
  onSetLanguage: (lang: Language) => void;
  onSetGraphicsPreset: (preset: GraphicsPreset) => void;
  onTogglePerfHud: (show: boolean) => void;
  onToggleAudio: (enabled: boolean) => void;
  onToggleCabinetDoor: () => void;
  onExitCabinetInspect: () => void;
  onCommandStart: () => void;
  onCommandStop: () => void;
  onToggleEstop: () => void;
  onToggleBreaker: () => void;
  onResetProtection: () => void;
  onSetVfdFreq: (hz: number) => void;
  onSelectTool: (tool: DiagnosticToolId) => void;
  onToggleChecklist: (key: string) => void;
  onInspectPPE: () => void;
  onIssuePermit: () => void;
  onToggleLoto: () => void;
  onVerifyZeroVoltage: () => void;
  onInjectFault: (fault: FaultType) => void;
  onDiagnoseFault: () => void;
  onRepairFault: () => void;
  onTogglePipelineHeat: () => void;
  onReportOpened: () => void;
  onComparisonOpened: () => void;
  onOpenPower: () => void;
}

export class UIManager {
  private root: HTMLElement;
  private i18n: Localization;
  private cb: UICallbacks;
  private modSys: ModernizationSystem;

  private activeModal: ActiveModal = 'main_menu';
  private showPerfHud = false;
  private selectedCabinetCompId: string | null = null;
  private currentPreset: GraphicsPreset = 'medium';
  private audioEnabled = true;

  private hudLayer: HTMLElement;
  private modalLayer: HTMLElement;
  private presLayer: HTMLElement;
  private toastEl: HTMLElement;
  private perfEl: HTMLElement;
  private toastTimer = 0;

  // Track HUD structure key so buttons/selects/inputs are NEVER detached on telemetry ticks
  private lastHudStructureKey = '';
  private lastPresStageId = -1;
  private lastPresPaused: boolean | null = null;
  private lastDiagHtml = '';

  constructor(
    root: HTMLElement,
    i18n: Localization,
    modSys: ModernizationSystem,
    cb: UICallbacks,
    initialPreset: GraphicsPreset
  ) {
    this.root = root;
    this.i18n = i18n;
    this.modSys = modSys;
    this.cb = cb;
    this.currentPreset = initialPreset;

    this.root.innerHTML = '';
    this.hudLayer = document.createElement('div');
    this.presLayer = document.createElement('div');
    this.modalLayer = document.createElement('div');
    this.toastEl = document.createElement('div');
    this.toastEl.style.display = 'none';
    this.perfEl = document.createElement('div');
    this.perfEl.className = 'perf-hud';
    this.perfEl.style.display = 'none';

    this.root.append(this.hudLayer, this.presLayer, this.perfEl, this.toastEl, this.modalLayer);
    this.renderModal();
  }

  getActiveModal(): ActiveModal {
    return this.activeModal;
  }

  setModal(modal: ActiveModal): void {
    this.activeModal = modal;
    if (modal === 'modernization') this.cb.onComparisonOpened();
    if (modal === 'about') this.cb.onReportOpened();
    this.renderModal();
  }

  setSelectedCabinetComponent(id: string | null): void {
    this.selectedCabinetCompId = id;
  }

  setGraphicsPresetState(preset: GraphicsPreset): void {
    this.currentPreset = preset;
  }

  setPerfHudVisible(show: boolean): void {
    this.showPerfHud = show;
    this.perfEl.style.display = show ? 'block' : 'none';
  }

  setAudioState(enabled: boolean): void {
    this.audioEnabled = enabled;
  }

  showToast(message: string, kind: 'warn' | 'success' = 'warn'): void {
    this.toastEl.className = `toast-banner ${kind === 'success' ? 'toast-success' : ''}`;
    this.toastEl.textContent = message;
    this.toastEl.style.display = 'block';
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.style.display = 'none';
    }, 4500);
  }

  updatePerfMetrics(m: PerformanceMetrics): void {
    if (!this.showPerfHud) return;
    this.perfEl.textContent = `FPS: ${m.fps} | ${m.frameTimeMs} ms | Draws: ${m.drawCalls} | Tris: ${m.triangles.toLocaleString()} | PR: ${m.pixelRatio.toFixed(2)}`;
  }

  renderHUD(params: {
    elec: Readonly<ElectricalState>;
    mech: Readonly<MechanicalState>;
    safety: Readonly<SafetyState>;
    mode: ModernizationMode;
    cameraMode: CameraMode;
    cabinetOpen: boolean;
    activeTool: DiagnosticToolId;
    readings: DiagnosticReading[];
    checklist: Readonly<Record<string, boolean>>;
    nearestTarget: InteractiveTarget | null;
    mission: MissionDefinition | null;
    isFreeMode: boolean;
    completedCount: number;
    presentationActive: boolean;
    presStage?: PresentationStage;
    presProgress?: number;
    presPaused?: boolean;
  }): void {
    const t = (k: string) => this.i18n.t(k);

    if (params.presentationActive && params.presStage) {
      if (this.lastHudStructureKey !== '') {
        this.hudLayer.innerHTML = '';
        this.lastHudStructureKey = '';
      }
      this.renderPresentationOverlay(params.presStage, params.presProgress ?? 0, Boolean(params.presPaused));
      return;
    }
    if (this.lastPresStageId !== -1) {
      this.presLayer.innerHTML = '';
      this.lastPresStageId = -1;
      this.lastPresPaused = null;
    }

    if (this.activeModal === 'main_menu') {
      if (this.lastHudStructureKey !== '') {
        this.hudLayer.innerHTML = '';
        this.lastHudStructureKey = '';
      }
      return;
    }

    const showCabPanel = params.cameraMode === 'cabinet_inspect' || params.cabinetOpen;
    const structureKey = [
      this.i18n.getLanguage(),
      params.mode,
      showCabPanel ? 'cab1' : 'cab0',
      params.cameraMode === 'cabinet_inspect' ? 'insp1' : 'insp0',
    ].join('|');

    if (structureKey !== this.lastHudStructureKey) {
      this.lastHudStructureKey = structureKey;
      this.lastDiagHtml = '';
      this.buildHudSkeleton(params.mode, showCabPanel, params.cameraMode === 'cabinet_inspect', params.elec.vfdTargetFrequencyHz);
    }

    // Update dynamic HUD fields in-place (zero element detachment!)
    const { elec, mech, safety, mode } = params;
    const stateEl = document.getElementById('hud-state-pill');
    if (stateEl) {
      stateEl.className = `status-pill ${
        elec.operatingState === 'RUNNING'
          ? 'pill-ok'
          : elec.operatingState === 'FAULT' || elec.operatingState === 'EMERGENCY_STOP'
            ? 'pill-crit'
            : elec.operatingState === 'STARTING'
              ? 'pill-warn'
              : 'pill-info'
      }`;
      stateEl.textContent = t('state.' + elec.operatingState);
    }

    const setText = (id: string, val: string, color?: string) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (el.textContent !== val) el.textContent = val;
      if (color) el.style.color = color;
    };

    setText('hud-missions-btn', `${t('menu.missions')} (${params.completedCount}/10)`);
    setText('hud-fault-dot', elec.activeFault !== 'none' ? '⚠' : '●');
    setText('val-voltage', `${elec.lineVoltageV.toFixed(0)} V`);
    setText('val-current', `${elec.lineCurrentA.toFixed(1)} A`, elec.lineCurrentA > 80 ? '#f87171' : '#f1f5f9');
    setText('val-power', `${elec.activePowerKw.toFixed(1)} kW`);
    setText('val-rpm', `${elec.motorSpeedRpm.toFixed(0)}`);
    setText('val-spm', `${mech.strokesPerMinute.toFixed(1)}`);
    setText('val-temp', `${elec.motorTemperatureC.toFixed(1)} °C`, elec.motorTemperatureC > 85 ? '#f87171' : '#f1f5f9');
    setText(
      'val-extra',
      mode === 'after' ? `${elec.vfdActualFrequencyHz.toFixed(1)} Hz` : `${elec.powerFactor.toFixed(2)}`,
      mode === 'after' ? '#4ade80' : '#f1f5f9'
    );
    setText('val-energy', `${elec.energyConsumedKwh.toFixed(3)} kWh`);

    // Tool buttons active state & dynamic body
    this.hudLayer.querySelectorAll('[data-tool]').forEach((btn) => {
      const tool = btn.getAttribute('data-tool');
      btn.classList.toggle('btn-active', tool === params.activeTool);
    });
    const diagBody = document.getElementById('diag-body');
    if (diagBody) {
      const html = this.renderActiveToolBody(params.activeTool, params.readings, params.checklist, elec, mech);
      if (html !== this.lastDiagHtml) {
        this.lastDiagHtml = html;
        diagBody.innerHTML = html;
        diagBody.querySelectorAll('[data-check]').forEach((el) => {
          el.addEventListener('change', () => {
            this.cb.onToggleChecklist(el.getAttribute('data-check') || '');
          });
        });
        diagBody.querySelector('[data-act="toggle-pipe-heat"]')?.addEventListener('click', () => {
          this.cb.onTogglePipelineHeat();
        });
      }
    }

    // Cabinet panel dynamic items
    if (showCabPanel) {
      setText('cab-breaker-btn', `${t('cab.breaker_toggle')} (${elec.mainBreakerClosed ? 'ON' : 'OFF'})`);
      const estopBtn = document.getElementById('cab-estop-btn');
      if (estopBtn) {
        const active = elec.activeFault === 'emergency_stop_active';
        estopBtn.textContent = active ? t('cab.estop_release') : t('cab.estop');
        estopBtn.className = `btn btn-sm ${active ? 'btn-active' : 'btn-danger'}`;
      }
      setText('vfd-freq-label', `${elec.vfdTargetFrequencyHz} Hz`);
      const compBox = document.getElementById('cab-comp-box');
      if (compBox) {
        const compInfo = this.selectedCabinetCompId
          ? CABINET_COMPONENTS.find((c) => c.id === this.selectedCabinetCompId)
          : null;
        const targetHtml = compInfo
          ? `<b>${t(compInfo.nameKey)}</b><br/><span style="color:#94a3b8">${t(compInfo.roleKey)}</span>`
          : t('cab.click_hint');
        if (compBox.innerHTML !== targetHtml) compBox.innerHTML = targetHtml;
      }
    }

    // Safety status pills
    const setPill = (id: string, text: string, cls: string) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (el.textContent !== text) el.textContent = text;
      el.className = `status-pill ${cls}`;
    };
    setPill('safe-pill-ppe', safety.ppeInspected ? t('safety.ok') : t('safety.pending'), safety.ppeInspected ? 'pill-ok' : 'pill-warn');
    setPill('safe-pill-permit', safety.workPermitIssued ? t('safety.ok') : t('safety.pending'), safety.workPermitIssued ? 'pill-ok' : 'pill-warn');
    setPill('safe-pill-iso', safety.mainBreakerIsolated ? 'OFF' : 'ON', safety.mainBreakerIsolated ? 'pill-ok' : 'pill-info');
    setPill('safe-pill-loto', safety.lotoLockApplied ? 'LOCKED' : '—', safety.lotoLockApplied ? 'pill-warn' : 'pill-info');
    setPill('safe-pill-0v', safety.zeroVoltageVerified ? '0 V' : '—', safety.zeroVoltageVerified ? 'pill-ok' : 'pill-info');
    setText('safe-qf1-btn', `QF1 ${elec.mainBreakerClosed ? 'OFF' : 'ON'}`);

    // Fault active display & select sync
    const faultCard = document.getElementById('fault-active-card');
    const faultNone = document.getElementById('fault-none-label');
    if (faultCard && faultNone) {
      if (elec.activeFault !== 'none') {
        faultNone.style.display = 'none';
        faultCard.style.display = 'block';
        setText('fault-card-title', t('fault.' + elec.activeFault + '.title'));
        setText('fault-card-symptom', t('fault.' + elec.activeFault + '.symptom'));
        setText('fault-card-concept', t('fault.' + elec.activeFault + '.concept'));
      } else {
        faultNone.style.display = 'block';
        faultCard.style.display = 'none';
      }
    }
    const faultSelect = document.getElementById('fault-select') as HTMLSelectElement | null;
    if (faultSelect && faultSelect.value !== elec.activeFault && document.activeElement !== faultSelect) {
      faultSelect.value = elec.activeFault;
    }

    // Interaction prompt & mission bar
    const promptEl = document.getElementById('interact-prompt');
    if (promptEl) {
      if (params.nearestTarget && params.cameraMode !== 'cabinet_inspect') {
        promptEl.style.display = 'block';
        promptEl.textContent = `${t(params.nearestTarget.titleKey)} — ${t(params.nearestTarget.promptKey)}`;
      } else {
        promptEl.style.display = 'none';
      }
    }

    const missionBox = document.getElementById('mission-box');
    if (missionBox) {
      if (params.isFreeMode || !params.mission) {
        missionBox.innerHTML = `<div style="font-size:12px;"><b>${t('hud.free_mode')}</b></div>`;
      } else {
        const mHtml = `
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <b style="color:var(--accent-yellow); font-size:12px;">${t(params.mission.titleKey)}</b>
            <span style="font-size:11px; color:#94a3b8;">${params.completedCount}/10</span>
          </div>
          <div style="font-size:12px; margin-top:2px;">${t(params.mission.objectiveKey)}</div>
          <div style="font-size:11px; color:#94a3b8; margin-top:2px;">💡 ${t(params.mission.hintKey)}</div>`;
        if (missionBox.innerHTML !== mHtml) missionBox.innerHTML = mHtml;
      }
    }
  }

  private buildHudSkeleton(
    mode: ModernizationMode,
    showCabPanel: boolean,
    isCabinetInspect: boolean,
    vfdHz: number
  ): void {
    const t = (k: string) => this.i18n.t(k);

    this.hudLayer.innerHTML = `
      <div class="top-bar ui-interactive">
        <div class="brand-chip">
          <span class="brand-badge">KUMKOL 3D</span>
          <span class="status-pill ${mode === 'after' ? 'pill-ok' : 'pill-warn'}">
            ${mode === 'after' ? t('hud.mode_after') : t('hud.mode_before')}
          </span>
          <span id="hud-state-pill" class="status-pill pill-info">—</span>
        </div>
        <div class="toolbar-group">
          <button class="btn btn-sm ${mode === 'before' ? 'btn-active' : ''}" data-act="mode-before">BEFORE (DOL)</button>
          <button class="btn btn-sm ${mode === 'after' ? 'btn-active' : ''}" data-act="mode-after">AFTER (VFD)</button>
          <button class="btn btn-sm btn-primary" data-act="open-mod">${t('menu.modernization')}</button>
          <button class="btn btn-sm" data-act="open-power">${t('power.diagram')}</button>
          <button id="hud-missions-btn" class="btn btn-sm" data-act="open-missions">${t('menu.missions')} (0/10)</button>
          <button class="btn btn-sm" data-act="open-pres">${t('menu.presentation')}</button>
          <button class="btn btn-sm" data-act="open-about">${t('menu.about')}</button>
          <button class="btn btn-sm" data-act="open-settings">${t('menu.settings')}</button>
          <button class="btn btn-sm" data-act="toggle-lang">${this.i18n.getLanguage().toUpperCase()}</button>
          <button class="btn btn-sm" data-act="open-menu">☰</button>
        </div>
      </div>

      <div class="left-stack">
        <div class="panel ui-interactive">
          <div class="panel-title">
            <span>${t('hud.electrical')}</span>
            <span id="hud-fault-dot">●</span>
          </div>
          <div class="telemetry-grid">
            <div class="metric-box"><div class="metric-label">${t('hud.voltage')}</div><div id="val-voltage" class="metric-value">0 V</div></div>
            <div class="metric-box"><div class="metric-label">${t('hud.current')}</div><div id="val-current" class="metric-value">0.0 A</div></div>
            <div class="metric-box"><div class="metric-label">${t('hud.power')}</div><div id="val-power" class="metric-value">0.0 kW</div></div>
            <div class="metric-box"><div class="metric-label">${t('hud.rpm')}</div><div id="val-rpm" class="metric-value">0</div></div>
            <div class="metric-box"><div class="metric-label">${t('hud.spm')}</div><div id="val-spm" class="metric-value">0.0</div></div>
            <div class="metric-box"><div class="metric-label">${t('hud.motor_temp')}</div><div id="val-temp" class="metric-value">0.0 °C</div></div>
            <div class="metric-box"><div class="metric-label">${mode === 'after' ? t('hud.freq') : t('hud.pf')}</div><div id="val-extra" class="metric-value">—</div></div>
            <div class="metric-box"><div class="metric-label">${t('hud.energy')}</div><div id="val-energy" class="metric-value">0.000 kWh</div></div>
          </div>
        </div>

        <div class="panel ui-interactive">
          <div class="panel-title"><span>${t('diag.title')}</span></div>
          <div style="display:flex; flex-wrap:wrap; gap:4px; margin-bottom:8px;">
            ${(['multimeter', 'clamp_meter', 'thermal_camera', 'info_panel', 'checklist'] as DiagnosticToolId[])
              .map((tool) => `<button class="btn btn-sm" data-tool="${tool}">${t('diag.tool.' + tool)}</button>`)
              .join('')}
          </div>
          <div id="diag-body"></div>
        </div>
      </div>

      <div class="right-stack">
        ${
          showCabPanel
            ? `<div class="panel ui-interactive" style="border-color: var(--accent-yellow);">
                <div class="panel-title">
                  <span>${t('cab.title')}</span>
                  ${isCabinetInspect ? `<button class="btn btn-sm" data-act="exit-inspect">${t('cab.close_inspect')}</button>` : ''}
                </div>
                <div style="display:flex; flex-wrap:wrap; gap:5px; margin-bottom:8px;">
                  <button class="btn btn-sm btn-success" data-act="cab-start">${t('cab.start')}</button>
                  <button class="btn btn-sm btn-danger" data-act="cab-stop">${t('cab.stop')}</button>
                  <button id="cab-estop-btn" class="btn btn-sm btn-danger" data-act="cab-estop">${t('cab.estop')}</button>
                  <button class="btn btn-sm" data-act="cab-door">${t('cab.toggle_door')}</button>
                  <button id="cab-breaker-btn" class="btn btn-sm" data-act="cab-breaker">${t('cab.breaker_toggle')}</button>
                  <button class="btn btn-sm" data-act="cab-reset">${t('cab.reset_trip')}</button>
                </div>
                ${
                  mode === 'after'
                    ? `<div style="font-size:11px; margin-bottom:8px;">
                        ${t('cab.vfd_freq')}: <b id="vfd-freq-label">${vfdHz} Hz</b>
                        <input type="range" min="25" max="55" step="1" value="${vfdHz}" data-act="vfd-freq" style="width:100%;" />
                      </div>`
                    : ''
                }
                <div id="cab-comp-box" style="font-size:11px; color:#cbd5e1; background:#10141a; padding:6px; border-radius:4px;">
                  ${t('cab.click_hint')}
                </div>
              </div>`
            : ''
        }

        <div class="panel ui-interactive">
          <div class="panel-title"><span>${t('safety.title')}</span></div>
          <div class="safety-row"><span>${t('safety.ppe')}</span><span id="safe-pill-ppe" class="status-pill pill-warn">—</span></div>
          <div class="safety-row"><span>${t('safety.permit')}</span><span id="safe-pill-permit" class="status-pill pill-warn">—</span></div>
          <div class="safety-row"><span>${t('safety.isolated')}</span><span id="safe-pill-iso" class="status-pill pill-info">—</span></div>
          <div class="safety-row"><span>${t('safety.loto')}</span><span id="safe-pill-loto" class="status-pill pill-info">—</span></div>
          <div class="safety-row"><span>${t('safety.zero_v')}</span><span id="safe-pill-0v" class="status-pill pill-info">—</span></div>
          <div style="display:flex; flex-wrap:wrap; gap:5px; margin-top:8px;">
            <button class="btn btn-sm" data-act="safe-ppe">${t('safety.btn.ppe')}</button>
            <button class="btn btn-sm" data-act="safe-permit">${t('safety.btn.permit')}</button>
            <button id="safe-qf1-btn" class="btn btn-sm" data-act="cab-breaker">QF1</button>
            <button class="btn btn-sm" data-act="safe-loto">${t('safety.btn.loto')}</button>
            <button class="btn btn-sm" data-act="safe-0v">${t('safety.btn.verify_v')}</button>
          </div>
        </div>

        <div class="panel ui-interactive">
          <div class="panel-title"><span>${t('fault.title')}</span></div>
          <div id="fault-active-card" style="display:none; background:rgba(127,29,29,0.45); border:1px solid #ef4444; border-radius:4px; padding:7px; font-size:11px; margin-bottom:7px;">
            <b id="fault-card-title" style="color:#fca5a5"></b><br/>
            <span id="fault-card-symptom" style="color:#fecaca"></span><br/>
            <em id="fault-card-concept" style="color:#fde68a; display:block; margin-top:4px;"></em>
            <div style="display:flex; gap:5px; margin-top:6px;">
              <button class="btn btn-sm btn-primary" data-act="fault-diagnose">${t('fault.diagnose')}</button>
              <button class="btn btn-sm btn-success" data-act="fault-repair">${t('fault.repair')}</button>
            </div>
          </div>
          <div id="fault-none-label" style="font-size:11px; color:#86efac; margin-bottom:6px;">● ${t('fault.none')}</div>
          <div style="font-size:10px; color:#94a3b8; margin-bottom:4px;">${t('fault.inject')}</div>
          <select id="fault-select" style="width:100%;" data-act="fault-select">
            <option value="none">— ${t('fault.none')} —</option>
            ${FAULT_SCENARIOS.map((f) => `<option value="${f.id}">${t(f.titleKey)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="bottom-mission-bar">
        <div id="interact-prompt" class="interact-prompt" style="display:none;"></div>
        <div id="mission-box" class="panel ui-interactive" style="width:100%; padding:8px 12px;"></div>
        <div class="controls-strip">${t('hud.controls_hint')}</div>
      </div>
    `;

    this.bindHudEvents();
  }

  private renderActiveToolBody(
    tool: DiagnosticToolId,
    readings: DiagnosticReading[],
    checklist: Readonly<Record<string, boolean>>,
    elec: Readonly<ElectricalState>,
    mech: Readonly<MechanicalState>
  ): string {
    const t = (k: string) => this.i18n.t(k);
    if (tool === 'none') return '';

    if (tool === 'checklist') {
      return Object.entries(checklist)
        .map(
          ([key, checked]) => `
          <label style="display:flex; align-items:center; gap:6px; font-size:11px; padding:3px 0; cursor:pointer;">
            <input type="checkbox" ${checked ? 'checked' : ''} data-check="${key}" />
            <span>${t('check.' + key)}</span>
          </label>`
        )
        .join('');
    }

    if (tool === 'info_panel') {
      return `
        <div style="font-size:11px; line-height:1.45; color:#cbd5e1;">
          <b>Kumkol Service — Well #K-04 (Simulated)</b><br/>
          Supply: ${elec.transformerPrimaryKv} kV / ${elec.transformerSecondaryV} V<br/>
          Rod Load: ${mech.rodLoadKn.toFixed(1)} kN | Torque: ${mech.dynamicTorqueNm.toFixed(0)} N·m<br/>
          Pipeline Heat: ${elec.pipelineHeatTempC.toFixed(1)} °C (${elec.pipelineHeatActive ? 'ON' : 'OFF'})
          <div style="margin-top:5px;">
            <button class="btn btn-sm" data-act="toggle-pipe-heat">Heat Tracing: ${elec.pipelineHeatActive ? 'ON' : 'OFF'}</button>
          </div>
        </div>`;
    }

    return readings
      .map(
        (r) => `
        <div class="diag-reading-row">
          <span>${t(r.labelKey)}</span>
          <span class="status-pill pill-${r.status}">${r.value} ${r.unit}</span>
        </div>`
      )
      .join('');
  }

  private renderPresentationOverlay(stage: PresentationStage, progress: number, paused: boolean): void {
    const t = (k: string) => this.i18n.t(k);
    if (this.lastPresStageId !== stage.id || this.lastPresPaused !== paused) {
      this.lastPresStageId = stage.id;
      this.lastPresPaused = paused;
      this.presLayer.innerHTML = `
        <div class="pres-overlay">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <span class="status-pill pill-warn">${t('pres.badge')}</span>
            <span style="font-family:monospace; font-size:12px; color:#94a3b8;">${stage.id} / 10</span>
          </div>
          <div style="font-size:16px; font-weight:700; color:#f8fafc;">${t(stage.titleKey)}</div>
          <div style="font-size:13px; color:#cbd5e1; margin-top:4px; line-height:1.45;">${t(stage.descKey)}</div>
          <div class="pres-progress-track"><div id="pres-fill" class="pres-progress-fill" style="width:${(progress * 100).toFixed(1)}%"></div></div>
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
            <button class="btn btn-sm btn-primary" data-pres="playpause">${paused ? t('pres.play') : t('pres.pause')}</button>
            <button class="btn btn-sm" data-pres="restart">${t('pres.restart')}</button>
            <button class="btn btn-sm" data-pres="prev">${t('pres.prev')}</button>
            <button class="btn btn-sm" data-pres="next">${t('pres.next')}</button>
            <button class="btn btn-sm btn-danger" style="margin-left:auto;" data-pres="exit">${t('pres.exit')}</button>
          </div>
        </div>
      `;
      this.presLayer.querySelectorAll('[data-pres]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.getAttribute('data-pres');
          if (act === 'playpause') this.cb.onPresPlayPause();
          else if (act === 'restart') this.cb.onPresRestart();
          else if (act === 'prev') this.cb.onPresPrev();
          else if (act === 'next') this.cb.onPresNext();
          else if (act === 'exit') this.cb.onPresExit();
        });
      });
    } else {
      const fill = document.getElementById('pres-fill');
      if (fill) fill.style.width = `${(progress * 100).toFixed(1)}%`;
    }
  }

  renderModal(
    beforeSpec?: MotorNameplateSpec,
    afterSpec?: MotorNameplateSpec,
    liveState?: Readonly<ElectricalState>,
    mode?: ModernizationMode,
    completedIds?: ReadonlySet<number>
  ): void {
    const t = (k: string) => this.i18n.t(k);
    if (this.activeModal === 'none') {
      this.modalLayer.innerHTML = '';
      return;
    }

    if (this.activeModal === 'main_menu') {
      this.modalLayer.innerHTML = `
        <div class="overlay-backdrop">
          <div class="menu-card">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div>
                <div style="font-size:24px; font-weight:800; letter-spacing:0.04em; color:var(--accent-yellow);">${t('app.title')}</div>
                <div style="font-size:13px; color:#cbd5e1;">${t('app.subtitle')}</div>
              </div>
              <div style="display:flex; gap:5px;">
                <button class="btn btn-sm ${this.i18n.getLanguage() === 'kk' ? 'btn-primary' : ''}" data-lang="kk">ҚАЗ</button>
                <button class="btn btn-sm ${this.i18n.getLanguage() === 'ru' ? 'btn-primary' : ''}" data-lang="ru">РУС</button>
              </div>
            </div>
            <div style="font-size:11px; color:#94a3b8; margin-top:8px;">${t('app.author_line')}</div>

            <div class="menu-list">
              <button class="btn btn-primary menu-btn" data-menu="start"><span>▶ ${t('menu.start')}</span><span>1–10</span></button>
              <button class="btn menu-btn" data-menu="free"><span>🧭 ${t('menu.free')}</span></button>
              <button class="btn menu-btn" data-menu="missions"><span>📋 ${t('menu.missions')}</span></button>
              <button class="btn menu-btn" data-menu="modernization"><span>⚡ ${t('menu.modernization')}</span></button>
              <button class="btn menu-btn" data-menu="presentation"><span>🎬 ${t('menu.presentation')}</span></button>
              <button class="btn menu-btn" data-menu="settings"><span>⚙ ${t('menu.settings')}</span></button>
              <button class="btn menu-btn" data-menu="about"><span>ℹ ${t('menu.about')}</span></button>
            </div>

            <div class="disclaimer-box">${t('app.disclaimer')}</div>
          </div>
        </div>
      `;
      this.bindModalEvents();
      return;
    }

    if (this.activeModal === 'missions') {
      this.modalLayer.innerHTML = `
        <div class="overlay-backdrop">
          <div class="modal-card">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <h3 style="margin:0; color:var(--accent-yellow);">${t('menu.missions')}</h3>
              <button class="btn btn-sm" data-close-modal>✕</button>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:14px;">
              ${MISSIONS.map((m) => {
                const done = completedIds?.has(m.id);
                return `
                  <div class="panel" style="cursor:pointer; border-color:${done ? '#22c55e' : '#38414f'};" data-pick-mission="${m.id}">
                    <div style="display:flex; justify-content:space-between;">
                      <b style="font-size:12px;">${t(m.titleKey)}</b>
                      ${done ? '<span class="status-pill pill-ok">✓</span>' : ''}
                    </div>
                    <div style="font-size:11px; color:#94a3b8; margin-top:4px;">${t(m.objectiveKey)}</div>
                  </div>`;
              }).join('')}
            </div>
          </div>
        </div>
      `;
      this.bindModalEvents();
      return;
    }

    if (this.activeModal === 'modernization' && beforeSpec && afterSpec && liveState) {
      const rows = this.modSys.getComparisonTable(beforeSpec, afterSpec, liveState);
      this.modalLayer.innerHTML = `
        <div class="overlay-backdrop">
          <div class="modal-card">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
              <div>
                <h3 style="margin:0; color:var(--accent-yellow);">${t('mod.title')}</h3>
                <div style="font-size:12px; color:#cbd5e1; margin-top:4px;">${t('mod.subtitle')}</div>
              </div>
              <button class="btn btn-sm" data-close-modal>✕</button>
            </div>

            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:12px;">
              <div class="panel" style="border-color:${mode === 'before' ? '#f59e0b' : '#38414f'};">
                <b>${t('mod.before.title')}</b>
                <p style="font-size:11px; color:#cbd5e1; margin:6px 0;">${t('mod.before.summary')}</p>
                <button class="btn btn-sm ${mode === 'before' ? 'btn-primary' : ''}" data-mod-switch="before">${t('mod.switch_before')}</button>
              </div>
              <div class="panel" style="border-color:${mode === 'after' ? '#22c55e' : '#38414f'};">
                <b style="color:#4ade80">${t('mod.after.title')}</b>
                <p style="font-size:11px; color:#cbd5e1; margin:6px 0;">${t('mod.after.summary')}</p>
                <button class="btn btn-sm ${mode === 'after' ? 'btn-success' : ''}" data-mod-switch="after">${t('mod.switch_after')}</button>
              </div>
            </div>

            <div class="charts-row">
              <div class="chart-box"><canvas id="chart-current" width="400" height="180"></canvas></div>
              <div class="chart-box"><canvas id="chart-torque" width="400" height="180"></canvas></div>
            </div>

            <table class="comp-table">
              <thead>
                <tr>
                  <th>${t('comp.metric')}</th>
                  <th>${t('comp.before')}</th>
                  <th>${t('comp.after')}</th>
                  <th>${t('comp.unit')}</th>
                </tr>
              </thead>
              <tbody>
                ${rows
                  .map(
                    (r) => `<tr>
                      <td><b>${t(r.labelKey)}</b><br/><span style="font-size:10px; color:#94a3b8;">${t(r.noteKey)}</span></td>
                      <td style="color:#fca5a5;">${r.beforeValue}</td>
                      <td style="color:#86efac;">${r.afterValue}</td>
                      <td>${r.unit}</td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>

            <div class="panel" style="margin-top:12px;">
              <div class="panel-title"><span>${t('mod.nameplate')}</span></div>
              <div style="display:flex; gap:12px; flex-wrap:wrap; font-size:11px; align-items:center;">
                <label>Power (kW): <input type="number" step="1" min="5" max="110" value="${beforeSpec.ratedPowerKw}" data-spec="power" style="width:68px;" /></label>
                <label>Rated Current (A): <input type="number" step="0.5" min="10" max="220" value="${beforeSpec.ratedCurrentA}" data-spec="current" style="width:68px;" /></label>
                <label>RPM: <input type="number" step="10" min="720" max="3000" value="${beforeSpec.ratedRpm}" data-spec="rpm" style="width:74px;" /></label>
              </div>
            </div>

            <div class="disclaimer-box">${t('mod.disclaimer')}</div>
          </div>
        </div>
      `;
      this.bindModalEvents();
      this.animateModCharts(beforeSpec, afterSpec, liveState.vfdRampTimeSec);
      return;
    }

    if (this.activeModal === 'settings') {
      this.modalLayer.innerHTML = `
        <div class="overlay-backdrop">
          <div class="menu-card">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <h3 style="margin:0; color:var(--accent-yellow);">${t('settings.title')}</h3>
              <button class="btn btn-sm" data-close-modal>✕</button>
            </div>
            <div style="margin-top:14px; display:flex; flex-direction:column; gap:12px; font-size:13px;">
              <div>
                <div style="margin-bottom:5px; color:#94a3b8;">${t('settings.language')}</div>
                <div style="display:flex; gap:8px;">
                  <button class="btn ${this.i18n.getLanguage() === 'kk' ? 'btn-primary' : ''}" data-lang="kk">Қазақша (KK)</button>
                  <button class="btn ${this.i18n.getLanguage() === 'ru' ? 'btn-primary' : ''}" data-lang="ru">Русский (RU)</button>
                </div>
              </div>
              <div>
                <div style="margin-bottom:5px; color:#94a3b8;">${t('settings.graphics')}</div>
                <div style="display:flex; flex-direction:column; gap:6px;">
                  <button class="btn ${this.currentPreset === 'low' ? 'btn-primary' : ''}" data-gfx="low">${t('settings.low')}</button>
                  <button class="btn ${this.currentPreset === 'medium' ? 'btn-primary' : ''}" data-gfx="medium">${t('settings.medium')}</button>
                  <button class="btn ${this.currentPreset === 'high' ? 'btn-primary' : ''}" data-gfx="high">${t('settings.high')}</button>
                </div>
              </div>
              <label style="display:flex; align-items:center; gap:8px; cursor:pointer;">
                <input type="checkbox" id="chk-perf-hud" ${this.showPerfHud ? 'checked' : ''} />
                <span>${t('settings.perf_hud')}</span>
              </label>
              <label style="display:flex; align-items:center; gap:8px; cursor:pointer;">
                <input type="checkbox" id="chk-audio" ${this.audioEnabled ? 'checked' : ''} />
                <span>${t('settings.audio')}</span>
              </label>
            </div>
          </div>
        </div>
      `;
      this.bindModalEvents();
      return;
    }

    if (this.activeModal === 'about') {
      const done = completedIds ? completedIds.size : 0;
      this.modalLayer.innerHTML = `
        <div class="overlay-backdrop">
          <div class="modal-card">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <h3 style="margin:0; color:var(--accent-yellow);">${t('about.title')}</h3>
              <button class="btn btn-sm" data-close-modal>✕</button>
            </div>
            <div style="font-size:13px; line-height:1.6; color:#e2e8f0; margin-top:12px;">
              <p><b>KUMKOL 3D</b> — ${t('app.subtitle')}.</p>
              <ul>
                <li><b>Author / Автор:</b> Тұрсынтай Батыржан (Tursyntai Batyrzhan)</li>
                <li><b>University / Университет:</b> Korkyt Ata Kyzylorda University</li>
                <li><b>Company / Кәсіпорын:</b> Kumkol Service (Өнеркәсіптік электрик, 15-day rotational shift)</li>
                <li><b>Completed Missions / Орындалған тапсырмалар:</b> ${done} / 10</li>
                <li><b>Active Configuration:</b> ${mode === 'after' ? t('hud.mode_after') : t('hud.mode_before')}</li>
              </ul>
              <div class="disclaimer-box">
                ${t('app.disclaimer')}<br/>
                This interactive training demonstration does not replace official Kumkol Service operating procedures or real site single-line schematics.
              </div>
            </div>
          </div>
        </div>
      `;
      this.bindModalEvents();
    }
  }

  private animateModCharts(
    beforeSpec: MotorNameplateSpec,
    afterSpec: MotorNameplateSpec,
    rampSec: number
  ): void {
    const t = (k: string) => this.i18n.t(k);
    const series = this.modSys.generateStartupProfiles(beforeSpec, afterSpec, rampSec);
    const c1 = document.getElementById('chart-current') as HTMLCanvasElement | null;
    const c2 = document.getElementById('chart-torque') as HTMLCanvasElement | null;
    if (!c1 || !c2) return;

    let p = 0.25;
    const tick = () => {
      if (this.activeModal !== 'modernization') return;
      p = Math.min(1, p + 0.14);
      drawComparisonChart(c1, series, 'current', t('mod.chart.current'), p);
      drawComparisonChart(c2, series, 'torque', t('mod.chart.torque'), p);
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  private bindHudEvents(): void {
    this.hudLayer.querySelectorAll('[data-act]').forEach((el) => {
      const act = el.getAttribute('data-act');
      if (el.tagName === 'SELECT') {
        el.addEventListener('change', () => {
          const val = (el as HTMLSelectElement).value as FaultType;
          this.cb.onInjectFault(val);
        });
        return;
      }
      if (el.tagName === 'INPUT') {
        el.addEventListener('input', () => {
          this.cb.onSetVfdFreq(Number((el as HTMLInputElement).value));
        });
        return;
      }
      el.addEventListener('click', () => {
        switch (act) {
          case 'open-power': this.cb.onOpenPower(); break;
          case 'mode-before': this.cb.onSwitchModernization('before'); break;
          case 'mode-after': this.cb.onSwitchModernization('after'); break;
          case 'open-mod': this.setModal('modernization'); break;
          case 'open-missions': this.setModal('missions'); break;
          case 'open-pres': this.cb.onStartPresentation(); break;
          case 'open-about': this.setModal('about'); break;
          case 'open-settings': this.setModal('settings'); break;
          case 'open-menu': this.setModal('main_menu'); break;
          case 'toggle-lang':
            this.cb.onSetLanguage(this.i18n.getLanguage() === 'kk' ? 'ru' : 'kk');
            break;
          case 'exit-inspect': this.cb.onExitCabinetInspect(); break;
          case 'cab-start': this.cb.onCommandStart(); break;
          case 'cab-stop': this.cb.onCommandStop(); break;
          case 'cab-estop': this.cb.onToggleEstop(); break;
          case 'cab-door': this.cb.onToggleCabinetDoor(); break;
          case 'cab-breaker': this.cb.onToggleBreaker(); break;
          case 'cab-reset': this.cb.onResetProtection(); break;
          case 'safe-ppe': this.cb.onInspectPPE(); break;
          case 'safe-permit': this.cb.onIssuePermit(); break;
          case 'safe-loto': this.cb.onToggleLoto(); break;
          case 'safe-0v': this.cb.onVerifyZeroVoltage(); break;
          case 'fault-diagnose': this.cb.onDiagnoseFault(); break;
          case 'fault-repair': this.cb.onRepairFault(); break;
        }
      });
    });

    this.hudLayer.querySelectorAll('[data-tool]').forEach((el) => {
      el.addEventListener('click', () => {
        this.cb.onSelectTool(el.getAttribute('data-tool') as DiagnosticToolId);
      });
    });
  }

  private bindModalEvents(): void {
    this.modalLayer.querySelectorAll('[data-close-modal]').forEach((el) =>
      el.addEventListener('click', () => this.setModal('none'))
    );
    this.modalLayer.querySelectorAll('[data-lang]').forEach((el) =>
      el.addEventListener('click', () => {
        this.cb.onSetLanguage(el.getAttribute('data-lang') as Language);
      })
    );
    this.modalLayer.querySelectorAll('[data-menu]').forEach((el) => {
      el.addEventListener('click', () => {
        const m = el.getAttribute('data-menu');
        if (m === 'start') {
          this.setModal('none');
          this.cb.onStartSimulator();
        } else if (m === 'free') {
          this.setModal('none');
          this.cb.onStartFreeMode();
        } else if (m === 'missions') this.setModal('missions');
        else if (m === 'modernization') this.setModal('modernization');
        else if (m === 'presentation') {
          this.setModal('none');
          this.cb.onStartPresentation();
        } else if (m === 'settings') this.setModal('settings');
        else if (m === 'about') this.setModal('about');
      });
    });

    this.modalLayer.querySelectorAll('[data-pick-mission]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = Number(el.getAttribute('data-pick-mission'));
        this.setModal('none');
        this.cb.onSelectMission(id);
      });
    });

    this.modalLayer.querySelectorAll('[data-mod-switch]').forEach((el) => {
      el.addEventListener('click', () => {
        this.cb.onSwitchModernization(el.getAttribute('data-mod-switch') as ModernizationMode);
      });
    });

    this.modalLayer.querySelectorAll('[data-spec]').forEach((el) => {
      el.addEventListener('change', () => {
        const field = el.getAttribute('data-spec');
        const val = Number((el as HTMLInputElement).value);
        if (!Number.isFinite(val) || val <= 0) return;
        if (field === 'power') this.cb.onUpdateMotorSpec('before', { ratedPowerKw: val });
        if (field === 'current') this.cb.onUpdateMotorSpec('before', { ratedCurrentA: val });
        if (field === 'rpm') this.cb.onUpdateMotorSpec('before', { ratedRpm: val });
      });
    });

    this.modalLayer.querySelectorAll('[data-gfx]').forEach((el) => {
      el.addEventListener('click', () => {
        this.cb.onSetGraphicsPreset(el.getAttribute('data-gfx') as GraphicsPreset);
      });
    });

    document.getElementById('chk-perf-hud')?.addEventListener('change', (e) => {
      this.cb.onTogglePerfHud((e.target as HTMLInputElement).checked);
    });
    document.getElementById('chk-audio')?.addEventListener('change', (e) => {
      this.cb.onToggleAudio((e.target as HTMLInputElement).checked);
    });
  }
}
