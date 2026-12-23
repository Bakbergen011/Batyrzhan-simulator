import { GraphicsPreset } from '../core/Types';

export interface GraphicsQualityConfig {
  preset: GraphicsPreset;
  pixelRatioMax: number;
  shadowMapSize: number;
  shadowsEnabled: boolean;
  antialias: boolean;
  ambientScrubCount: number;
  distantPumpjackCount: number;
  renderScale: number;
}

export const GRAPHICS_PRESETS: Record<GraphicsPreset, GraphicsQualityConfig> = {
  low: {
    preset: 'low',
    pixelRatioMax: 1.0,
    shadowMapSize: 512,
    shadowsEnabled: true,
    antialias: false,
    ambientScrubCount: 45,
    distantPumpjackCount: 4,
    renderScale: 0.85,
  },
  medium: {
    preset: 'medium',
    pixelRatioMax: 1.5,
    shadowMapSize: 1024,
    shadowsEnabled: true,
    antialias: true,
    ambientScrubCount: 95,
    distantPumpjackCount: 8,
    renderScale: 1.0,
  },
  high: {
    preset: 'high',
    pixelRatioMax: 2.0,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    antialias: true,
    ambientScrubCount: 160,
    distantPumpjackCount: 12,
    renderScale: 1.0,
  },
};

export function detectInitialGraphicsPreset(): GraphicsPreset {
  if (typeof window === 'undefined') return 'medium';
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return 'low';
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '').toLowerCase()
      : '';
    const cores = navigator.hardwareConcurrency || 4;
    if (renderer.includes('swiftshader') || renderer.includes('llvmpipe') || cores <= 2) {
      return 'low';
    }
    if (renderer.includes('nvidia') || renderer.includes('radeon rx') || renderer.includes('apple m')) {
      return 'high';
    }
    return 'medium';
  } catch {
    return 'medium';
  }
}
