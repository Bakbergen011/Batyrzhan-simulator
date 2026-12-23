import { SafetyState } from '../core/Types';

export interface SafetyValidationResult {
  allowed: boolean;
  warningKey?: string;
}

export class SafetySystem {
  private state: SafetyState = {
    ppeHelmet: true,
    ppeGloves: true,
    ppeBoots: true,
    ppeVest: true,
    ppeInspected: false,
    workPermitIssued: false,
    mainBreakerIsolated: false,
    lotoLockApplied: false,
    lotoTagApplied: false,
    zeroVoltageVerified: false,
    safetyZoneClear: true,
    lastSafetyWarningKey: null,
  };

  getState(): Readonly<SafetyState> {
    return this.state;
  }

  inspectPPE(): void {
    this.state.ppeHelmet = true;
    this.state.ppeGloves = true;
    this.state.ppeBoots = true;
    this.state.ppeVest = true;
    this.state.ppeInspected = true;
    this.state.lastSafetyWarningKey = null;
  }

  issueWorkPermit(): SafetyValidationResult {
    if (!this.state.ppeInspected) {
      this.state.lastSafetyWarningKey = 'safety.warn.ppe_first';
      return { allowed: false, warningKey: 'safety.warn.ppe_first' };
    }
    this.state.workPermitIssued = true;
    this.state.lastSafetyWarningKey = null;
    return { allowed: true };
  }

  setMainBreakerIsolated(isolated: boolean): void {
    this.state.mainBreakerIsolated = isolated;
    if (!isolated) {
      this.state.lotoLockApplied = false;
      this.state.lotoTagApplied = false;
      this.state.zeroVoltageVerified = false;
    }
  }

  applyLotoLockAndTag(apply: boolean): SafetyValidationResult {
    if (apply && !this.state.mainBreakerIsolated) {
      this.state.lastSafetyWarningKey = 'safety.warn.isolate_before_loto';
      return { allowed: false, warningKey: 'safety.warn.isolate_before_loto' };
    }
    this.state.lotoLockApplied = apply;
    this.state.lotoTagApplied = apply;
    if (!apply) {
      this.state.zeroVoltageVerified = false;
    }
    this.state.lastSafetyWarningKey = null;
    return { allowed: true };
  }

  verifyZeroVoltage(measuredVolts: number): SafetyValidationResult {
    if (!this.state.mainBreakerIsolated || !this.state.lotoLockApplied) {
      this.state.lastSafetyWarningKey = 'safety.warn.loto_before_voltage_check';
      return { allowed: false, warningKey: 'safety.warn.loto_before_voltage_check' };
    }
    if (measuredVolts > 5) {
      this.state.lastSafetyWarningKey = 'safety.warn.voltage_still_present';
      return { allowed: false, warningKey: 'safety.warn.voltage_still_present' };
    }
    this.state.zeroVoltageVerified = true;
    this.state.lastSafetyWarningKey = null;
    return { allowed: true };
  }

  canPerformLiveCabinetInspection(): SafetyValidationResult {
    if (!this.state.ppeInspected) {
      this.state.lastSafetyWarningKey = 'safety.warn.ppe_first';
      return { allowed: false, warningKey: 'safety.warn.ppe_first' };
    }
    return { allowed: true };
  }

  canPerformMaintenanceRepair(isEnergized: boolean): SafetyValidationResult {
    if (!this.state.ppeInspected) {
      this.state.lastSafetyWarningKey = 'safety.warn.ppe_first';
      return { allowed: false, warningKey: 'safety.warn.ppe_first' };
    }
    if (!this.state.workPermitIssued) {
      this.state.lastSafetyWarningKey = 'safety.warn.permit_required';
      return { allowed: false, warningKey: 'safety.warn.permit_required' };
    }
    if (isEnergized || !this.state.mainBreakerIsolated) {
      this.state.lastSafetyWarningKey = 'safety.warn.never_work_live';
      return { allowed: false, warningKey: 'safety.warn.never_work_live' };
    }
    if (!this.state.lotoLockApplied || !this.state.lotoTagApplied) {
      this.state.lastSafetyWarningKey = 'safety.warn.loto_required';
      return { allowed: false, warningKey: 'safety.warn.loto_required' };
    }
    if (!this.state.zeroVoltageVerified) {
      this.state.lastSafetyWarningKey = 'safety.warn.verify_zero_voltage';
      return { allowed: false, warningKey: 'safety.warn.verify_zero_voltage' };
    }
    return { allowed: true };
  }

  canRestartEquipment(): SafetyValidationResult {
    if (this.state.lotoLockApplied) {
      this.state.lastSafetyWarningKey = 'safety.warn.remove_loto_before_start';
      return { allowed: false, warningKey: 'safety.warn.remove_loto_before_start' };
    }
    if (!this.state.safetyZoneClear) {
      this.state.lastSafetyWarningKey = 'safety.warn.clear_zone';
      return { allowed: false, warningKey: 'safety.warn.clear_zone' };
    }
    return { allowed: true };
  }

  clearWarning(): void {
    this.state.lastSafetyWarningKey = null;
  }
}
