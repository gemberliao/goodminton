import { useEffect, useRef, useState } from 'react';
import { PetSprite } from './PetSprite';
import { choosePetAction, movePet, petActionDuration, companionFacingScale, directionToward, petMovementSpeed } from './petMotion';
import { usePetBondStore, type BondActivity } from '../../store/usePetBondStore';
import { getPetSprite, usePetArtVersion } from './petAssets';
import type { Pet, PetAction } from './petCatalog';

const SPRITE_SIZE = 72;
const GRAB_THRESHOLD_PX = 6;
const DROP_SPEED = 200;
const STOP_AT_TAP_MS = 1600;

type PetPress = {
  pointerId: number;
  startX: number;
  startY: number;
};

type PetGrab = PetPress & {
  offsetX: number;
  offsetY: number;
  dragging: boolean;
};

type PetRoute = { x: number; y: number; fromTap?: boolean } | { returnAt: number };

const movedPastTap = (press: PetPress, event: PointerEvent) =>
  Math.hypot(event.clientX - press.startX, event.clientY - press.startY) >= GRAB_THRESHOLD_PX;

export function PetCompanion({ pet }: { pet: Pet }) {
  const artVersion = usePetArtVersion(pet.id);
  const actor = useRef<HTMLButtonElement>(null);
  const [action, setAction] = useState<PetAction>('idle');
  const [docked, setDocked] = useState(false);

  useEffect(() => {
    const element = actor.current;
    if (!element) return;
    let nativeFacing = getPetSprite(pet.id, 'idle').nativeFacing;
    const record = (kind: BondActivity) => { void usePetBondStore.getState().record(kind, pet.id); };
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let previousTime = 0;
    let end = 0;
    let activeAction: PetAction = 'idle';
    let actionStarted = 0;
    let cycleMs = 1;
    let direction = -1;
    let x = 0;
    let y = 0;
    let min = 8;
    let max = min;
    let floorY = 0;
    let minY = 0;
    let lastTransform = '';
    let dock: DOMRect | null = null;
    let blocked = false;
    let needsMeasure = true;
    let lastActivity = performance.now();
    let grab: PetGrab | null = null;
    let pagePress: PetPress | null = null;
    let route: PetRoute | null = null;
    let dropping = false;

    const limitX = (value: number) => Math.min(max, Math.max(min, value));
    const limitY = (value: number) => Math.min(floorY, Math.max(minY, value));

    const updateAction = (next: PetAction, now: number) => {
      if (next !== activeAction) {
        activeAction = next;
        actionStarted = now;
        const clip = getPetSprite(pet.id, next);
        cycleMs = clip.frames * clip.frameMs;
        nativeFacing = clip.nativeFacing;
        setAction(next);
      }
      end = now + petActionDuration(pet, next, Math.random());
    };
    const rememberActivity = () => {
      lastActivity = performance.now();
      if (activeAction === 'sleep') updateAction('idle', lastActivity);
    };
    const jump = () => {
      if (blocked) return;
      rememberActivity();
      record('pet');
      if (activeAction !== 'jump') updateAction(reduced.matches ? 'idle' : 'jump', lastActivity);
      route = y < floorY ? { returnAt: lastActivity + STOP_AT_TAP_MS } : null;
      dropping = false;
    };

    const notePagePress = (event: PointerEvent) => {
      rememberActivity();
      if (blocked || !event.isPrimary || event.button !== 0 || !(event.target instanceof Element)) return;
      const target = event.target;
      if (!target.closest('.app-main') || target.closest('a, button, input, select, textarea, label, summary, [role="button"], [role="link"], [contenteditable]')) return;
      pagePress = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY };
    };

    const startGrab = (event: PointerEvent) => {
      if (blocked || grab || !event.isPrimary || event.button !== 0) return;
      const rect = element.getBoundingClientRect();
      grab = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        offsetX: event.clientX - rect.left,
        offsetY: event.clientY - rect.top,
        dragging: false,
      };
      element.setPointerCapture(event.pointerId);
    };
    const moveGrab = (event: PointerEvent) => {
      if (!grab || grab.pointerId !== event.pointerId) return;
      if (!grab.dragging) {
        if (!movedPastTap(grab, event)) return;
        grab.dragging = true;
        route = null;
        dropping = false;
        element.setAttribute('data-grabbed', '');
        updateAction('idle', performance.now());
      }
      const nextX = limitX(event.clientX - grab.offsetX);
      direction = directionToward(direction, nextX - x, 1);
      x = nextX;
      y = limitY(event.clientY - grab.offsetY);
    };
    const movePointer = (event: PointerEvent) => {
      if (pagePress?.pointerId === event.pointerId && movedPastTap(pagePress, event)) pagePress = null;
      moveGrab(event);
    };
    const finishGrab = () => {
      if (!grab) return;
      const { pointerId, dragging } = grab;
      grab = null;
      if (dragging) dropping = y < floorY;
      element.removeAttribute('data-grabbed');
      if (element.hasPointerCapture(pointerId)) element.releasePointerCapture(pointerId);
      rememberActivity();
    };
    const releasePointer = (event: PointerEvent) => {
      if (pagePress?.pointerId === event.pointerId) {
        if (!blocked && !grab && event.type === 'pointerup' && !movedPastTap(pagePress, event)) {
          const tapX = limitX(event.clientX - SPRITE_SIZE / 2);
          const tapY = limitY(event.clientY - SPRITE_SIZE / 2);
          direction = directionToward(direction, tapX - x);
          route = { x: tapX, y: tapY, fromTap: Math.hypot(tapX - x, tapY - y) >= GRAB_THRESHOLD_PX };
          dropping = false;
        }
        pagePress = null;
      }
      if (grab?.pointerId !== event.pointerId) return;
      if (event.type === 'pointerup') {
        moveGrab(event);
        if (!blocked && grab.dragging) record('grab');
        else if (!grab.dragging) jump();
      }
      finishGrab();
    };

    const measure = () => {
      const main = document.querySelector('.app-main')?.getBoundingClientRect();
      const nav = document.querySelector('[data-pet-bottom-nav]')?.getBoundingClientRect();
      const gameFloor = document.querySelector('[data-pet-game-floor]')?.getBoundingClientRect();
      const dockElement = document.querySelector('[data-pet-panel-dock]') ?? document.querySelector('[data-pet-game-dock]');
      const nextDock = dockElement?.getBoundingClientRect();
      dock = nextDock && nextDock.width > 0 ? nextDock : null;
      setDocked(Boolean(dock || gameFloor));
      blocked = Boolean(dock || gameFloor || document.querySelector('[aria-modal="true"]'));
      const width = document.documentElement.clientWidth;
      min = Math.max(8, (gameFloor?.left ?? main?.left ?? 0) + 8);
      max = Math.max(min, Math.min(width, gameFloor?.right ?? main?.right ?? width) - SPRITE_SIZE - 8);
      const floor = gameFloor?.bottom ?? (nav && nav.height ? nav.top : window.innerHeight - 12);
      floorY = Math.max(0, floor - SPRITE_SIZE - 3);
      minY = Math.min(floorY, Math.max(8, main?.top ?? 0));
      if (!x) x = Math.max(min, max - 18);
      if (blocked) {
        finishGrab();
        pagePress = null;
        route = null;
        dropping = false;
      }
      x = limitX(x);
      y = route || grab?.dragging || dropping ? limitY(y) : floorY;
      needsMeasure = false;
    };
    const invalidate = () => { needsMeasure = true; };
    const observer = new MutationObserver(invalidate);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-pet-game-dock', 'data-pet-game-floor', 'data-pet-panel-dock', 'aria-modal'] });
    const resizeObserver = new ResizeObserver(invalidate);
    const contentArea = document.querySelector('.app-main');
    if (contentArea) resizeObserver.observe(contentArea);

    const followRoute = (now: number, seconds: number) => {
      if (!route) return;
      if ('returnAt' in route) {
        if (now >= route.returnAt) route = { x, y: floorY };
        return;
      }
      const targetX = limitX(route.x);
      const targetY = limitY(route.y);
      const dx = targetX - x;
      direction = directionToward(direction, dx);
      const dy = targetY - y;
      const distance = Math.hypot(dx, dy);
      const step = (distance > 100 ? 300 : 185) * seconds;
      if (reduced.matches || distance <= step) {
        if (route.fromTap && !blocked) record('walk');
        x = targetX;
        y = targetY;
        route = y < floorY ? { returnAt: now + STOP_AT_TAP_MS } : null;
        updateAction('idle', now);
        return;
      }
      const moving = distance > 100 ? 'run' : 'walk';
      if (activeAction !== moving) updateAction(moving, now);
      x += dx / distance * step;
      y += dy / distance * step;
    };

    const loop = (now: number) => {
      if (needsMeasure) measure();
      const dt = previousTime ? Math.min(0.05, (now - previousTime) / 1000) : 0;
      previousTime = now;
      if (dock) {
        if (activeAction !== 'idle') updateAction('idle', now);
      } else if (!grab && dropping) {
        y = reduced.matches ? floorY : Math.min(floorY, y + DROP_SPEED * dt);
        dropping = y < floorY;
      } else if (!grab && route) {
        followRoute(now, dt);
      } else if (!grab && !reduced.matches) {
        if (now >= end) {
          const next = choosePetAction(pet, now - lastActivity, activeAction, Math.random());
          if ((next === 'walk' || next === 'run') && next !== activeAction && Math.random() < 0.35) direction *= -1;
          updateAction(next, now);
        }
        const speed = petMovementSpeed(pet, activeAction, now - actionStarted, cycleMs);
        if (speed) ({ x, direction } = movePet(x, direction, speed, dt, min, max));
      }
      const posX = dock ? dock.left + (dock.width - SPRITE_SIZE) / 2 : x;
      const posY = dock ? dock.top + (dock.height - SPRITE_SIZE) / 2 : y;
      const transform = `translate3d(${Math.round(posX)}px,${Math.round(posY)}px,0) scaleX(${dock ? 1 : companionFacingScale(nativeFacing, direction)})`;
      if (transform !== lastTransform) {
        element.style.transform = transform;
        lastTransform = transform;
      }
      frame = requestAnimationFrame(loop);
    };
    const visibility = () => {
      cancelAnimationFrame(frame);
      if (document.hidden) {
        finishGrab();
        pagePress = null;
      }
      else {
        previousTime = 0;
        invalidate();
        frame = requestAnimationFrame(loop);
      }
    };
    const events = new AbortController();
    const options = { signal: events.signal };
    const dragOptions = { ...options, capture: true };
    element.addEventListener('click', (event) => { if (event.detail === 0) jump(); }, options);
    element.addEventListener('pointerdown', startGrab, options);
    window.addEventListener('pointerdown', notePagePress, dragOptions);
    window.addEventListener('pointermove', movePointer, dragOptions);
    window.addEventListener('pointerup', releasePointer, dragOptions);
    window.addEventListener('pointercancel', releasePointer, dragOptions);
    element.addEventListener('lostpointercapture', releasePointer, options);
    window.addEventListener('blur', () => { finishGrab(); pagePress = null; }, options);
    visibility();
    window.addEventListener('resize', invalidate);
    window.addEventListener('keydown', rememberActivity);
    window.addEventListener('scroll', invalidate, { capture: true, passive: true });
    document.addEventListener('visibilitychange', visibility);
    return () => {
      events.abort();
      finishGrab();
      cancelAnimationFrame(frame);
      observer.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener('resize', invalidate);
      window.removeEventListener('keydown', rememberActivity);
      window.removeEventListener('scroll', invalidate, true);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [pet, artVersion]);

  return (
    <button
      ref={actor}
      type="button"
      className="pet-companion"
      style={{ width: SPRITE_SIZE, height: SPRITE_SIZE }}
      data-docked={docked || undefined}
      aria-label={`和${pet.name}互動`}
      title="點一下跳躍，按住可拖曳"
      aria-hidden={docked || undefined}
      tabIndex={docked ? -1 : 0}
    >
      <PetSprite pet={pet} action={action} once={action === 'jump'} />
    </button>
  );
}
