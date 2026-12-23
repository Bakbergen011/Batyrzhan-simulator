import * as THREE from 'three';

export interface PresentationStage {
  id: number;
  durationSec: number;
  titleKey: string;
  descKey: string;
  eyeStart: [number, number, number];
  eyeEnd: [number, number, number];
  lookAt: [number, number, number];
  onEnterAction?: 'reset_before' | 'open_cabinet' | 'dol_start' | 'inspect_pump' | 'fault_demo' | 'switch_after_vfd' | 'open_comparison';
}

export const PRESENTATION_STAGES: PresentationStage[] = [
  {
    id: 1,
    durationSec: 20,
    titleKey: 'pres.1.title',
    descKey: 'pres.1.desc',
    eyeStart: [26, 15, 28],
    eyeEnd: [14, 11, 20],
    lookAt: [3, 2, 0],
    onEnterAction: 'reset_before',
  },
  {
    id: 2,
    durationSec: 18,
    titleKey: 'pres.2.title',
    descKey: 'pres.2.desc',
    eyeStart: [12.5, 2.2, 12.2],
    eyeEnd: [7.6, 1.85, 11.4],
    lookAt: [9.2, 1.35, 9.8],
  },
  {
    id: 3,
    durationSec: 20,
    titleKey: 'pres.3.title',
    descKey: 'pres.3.desc',
    eyeStart: [19, 5.2, 3.5],
    eyeEnd: [10.5, 4.0, -0.5],
    lookAt: [13.5, 1.6, -4.0],
  },
  {
    id: 4,
    durationSec: 22,
    titleKey: 'pres.4.title',
    descKey: 'pres.4.desc',
    eyeStart: [-7.5, 4.2, 6.2],
    eyeEnd: [-5.5, 2.8, -5.8],
    lookAt: [0, 2.2, -0.5],
    onEnterAction: 'inspect_pump',
  },
  {
    id: 5,
    durationSec: 20,
    titleKey: 'pres.5.title',
    descKey: 'pres.5.desc',
    eyeStart: [9.4, 1.9, 5.2],
    eyeEnd: [7.8, 1.35, 3.9],
    lookAt: [6.8, 1.15, 2.8],
    onEnterAction: 'open_cabinet',
  },
  {
    id: 6,
    durationSec: 20,
    titleKey: 'pres.6.title',
    descKey: 'pres.6.desc',
    eyeStart: [-3.5, 2.1, -6.5],
    eyeEnd: [3.2, 2.4, -5.4],
    lookAt: [0, 1.2, -3.5],
    onEnterAction: 'dol_start',
  },
  {
    id: 7,
    durationSec: 22,
    titleKey: 'pres.7.title',
    descKey: 'pres.7.desc',
    eyeStart: [6.5, 4.4, 4.5],
    eyeEnd: [7.5, 3.2, -2.5],
    lookAt: [0, 2.8, 0.4],
  },
  {
    id: 8,
    durationSec: 22,
    titleKey: 'pres.8.title',
    descKey: 'pres.8.desc',
    eyeStart: [8.8, 2.0, 4.8],
    eyeEnd: [8.0, 1.5, 3.8],
    lookAt: [6.8, 1.2, 2.8],
    onEnterAction: 'fault_demo',
  },
  {
    id: 9,
    durationSec: 24,
    titleKey: 'pres.9.title',
    descKey: 'pres.9.desc',
    eyeStart: [7.9, 1.4, 4.0],
    eyeEnd: [-3.8, 2.6, -5.8],
    lookAt: [0, 1.2, -3.4],
    onEnterAction: 'switch_after_vfd',
  },
  {
    id: 10,
    durationSec: 22,
    titleKey: 'pres.10.title',
    descKey: 'pres.10.desc',
    eyeStart: [12, 6, 14],
    eyeEnd: [18, 8.5, 16],
    lookAt: [2, 2.4, 0],
    onEnterAction: 'open_comparison',
  },
];

export class PresentationMode {
  private active = false;
  private paused = false;
  private stageIndex = 0;
  private stageElapsed = 0;
  private onStageAction: (action: PresentationStage['onEnterAction']) => void;
  private onExit: () => void;

  constructor(
    onStageAction: (action: PresentationStage['onEnterAction']) => void,
    onExit: () => void
  ) {
    this.onStageAction = onStageAction;
    this.onExit = onExit;
  }

  start(): void {
    this.active = true;
    this.paused = false;
    this.stageIndex = 0;
    this.stageElapsed = 0;
    this.triggerStageAction();
  }

  stop(): void {
    this.active = false;
    this.paused = false;
    this.onExit();
  }

  isActive(): boolean {
    return this.active;
  }

  isPaused(): boolean {
    return this.paused;
  }

  togglePause(): void {
    this.paused = !this.paused;
  }

  restart(): void {
    this.stageIndex = 0;
    this.stageElapsed = 0;
    this.paused = false;
    this.triggerStageAction();
  }

  nextStage(): void {
    if (this.stageIndex < PRESENTATION_STAGES.length - 1) {
      this.stageIndex++;
      this.stageElapsed = 0;
      this.triggerStageAction();
    } else {
      this.stop();
    }
  }

  prevStage(): void {
    if (this.stageIndex > 0) {
      this.stageIndex--;
      this.stageElapsed = 0;
      this.triggerStageAction();
    }
  }

  getCurrentStage(): PresentationStage {
    return PRESENTATION_STAGES[this.stageIndex];
  }

  getProgressRatio(): number {
    const stage = this.getCurrentStage();
    return Math.min(1, this.stageElapsed / stage.durationSec);
  }

  getTotalDurationSec(): number {
    return PRESENTATION_STAGES.reduce((acc, s) => acc + s.durationSec, 0);
  }

  update(dt: number): { eye: THREE.Vector3; lookAt: THREE.Vector3 } | null {
    if (!this.active) return null;
    const stage = this.getCurrentStage();
    if (!this.paused) {
      this.stageElapsed += dt;
      if (this.stageElapsed >= stage.durationSec) {
        this.nextStage();
      }
    }

    const activeStage = this.getCurrentStage();
    const t = Math.min(1, this.stageElapsed / activeStage.durationSec);
    const eye = new THREE.Vector3(...activeStage.eyeStart).lerp(
      new THREE.Vector3(...activeStage.eyeEnd),
      t
    );
    const lookAt = new THREE.Vector3(...activeStage.lookAt);
    return { eye, lookAt };
  }

  private triggerStageAction(): void {
    const act = this.getCurrentStage().onEnterAction;
    if (act) this.onStageAction(act);
  }
}
