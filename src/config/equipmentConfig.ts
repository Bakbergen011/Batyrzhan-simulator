import { MotorNameplateSpec } from '../core/Types';

/**
 * Editable engineering parameters & illustrative assumptions for KUMKOL 3D.
 * All default values are simulated/illustrative until verified against real
 * Kumkol Service motor nameplates and electrical single-line diagrams.
 */
export const DEFAULT_BEFORE_MOTOR_SPEC: MotorNameplateSpec = {
  ratedPowerKw: 30,
  ratedVoltageV: 380,
  ratedCurrentA: 58.5,
  ratedRpm: 1470,
  ratedFrequencyHz: 50,
  poles: 4,
  efficiencyPercent: 89.5,
  powerFactor: 0.85,
  insulationClass: 'F',
  serviceFactor: 1.15,
  isSimulatedPlaceholder: true,
};

export const DEFAULT_AFTER_MOTOR_SPEC: MotorNameplateSpec = {
  ratedPowerKw: 30,
  ratedVoltageV: 380,
  ratedCurrentA: 54.2,
  ratedRpm: 1480,
  ratedFrequencyHz: 50,
  poles: 4,
  efficiencyPercent: 94.1, // IE3/IE4 illustrative high-efficiency motor
  powerFactor: 0.88,
  insulationClass: 'F',
  serviceFactor: 1.15,
  isSimulatedPlaceholder: true,
};

export const PUMPJACK_KINEMATICS = {
  motorToGearboxPulleyRatio: 3.4, // Motor pulley -> Gearbox input sheave
  gearboxInputSheaveRadiusM: 0.42,
  gearboxRatio: 28.5, // Double-reduction herringbone gearbox ratio
  crankLengthM: 0.78,
  pitmanLengthM: 2.83,
  beamRearArmM: 2.45,
  beamFrontArmM: 2.95,
  horseheadRadiusM: 2.95,
  strokeLengthM: 1.88, // Approximate polished rod travel
  crankPivotLocal: { x: 0, y: 1.72, z: -2.40 },
  samsonPostPivotLocal: { x: 0, y: 4.55, z: 0.05 },
  wellheadPosLocal: { x: 0, y: 0, z: 3.0 },
};

export const SITE_LAYOUT = {
  pumpjackOrigin: { x: 0, y: 0, z: 0 },
  cabinetPosition: { x: 6.4, y: 0, z: 2.4 },
  transformerPosition: { x: 14.5, y: 0, z: -4.5 },
  pipelineHeaterBoxPosition: { x: -4.8, y: 0, z: 4.4 },
  workbenchPosition: { x: 11.6, y: 0, z: 8.4 },
  serviceTruckPosition: { x: 15.6, y: 0, z: 11.4 },
  groundingPointPosition: { x: 8.2, y: 0, z: 2.4 },
  safetySignPosition: { x: 2.4, y: 0, z: 5.8 },
  spawnPosition: { x: 7.6, y: 0, z: 6.2 },
};
