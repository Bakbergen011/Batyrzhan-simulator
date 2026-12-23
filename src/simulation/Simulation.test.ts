import { describe, expect, it } from 'vitest';
import { ElectricalSimulation } from './ElectricalSimulation';
import { MechanicalSimulation } from './MechanicalSimulation';
import { SafetySystem } from '../safety/SafetySystem';
import { ModernizationSystem } from '../modernization/ModernizationSystem';
import { DEFAULT_BEFORE_MOTOR_SPEC, DEFAULT_AFTER_MOTOR_SPEC } from '../config/equipmentConfig';

describe('Electrical & Mechanical Coupled Simulation', () => {
  it('DOL startup produces higher peak current than VFD soft start', () => {
    const dol = new ElectricalSimulation();
    dol.commandStart();
    for (let i = 0; i < 60; i++) dol.step(0.05, 1.0, 1.0);
    const dolPeak = dol.getState().startingPeakCurrentA;

    const vfd = new ElectricalSimulation();
    vfd.setMode('after');
    vfd.commandStart();
    for (let i = 0; i < 120; i++) vfd.step(0.05, 1.0, 1.0);
    const vfdPeak = vfd.getState().startingPeakCurrentA;

    expect(dolPeak).toBeGreaterThan(250);
    expect(vfdPeak).toBeLessThan(120);
    expect(dolPeak).toBeGreaterThan(vfdPeak * 2.5);
  });

  it('Mechanical simulation links crank rotation to walking beam and polished rod', () => {
    const mech = new MechanicalSimulation();
    const initialOffset = mech.getState().polishedRodOffsetM;
    for (let i = 0; i < 30; i++) {
      mech.step(0.05, 1470);
    }
    const moved = mech.getState();
    expect(moved.isMoving).toBe(true);
    expect(moved.strokesPerMinute).toBeGreaterThan(10);
    expect(moved.polishedRodOffsetM).not.toBe(initialOffset);
    const pins = mech.getLinkagePinsLocal();
    const pitmanDist = Math.hypot(
      pins.rearBeamPin.y - pins.crankPin.y,
      pins.rearBeamPin.z - pins.crankPin.z
    );
    expect(pitmanDist).toBeGreaterThan(2.5);
    expect(pitmanDist).toBeLessThan(3.1);
  });

  it('SafetySystem blocks maintenance on energized equipment or without LOTO', () => {
    const safety = new SafetySystem();
    expect(safety.canPerformMaintenanceRepair(true).allowed).toBe(false);

    safety.inspectPPE();
    safety.issueWorkPermit();
    expect(safety.canPerformMaintenanceRepair(true).allowed).toBe(false);

    safety.setMainBreakerIsolated(true);
    safety.applyLotoLockAndTag(true);
    expect(safety.canPerformMaintenanceRepair(false).allowed).toBe(false);

    safety.verifyZeroVoltage(0);
    expect(safety.canPerformMaintenanceRepair(false).allowed).toBe(true);
  });

  it('ModernizationSystem generates startup profile curves', () => {
    const mod = new ModernizationSystem();
    const series = mod.generateStartupProfiles(DEFAULT_BEFORE_MOTOR_SPEC, DEFAULT_AFTER_MOTOR_SPEC, 6.0);
    expect(series.timeSec.length).toBe(41);
    expect(Math.max(...series.beforeCurrentA)).toBeGreaterThan(Math.max(...series.afterCurrentA));
  });
});
