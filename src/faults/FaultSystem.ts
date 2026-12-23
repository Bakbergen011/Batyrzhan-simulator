import { FaultType } from '../core/Types';

export interface FaultScenarioMetadata {
  id: FaultType;
  titleKey: string;
  symptomKey: string;
  conceptKey: string;
  remedyKey: string;
  requiresLockoutToRepair: boolean;
}

export const FAULT_SCENARIOS: FaultScenarioMetadata[] = [
  {
    id: 'motor_overload',
    titleKey: 'fault.motor_overload.title',
    symptomKey: 'fault.motor_overload.symptom',
    conceptKey: 'fault.motor_overload.concept',
    remedyKey: 'fault.motor_overload.remedy',
    requiresLockoutToRepair: true,
  },
  {
    id: 'phase_loss',
    titleKey: 'fault.phase_loss.title',
    symptomKey: 'fault.phase_loss.symptom',
    conceptKey: 'fault.phase_loss.concept',
    remedyKey: 'fault.phase_loss.remedy',
    requiresLockoutToRepair: true,
  },
  {
    id: 'contactor_malfunction',
    titleKey: 'fault.contactor_malfunction.title',
    symptomKey: 'fault.contactor_malfunction.symptom',
    conceptKey: 'fault.contactor_malfunction.concept',
    remedyKey: 'fault.contactor_malfunction.remedy',
    requiresLockoutToRepair: true,
  },
  {
    id: 'motor_overheating',
    titleKey: 'fault.motor_overheating.title',
    symptomKey: 'fault.motor_overheating.symptom',
    conceptKey: 'fault.motor_overheating.concept',
    remedyKey: 'fault.motor_overheating.remedy',
    requiresLockoutToRepair: true,
  },
  {
    id: 'protection_relay_trip',
    titleKey: 'fault.protection_relay_trip.title',
    symptomKey: 'fault.protection_relay_trip.symptom',
    conceptKey: 'fault.protection_relay_trip.concept',
    remedyKey: 'fault.protection_relay_trip.remedy',
    requiresLockoutToRepair: false,
  },
  {
    id: 'voltage_imbalance',
    titleKey: 'fault.voltage_imbalance.title',
    symptomKey: 'fault.voltage_imbalance.symptom',
    conceptKey: 'fault.voltage_imbalance.concept',
    remedyKey: 'fault.voltage_imbalance.remedy',
    requiresLockoutToRepair: true,
  },
  {
    id: 'excessive_mechanical_load',
    titleKey: 'fault.excessive_mechanical_load.title',
    symptomKey: 'fault.excessive_mechanical_load.symptom',
    conceptKey: 'fault.excessive_mechanical_load.concept',
    remedyKey: 'fault.excessive_mechanical_load.remedy',
    requiresLockoutToRepair: true,
  },
  {
    id: 'insulation_degradation',
    titleKey: 'fault.insulation_degradation.title',
    symptomKey: 'fault.insulation_degradation.symptom',
    conceptKey: 'fault.insulation_degradation.concept',
    remedyKey: 'fault.insulation_degradation.remedy',
    requiresLockoutToRepair: true,
  },
  {
    id: 'pipeline_heating_fault',
    titleKey: 'fault.pipeline_heating_fault.title',
    symptomKey: 'fault.pipeline_heating_fault.symptom',
    conceptKey: 'fault.pipeline_heating_fault.concept',
    remedyKey: 'fault.pipeline_heating_fault.remedy',
    requiresLockoutToRepair: true,
  },
  {
    id: 'emergency_stop_active',
    titleKey: 'fault.emergency_stop_active.title',
    symptomKey: 'fault.emergency_stop_active.symptom',
    conceptKey: 'fault.emergency_stop_active.concept',
    remedyKey: 'fault.emergency_stop_active.remedy',
    requiresLockoutToRepair: false,
  },
];

export class FaultSystem {
  private diagnosedFaults = new Set<FaultType>();
  private resolvedFaults = new Set<FaultType>();

  getScenario(id: FaultType): FaultScenarioMetadata | undefined {
    return FAULT_SCENARIOS.find((f) => f.id === id);
  }

  markDiagnosed(id: FaultType): void {
    if (id !== 'none') this.diagnosedFaults.add(id);
  }

  markResolved(id: FaultType): void {
    if (id !== 'none') this.resolvedFaults.add(id);
  }

  getDiagnosedCount(): number {
    return this.diagnosedFaults.size;
  }

  getResolvedCount(): number {
    return this.resolvedFaults.size;
  }
}
