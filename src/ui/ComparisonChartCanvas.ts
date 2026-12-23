import { StartupProfileSeries } from '../modernization/ModernizationSystem';

export function drawComparisonChart(
  canvas: HTMLCanvasElement,
  series: StartupProfileSeries,
  metric: 'current' | 'torque',
  title: string,
  animProgress = 1
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, w, h);

  const padL = 46;
  const padR = 14;
  const padT = 38;
  const padB = 26;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const beforeArr = metric === 'current' ? series.beforeCurrentA : series.beforeTorquePct;
  const afterArr = metric === 'current' ? series.afterCurrentA : series.afterTorquePct;
  const maxVal = Math.max(...beforeArr, ...afterArr, 10) * 1.1;

  // Grid lines
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 1;
  ctx.font = '10px monospace';
  ctx.fillStyle = '#94a3b8';
  for (let g = 0; g <= 4; g++) {
    const y = padT + (g / 4) * plotH;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(w - padR, y);
    ctx.stroke();
    const val = Math.round(maxVal * (1 - g / 4));
    ctx.fillText(String(val), 6, y + 3);
  }

  // Title on row 1, Legend neatly on row 2 (zero overlap!)
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText(title, 10, 14);

  ctx.fillStyle = '#ef4444';
  ctx.fillRect(padL, 22, 10, 7);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '10px sans-serif';
  ctx.fillText('BEFORE (DOL)', padL + 14, 29);

  ctx.fillStyle = '#22c55e';
  ctx.fillRect(padL + 106, 22, 10, 7);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('AFTER (VFD)', padL + 120, 29);

  // X-axis time labels
  ctx.fillStyle = '#94a3b8';
  ctx.font = '10px monospace';
  for (let t = 0; t <= 8; t += 2) {
    const x = padL + (t / 8) * plotW;
    ctx.fillText(`${t}s`, x - 6, h - 7);
  }

  const count = Math.max(2, Math.floor(series.timeSec.length * animProgress));
  const drawCurve = (arr: number[], color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const x = padL + (series.timeSec[i] / 8.0) * plotW;
      const y = padT + plotH - (arr[i] / maxVal) * plotH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };

  drawCurve(beforeArr, '#ef4444');
  drawCurve(afterArr, '#22c55e');
}
