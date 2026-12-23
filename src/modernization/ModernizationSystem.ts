import { ElectricalState, ModernizationMode, MotorNameplateSpec } from '../core/Types';

export interface ComparisonMetricRow {
  labelKey: string;
  beforeValue: string;
  afterValue: string;
  unit: string;
  noteKey: string;
}

export interface StartupProfileSeries {
  timeSec: number[];
  beforeCurrentA: number[];
  afterCurrentA: number[];
  beforeTorquePct: number[];
  afterTorquePct: number[];
}

export class ModernizationSystem {
  /**
   * Computes illustrative comparison metrics based on current configured motor specs
   * and simulated operating assumptions (explicitly marked as simulated/illustrative).
   */
  getComparisonTable(
    beforeSpec: MotorNameplateSpec,
    afterSpec: MotorNameplateSpec,
    liveState: Readonly<ElectricalState>
  ): ComparisonMetricRow[] {
    const dolPeakA = (beforeSpec.ratedCurrentA * 6.1).toFixed(0);
    const vfdPeakA = (afterSpec.ratedCurrentA * 1.24).toFixed(0);
    const beforeKw = (beforeSpec.ratedPowerKw * 0.82 / (beforeSpec.efficiencyPercent / 100)).toFixed(1);
    const afterKw = (afterSpec.ratedPowerKw * 0.78 / (afterSpec.efficiencyPercent / 100)).toFixed(1);

    return [
      {
        labelKey: 'comp.starting_current',
        beforeValue: `~${dolPeakA}`,
        afterValue: `~${vfdPeakA}`,
        unit: 'A (sim.)',
        noteKey: 'comp.note.inrush',
      },
      {
        labelKey: 'comp.startup_duration',
        beforeValue: '2.6',
        afterValue: liveState.vfdRampTimeSec.toFixed(1),
        unit: 's',
        noteKey: 'comp.note.ramp',
      },
      {
        labelKey: 'comp.motor_speed',
        beforeValue: `${beforeSpec.ratedRpm} (fixed)`,
        afterValue: `600–${afterSpec.ratedRpm} (VFD)`,
        unit: 'RPM',
        noteKey: 'comp.note.speed',
      },
      {
        labelKey: 'comp.power_draw',
        beforeValue: `~${beforeKw}`,
        afterValue: `~${afterKw}`,
        unit: 'kW (sim.)',
        noteKey: 'comp.note.power',
      },
      {
        labelKey: 'comp.mech_shock',
        beforeValue: 'High (DOL jerk)',
        afterValue: 'Smooth (S-curve)',
        unit: '—',
        noteKey: 'comp.note.mech',
      },
      {
        labelKey: 'comp.motor_temp',
        beforeValue: '68–76',
        afterValue: '54–62',
        unit: '°C (sim.)',
        noteKey: 'comp.note.temp',
      },
      {
        labelKey: 'comp.diagnostics',
        beforeValue: 'Analog / Visual',
        afterValue: 'Digital VFD + Thermal',
        unit: '—',
        noteKey: 'comp.note.diag',
      },
      {
        labelKey: 'comp.maintenance',
        beforeValue: 'Contactor wear',
        afterValue: 'Predictive alerts',
        unit: '—',
        noteKey: 'comp.note.maint',
      },
    ];
  }

  /**
   * Generates illustrative startup transient curves (0..8 seconds) for animated comparison charts.
   */
  generateStartupProfiles(
    beforeSpec: MotorNameplateSpec,
    afterSpec: MotorNameplateSpec,
    vfdRampSec = 6.0
  ): StartupProfileSeries {
    const timeSec: number[] = [];
    const beforeCurrentA: number[] = [];
    const afterCurrentA: number[] = [];
    const beforeTorquePct: number[] = [];
    const afterTorquePct: number[] = [];

    const steps = 40;
    const maxT = 8.0;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * maxT;
      timeSec.push(Number(t.toFixed(2)));

      // DOL profile: 2.6s locked-rotor spike
      if (t < 2.6) {
        const p = t / 2.6;
        beforeCurrentA.push(Number((beforeSpec.ratedCurrentA * 6.1 * (1 - 0.82 * Math.pow(p, 1.8))).toFixed(1)));
        beforeTorquePct.push(Number((185 - 75 * p + 40 * Math.sin(p * Math.PI)).toFixed(0)));
      } else {
        beforeCurrentA.push(Number((beforeSpec.ratedCurrentA * 0.94).toFixed(1)));
        beforeTorquePct.push(100);
      }

      // VFD profile: smooth controlled ramp
      if (t < vfdRampSec) {
        const p = t / vfdRampSec;
        afterCurrentA.push(Number((afterSpec.ratedCurrentA * (1.24 - 0.28 * p)).toFixed(1)));
        afterTorquePct.push(Number((25 + 75 * p).toFixed(0)));
      } else {
        afterCurrentA.push(Number((afterSpec.ratedCurrentA * 0.86).toFixed(1)));
        afterTorquePct.push(96);
      }
    }

    return {
      timeSec,
      beforeCurrentA,
      afterCurrentA,
      beforeTorquePct,
      afterTorquePct,
    };
  }

  getSummaryKey(mode: ModernizationMode): string {
    return mode === 'before' ? 'mod.before.summary' : 'mod.after.summary';
  }
}
