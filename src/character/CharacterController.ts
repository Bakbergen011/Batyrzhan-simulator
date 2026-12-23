import * as THREE from 'three';
import { ColliderBox } from '../core/Types';
import { BatyrzhanModel, CharacterAnimState } from './BatyrzhanModel';

export class CharacterController {
  public readonly model: BatyrzhanModel;
  public readonly position = new THREE.Vector3();
  public yaw = 0;

  private keys = new Set<string>();
  private velocity = new THREE.Vector3();
  private colliders: ColliderBox[] = [];
  private isInspecting = false;
  private headlampOn = false;
  private radius = 0.36;

  constructor(spawn: { x: number; y: number; z: number }) {
    this.model = new BatyrzhanModel();
    this.position.set(spawn.x, spawn.y, spawn.z);
    this.yaw = -2.52; // Facing pumping unit & electrical cabinet on arrival
    this.syncModelTransform();
  }

  setColliders(colliders: ColliderBox[]): void {
    this.colliders = colliders;
  }

  setKey(code: string, down: boolean): void {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  clearKeys(): void {
    this.keys.clear();
  }

  toggleHeadlamp(): boolean {
    this.headlampOn = !this.headlampOn;
    this.model.setHeadlampEnabled(this.headlampOn);
    return this.headlampOn;
  }

  setInspecting(inspecting: boolean): void {
    this.isInspecting = inspecting;
  }

  triggerInteract(): void {
    this.model.triggerInteract();
  }

  update(dt: number, cameraYaw: number, canMove: boolean): { isMoving: boolean; isRunning: boolean } {
    let moveX = 0;
    let moveZ = 0;
    let running = false;

    if (canMove) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
      running = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    }

    const inputLen = Math.hypot(moveX, moveZ);
    const maxSpeed = running ? 6.2 : 3.2;

    if (inputLen > 0.01) {
      const nx = moveX / inputLen;
      const nz = moveZ / inputLen;
      // Rotate input vector by camera yaw
      const sinY = Math.sin(cameraYaw);
      const cosY = Math.cos(cameraYaw);
      const worldDirX = nx * cosY + nz * sinY;
      const worldDirZ = -nx * sinY + nz * cosY;

      const targetVx = worldDirX * maxSpeed;
      const targetVz = worldDirZ * maxSpeed;
      this.velocity.x += (targetVx - this.velocity.x) * Math.min(1, dt * 12);
      this.velocity.z += (targetVz - this.velocity.z) * Math.min(1, dt * 12);

      const targetYaw = Math.atan2(worldDirX, worldDirZ);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 11);
    } else {
      this.velocity.x *= Math.max(0, 1 - dt * 14);
      this.velocity.z *= Math.max(0, 1 - dt * 14);
    }

    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (speed > 0.04) {
      this.moveWithCollision(this.velocity.x * dt, this.velocity.z * dt);
    } else {
      this.velocity.set(0, 0, 0);
    }

    let animState: CharacterAnimState = 'idle';
    if (speed > 0.25) {
      animState = running && speed > 4.0 ? 'run' : 'walk';
    } else if (this.isInspecting) {
      animState = 'inspect';
    }

    this.model.update(dt, animState, speed / maxSpeed);
    this.syncModelTransform();

    return { isMoving: speed > 0.25, isRunning: running && speed > 4.0 };
  }

  private moveWithCollision(dx: number, dz: number): void {
    // Axis-separated AABB resolution for smooth wall sliding
    this.position.x = Math.max(-45, Math.min(45, this.position.x + dx));
    for (const c of this.colliders) {
      if (this.intersects(this.position.x, this.position.z, c)) {
        this.position.x -= dx;
        this.velocity.x = 0;
        break;
      }
    }

    this.position.z = Math.max(-45, Math.min(45, this.position.z + dz));
    for (const c of this.colliders) {
      if (this.intersects(this.position.x, this.position.z, c)) {
        this.position.z -= dz;
        this.velocity.z = 0;
        break;
      }
    }
  }

  private intersects(x: number, z: number, c: ColliderBox): boolean {
    return (
      x + this.radius > c.minX &&
      x - this.radius < c.maxX &&
      z + this.radius > c.minZ &&
      z - this.radius < c.maxZ
    );
  }

  teleport(x: number, z: number, yaw: number): void {
    this.position.set(x, 0, z);
    this.yaw = yaw;
    this.velocity.set(0, 0, 0);
    this.syncModelTransform();
  }

  private syncModelTransform(): void {
    this.model.group.position.copy(this.position);
    this.model.group.rotation.y = this.yaw;
  }
}
