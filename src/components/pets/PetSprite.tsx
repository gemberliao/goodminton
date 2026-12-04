import { useEffect, useRef, type CSSProperties } from 'react';
import { frameHeight, frameWidth, getPetSprite } from './petAssets';
import type { PetAction, Pet } from './petCatalog';
import './pets.css';

const cache = new Map<string, Promise<HTMLImageElement>>();
function load(path: string): Promise<HTMLImageElement> {
  const existing = cache.get(path);
  if (existing) { cache.delete(path); cache.set(path, existing); return existing; }
  const image = new Image();
  const job = new Promise<HTMLImageElement>((resolve, reject) => {
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = path;
  });
  cache.set(path, job);
  job.catch(() => { if (cache.get(path) === job) cache.delete(path); });
  if (cache.size > 12) cache.delete(cache.keys().next().value!);
  return job;
}

type Props = {pet: Pet; action?: PetAction; scale?: 1 | 2; once?: boolean; still?: boolean; frame?: number; actionLabel?: string};
export function PetSprite({ pet, action = 'idle', scale = 1, once = false, still = false, frame, actionLabel }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const clip = getPetSprite(pet.id, action);
  const { sheet, icon, row, duration, exposures, frames, atlasFrames, loop } = clip;
  const root = import.meta.env.BASE_URL + 'assets/pets/';
  const size = 48 * scale;
  useEffect(() => {
    const surface = canvas.current;
    const ctx = surface?.getContext('2d');
    if (still || !surface || !ctx) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const weights = exposures;
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let atlas: HTMLImageElement | null = null;
    let raf = 0, last = 0, elapsed = 0, lastIndex = -1, cancelled = false;
    const single = once || !loop;
    ctx.imageSmoothingEnabled = false;
    function draw(index: number, force = false) {
      if (!ctx || !surface || !atlas || (!force && index === lastIndex)) return;
      lastIndex = index;
      ctx.clearRect(0, 0, frameWidth, frameHeight);
      ctx.drawImage(atlas, frameWidth * index, frameHeight * row, frameWidth, frameHeight, 0, 0, frameWidth, frameHeight);
      surface.dataset.previewReady = 'true';
      surface.dataset.previewFrame = String(index);
    }
    function tick(now: number) {
      raf = 0;
      if (cancelled || !atlas) return;
      if (last) elapsed += Math.min(60, now - last);
      last = now;
      if (frame !== undefined || motion.matches) { draw(Math.max(0, Math.min(frames - 1, Math.floor(frame ?? 0)))); return; }
      if (single && elapsed >= duration) { draw(frames - 1); return; }
      let phase = (elapsed % duration) / duration * total;
      const index = weights.findIndex(weight => (phase -= weight) < 0);
      draw(Math.min(frames - 1, Math.floor((index < 0 ? atlasFrames - 1 : index) * frames / atlasFrames)));
      raf = requestAnimationFrame(tick);
    }
    function start() { cancelAnimationFrame(raf); raf = 0; last = 0; if (!document.hidden) tick(performance.now()); }
    surface.dataset.previewReady = 'false';
    load(root + sheet).then(image => {
      if (cancelled) return;
      atlas = image; start();
    }).catch(() => {});
    const onMotion = () => { elapsed = 0; start(); };
    motion.addEventListener('change', onMotion);
    document.addEventListener('visibilitychange', start);
    return () => {
      cancelled = true; cancelAnimationFrame(raf);
      motion.removeEventListener('change', onMotion); document.removeEventListener('visibilitychange', start);
    };
  }, [root, duration, exposures, frame, frames, atlasFrames, loop, once, row, sheet, still]);
  if (still) return <img src={root + icon} className="pet-sprite pet-sprite--still" width={size} height={size}
    style={{ '--pet-size': size+'px', objectFit: 'contain' } as CSSProperties} alt={pet.name} loading="lazy" />;
  return <canvas key={pet.id+':'+action} ref={canvas} role="img"
    aria-label={pet.name+'・'+(actionLabel ?? clip.label)}
    className="pet-sprite pet-sprite--still pet-approved-animation"
    width={frameWidth} height={frameHeight}
    style={{ '--pet-size': size+'px', '--pet-preview-fallback': 'url("'+root+icon+'")' } as CSSProperties} />;
}
