import {
  DiagnosticToolId,
  ElectricalState,
  FaultType,
  MechanicalState,
  ModernizationMode,
  SafetyState,
} from '../core/Types';

export interface MissionStepContext {
  playerPos: { x: number; y: number; z: number };
  electrical: Readonly<ElectricalState>;
  mechanical: Readonly<MechanicalState>;
  safety: Readonly<SafetyState>;
  mode: ModernizationMode;
  cabinetOpen: boolean;
  cabinetInspected: boolean;
  inspectedComponentsCount: number;
  activeTool: DiagnosticToolId;
  interactedTargets: Set<string>;
  diagnosedFaultsCount: number;
  resolvedFaultsCount: number;
  comparisonOpened: boolean;
  reportOpened: boolean;
  runningObserveSec: number;
}

export interface MissionDefinition {
  id: number;
  titleKey: string;
  objectiveKey: string;
  hintKey: string;
  feedbackKey: string;
  checkCompleted: (ctx: MissionStepContext) => boolean;
}

export const MISSIONS: MissionDefinition[] = [
  {
    id: 1,
    titleKey: 'mission.1.title',
    objectiveKey: 'mission.1.obj',
    hintKey: 'mission.1.hint',
    feedbackKey: 'mission.1.feedback',
    checkCompleted: (ctx) => {
      const distToPumpjack = Math.hypot(ctx.playerPos.x, ctx.playerPos.z);
      return distToPumpjack < 9.5 || ctx.interactedTargets.has('pumpjack');
    },
  },
  {
    id: 2,
    titleKey: 'mission.2.title',
    objectiveKey: 'mission.2.obj',
    hintKey: 'mission.2.hint',
    feedbackKey: 'mission.2.feedback',
    checkCompleted: (ctx) => ctx.safety.ppeInspected && ctx.safety.workPermitIssued,
  },
  {
    id: 3,
    titleKey: 'mission.3.title',
    objectiveKey: 'mission.3.obj',
    hintKey: 'mission.3.hint',
    feedbackKey: 'mission.3.feedback',
    checkCompleted: (ctx) =>
      ctx.interactedTargets.has('transformer') && ctx.interactedTargets.has('grounding'),
  },
  {
    id: 4,
    titleKey: 'mission.4.title',
    objectiveKey: 'mission.4.obj',
    hintKey: 'mission.4.hint',
    feedbackKey: 'mission.4.feedback',
    checkCompleted: (ctx) =>
      ctx.cabinetOpen && ctx.cabinetInspected && ctx.inspectedComponentsCount >= 3,
  },
  {
    id: 5,
    titleKey: 'mission.5.title',
    objectiveKey: 'mission.5.obj',
    hintKey: 'mission.5.hint',
    feedbackKey: 'mission.5.feedback',
    checkCompleted: (ctx) =>
      ctx.interactedTargets.has('motor') &&
      (ctx.activeTool === 'thermal_camera' || ctx.activeTool === 'multimeter' || ctx.interactedTargets.has('motor_inspected')),
  },
  {
    id: 6,
    titleKey: 'mission.6.title',
    objectiveKey: 'mission.6.obj',
    hintKey: 'mission.6.hint',
    feedbackKey: 'mission.6.feedback',
    checkCompleted: (ctx) => ctx.diagnosedFaultsCount >= 1 && ctx.resolvedFaultsCount >= 1,
  },
  {
    id: 7,
    titleKey: 'mission.7.title',
    objectiveKey: 'mission.7.obj',
    hintKey: 'mission.7.hint',
    feedbackKey: 'mission.7.feedback',
    checkCompleted: (ctx) =>
      ctx.electrical.operatingState === 'RUNNING' && ctx.mechanical.isMoving,
  },
  {
    id: 8,
    titleKey: 'mission.8.title',
    objectiveKey: 'mission.8.obj',
    hintKey: 'mission.8.hint',
    feedbackKey: 'mission.8.feedback',
    checkCompleted: (ctx) =>
      ctx.electrical.operatingState === 'RUNNING' &&
      ctx.runningObserveSec >= 5 &&
      (ctx.activeTool === 'clamp_meter' || ctx.activeTool === 'thermal_camera'),
  },
  {
    id: 9,
    titleKey: 'mission.9.title',
    objectiveKey: 'mission.9.obj',
    hintKey: 'mission.9.hint',
    feedbackKey: 'mission.9.feedback',
    checkCompleted: (ctx) => ctx.mode === 'after' && ctx.comparisonOpened,
  },
  {
    id: 10,
    titleKey: 'mission.10.title',
    objectiveKey: 'mission.10.obj',
    hintKey: 'mission.10.hint',
    feedbackKey: 'mission.10.feedback',
    checkCompleted: (ctx) => ctx.reportOpened,
  },
];

export class MissionSystem {
  private currentMissionIndex = 0;
  private completedMissions = new Set<number>();
  private freeMode = false;
  private lastCompletedNoticeId: number | null = null;

  setFreeMode(free: boolean): void {
    this.freeMode = free;
  }

  isFreeMode(): boolean {
    return this.freeMode;
  }

  startMissions(index = 0): void {
    this.freeMode = false;
    this.currentMissionIndex = Math.max(0, Math.min(MISSIONS.length - 1, index));
  }

  selectMission(id: number): void {
    const idx = MISSIONS.findIndex((m) => m.id === id);
    if (idx >= 0) {
      this.freeMode = false;
      this.currentMissionIndex = idx;
    }
  }

  getCurrentMission(): MissionDefinition | null {
    if (this.freeMode) return null;
    return MISSIONS[this.currentMissionIndex] ?? null;
  }

  getCompletedIds(): ReadonlySet<number> {
    return this.completedMissions;
  }

  getLastCompletedNoticeId(): number | null {
    return this.lastCompletedNoticeId;
  }

  clearNotice(): void {
    this.lastCompletedNoticeId = null;
  }

  update(ctx: MissionStepContext): { newlyCompleted: MissionDefinition | null } {
    if (this.freeMode) return { newlyCompleted: null };
    const mission = MISSIONS[this.currentMissionIndex];
    if (!mission) return { newlyCompleted: null };

    if (!this.completedMissions.has(mission.id) && mission.checkCompleted(ctx)) {
      this.completedMissions.add(mission.id);
      this.lastCompletedNoticeId = mission.id;
      if (this.currentMissionIndex < MISSIONS.length - 1) {
        this.currentMissionIndex++;
      }
      return { newlyCompleted: mission };
    }
    return { newlyCompleted: null };
  }

  resetProgress(): void {
    this.completedMissions.clear();
    this.currentMissionIndex = 0;
    this.lastCompletedNoticeId = null;
  }
}
