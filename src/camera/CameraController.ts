import * as THREE from 'three';
import { CameraMode, ColliderBox } from '../core/Types';

export class CameraController {
  public readonly camera: THREE.PerspectiveCamera;
  private mode: CameraMode = 'third_person';
  private yaw = 0.62;
  private pitch = 0.24;
  private distance = 4.8;

  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private inspectEye = new THREE.Vector3();
  private inspectLook = new THREE.Vector3();
  private presEye = new THREE.Vector3(16, 8, 16);
  private presLook = new THREE.Vector3(0, 2, 0);

  private currentLookAt = new THREE.Vector3();
  private colliders: ColliderBox[] = [];

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(56, aspect, 0.1, 320);
  }

  setColliders(colliders: ColliderBox[]): void {
    this.colliders = colliders;
  }

  getMode(): CameraMode {
    return this.mode;
  }

  getYaw(): number {
    return this.yaw;
  }

  setMode(mode: CameraMode): void {
    this.mode = mode;
  }

  togglePersonView(): CameraMode {
    if (this.mode === 'third_person') this.mode = 'first_person';
    else if (this.mode === 'first_person') this.mode = 'third_person';
    return this.mode;
  }

  setInspectTarget(eye: THREE.Vector3, lookAt: THREE.Vector3): void {
    this.inspectEye.copy(eye);
    this.inspectLook.copy(lookAt);
    this.mode = 'cabinet_inspect';
  }

  setPresentationPose(eye: THREE.Vector3, lookAt: THREE.Vector3): void {
    this.presEye.copy(eye);
    this.presLook.copy(lookAt);
  }

  handlePointerDown(x: number, y: number): void {
    this.isDragging = true;
    this.lastPointerX = x;
    this.lastPointerY = y;
  }

  handlePointerMove(x: number, y: number, pointerLocked = false, movementX = 0, movementY = 0): void {
    if (this.mode === 'cabinet_inspect' || this.mode === 'presentation') return;

    let dx = 0;
    let dy = 0;
    if (pointerLocked) {
      dx = movementX;
      dy = movementY;
    } else if (this.isDragging) {
      dx = x - this.lastPointerX;
      dy = y - this.lastPointerY;
      this.lastPointerX = x;
      this.lastPointerY = y;
    } else {
      return;
    }

    this.yaw -= dx * 0.0055;
    this.pitch = Math.max(-0.45, Math.min(1.15, this.pitch + dy * 0.0045));
  }

  handlePointerUp(): void {
    this.isDragging = false;
  }

  handleWheel(deltaY: number): void {
    if (this.mode === 'third_person') {
      this.distance = Math.max(2.2, Math.min(10.5, this.distance + deltaY * 0.004));
    }
  }

  update(dt: number, playerPos: THREE.Vector3, playerYaw: number): void {
    if (this.mode === 'cabinet_inspect') {
      this.camera.position.lerp(this.inspectEye, Math.min(1, dt * 6));
      this.currentLookAt.lerp(this.inspectLook, Math.min(1, dt * 6));
      this.camera.lookAt(this.currentLookAt);
      return;
    }

    if (this.mode === 'presentation') {
      this.camera.position.lerp(this.presEye, Math.min(1, dt * 3.2));
      this.currentLookAt.lerp(this.presLook, Math.min(1, dt * 3.5));
      this.camera.lookAt(this.currentLookAt);
      return;
    }

    if (this.mode === 'first_person') {
      const eye = new THREE.Vector3(playerPos.x, playerPos.y + 1.66, playerPos.z);
      this.camera.position.copy(eye);
      const lookDir = new THREE.Vector3(
        -Math.sin(this.yaw) * Math.cos(this.pitch),
        -Math.sin(this.pitch),
        -Math.cos(this.yaw) * Math.cos(this.pitch)
      );
      this.camera.lookAt(eye.clone().add(lookDir));
      return;
    }

    // Third-person camera with collision pullback
    const target = new THREE.Vector3(playerPos.x, playerPos.y + 1.48, playerPos.z);
    const cosP = Math.cos(this.pitch);
    const offset = new THREE.Vector3(
      Math.sin(this.yaw) * cosP,
      Math.sin(this.pitch),
      Math.cos(this.yaw) * cosP
    ).multiplyScalar(this.distance);

    const desiredPos = target.clone().add(offset);
    desiredPos.y = Math.max(0.55, desiredPos.y);

    // Simple ray-step collision check against equipment AABBs
    const stepDir = desiredPos.clone().sub(target);
    const fullDist = stepDir.length();
    if (fullDist > 0.1) {
      stepDir.normalize();
      for (let d = 0.6; d < fullDist; d += 0.35) {
        const pt = target.clone().addScaledVector(stepDir, d);
        if (this.pointInsideCollider(pt)) {
          desiredPos.copy(target).addScaledVector(stepDir, Math.max(0.8, d - 0.35));
          break;
        }
      }
    }

    this.camera.position.lerp(desiredPos, Math.min(1, dt * 12));
    this.currentLookAt.lerp(target, Math.min(1, dt * 14));
    this.camera.lookAt(this.currentLookAt);
  }

  private pointInsideCollider(p: THREE.Vector3): boolean {
    for (const c of this.colliders) {
      if (p.x > c.minX && p.x < c.maxX && p.z > c.minZ && p.z < c.maxZ && p.y < c.maxY) {
        return true;
      }
    }
    return false;
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
