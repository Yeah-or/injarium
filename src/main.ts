import './style.css';
import { CONFIG } from './config';

// Тимчасова заглушка: небо, суша й океан. Сцена з'явиться на етапі 1.
const canvas = document.getElementById('ocean') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

function draw(): void {
  const dpr = window.devicePixelRatio || 1;
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const skyH = h * CONFIG.SKY_HEIGHT_RATIO;
  ctx.fillStyle = CONFIG.colors.sky;
  ctx.fillRect(0, 0, w, skyH);

  const water = ctx.createLinearGradient(0, skyH, 0, h);
  water.addColorStop(0, CONFIG.colors.waterTop);
  water.addColorStop(1, CONFIG.colors.waterBottom);
  ctx.fillStyle = water;
  ctx.fillRect(0, skyH, w, h - skyH);

  ctx.fillStyle = CONFIG.colors.land;
  ctx.fillRect(w * 0.82, skyH * 0.55, w * 0.18, skyH * 0.45);

  ctx.fillStyle = '#fff';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Injective Ocean', w / 2, skyH + 60);
}

window.addEventListener('resize', draw);
draw();
