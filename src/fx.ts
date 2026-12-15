// Дрібні ефекти: бульбашки, лусочки після укусу, бризки води, «клац»-риски.
// Один спільний набір частинок на всю сцену; малюється поверх риб.
import { CONFIG } from './config';

type Kind = 'bubble' | 'bit' | 'drop' | 'chomp' | 'ring';

interface Particle {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  age: number;
  life: number;
  color: string;
  /** Для «клац»-рисок: кут; для бульбашок: фаза похитування. */
  a: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

class Fx {
  private ps: Particle[] = [];
  /** Де поверхня води (оновлюється щокадру), щоб бульбашки лопались біля неї, а бризки падали у воду. */
  surface = 0;

  get count(): number {
    return this.ps.length;
  }

  private push(p: Omit<Particle, 'age'>): void {
    if (this.ps.length > 600) return;
    this.ps.push({ ...p, age: 0 });
  }

  bubbles(x: number, y: number, n: number, s: number, size = 1): void {
    for (let i = 0; i < n; i++) {
      this.push({ kind: 'bubble', x: x + rand(-6, 6) * s, y: y + rand(-4, 4) * s, vx: rand(-8, 8) * s, vy: -rand(20, 45) * s, r: rand(1.5, 3.8) * s * size, life: rand(1.2, 2.6), color: '', a: Math.random() * 6 });
    }
  }

  /** Укус: бульбашки, лусочки кольору здобичі й короткі риски «клац». */
  bite(x: number, y: number, color: string, s: number, big: boolean): void {
    this.bubbles(x, y, big ? 9 : 3, s, big ? 1.1 : 0.7);
    if (!big) return;
    for (let i = 0; i < 7; i++) {
      const ang = rand(0, Math.PI * 2);
      const sp = rand(25, 70) * s;
      this.push({ kind: 'bit', x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: rand(2, 3.5) * s, life: rand(0.6, 1.1), color, a: rand(0, Math.PI) });
    }
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2 + rand(-0.2, 0.2);
      this.push({ kind: 'chomp', x, y, vx: 0, vy: 0, r: rand(14, 20) * s, life: 0.28, color: '#FFFFFF', a: ang });
    }
    this.push({ kind: 'ring', x, y, vx: 0, vy: 0, r: 10 * s, life: 0.4, color: 'rgba(255,255,255,0.8)', a: 0 });
  }

  /** Фонтан із дихала кита: стовп крапель угору. */
  spout(x: number, y: number, s: number, power = 1): void {
    const n = Math.round(10 + 14 * power);
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + rand(-0.22, 0.22);
      const sp = rand(220, 420) * s * (0.5 + power * 0.6);
      this.push({ kind: 'drop', x: x + rand(-5, 5) * s, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: rand(2, 4) * s * (0.8 + power * 0.3), life: 1.8, color: CONFIG.colors.foam, a: 0 });
    }
    this.push({ kind: 'ring', x, y: y + 2 * s, vx: 0, vy: 0, r: 10 * s * (0.7 + power * 0.5), life: 0.6, color: CONFIG.colors.foam, a: 1 });
  }

  /** Бризки на поверхні. */
  splash(x: number, y: number, s: number, power = 1): void {
    const n = Math.round(6 + 8 * power);
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + rand(-0.9, 0.9);
      const sp = rand(60, 150) * s * (0.6 + power * 0.5);
      this.push({ kind: 'drop', x: x + rand(-8, 8) * s, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: rand(1.6, 3.4) * s * (0.8 + power * 0.3), life: 1.4, color: CONFIG.colors.foam, a: 0 });
    }
    this.push({ kind: 'ring', x, y: y + 2 * s, vx: 0, vy: 0, r: 8 * s * (0.7 + power * 0.5), life: 0.6, color: CONFIG.colors.foam, a: 1 });
  }

  update(dt: number): void {
    for (const p of this.ps) {
      p.age += dt;
      switch (p.kind) {
        case 'bubble':
          p.vy -= 10 * dt;
          p.x += (p.vx + Math.sin(p.age * 5 + p.a) * 12) * dt;
          p.y += p.vy * dt;
          p.vx *= 1 - Math.min(1, dt * 2);
          if (p.y < this.surface + 3) p.age = p.life;
          break;
        case 'bit':
          p.vx *= 1 - Math.min(1, dt * 3);
          p.vy = p.vy * (1 - Math.min(1, dt * 3)) + 12 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.a += dt * 6;
          break;
        case 'drop':
          p.vy += 420 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.vy > 0 && p.y > this.surface + 2) p.age = p.life;
          break;
        default:
          break;
      }
    }
    if (this.ps.some((p) => p.age >= p.life)) this.ps = this.ps.filter((p) => p.age < p.life);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const p of this.ps) {
      const k = p.age / p.life;
      switch (p.kind) {
        case 'bubble': {
          ctx.globalAlpha = Math.min(1, p.age * 4) * (1 - k * 0.5) * 0.85;
          ctx.strokeStyle = CONFIG.colors.bubble;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.3, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'bit': {
          ctx.globalAlpha = 1 - k;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.a);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r, p.r * 0.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#111';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
          break;
        }
        case 'drop': {
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'chomp': {
          ctx.globalAlpha = 1 - k;
          const d0 = p.r * (0.6 + k * 0.6);
          const d1 = d0 + p.r * 0.5;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x + Math.cos(p.a) * d0, p.y + Math.sin(p.a) * d0);
          ctx.lineTo(p.x + Math.cos(p.a) * d1, p.y + Math.sin(p.a) * d1);
          ctx.stroke();
          break;
        }
        case 'ring': {
          ctx.globalAlpha = (1 - k) * 0.8;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          if (p.a) ctx.ellipse(p.x, p.y, p.r * (1 + k * 2.5), p.r * 0.35 * (1 + k * 2.5), 0, 0, Math.PI * 2);
          else ctx.arc(p.x, p.y, p.r * (1 + k * 2), 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
      }
    }
    ctx.globalAlpha = 1;
  }
}

export const fx = new Fx();
