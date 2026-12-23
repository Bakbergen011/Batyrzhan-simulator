import * as THREE from 'three';

export interface SceneLighting {
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fillLight: THREE.DirectionalLight;
  updateShadowResolution: (size: number, enabled: boolean) => void;
}

export function setupLighting(scene: THREE.Scene, shadowSize: number): SceneLighting {
  // Arid Kazakhstan steppe bright afternoon sky + warm desert horizon haze
  const skyColor = 0xa9c9e4;
  const horizonColor = 0xdccbb2;
  scene.background = new THREE.Color(skyColor);
  scene.fog = new THREE.FogExp2(horizonColor, 0.0085);

  const hemiLight = new THREE.HemisphereLight(0xd9ecff, 0xa88b62, 0.85);
  hemiLight.position.set(0, 40, 0);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff4dc, 2.35);
  sunLight.position.set(28, 36, 22);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(shadowSize, shadowSize);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 95;
  const d = 26;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.025;
  scene.add(sunLight);

  const fillLight = new THREE.DirectionalLight(0xbad4f0, 0.45);
  fillLight.position.set(-22, 16, -18);
  scene.add(fillLight);

  // Sky dome gradient for rich realism
  const skyGeo = new THREE.SphereGeometry(220, 24, 16);
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 4;
  skyCanvas.height = 128;
  const sCtx = skyCanvas.getContext('2d')!;
  const grad = sCtx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#4d7fb3');
  grad.addColorStop(0.42, '#94badc');
  grad.addColorStop(0.54, '#e3d5be');
  grad.addColorStop(1.0, '#c6b08d');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 4, 128);
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);

  return {
    sunLight,
    hemiLight,
    fillLight,
    updateShadowResolution: (size: number, enabled: boolean) => {
      sunLight.castShadow = enabled;
      if (sunLight.shadow.mapSize.x !== size) {
        sunLight.shadow.mapSize.set(size, size);
        sunLight.shadow.map?.dispose();
        sunLight.shadow.map = null;
      }
    },
  };
}
