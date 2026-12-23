import { DiagnosticToolId, ElectricalState, MechanicalState } from '../core/Types';

export interface DiagnosticReading {
  labelKey: string;
  value: string;
  unit: string;
  status: 'ok' | 'warn' | 'crit';
}

export class DiagnosticTools {
  private activeTool: DiagnosticToolId = 'none';
  private checklist: Record<string, boolean> = {
    ppe_ok: false,
    grounding_ok: false,
    transformer_ok: false,
    cabinet_clean: false,
    motor_temp_ok: false,
    belt_tension_ok: false,
  };

  getActiveTool(): DiagnosticToolId {
    return this.activeTool;
  }

  setActiveTool(tool: DiagnosticToolId): void {
    this.activeTool = this.activeTool === tool ? 'none' : tool;
  }

  toggleChecklistItem(key: string): void {
    this.checklist[key] = !this.checklist[key];
  }

  getChecklist(): Readonly<Record<string, boolean>> {
    return this.checklist;
  }

  getReadings(
    elec: Readonly<ElectricalState>,
    mech: Readonly<MechanicalState>
  ): DiagnosticReading[] {
    switch (this.activeTool) {
      case 'multimeter':
        return [
          {
            labelKey: 'diag.u_l1_l2',
            value: elec.mainBreakerClosed ? elec.phaseVoltages[0].toFixed(1) : '0.0',
            unit: 'V',
            status: !elec.mainBreakerClosed
              ? 'ok'
              : Math.abs(elec.phaseVoltages[0] - 380) > 25
                ? 'crit'
                : 'ok',
          },
          {
            labelKey: 'diag.u_l2_l3',
            value: elec.mainBreakerClosed ? elec.phaseVoltages[1].toFixed(1) : '0.0',
            unit: 'V',
            status: !elec.mainBreakerClosed
              ? 'ok'
              : Math.abs(elec.phaseVoltages[1] - 380) > 25
                ? 'crit'
                : 'ok',
          },
          {
            labelKey: 'diag.u_l3_l1',
            value: elec.mainBreakerClosed ? elec.phaseVoltages[2].toFixed(1) : '0.0',
            unit: 'V',
            status: !elec.mainBreakerClosed
              ? 'ok'
              : Math.abs(elec.phaseVoltages[2] - 380) > 25
                ? 'crit'
                : 'ok',
          },
          {
            labelKey: 'diag.imbalance',
            value: elec.voltageImbalancePercent.toFixed(1),
            unit: '%',
            status: elec.voltageImbalancePercent > 3 ? 'crit' : elec.voltageImbalancePercent > 1.5 ? 'warn' : 'ok',
          },
          {
            labelKey: 'diag.insulation',
            value: elec.insulationResistanceMOhm.toFixed(2),
            unit: 'MΩ',
            status: elec.insulationResistanceMOhm < 5 ? 'crit' : 'ok',
          },
          {
            labelKey: 'diag.grounding',
            value: elec.groundingResistanceOhm.toFixed(1),
            unit: 'Ω',
            status: elec.groundingResistanceOhm > 4 ? 'warn' : 'ok',
          },
        ];

      case 'clamp_meter':
        return [
          {
            labelKey: 'diag.i_l1',
            value: elec.phaseCurrents[0].toFixed(1),
            unit: 'A',
            status: elec.phaseCurrents[0] > 85 ? 'crit' : elec.phaseCurrents[0] > 65 ? 'warn' : 'ok',
          },
          {
            labelKey: 'diag.i_l2',
            value: elec.phaseCurrents[1].toFixed(1),
            unit: 'A',
            status:
              elec.contactorEnergized && elec.phaseCurrents[1] < 1
                ? 'crit'
                : elec.phaseCurrents[1] > 85
                  ? 'crit'
                  : 'ok',
          },
          {
            labelKey: 'diag.i_l3',
            value: elec.phaseCurrents[2].toFixed(1),
            unit: 'A',
            status: elec.phaseCurrents[2] > 85 ? 'crit' : elec.phaseCurrents[2] > 65 ? 'warn' : 'ok',
          },
          {
            labelKey: 'diag.peak_inrush',
            value: elec.startingPeakCurrentA.toFixed(1),
            unit: 'A',
            status: elec.startingPeakCurrentA > 180 ? 'warn' : 'ok',
          },
          {
            labelKey: 'diag.power_kw',
            value: elec.activePowerKw.toFixed(2),
            unit: 'kW',
            status: 'ok',
          },
        ];

      case 'thermal_camera':
        return [
          {
            labelKey: 'diag.temp_motor',
            value: elec.motorTemperatureC.toFixed(1),
            unit: '°C',
            status: elec.motorTemperatureC > 85 ? 'crit' : elec.motorTemperatureC > 68 ? 'warn' : 'ok',
          },
          {
            labelKey: 'diag.temp_cabinet',
            value: elec.cabinetTemperatureC.toFixed(1),
            unit: '°C',
            status: elec.cabinetTemperatureC > 55 ? 'warn' : 'ok',
          },
          {
            labelKey: 'diag.temp_transformer',
            value: elec.transformerOilTempC.toFixed(1),
            unit: '°C',
            status: elec.transformerOilTempC > 75 ? 'warn' : 'ok',
          },
          {
            labelKey: 'diag.temp_gearbox',
            value: mech.gearboxOilTempC.toFixed(1),
            unit: '°C',
            status: mech.gearboxOilTempC > 70 ? 'warn' : 'ok',
          },
          {
            labelKey: 'diag.temp_pipeline',
            value: elec.pipelineHeatTempC.toFixed(1),
            unit: '°C',
            status: elec.pipelineHeatTempC < 25 ? 'crit' : 'ok',
          },
        ];

      default:
        return [];
    }
  }
}
