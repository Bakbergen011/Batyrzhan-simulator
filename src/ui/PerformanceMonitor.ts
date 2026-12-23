import * as THREE from 'three';
import { PerformanceMetrics } from '../core/Types';

export class PerformanceMonitor {
  private frames = 0;
  private accumTime = 0;
  private currentFps = 60;
  private currentFrameMs = 16.6;

  update(dt: number, renderer: THREE.WebGLRenderer): PerformanceMetrics {
    this.frames++;
    this.accumTime += dt;
    if (this.accumTime >= 0.4) {
      this.currentFps = Math.round(this.frames / this.accumTime);
      this.currentFrameMs = (this.accumTime / this.frames) * 1000;
      this.frames = 0;
      this.accumTime = 0;
    }

    return {
      fps: this.currentFps,
      frameTimeMs: Number(this.currentFrameMs.toFixed(1)),
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      pixelRatio: renderer.getPixelRatio(),
    };
  }
}
