import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export interface ProceduralTextures {
  desertGround: THREE.CanvasTexture;
  gravelPad: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  paintedSteelYellow: THREE.CanvasTexture;
  paintedSteelBlue: THREE.CanvasTexture;
  brushedMetal: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  safetySign: THREE.CanvasTexture;
  highVoltageSign: THREE.CanvasTexture;
  cabinetBackplate: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(): ProceduralTextures {
  const created: THREE.Texture[] = [];

  const register = (canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, srgb = true): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = 4;
    created.push(tex);
    return tex;
  };

  // 1. Desert steppe ground (Kumkol sandy clay + wind ripples)
  const [dCan, dCtx] = makeCanvas(512, 512);
  dCtx.fillStyle = '#b4956b';
  dCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 3.2;
    dCtx.fillStyle =
      i % 3 === 0 ? 'rgba(138, 107, 68, 0.35)' : i % 3 === 1 ? 'rgba(205, 178, 134, 0.28)' : 'rgba(95, 82, 62, 0.22)';
    dCtx.fillRect(x, y, r, r * 0.7);
  }
  dCtx.strokeStyle = 'rgba(130, 101, 63, 0.14)';
  dCtx.lineWidth = 2;
  for (let y = 0; y < 512; y += 18) {
    dCtx.beginPath();
    dCtx.moveTo(0, y);
    dCtx.bezierCurveTo(170, y + 5, 340, y - 5, 512, y);
    dCtx.stroke();
  }
  const desertGround = register(dCan, 28, 28);

  // 2. Crushed gravel industrial pad
  const [gCan, gCtx] = makeCanvas(256, 256);
  gCtx.fillStyle = '#7c786e';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const s = 1.5 + Math.random() * 2.5;
    const shade = 92 + Math.floor(Math.random() * 55);
    gCtx.fillStyle = `rgb(${shade}, ${shade - 3}, ${shade - 8})`;
    gCtx.fillRect(x, y, s, s);
  }
  const gravelPad = register(gCan, 10, 10);

  // 3. Weathered Concrete foundation
  const [cCan, cCtx] = makeCanvas(256, 256);
  cCtx.fillStyle = '#9b9c98';
  cCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    const shade = 130 + Math.floor(Math.random() * 45);
    cCtx.fillStyle = `rgba(${shade}, ${shade}, ${shade - 2}, 0.35)`;
    cCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  cCtx.strokeStyle = 'rgba(65, 65, 62, 0.32)';
  cCtx.lineWidth = 2;
  cCtx.strokeRect(4, 4, 248, 248);
  const concrete = register(cCan, 2, 2);

  // 4. Painted industrial steel (Safety Ochre / Amber)
  const makePaintedSteel = (baseHex: string, streakHex: string) => {
    const [can, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = streakHex;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 14, 1.5);
    }
    ctx.strokeStyle = 'rgba(30, 30, 30, 0.14)';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 252, 252);
    return register(can, 1, 1);
  };
  const paintedSteelYellow = makePaintedSteel('#d68b1f', 'rgba(90, 58, 12, 0.14)');
  const paintedSteelBlue = makePaintedSteel('#284b63', 'rgba(18, 32, 46, 0.16)');

  // 5. Brushed metal
  const [mCan, mCtx] = makeCanvas(256, 256);
  mCtx.fillStyle = '#8b939c';
  mCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = 125 + Math.floor(Math.random() * 35);
    mCtx.fillStyle = `rgba(${v},${v + 3},${v + 6},0.4)`;
    mCtx.fillRect(0, y, 256, 1);
  }
  const brushedMetal = register(mCan, 2, 2);

  // 6. Hazard stripes (black/yellow diagonal)
  const [hCan, hCtx] = makeCanvas(256, 256);
  hCtx.fillStyle = '#eab308';
  hCtx.fillRect(0, 0, 256, 256);
  hCtx.fillStyle = '#18181b';
  for (let i = -256; i < 512; i += 48) {
    hCtx.beginPath();
    hCtx.moveTo(i, 0);
    hCtx.lineTo(i + 24, 0);
    hCtx.lineTo(i + 280, 256);
    hCtx.lineTo(i + 256, 256);
    hCtx.closePath();
    hCtx.fill();
  }
  const hazardStripe = register(hCan, 3, 1);

  // 7. Well pad safety & project sign
  const [sCan, sCtx] = makeCanvas(512, 320);
  sCtx.fillStyle = '#1b2028';
  sCtx.fillRect(0, 0, 512, 320);
  sCtx.strokeStyle = '#f59e0b';
  sCtx.lineWidth = 10;
  sCtx.strokeRect(8, 8, 496, 304);
  sCtx.fillStyle = '#f59e0b';
  sCtx.fillRect(14, 14, 484, 58);
  sCtx.fillStyle = '#111827';
  sCtx.font = 'bold 26px sans-serif';
  sCtx.textAlign = 'center';
  sCtx.fillText('KUMKOL SERVICE — СКВАЖИНА / ҰҢҒЫМА', 256, 52);
  sCtx.fillStyle = '#f8fafc';
  sCtx.font = 'bold 22px sans-serif';
  sCtx.fillText('ҚАУІПТІ АЙМАҚ / ОПАСНАЯ ЗОНА', 256, 118);
  sCtx.fillStyle = '#cbd5e1';
  sCtx.font = '18px sans-serif';
  sCtx.fillText('• ЖҚҚ (Каска, Қолғап, Арнайы киім) міндетті', 256, 168);
  sCtx.fillText('• Наряд-рұқсатсыз және LOTO-сыз жөндеуге тыйым салынады', 256, 202);
  sCtx.fillText('• Қуат көзі: 10 / 0.4 кВ  |  Simulated Training Unit', 256, 238);
  sCtx.fillStyle = '#f59e0b';
  sCtx.font = 'bold 16px sans-serif';
  sCtx.fillText('Author: Тұрсынтай Батыржан • Korkyt Ata University', 256, 282);
  const safetySign = register(sCan, 1, 1);

  // 8. High voltage sign
  const [hvCan, hvCtx] = makeCanvas(256, 256);
  hvCtx.fillStyle = '#facc15';
  hvCtx.fillRect(0, 0, 256, 256);
  hvCtx.strokeStyle = '#111827';
  hvCtx.lineWidth = 10;
  hvCtx.strokeRect(10, 10, 236, 236);
  hvCtx.fillStyle = '#111827';
  hvCtx.beginPath();
  hvCtx.moveTo(142, 34);
  hvCtx.lineTo(86, 134);
  hvCtx.lineTo(126, 134);
  hvCtx.lineTo(106, 218);
  hvCtx.lineTo(174, 110);
  hvCtx.lineTo(132, 110);
  hvCtx.closePath();
  hvCtx.fill();
  hvCtx.font = 'bold 24px sans-serif';
  hvCtx.textAlign = 'center';
  hvCtx.fillText('10 / 0.4 kV', 128, 240);
  const highVoltageSign = register(hvCan, 1, 1);

  // 9. Cabinet mounting plate (galvanized perforated steel look)
  const [cbCan, cbCtx] = makeCanvas(256, 256);
  cbCtx.fillStyle = '#9ca3af';
  cbCtx.fillRect(0, 0, 256, 256);
  cbCtx.fillStyle = '#6b7280';
  for (let x = 12; x < 256; x += 16) {
    for (let y = 12; y < 256; y += 16) {
      cbCtx.fillRect(x, y, 3, 3);
    }
  }
  const cabinetBackplate = register(cbCan, 2, 3);

  return {
    desertGround,
    gravelPad,
    concrete,
    paintedSteelYellow,
    paintedSteelBlue,
    brushedMetal,
    hazardStripe,
    safetySign,
    highVoltageSign,
    cabinetBackplate,
    dispose: () => {
      for (const t of created) t.dispose();
    },
  };
}
