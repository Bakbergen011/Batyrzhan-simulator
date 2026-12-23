import {
  ElectricalState,
  FaultType,
  ModernizationMode,
  MotorNameplateSpec,
} from '../core/Types';
import {
  DEFAULT_AFTER_MOTOR_SPEC,
  DEFAULT_BEFORE_MOTOR_SPEC,
} from '../config/equipmentConfig';

export class ElectricalSimulation {
  private mode: ModernizationMode = 'before';
  private beforeSpec: MotorNameplateSpec = { ...DEFAULT_BEFORE_MOTOR_SPEC };
  private afterSpec: MotorNameplateSpec = { ...DEFAULT_AFTER_MOTOR_SPEC };
  private state: ElectricalState;
  private startCommanded = false;
  private stopCommanded = false;
  private emergencyStopLatched = false;
  private overloadThermalAccumulator = 0;

  constructor() {
    this.state = this.createInitialState();
  }

  private createInitialState(): ElectricalState {
    return {
      transformerSupplyAvailable: true,
      transformerPrimaryKv: 10.0,
      transformerSecondaryV: 382,
      mainBreakerClosed: true,
      contactorEnergized: false,
      vfdEnabled: false,
      vfdTargetFrequencyHz: 50,
      vfdActualFrequencyHz: 0,
      vfdRampTimeSec: 6.0,
      vfdDcBusV: 0,
      phaseVoltages: [382, 381, 383],
      phaseCurrents: [0, 0, 0],
      lineVoltageV: 382,
      lineCurrentA: 0,
      startingPeakCurrentA: 0,
      activePowerKw: 0,
      apparentPowerKva: 0,
      powerFactor: 0.85,
      energyConsumedKwh: 0,
      motorSpeedRpm: 0,
      motorSlipPercent: 0,
      motorLoadPercent: 0,
      motorTemperatureC: 29.5,
      ambientTemperatureC: 27.0,
      cabinetTemperatureC: 30.2,
      transformerOilTempC: 44.5,
      pipelineHeatTempC: 41.0,
      pipelineHeatActive: true,
      insulationResistanceMOhm: 420,
      groundingResistanceOhm: 2.8,
      voltageImbalancePercent: 0.3,
      operatingState: 'READY',
      startupProgress: 0,
      startupElapsedSec: 0,
      lastStartupDurationSec: 0,
      activeFault: 'none',
      protectionTripped: false,
      tripReasonKey: null,
    };
  }

  getState(): Readonly<ElectricalState> {
    return this.state;
  }

  getMode(): ModernizationMode {
    return this.mode;
  }

  getActiveMotorSpec(): MotorNameplateSpec {
    return this.mode === 'before' ? this.beforeSpec : this.afterSpec;
  }

  updateMotorSpec(mode: ModernizationMode, partial: Partial<MotorNameplateSpec>): void {
    const target = mode === 'before' ? this.beforeSpec : this.afterSpec;
    Object.assign(target, partial);
  }

  setMode(mode: ModernizationMode): void {
    if (this.mode === mode) return;
    const wasRunning =
      this.state.operatingState === 'RUNNING' || this.state.operatingState === 'STARTING';
    this.mode = mode;
    this.state.vfdEnabled = mode === 'after';
    if (wasRunning) {
      // Smoothly re-initialize startup profile if switched live so user can observe difference
      this.state.startupElapsedSec = 0;
      this.state.startingPeakCurrentA = 0;
      this.state.operatingState = 'STARTING';
      this.state.vfdActualFrequencyHz = mode === 'after' ? 8 : 50;
    } else {
      this.state.vfdActualFrequencyHz = 0;
    }
  }

  setVfdTargetFrequency(hz: number): void {
    this.state.vfdTargetFrequencyHz = Math.max(20, Math.min(55, hz));
  }

  setMainBreaker(closed: boolean): void {
    this.state.mainBreakerClosed = closed;
    if (!closed) {
      this.startCommanded = false;
      this.state.contactorEnergized = false;
      this.state.vfdDcBusV = 0;
      if (this.state.operatingState !== 'FAULT' && this.state.operatingState !== 'EMERGENCY_STOP') {
        this.state.operatingState = 'ISOLATED_LOTO';
      }
    } else if (
      this.state.operatingState === 'ISOLATED_LOTO' ||
      this.state.operatingState === 'OFF'
    ) {
      this.state.operatingState = 'READY';
    }
  }

  setTransformerSupply(available: boolean): void {
    this.state.transformerSupplyAvailable = available;
    if (!available) {
      this.state.contactorEnergized = false;
      this.startCommanded = false;
    }
  }

  setPipelineHeat(active: boolean): void {
    this.state.pipelineHeatActive = active;
  }

  commandStart(): { accepted: boolean; reasonKey?: string } {
    if (this.emergencyStopLatched || this.state.activeFault === 'emergency_stop_active') {
      return { accepted: false, reasonKey: 'warn.estop_latched' };
    }
    if (!this.state.transformerSupplyAvailable) {
      return { accepted: false, reasonKey: 'warn.no_supply' };
    }
    if (!this.state.mainBreakerClosed) {
      return { accepted: false, reasonKey: 'warn.breaker_open' };
    }
    if (this.state.protectionTripped || this.state.activeFault !== 'none') {
      if (this.state.activeFault === 'contactor_malfunction' && this.mode === 'before') {
        this.state.operatingState = 'FAULT';
        return { accepted: false, reasonKey: 'warn.contactor_stuck' };
      }
      if (this.state.protectionTripped) {
        return { accepted: false, reasonKey: 'warn.protection_tripped' };
      }
    }

    this.startCommanded = true;
    this.stopCommanded = false;
    this.state.contactorEnergized = true;
    this.state.operatingState = 'STARTING';
    this.state.startupElapsedSec = 0;
    this.state.startupProgress = 0;
    this.state.startingPeakCurrentA = 0;
    if (this.mode === 'after') {
      this.state.vfdActualFrequencyHz = 4;
    }
    return { accepted: true };
  }

  commandStop(): void {
    this.startCommanded = false;
    this.stopCommanded = true;
    if (this.mode === 'before') {
      this.state.contactorEnergized = false;
    }
    if (this.state.motorSpeedRpm > 5) {
      this.state.operatingState = 'STOPPING';
    } else {
      this.state.contactorEnergized = false;
      this.state.operatingState = this.state.mainBreakerClosed ? 'READY' : 'ISOLATED_LOTO';
    }
  }

  setEmergencyStop(active: boolean): void {
    this.emergencyStopLatched = active;
    if (active) {
      this.startCommanded = false;
      this.state.contactorEnergized = false;
      this.state.activeFault = 'emergency_stop_active';
      this.state.operatingState = 'EMERGENCY_STOP';
      this.state.protectionTripped = true;
      this.state.tripReasonKey = 'fault.emergency_stop_active.title';
    } else {
      if (this.state.activeFault === 'emergency_stop_active') {
        this.state.activeFault = 'none';
      }
      this.state.protectionTripped = false;
      this.state.tripReasonKey = null;
      this.state.operatingState = this.state.mainBreakerClosed ? 'READY' : 'ISOLATED_LOTO';
    }
  }

  injectFault(fault: FaultType): void {
    this.state.activeFault = fault;
    if (fault === 'none') {
      this.state.protectionTripped = false;
      this.state.tripReasonKey = null;
      this.overloadThermalAccumulator = 0;
      if (this.emergencyStopLatched) this.emergencyStopLatched = false;
      if (this.state.operatingState === 'FAULT' || this.state.operatingState === 'EMERGENCY_STOP') {
        this.state.operatingState = this.state.mainBreakerClosed ? 'READY' : 'ISOLATED_LOTO';
      }
      return;
    }

    if (fault === 'emergency_stop_active') {
      this.setEmergencyStop(true);
      return;
    }

    if (fault === 'protection_relay_trip') {
      this.state.protectionTripped = true;
      this.state.tripReasonKey = 'fault.protection_relay_trip.title';
      this.state.contactorEnergized = false;
      this.startCommanded = false;
      this.state.operatingState = 'FAULT';
    }

    if (fault === 'contactor_malfunction' && this.mode === 'before') {
      this.state.contactorEnergized = false;
      this.startCommanded = false;
      this.state.operatingState = 'FAULT';
    }
  }

  resetProtectionTrip(): void {
    this.state.protectionTripped = false;
    this.state.tripReasonKey = null;
    this.overloadThermalAccumulator = 0;
    if (this.state.activeFault === 'protection_relay_trip') {
      this.state.activeFault = 'none';
    }
    if (this.state.activeFault === 'none' && !this.emergencyStopLatched) {
      this.state.operatingState = this.state.mainBreakerClosed ? 'READY' : 'ISOLATED_LOTO';
    }
  }

  step(dt: number, mechanicalLoadFactor: number, dynamicTorqueRatio: number): void {
    const spec = this.getActiveMotorSpec();
    const fault = this.state.activeFault;
    const supplyOn = this.state.transformerSupplyAvailable && this.state.mainBreakerClosed;

    // 1. Supply & phase voltages
    let vBase = this.state.transformerSupplyAvailable ? 382 : 0;
    let v1 = vBase;
    let v2 = vBase * 0.997;
    let v3 = vBase * 1.003;

    if (fault === 'phase_loss' && this.state.transformerSupplyAvailable) {
      v2 = 12; // Open L2 phase
    } else if (fault === 'voltage_imbalance' && this.state.transformerSupplyAvailable) {
      v1 = 398;
      v2 = 342;
      v3 = 389;
    }

    // DOL voltage sag during locked-rotor inrush
    if (
      this.mode === 'before' &&
      this.state.operatingState === 'STARTING' &&
      this.state.transformerSupplyAvailable
    ) {
      const sag = 0.09 * (1 - this.state.startupProgress);
      v1 *= 1 - sag;
      v2 *= 1 - sag;
      v3 *= 1 - sag;
    }

    const vAvg = (v1 + v2 + v3) / 3;
    const maxDev = Math.max(Math.abs(v1 - vAvg), Math.abs(v2 - vAvg), Math.abs(v3 - vAvg));
    this.state.voltageImbalancePercent = vAvg > 10 ? (maxDev / vAvg) * 100 : 0;
    this.state.phaseVoltages = [v1, v2, v3];
    this.state.lineVoltageV = supplyOn ? vAvg : 0;
    this.state.transformerSecondaryV = vBase;

    // VFD DC bus charging when breaker is closed in AFTER mode
    if (this.mode === 'after' && supplyOn) {
      const targetDc = vAvg * 1.38;
      this.state.vfdDcBusV += (targetDc - this.state.vfdDcBusV) * Math.min(1, dt * 3.0);
    } else {
      this.state.vfdDcBusV += (0 - this.state.vfdDcBusV) * Math.min(1, dt * 2.5);
    }

    // Insulation & Grounding simulation
    this.state.insulationResistanceMOhm = fault === 'insulation_degradation' ? 0.45 : 420;
    this.state.groundingResistanceOhm = 2.8;

    // 2. Motor drive & startup / stopping dynamics
    const syncRpm = (120 * spec.ratedFrequencyHz) / spec.poles;
    const targetHz = this.mode === 'after' ? this.state.vfdTargetFrequencyHz : spec.ratedFrequencyHz;

    // Check fault trips while running
    if (this.state.contactorEnergized && supplyOn) {
      if (fault === 'phase_loss') {
        if (this.mode === 'after') {
          // Electronic protection in VFD trips rapidly on phase loss
          this.trip('fault.phase_loss.title');
        } else {
          // Traditional relay takes ~2.5s to trip on single-phasing
          this.overloadThermalAccumulator += dt * 1.3;
          if (this.overloadThermalAccumulator > 2.5) {
            this.trip('fault.phase_loss.title');
          }
        }
      } else if (fault === 'insulation_degradation' && this.mode === 'after') {
        this.trip('fault.insulation_degradation.title');
      } else if (fault === 'motor_overload' || fault === 'excessive_mechanical_load') {
        this.overloadThermalAccumulator += dt * 0.45;
        if (this.overloadThermalAccumulator > 6.0) {
          this.trip(
            fault === 'motor_overload'
              ? 'fault.motor_overload.title'
              : 'fault.excessive_mechanical_load.title'
          );
        }
      } else if (fault === 'motor_overheating' && this.state.motorTemperatureC > 105) {
        this.trip('fault.motor_overheating.title');
      } else {
        this.overloadThermalAccumulator = Math.max(0, this.overloadThermalAccumulator - dt * 0.25);
      }
    }

    // Operating state machine
    let desiredRpm = 0;
    let currentMultiplier = 0;

    if (
      this.state.contactorEnergized &&
      supplyOn &&
      !this.state.protectionTripped &&
      !this.emergencyStopLatched
    ) {
      if (this.mode === 'before') {
        // Traditional Direct-On-Line (DOL) startup
        const dolDuration = 2.6;
        if (this.state.operatingState === 'STARTING') {
          this.state.startupElapsedSec += dt;
          const p = Math.min(1, this.state.startupElapsedSec / dolDuration);
          this.state.startupProgress = p;
          // DOL speed curve: sluggish initially, snaps up near breakdown torque
          const speedCurve = Math.pow(p, 0.72);
          desiredRpm = spec.ratedRpm * speedCurve;
          // DOL locked-rotor inrush: ~6.1x rated current dropping sharply at rated speed
          currentMultiplier = 6.1 * (1 - 0.82 * Math.pow(p, 1.8));
          if (p >= 1) {
            this.state.operatingState = 'RUNNING';
            this.state.lastStartupDurationSec = dolDuration;
          }
        } else {
          this.state.operatingState = 'RUNNING';
          desiredRpm = spec.ratedRpm;
          currentMultiplier = 1.0;
        }
      } else {
        // AFTER: VFD controlled smooth acceleration
        const rampDuration = this.state.vfdRampTimeSec;
        if (this.state.operatingState === 'STARTING') {
          this.state.startupElapsedSec += dt;
          const p = Math.min(1, this.state.startupElapsedSec / rampDuration);
          this.state.startupProgress = p;
          this.state.vfdActualFrequencyHz = 4 + (targetHz - 4) * p;
          const freqRatio = this.state.vfdActualFrequencyHz / spec.ratedFrequencyHz;
          desiredRpm = spec.ratedRpm * freqRatio;
          // VFD soft start keeps current controlled around 1.18x-1.30x rated!
          currentMultiplier = 1.24 - 0.24 * p;
          if (p >= 1) {
            this.state.operatingState = 'RUNNING';
            this.state.lastStartupDurationSec = rampDuration;
          }
        } else {
          this.state.operatingState = 'RUNNING';
          this.state.vfdActualFrequencyHz +=
            (targetHz - this.state.vfdActualFrequencyHz) * Math.min(1, dt * 1.8);
          desiredRpm = spec.ratedRpm * (this.state.vfdActualFrequencyHz / spec.ratedFrequencyHz);
          currentMultiplier = 0.92; // Higher efficiency motor + VFD torque optimization
        }
      }
    } else if (this.state.operatingState === 'STOPPING' && this.mode === 'after' && supplyOn) {
      // VFD controlled deceleration ramp
      this.state.vfdActualFrequencyHz = Math.max(0, this.state.vfdActualFrequencyHz - dt * 10);
      desiredRpm = spec.ratedRpm * (this.state.vfdActualFrequencyHz / spec.ratedFrequencyHz);
      currentMultiplier = 0.35;
      if (this.state.vfdActualFrequencyHz <= 0.5) {
        this.state.contactorEnergized = false;
        this.state.operatingState = this.state.mainBreakerClosed ? 'READY' : 'ISOLATED_LOTO';
        desiredRpm = 0;
        currentMultiplier = 0;
      }
    } else {
      // Coasting down
      this.state.vfdActualFrequencyHz = 0;
      desiredRpm = 0;
      currentMultiplier = 0;
      if (
        this.state.operatingState === 'STOPPING' &&
        this.state.motorSpeedRpm < 5 &&
        !this.state.protectionTripped
      ) {
        this.state.operatingState = this.state.mainBreakerClosed ? 'READY' : 'ISOLATED_LOTO';
      }
    }

    // Smooth motor inertia response
    const inertiaRate = desiredRpm > this.state.motorSpeedRpm ? 4.5 : 1.6;
    this.state.motorSpeedRpm += (desiredRpm - this.state.motorSpeedRpm) * Math.min(1, dt * inertiaRate);
    if (desiredRpm === 0 && this.state.motorSpeedRpm < 1) {
      this.state.motorSpeedRpm = 0;
    }

    // Slip calculation
    const activeSync =
      this.mode === 'after'
        ? (syncRpm * Math.max(1, this.state.vfdActualFrequencyHz)) / spec.ratedFrequencyHz
        : syncRpm;
    this.state.motorSlipPercent =
      this.state.motorSpeedRpm > 5 && activeSync > 10
        ? Math.max(0.5, ((activeSync - this.state.motorSpeedRpm) / activeSync) * 100)
        : 0;

    // 3. Current, Load, Power, Energy
    let loadFactor = mechanicalLoadFactor * (0.72 + 0.35 * dynamicTorqueRatio);
    if (fault === 'motor_overload') loadFactor *= 1.48;
    if (fault === 'excessive_mechanical_load') loadFactor *= 1.65;

    const baseRunningCurrent = spec.ratedCurrentA * (0.62 + 0.38 * loadFactor);
    let iAvg =
      this.state.contactorEnergized && supplyOn && !this.state.protectionTripped
        ? baseRunningCurrent * currentMultiplier
        : 0;

    if (fault === 'phase_loss' && iAvg > 0) {
      this.state.phaseCurrents = [iAvg * 1.73, 0, iAvg * 1.73];
    } else if (fault === 'voltage_imbalance' && iAvg > 0) {
      this.state.phaseCurrents = [iAvg * 1.18, iAvg * 0.84, iAvg * 1.04];
    } else {
      this.state.phaseCurrents = [iAvg, iAvg * 0.99, iAvg * 1.01];
    }

    this.state.lineCurrentA =
      (this.state.phaseCurrents[0] + this.state.phaseCurrents[1] + this.state.phaseCurrents[2]) / 3;
    if (this.state.lineCurrentA > this.state.startingPeakCurrentA) {
      this.state.startingPeakCurrentA = this.state.lineCurrentA;
    }

    this.state.motorLoadPercent =
      this.state.lineCurrentA > 0
        ? Math.min(220, (this.state.lineCurrentA / spec.ratedCurrentA) * 100)
        : 0;

    // Apparent & Active power (3-phase: sqrt(3) * V * I * pf / 1000)
    const pf = this.mode === 'after' ? 0.95 : spec.powerFactor * (this.state.operatingState === 'STARTING' ? 0.55 : 1);
    this.state.powerFactor = this.state.lineCurrentA > 0.5 ? pf : 0;
    this.state.apparentPowerKva =
      (Math.sqrt(3) * this.state.lineVoltageV * this.state.lineCurrentA) / 1000;
    this.state.activePowerKw = this.state.apparentPowerKva * this.state.powerFactor;

    // Pipeline heating power (illustrative ~1.8 kW when active and breaker closed)
    const heatPowerKw =
      supplyOn && this.state.pipelineHeatActive && fault !== 'pipeline_heating_fault' ? 1.8 : 0;
    this.state.energyConsumedKwh += ((this.state.activePowerKw + heatPowerKw) * dt) / 3600;

    // 4. Thermal modeling
    const ambient = this.state.ambientTemperatureC;
    const loadHeat = Math.pow(this.state.lineCurrentA / spec.ratedCurrentA, 1.7) * 34;
    const efficiencyCoolBonus = this.mode === 'after' ? -5.5 : 0;
    const overheatOffset = fault === 'motor_overheating' ? 56 : 0;
    const targetMotorTemp =
      ambient + 4 + loadHeat + efficiencyCoolBonus + overheatOffset;
    const thermalRate = targetMotorTemp > this.state.motorTemperatureC ? 0.08 : 0.04;
    this.state.motorTemperatureC +=
      (targetMotorTemp - this.state.motorTemperatureC) * Math.min(1, dt * thermalRate);

    const targetCabinetTemp =
      ambient + 3 + (this.state.contactorEnergized ? (this.mode === 'after' ? 8.5 : 6.0) : 1.0);
    this.state.cabinetTemperatureC +=
      (targetCabinetTemp - this.state.cabinetTemperatureC) * Math.min(1, dt * 0.12);

    const targetOilTemp = ambient + 15 + (this.state.activePowerKw / 30) * 14;
    this.state.transformerOilTempC +=
      (targetOilTemp - this.state.transformerOilTempC) * Math.min(1, dt * 0.06);

    const targetPipeTemp =
      fault === 'pipeline_heating_fault'
        ? ambient - 4 // Cooling down when heat trace fails
        : this.state.pipelineHeatActive && supplyOn
          ? 44.0
          : ambient + 2;
    this.state.pipelineHeatTempC +=
      (targetPipeTemp - this.state.pipelineHeatTempC) * Math.min(1, dt * 0.15);
  }

  private trip(reasonKey: string): void {
    this.state.protectionTripped = true;
    this.state.tripReasonKey = reasonKey;
    this.state.contactorEnergized = false;
    this.startCommanded = false;
    this.state.operatingState = 'FAULT';
  }
}
