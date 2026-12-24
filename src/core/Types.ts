export type Language = 'kk' | 'ru';

export type GraphicsPreset = 'low' | 'medium' | 'high';

export type CameraMode = 'third_person' | 'first_person' | 'cabinet_inspect' | 'presentation';

export type ModernizationMode = 'before' | 'after';

export type EquipmentOperatingState =
  | 'OFF'
  | 'ISOLATED_LOTO'
  | 'READY'
  | 'STARTING'
  | 'RUNNING'
  | 'STOPPING'
  | 'FAULT'
  | 'EMERGENCY_STOP';

export type FaultType =
  | 'none'
  | 'motor_overload'
  | 'phase_loss'
  | 'contactor_malfunction'
  | 'motor_overheating'
  | 'protection_relay_trip'
  | 'voltage_imbalance'
  | 'excessive_mechanical_load'
  | 'insulation_degradation'
  | 'pipeline_heating_fault'
  | 'emergency_stop_active';

export type DiagnosticToolId =
  | 'none'
  | 'multimeter'
  | 'clamp_meter'
  | 'thermal_camera'
  | 'info_panel'
  | 'checklist';

export interface MotorNameplateSpec {
  ratedPowerKw: number;
  ratedVoltageV: number;
  ratedCurrentA: number;
  ratedRpm: number;
  ratedFrequencyHz: number;
  poles: number;
  efficiencyPercent: number;
  powerFactor: number;
  insulationClass: string;
  serviceFactor: number;
  isSimulatedPlaceholder: boolean;
}

export interface ElectricalState {
  transformerSupplyAvailable: boolean;
  transformerPrimaryKv: number;
  transformerSecondaryV: number;
  mainBreakerClosed: boolean;
  contactorEnergized: boolean;
  vfdEnabled: boolean;
  vfdTargetFrequencyHz: number;
  vfdActualFrequencyHz: number;
  vfdRampTimeSec: number;
  vfdDcBusV: number;
  phaseVoltages: [number, number, number]; // L1-L2, L2-L3, L3-L1 (simulated V)
  phaseCurrents: [number, number, number]; // L1, L2, L3 (simulated A)
  lineVoltageV: number;
  lineCurrentA: number;
  startingPeakCurrentA: number;
  activePowerKw: number;
  apparentPowerKva: number;
  powerFactor: number;
  energyConsumedKwh: number;
  motorSpeedRpm: number;
  motorSlipPercent: number;
  motorLoadPercent: number;
  motorTemperatureC: number;
  ambientTemperatureC: number;
  cabinetTemperatureC: number;
  transformerOilTempC: number;
  pipelineHeatTempC: number;
  pipelineHeatActive: boolean;
  insulationResistanceMOhm: number;
  groundingResistanceOhm: number;
  voltageImbalancePercent: number;
  operatingState: EquipmentOperatingState;
  startupProgress: number; // 0..1
  startupElapsedSec: number;
  lastStartupDurationSec: number;
  activeFault: FaultType;
  protectionTripped: boolean;
  tripReasonKey: string | null;
}

export interface MechanicalState {
  motorShaftAngleRad: number;
  beltTravelM: number;
  gearboxInputAngleRad: number;
  crankAngleRad: number;
  walkingBeamAngleRad: number;
  polishedRodOffsetM: number; // vertical stroke displacement
  polishedRodVelocityMs: number;
  strokesPerMinute: number;
  dynamicTorqueNm: number;
  mechanicalLoadFactor: number; // 1.0 nominal, >1.25 heavy
  gearboxOilTempC: number;
  beltSlipFactor: number;
  rodLoadKn: number;
  isMoving: boolean;
}

export interface SafetyState {
  ppeHelmet: boolean;
  ppeGloves: boolean;
  ppeBoots: boolean;
  ppeVest: boolean;
  ppeInspected: boolean;
  workPermitIssued: boolean;
  mainBreakerIsolated: boolean;
  lotoLockApplied: boolean;
  lotoTagApplied: boolean;
  zeroVoltageVerified: boolean;
  safetyZoneClear: boolean;
  lastSafetyWarningKey: string | null;
}

export interface CabinetComponentInfo {
  id: string;
  nameKey: string;
  roleKey: string;
  modeVisibility: 'both' | 'before' | 'after';
  interactiveType: 'breaker' | 'contactor' | 'relay' | 'vfd' | 'terminal' | 'ground' | 'meter' | 'button_start' | 'button_stop' | 'button_estop' | 'indicator';
}

export interface InteractiveTarget {
  id: string;
  category: 'cabinet' | 'pumpjack' | 'motor' | 'transformer' | 'power_yard' | 'pipeline_heater' | 'safety_sign' | 'service_truck' | 'grounding' | 'workbench';
  titleKey: string;
  promptKey: string;
  position: { x: number; y: number; z: number };
  radius: number;
}

export interface PerformanceMetrics {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  pixelRatio: number;
}

export interface ColliderBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}
