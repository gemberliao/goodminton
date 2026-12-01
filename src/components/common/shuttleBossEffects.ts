import type { BossMatch, BossOpponent } from './shuttleBoss';

type Point = { x: number; y: number };
type Court = { left: number; top: number; width: number; height: number };
type ImpactKind = 'hit' | 'fireball' | 'score' | 'absorb' | 'shield-break';
type Impact = Point & { kind: ImpactKind; at: number; vx: number; vy: number };

const TAU = Math.PI * 2;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const range = (value: number, from: number, to: number) => clamp01((value - from) / (to - from));
const hash = (x: number) => {
  const n = Math.sin(x * 127.1 + 311.7) * 43758.5453;
  return n - Math.floor(n);
};
export const BOSS_EFFECT_COLORS = {
  power: { dark: '#361013', glow: '#fb4a10', light: '#ffb644', core: '#fff8cc' },
  control: { dark: '#211036', glow: '#9252ff', light: '#c39cff', core: '#faf2ff' },
  defense: { dark: '#072c38', glow: '#16c6c9', light: '#6cf7df', core: '#eaffff' },
} as const;

export const BOSS_AWAKENED_COURTS = {
  power: { surround: '#190906', colors: ['#7e2524', '#491419', '#260e13'], line: '#ffc196ad', net: '#391315' },
  control: { surround: '#100922', colors: ['#462387', '#2f185a', '#18112d'], line: '#ddc7ffa8', net: '#190e36' },
  defense: { surround: '#03171d', colors: ['#155963', '#103b4a', '#082630'], line: '#a9ffe6a8', net: '#092b34' },
} as const;

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, alpha: number) {
  if (radius < 1 || alpha <= 0) return;
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, color + '00');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function hex(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, rotation: number, squash = 1) {
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const a = rotation + i * TAU / 6;
    const px = x + Math.cos(a) * radius;
    const py = y + Math.sin(a) * radius * squash;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function bolt(ctx: CanvasRenderingContext2D, x: number, y: number, endX: number, endY: number, roughness: number, seed: number, segments = 8, branches = false) {
  const dx = endX - x;
  const dy = endY - y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / length;
  const ny = dx / length;
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let i = 1; i < segments; i += 1) {
    const t = i / segments;
    const shift = (hash(seed + i * 4.7) - 0.5) * roughness * Math.sin(t * Math.PI);
    ctx.lineTo(x + dx * t + nx * shift, y + dy * t + ny * shift);
  }
  ctx.lineTo(endX, endY);
  ctx.stroke();
  if (!branches) return;
  ctx.beginPath();
  for (let i = 2; i < segments - 1; i += 2) {
    const t = i / segments;
    const shift = (hash(seed + i * 4.7) - 0.5) * roughness * Math.sin(t * Math.PI);
    const bx = x + dx * t + nx * shift;
    const by = y + dy * t + ny * shift;
    const reach = (hash(seed + i) < 0.5 ? -1 : 1) * roughness * 0.8;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - dx * 0.06 + nx * reach * 0.6, by - dy * 0.06 + ny * reach * 0.6);
    ctx.lineTo(bx + dx * 0.024 + nx * reach, by + dy * 0.024 + ny * reach);
  }
  ctx.stroke();
}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, squash: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius * squash, 0, 0, TAU);
  ctx.stroke();
}

function fireWave(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, now: number, alpha: number) {
  ctx.strokeStyle = '#ff5d24';
  ctx.lineWidth = 6;
  ctx.globalAlpha = alpha * 0.33;
  ring(ctx, x, y, radius, 0.59);
  ctx.beginPath();
  for (let i = 0; i <= 54; i += 1) {
    const a = i * TAU / 54;
    const r = radius * (1 + Math.sin(a * 13 - now / 45) * 0.05 + Math.sin(a * 21 + now / 80) * 0.035);
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r * 0.59;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = '#ffd863';
  ctx.lineWidth = 1.8;
  ctx.globalAlpha = alpha;
  ctx.stroke();
}

function flames(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, now: number, alpha: number, count: number) {
  ctx.save();
  ctx.translate(x, y);
  const ink = ctx.createRadialGradient(0, 0, radius * 0.45, 0, 0, radius * 1.55);
  ink.addColorStop(0, '#fff6ce');
  ink.addColorStop(0.5, '#ffb52b');
  ink.addColorStop(0.82, '#f5450e');
  ink.addColorStop(1, '#f52d0000');
  ctx.fillStyle = ink;
  ctx.globalAlpha = alpha;
  for (let i = 0; i < count; i += 1) {
    const a = now / 260 + i * TAU / count;
    const reach = radius * (1.23 + 0.28 * Math.sin(now / 67 + i * 2.4));
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(radius * 0.47, -radius * 0.14);
    ctx.bezierCurveTo(radius * 0.89, -radius * 0.55, reach * 0.73, radius * 0.12, reach, radius * 0.37);
    ctx.quadraticCurveTo(reach * 0.48, radius * 0.47, radius * 0.46, radius * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function shield(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, orbit: number, rotation: number, alpha: number) {
  ctx.strokeStyle = '#80fff0';
  ctx.fillStyle = '#148e9b';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 6; i += 1) {
    const angle = rotation + i * TAU / 6;
    hex(ctx, x + Math.cos(angle) * orbit, y + Math.sin(angle) * orbit * 0.78, radius, angle + Math.PI / 6, 0.86);
    ctx.globalAlpha = alpha * 0.18;
    ctx.fill();
    ctx.globalAlpha = alpha * (i % 2 ? 0.65 : 1);
    ctx.stroke();
  }
}

export class BossEffects {
  private impacts: Impact[] = Array.from({ length: 8 }, () => ({ x: 0, y: 0, at: -Infinity, kind: 'hit', vx: 0, vy: 0 }));
  private motion = Array.from({ length: 5 }, () => ({ x: 0, y: 0, at: -Infinity }));
  private nextMotion = 0;
  private nextImpact = 0;
  private frameMs = 16;
  private lastMotion = -Infinity;

  reset() {
    this.resetMotion();
    this.nextImpact = 0;
    for (const impact of this.impacts) impact.at = -Infinity;
  }

  resetMotion() {
    this.nextMotion = 0;
    this.lastMotion = -Infinity;
    for (const point of this.motion) point.at = -Infinity;
  }

  measure(delta: number) {
    if (delta > 0 && delta < 100) this.frameMs += (delta - this.frameMs) * 0.07;
  }

  emit(kind: ImpactKind, at: number, x: number, y: number, vx = 0, vy = 0) {
    const event = this.impacts[this.nextImpact];
    event.kind = kind;
    event.at = at;
    event.x = x;
    event.y = y;
    event.vx = vx;
    event.vy = vy;
    this.nextImpact = (this.nextImpact + 1) % this.impacts.length;
  }

  drawAwakenedCourt(ctx: CanvasRenderingContext2D, opponent: BossOpponent, court: Court, now: number, reduced: boolean) {
    const { left, top, width, height } = court;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, width, height);
    ctx.clip();
    ctx.strokeStyle = BOSS_EFFECT_COLORS[opponent].light;
    ctx.lineWidth = 1;
    if (opponent === 'defense') {
      const step = width / 5;
      for (let row = 0; row < 9; row += 1) {
        ctx.globalAlpha = 0.10 - row * 0.009;
        for (let column = 0; column <= 5; column += 1) {
          hex(ctx, left + (column + (row % 2) * 0.5) * step, top + row * step * 0.866,
            step / Math.sqrt(3), Math.PI / 2);
          ctx.stroke();
        }
      }
    } else if (opponent === 'control') {
      const seed = reduced ? 2 : Math.floor(now / 340);
      ctx.globalAlpha = 0.18;
      bolt(ctx, left + 11, top, left + 11, top + height * 0.7, 16, seed, 12);
      bolt(ctx, left + width - 11, top, left + width - 11, top + height * 0.7, 16, seed + 5, 12);
    } else {
      ctx.fillStyle = BOSS_EFFECT_COLORS.power.light;
      for (let i = 0; i < (reduced ? 9 : 22); i += 1) {
        const progress = ((reduced ? 0 : now / (4500 + hash(i * 2) * 3200)) + hash(i + 2)) % 1;
        const x = left + width * (hash(i + 8) * 0.92 + 0.04);
        ctx.globalAlpha = Math.sin(progress * Math.PI) * 0.17;
        ctx.fillRect(x, top + (1 - progress) * height, 1.5 + hash(i) * 2, 2);
      }
    }
    ctx.restore();
  }

  drawAwakening(ctx: CanvasRenderingContext2D, opponent: BossOpponent, court: Court, cpu: Point, now: number, age: number, reduced: boolean) {
    const fade = 1 - ease(range(age, 1850, 2200));
    const dim = ease(range(age, 0, 250)) * fade;
    const charge = ease(range(age, 250, 800));
    const burst = range(age, 800, 1520);
    const burstAlpha = age >= 800 ? (1 - burst) * fade : 0;
    const { x, y } = cpu;
    const color = BOSS_EFFECT_COLORS[opponent];
    const radius = Math.max(22, Math.min(58, court.width * 0.13));
    const detail = reduced || this.frameMs > 21 ? 0.52 : 1;
    ctx.save();
    ctx.beginPath();
    ctx.rect(court.left, court.top, court.width, court.height);
    ctx.clip();
    ctx.fillStyle = color.dark;
    ctx.globalAlpha = (reduced ? 0.50 : 0.74) * dim;
    ctx.fillRect(court.left, court.top, court.width, court.height);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, x, y, radius * (1.8 + 2.2 * burst), color.glow, dim * (0.25 + 0.35 * burstAlpha));
    glow(ctx, x, y, radius * 0.71, color.core, charge * fade * (reduced ? 0.18 : 0.44));

    const count = Math.round((opponent === 'power' ? 78 : opponent === 'control' ? 33 : 55) * detail);
    for (let i = 0; i < count; i += 1) {
      const seed = i + 1;
      const lifetime = 460 + hash(seed * 1.3) * 440;
      const respawn = ((age - 250 + hash(seed) * lifetime) % lifetime + lifetime) % lifetime / lifetime;
      const p = burstAlpha > 0 ? burst : respawn;
      const a = seed * 2.399 + (opponent === 'power' ? p * 1.8 : p * 0.55);
      const outward = burstAlpha > 0 ? 0.46 + ease(burst) * (1.3 + hash(seed * 3) * 3.9) : 0.35 + (1 - p) * (1.5 + hash(seed * 2) * 2);
      const px = x + Math.cos(a) * radius * outward;
      const py = y + Math.sin(a) * radius * outward * 0.82 - (opponent === 'power' ? 34 * burst : 0);
      const size = 0.7 + hash(seed * 7) * (opponent === 'power' ? 3.4 : 2.2);
      ctx.globalAlpha = dim * (burstAlpha > 0 ? burstAlpha : charge * Math.sin(p * Math.PI)) * 0.82;
      ctx.strokeStyle = i % 4 === 0 ? color.core : color.light;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.lineWidth = size * 0.66;
      if (opponent === 'defense' && i % 5 === 0) {
        hex(ctx, px, py, size * 1.7, a + now / 500);
        ctx.stroke();
      } else if (opponent !== 'defense') {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - Math.cos(a) * size * 3, py - Math.sin(a) * size * (opponent === 'control' ? 5 : 2));
        ctx.stroke();
      } else {
        ctx.fillRect(px, py, size, size);
      }
    }

    if (opponent === 'power') {
      flames(ctx, x, y, radius * (0.53 + charge * 0.55), now, charge * fade * 0.9, reduced ? 6 : 11);
      if (burstAlpha > 0) {
        fireWave(ctx, x, y, radius * (0.65 + ease(burst) * 4.5), now, burstAlpha);
        for (let i = 0; i < (reduced ? 6 : 15); i += 1) {
          const a = i * 2.399;
          const reach = radius * (1 + ease(burst) * (2.5 + hash(i + 9)));
          ctx.globalAlpha = burstAlpha * 0.45;
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = i % 2 ? '#f16a28' : '#ffc257';
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(a) * radius * 0.6, y + Math.sin(a) * radius * 0.22);
          ctx.quadraticCurveTo(x + Math.cos(a + 0.32 + Math.sin(now / 50 + i) * 0.14) * reach * 0.7, y + Math.sin(a - 0.21) * reach * 0.36,
            x + Math.cos(a) * reach, y + Math.sin(a) * reach * 0.58);
          ctx.stroke();
        }
      }
    } else if (opponent === 'control') {
      const seed = Math.floor(now / 68);
      for (let i = 0; i < (reduced ? 3 : 6); i += 1) {
        const a = i * TAU / 6 + now / 170;
        ctx.globalAlpha = charge * fade * (0.38 + 0.24 * hash(i + seed));
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = i % 2 ? color.light : color.core;
        bolt(ctx, x + Math.cos(a) * radius * 0.37, y + Math.sin(a) * radius * 0.26,
          x + Math.cos(a + 0.46) * radius * 1.25, y + Math.sin(a + 0.46) * radius * 0.88, 16, seed + i, 6, !reduced);
        if (!reduced) ring(ctx, x - (i + 1) * 9 * charge, y + Math.sin(a) * 8, radius * 0.45, 0.48);
      }
      if (burstAlpha > 0) {
        ctx.globalAlpha = burstAlpha * 0.38;
        ctx.strokeStyle = color.glow;
        ctx.lineWidth = 11;
        bolt(ctx, x + court.width * 0.22, court.top, x, y, radius * 1.6, 11, 10);
        ctx.globalAlpha = burstAlpha;
        ctx.strokeStyle = color.core;
        ctx.lineWidth = 2.5;
        bolt(ctx, x + court.width * 0.22, court.top, x, y, radius * 1.6, 11, 10, true);
        ctx.strokeStyle = color.light;
        ctx.lineWidth = 1.4;
        const spread = radius * (0.95 + ease(burst) * 3.5);
        ring(ctx, x, y, spread, 0.65);
        const bottom = Math.min(court.top + court.height, y + spread * 2);
        bolt(ctx, court.left + 2, court.top, court.left + 2, bottom, 20, seed + 1, 11, !reduced);
        bolt(ctx, court.left + court.width - 2, court.top, court.left + court.width - 2, bottom, 20, seed + 2, 11, !reduced);
        for (let i = 0; i < (reduced ? 5 : 13); i += 1) {
          const lane = court.left + hash(i + 1) * court.width;
          const head = court.top + (burst * 0.8 + hash(i * 4) * 0.33) * court.height;
          ctx.globalAlpha = burstAlpha * (0.3 + hash(i + 7) * 0.4);
          ctx.beginPath();
          ctx.moveTo(lane, head);
          ctx.lineTo(lane - 14, head + 36 + hash(i + 10) * 69);
          ctx.stroke();
        }
      }
    } else {
      const orbit = radius * (1.95 - 1.26 * charge + Math.sin(now / 270) * 0.035);
      shield(ctx, x, y, radius * (0.22 + 0.23 * charge), orbit, now / (980 + charge * 600), fade * charge * 0.9);
      ctx.lineWidth = 2;
      ctx.strokeStyle = color.core;
      ctx.globalAlpha = charge * fade * 0.67;
      hex(ctx, x, y, radius * (0.32 + charge * 0.92), -Math.PI / 6, 0.82);
      ctx.stroke();
      for (let i = 0; i < 3; i += 1) {
        const wave = range(age, 800 + i * 125, 1470 + i * 125);
        if (wave <= 0 || wave === 1) continue;
        const r = radius * (0.95 + ease(wave) * (3.3 - i * 0.32));
        ctx.globalAlpha = (1 - wave) * (0.62 - i * 0.08);
        ctx.lineWidth = 2.6 - i * 0.45;
        ring(ctx, x, y, r, 0.56);
        ctx.globalAlpha *= 0.7;
        hex(ctx, x, y, r * 0.89, -Math.PI / 6, 0.58);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawRacket(
    ctx: CanvasRenderingContext2D, boss: Pick<BossMatch, 'opponent' | 'shieldLayers'>, position: Point,
    radius: number, now: number, reduced: boolean, trackMotion = true,
  ) {
    const color = BOSS_EFFECT_COLORS[boss.opponent];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const last = this.motion[(this.nextMotion + this.motion.length - 1) % this.motion.length];
    if (trackMotion && boss.opponent !== 'defense' && now - this.lastMotion >= 30 && Math.hypot(position.x - last.x, position.y - last.y) >= 3) {
      const entry = this.motion[this.nextMotion];
      entry.x = position.x;
      entry.y = position.y;
      entry.at = now;
      this.lastMotion = now;
      this.nextMotion = (this.nextMotion + 1) % this.motion.length;
    }
    if (trackMotion && !reduced && boss.opponent !== 'defense') {
      ctx.strokeStyle = color.light;
      ctx.lineWidth = 1.7;
      for (const point of this.motion) {
        const fade = 1 - range(now - point.at, 0, 145);
        if (fade <= 0 || Math.hypot(position.x - point.x, position.y - point.y) < 5) continue;
        if (boss.opponent === 'power') {
          flames(ctx, point.x, point.y, radius * 0.75, now - 45, fade * 0.25, 5);
        } else {
          ctx.globalAlpha = fade * 0.36;
          ring(ctx, point.x, point.y, radius * 0.74, 0.43);
        }
      }
    }
    const { x, y } = position;
    if (boss.opponent === 'power') {
      flames(ctx, x, y, radius, now, reduced ? 0.42 : 0.73, reduced ? 5 : 9);
    } else if (boss.opponent === 'control') {
      const seed = Math.floor(now / 76);
      const count = reduced ? 3 : 5;
      ctx.lineWidth = 1.3;
      for (let i = 0; i < count; i += 1) {
        const a = i * TAU / count + now / 220;
        ctx.globalAlpha = 0.44 + hash(i + seed) * (reduced ? 0.14 : 0.40);
        ctx.strokeStyle = i % 2 ? color.light : color.core;
        bolt(ctx, x + Math.cos(a) * radius * 0.64, y + Math.sin(a) * radius * 0.40,
          x + Math.cos(a + 0.72) * radius * 1.26, y + Math.sin(a + 0.72) * radius * 0.81, radius * 0.54, seed + i, 5);
      }
    } else if (boss.shieldLayers > 0) {
      const layers = boss.shieldLayers;
      const pulse = 0.95 + Math.sin(now / (layers === 1 ? 145 : 310)) * (reduced ? 0.03 : 0.10);
      const orbit = radius * (0.84 + layers * 0.04);
      shield(ctx, x, y, radius * 0.31, orbit, now / (reduced ? 4500 : 1900), pulse * (0.42 + layers * 0.11));
      hex(ctx, x, y, radius * (1.16 + layers * 0.045), -Math.PI / 6, 0.70);
      ctx.globalAlpha = pulse * (0.45 + layers * 0.12);
      ctx.stroke();
      for (let i = 0; trackMotion && i < 3; i += 1) {
        const start = i * TAU / 3 - Math.PI / 2;
        ctx.strokeStyle = i < layers ? color.core : '#17566c';
        ctx.globalAlpha = i < layers ? pulse * 0.88 : 0.42;
        ctx.lineWidth = i < layers ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.ellipse(x, y, radius * 1.37, radius * 0.94, 0, start + 0.17, start + TAU / 3 - 0.17);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawImpacts(ctx: CanvasRenderingContext2D, opponent: BossOpponent, toScreen: (x: number, y: number) => Point, now: number, reduced: boolean) {
    const color = BOSS_EFFECT_COLORS[opponent];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const event of this.impacts) {
      const age = now - event.at;
      const shieldBreak = event.kind === 'shield-break';
      const t = age / (shieldBreak || event.kind === 'score' ? 570 : 325);
      if (t < 0 || t >= 1) continue;
      const { x, y } = toScreen(event.x, event.y);
      const direction = toScreen(event.x + event.vx, event.y + event.vy);
      const heading = Math.atan2(direction.y - y, direction.x - x);
      const fade = 1 - t;
      if (opponent === 'power' && event.kind !== 'hit') {
        fireWave(ctx, x, y, 8 + ease(t) * (event.kind === 'score' ? 80 : 54), now, fade * 0.72);
      } else if (opponent === 'defense') {
        ctx.strokeStyle = color.light;
        ctx.lineWidth = 1.8;
        ctx.globalAlpha = fade * 0.85;
        const r = 13 + ease(t) * (shieldBreak ? 59 : 39);
        hex(ctx, x, y, r, now / 340, 0.72);
        ctx.stroke();
        if (shieldBreak) {
          ctx.globalAlpha = fade;
          ctx.fillStyle = color.core;
          ctx.textAlign = 'center';
          ctx.font = '900 12px system-ui, sans-serif';
          ctx.fillText('SHIELD BROKEN', x, Math.max(16, y - 27));
        }
      }
      const limit = reduced || this.frameMs > 21 ? 7 : event.kind === 'hit' ? 11 : 22;
      for (let i = 0; i < limit; i += 1) {
        const a = shieldBreak || event.kind === 'score' || event.kind === 'absorb' ? i * 2.399 : heading + (hash(i + 7) - 0.5) * 1.8;
        const absorb = event.kind === 'absorb' && t < 0.25;
        const distance = 7 + (absorb ? 1 - t * 4 : t) * (16 + hash(i * 3) * (shieldBreak ? 100 : 62));
        const px = x + Math.cos(a) * distance;
        const py = y + Math.sin(a) * distance;
        const length = 3 + hash(i + 2) * 11;
        ctx.globalAlpha = fade * (reduced ? 0.53 : 0.82);
        ctx.strokeStyle = i % 3 ? color.light : color.core;
        ctx.lineWidth = i % 4 ? 1.25 : 2.4;
        if (opponent === 'control') bolt(ctx, px, py, px + Math.cos(a) * length * 2, py + Math.sin(a) * length * 2, 8, i + Math.floor(t * 8), 4);
        else if (opponent === 'defense' && i % 3 === 0) {
          hex(ctx, px, py, length * 0.44, a + t * 3);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + Math.cos(a) * length, py + Math.sin(a) * length);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  drawProjectile(ctx: CanvasRenderingContext2D, style: 'control' | 'defense' | 'fireball', points: Point[], now: number, fade: number, reduced: boolean) {
    if (points.length < 2 || fade <= 0) return;
    const color = BOSS_EFFECT_COLORS[style === 'fireball' ? 'power' : style];
    const head = points[points.length - 1];
    const tail = points[0];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.strokeStyle = color.light;
    ctx.lineWidth = style === 'control' ? 2 : 2.8;
    const seed = Math.floor(now / 55);
    for (let i = 1; i < points.length; i += style === 'defense' ? 4 : 2) {
      const a = points[i - 1];
      const b = points[i];
      if (Math.hypot(b.x - a.x, b.y - a.y) < 1) continue;
      const t = i / (points.length - 1);
      ctx.globalAlpha = fade * t * (reduced ? 0.57 : 0.85);
      if (style === 'control') bolt(ctx, a.x, a.y, b.x, b.y, 4 + t * 8, seed + i, 3);
      else if (style === 'defense') {
        hex(ctx, b.x, b.y, 2 + t * 3, now / 450 + t * Math.PI);
        ctx.stroke();
      }
      else {
        const drift = (hash(i * 2 + seed) - 0.5) * 16;
        ctx.beginPath();
        ctx.moveTo(a.x + drift, a.y - drift * 0.35);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    if (style !== 'fireball' && Math.hypot(head.x - tail.x, head.y - tail.y) > 2) {
      const ink = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
      ink.addColorStop(0, color.glow + '00');
      ink.addColorStop(0.72, color.light);
      ink.addColorStop(1, color.core);
      ctx.strokeStyle = ink;
      ctx.globalAlpha = fade * 0.72;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(tail.x, tail.y);
      for (const point of points) ctx.lineTo(point.x, point.y);
      ctx.stroke();
    }
    glow(ctx, head.x, head.y, style === 'fireball' ? 24 : 16, color.glow, fade * (reduced ? 0.34 : 0.64));
    ctx.restore();
  }

  drawFireballCharge(
    ctx: CanvasRenderingContext2D, source: Point, target: Point,
    radius: number, elapsed: number, now: number, reduced: boolean,
  ) {
    const progress = clamp01(elapsed);
    const power = ease(progress);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, source.x, source.y, radius * (1.25 + power), '#ff541d', 0.34 + power * 0.34);
    flames(ctx, source.x, source.y, radius * (0.58 + power * 0.31), now, 0.45 + power * 0.43, reduced ? 4 : 9);
    ctx.strokeStyle = '#ffc971';
    ctx.lineWidth = 1.7;
    for (let i = 0; i < (reduced ? 5 : 14); i += 1) {
      const angle = i * 2.399 + progress * 1.6;
      const reach = radius * ((1 - power) * (1.4 + hash(i + 5) * 2.1) + 0.45);
      const x = source.x + Math.cos(angle) * reach;
      const y = source.y + Math.sin(angle) * reach;
      ctx.globalAlpha = 0.43 + hash(i) * 0.32;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle) * 6, y + Math.sin(angle) * 6);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(127,29,29,0.28)';
    ctx.strokeStyle = '#fdba74';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(target.x, target.y, radius, radius * 0.64, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fff2ac';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(target.x, target.y, radius * 1.17, radius * 0.79, 0,
      -Math.PI / 2, -Math.PI / 2 + TAU * progress);
    ctx.stroke();
    ctx.fillStyle = '#fff2ac';
    ctx.fillRect(target.x - 2, target.y - 2, 4, 4);
    ctx.restore();
  }

  drawFireCore(ctx: CanvasRenderingContext2D, center: Point, angle: number, now: number, reduced: boolean) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const x = center.x + Math.cos(angle) * 7;
    const y = center.y + Math.sin(angle) * 7;
    glow(ctx, x, y, 11 + (reduced ? 0 : Math.sin(now / 38) * 1.6), '#fff5b1', reduced ? 0.56 : 0.85);
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#fffdf2';
    ctx.beginPath();
    ctx.arc(x, y, 3.2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}
