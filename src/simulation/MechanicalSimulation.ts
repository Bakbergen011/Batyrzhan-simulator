import { MechanicalState } from '../core/Types';
import { PUMPJACK_KINEMATICS } from '../config/equipmentConfig';

/**
 * Mechanically synchronized 4-bar linkage / walking-beam kinematics.
 * Matches Three.js rotation.x convention:
 * For walkingBeamGroup.rotation.x = θ, a rear pin at local (0, 0, -R_rear)
 * moves to world-local: y = y_pivot + R_rear * sin(θ), z = z_pivot - R_rear * cos(θ),
 * and a front horsehead point at (0, 0, +R_front) moves vertically by -R_front * sin(θ).
 */
export class MechanicalSimulation {
  private state: MechanicalState = {
    motorShaftAngleRad: 0,
    beltTravelM: 0,
    gearboxInputAngleRad: 0,
    crankAngleRad: 0.0,
    walkingBeamAngleRad: 0,
    polishedRodOffsetM: 0,
    polishedRodVelocityMs: 0,
    strokesPerMinute: 0,
    dynamicTorqueNm: 0,
    mechanicalLoadFactor: 1.0,
    gearboxOilTempC: 36.0,
    beltSlipFactor: 1.0,
    rodLoadKn: 42.0,
    isMoving: false,
  };

  private excessiveLoadInjected = false;

  constructor() {
    this.solveLinkage(0);
  }

  getState(): Readonly<MechanicalState> {
    return this.state;
  }

  setExcessiveLoad(active: boolean): void {
    this.excessiveLoadInjected = active;
    this.state.mechanicalLoadFactor = active ? 1.62 : 1.0;
  }

  step(dt: number, motorSpeedRpm: number): { dynamicTorqueRatio: number } {
    const k = PUMPJACK_KINEMATICS;
    const totalRatio = k.motorToGearboxPulleyRatio * k.gearboxRatio;
    const motorOmega = (motorSpeedRpm * Math.PI * 2) / 60;
    const gearboxInputOmega = motorOmega / k.motorToGearboxPulleyRatio;
    const crankOmega = (motorOmega / totalRatio) * this.state.beltSlipFactor;

    this.state.motorShaftAngleRad = (this.state.motorShaftAngleRad + motorOmega * dt) % (Math.PI * 2);
    this.state.beltTravelM += gearboxInputOmega * k.gearboxInputSheaveRadiusM * dt;
    this.state.gearboxInputAngleRad =
      (this.state.gearboxInputAngleRad + gearboxInputOmega * dt) % (Math.PI * 2);
    this.state.crankAngleRad = (this.state.crankAngleRad + crankOmega * dt) % (Math.PI * 2);

    this.state.strokesPerMinute = (crankOmega * 60) / (Math.PI * 2);
    this.state.isMoving = motorSpeedRpm > 5;

    this.solveLinkage(dt);

    const upstrokeFactor = Math.max(-0.35, Math.sin(this.state.crankAngleRad));
    const dynamicTorqueRatio = 0.65 + 0.55 * (upstrokeFactor + 0.35);
    this.state.rodLoadKn =
      (this.excessiveLoadInjected ? 68 : 42) * (0.78 + 0.34 * dynamicTorqueRatio);
    this.state.dynamicTorqueNm =
      this.state.isMoving ? 190 * dynamicTorqueRatio * this.state.mechanicalLoadFactor : 0;

    const targetOil = 28 + (this.state.strokesPerMinute / 15) * 22 * this.state.mechanicalLoadFactor;
    this.state.gearboxOilTempC += (targetOil - this.state.gearboxOilTempC) * Math.min(1, dt * 0.05);

    return { dynamicTorqueRatio };
  }

  private solveLinkage(dt: number): void {
    const k = PUMPJACK_KINEMATICS;
    const { crankPin } = this.getCrankPinLocal();

    // Vector from Samson post pivot to crank pin in YZ plane
    const dy = crankPin.y - k.samsonPostPivotLocal.y;
    const dz = crankPin.z - k.samsonPostPivotLocal.z;
    const dist = Math.hypot(dy, dz);

    const r1 = k.beamRearArmM;
    const r2 = k.pitmanLengthM;
    const clampedDist = Math.max(Math.abs(r1 - r2) + 0.02, Math.min(r1 + r2 - 0.02, dist));

    // Law of cosines for triangle (SamsonPivot - RearBeamPin - CrankPin)
    const cosAlpha =
      (r1 * r1 + clampedDist * clampedDist - r2 * r2) / (2 * r1 * clampedDist);
    const alpha = Math.acos(Math.max(-1, Math.min(1, cosAlpha)));

    // Direction angle from SamsonPivot toward CrankPin (in -Z, -Y quadrant -> around -PI + atan)
    const baseAngle = Math.atan2(dy, dz); // ~ -2.2 rad when crank is below-left of Samson
    // Rear beam pin is ABOVE crank pin, so rotate clockwise from baseAngle (subtract alpha when baseAngle < 0)
    const rearPinAngle = baseAngle - alpha;
    // Convert polar angle (0 along +Z, PI/2 along +Y) of rear pin to Three.js rotation.x:
    // y_rear = R * sin(theta), z_rear = -R * cos(theta) => polar = PI - theta => theta = PI - rearPinAngle
    let beamAngle = Math.PI - rearPinAngle;
    while (beamAngle > Math.PI) beamAngle -= Math.PI * 2;
    while (beamAngle < -Math.PI) beamAngle += Math.PI * 2;

    this.state.walkingBeamAngleRad = beamAngle;

    const prevOffset = this.state.polishedRodOffsetM;
    this.state.polishedRodOffsetM = -k.horseheadRadiusM * Math.sin(beamAngle);
    this.state.polishedRodVelocityMs =
      dt > 0.0001 ? (this.state.polishedRodOffsetM - prevOffset) / dt : 0;
  }

  private getCrankPinLocal(): { crankPin: { y: number; z: number } } {
    const k = PUMPJACK_KINEMATICS;
    // Matches crankGroup.rotation.x = -crankAngleRad for wrist pin at local (x, 0, +crankLengthM)
    return {
      crankPin: {
        y: k.crankPivotLocal.y + k.crankLengthM * Math.sin(this.state.crankAngleRad),
        z: k.crankPivotLocal.z + k.crankLengthM * Math.cos(this.state.crankAngleRad),
      },
    };
  }

  /**
   * Computes exact 3D local coordinates for the crank pin and rear beam pin
   * matching Three.js rotation.x = walkingBeamAngleRad and crankGroup.rotation.x = -crankAngleRad.
   */
  getLinkagePinsLocal(): {
    crankPin: { y: number; z: number };
    rearBeamPin: { y: number; z: number };
  } {
    const k = PUMPJACK_KINEMATICS;
    const { crankPin } = this.getCrankPinLocal();
    const theta = this.state.walkingBeamAngleRad;
    const rearBeamPin = {
      y: k.samsonPostPivotLocal.y + k.beamRearArmM * Math.sin(theta),
      z: k.samsonPostPivotLocal.z - k.beamRearArmM * Math.cos(theta),
    };
    return { crankPin, rearBeamPin };
  }
}
