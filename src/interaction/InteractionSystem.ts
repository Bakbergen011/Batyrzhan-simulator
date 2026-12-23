import * as THREE from 'three';
import { InteractiveTarget } from '../core/Types';
import { SITE_LAYOUT } from '../config/equipmentConfig';

export const INTERACTIVE_TARGETS: InteractiveTarget[] = [
  {
    id: 'cabinet',
    category: 'cabinet',
    titleKey: 'target.cabinet.title',
    promptKey: 'target.cabinet.prompt',
    position: SITE_LAYOUT.cabinetPosition,
    radius: 3.6,
  },
  {
    id: 'motor',
    category: 'motor',
    titleKey: 'target.motor.title',
    promptKey: 'target.motor.prompt',
    position: { x: 0, y: 0, z: -3.7 },
    radius: 3.2,
  },
  {
    id: 'pumpjack',
    category: 'pumpjack',
    titleKey: 'target.pumpjack.title',
    promptKey: 'target.pumpjack.prompt',
    position: { x: 0, y: 0, z: 1.5 },
    radius: 4.5,
  },
  {
    id: 'transformer',
    category: 'transformer',
    titleKey: 'target.transformer.title',
    promptKey: 'target.transformer.prompt',
    position: SITE_LAYOUT.transformerPosition,
    radius: 3.8,
  },
  {
    id: 'pipeline_heater',
    category: 'pipeline_heater',
    titleKey: 'target.pipeline_heater.title',
    promptKey: 'target.pipeline_heater.prompt',
    position: SITE_LAYOUT.pipelineHeaterBoxPosition,
    radius: 3.0,
  },
  {
    id: 'grounding',
    category: 'grounding',
    titleKey: 'target.grounding.title',
    promptKey: 'target.grounding.prompt',
    position: SITE_LAYOUT.groundingPointPosition,
    radius: 2.6,
  },
  {
    id: 'safety_sign',
    category: 'safety_sign',
    titleKey: 'target.safety_sign.title',
    promptKey: 'target.safety_sign.prompt',
    position: SITE_LAYOUT.safetySignPosition,
    radius: 3.0,
  },
  {
    id: 'workbench',
    category: 'workbench',
    titleKey: 'target.workbench.title',
    promptKey: 'target.workbench.prompt',
    position: SITE_LAYOUT.workbenchPosition,
    radius: 3.0,
  },
  {
    id: 'service_truck',
    category: 'service_truck',
    titleKey: 'target.service_truck.title',
    promptKey: 'target.service_truck.prompt',
    position: SITE_LAYOUT.serviceTruckPosition,
    radius: 4.2,
  },
];

export class InteractionSystem {
  private raycaster = new THREE.Raycaster();

  getNearestTarget(playerPos: THREE.Vector3): InteractiveTarget | null {
    let best: InteractiveTarget | null = null;
    let bestDist = Infinity;

    for (const t of INTERACTIVE_TARGETS) {
      const dist = Math.hypot(playerPos.x - t.position.x, playerPos.z - t.position.z);
      if (dist <= t.radius && dist < bestDist) {
        best = t;
        bestDist = dist;
      }
    }
    return best;
  }

  raycastCabinetComponent(
    ndcX: number,
    ndcY: number,
    camera: THREE.Camera,
    pickables: THREE.Object3D[]
  ): string | null {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
    const hits = this.raycaster.intersectObjects(pickables, false);
    for (const hit of hits) {
      if (hit.object.visible && hit.object.userData.componentId) {
        return String(hit.object.userData.componentId);
      }
    }
    return null;
  }
}
