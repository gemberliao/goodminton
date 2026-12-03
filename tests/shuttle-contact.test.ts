import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getSweptRacketContact, type RacketSweep } from '../src/components/common/shuttleContact';

const horizontalSwipe: RacketSweep = {
  from: { at: 100, courtX: -3, courtY: 0 },
  to: { at: 120, courtX: 3, courtY: 0 },
};
const stationaryShuttle = (_at: number, x: number, y: number) => ({ x: -x, y: -y });

test('a fast swipe catches the shuttle between two racket positions outside the hit ellipse', () => {
  const hit = getSweptRacketContact(horizontalSwipe, 95, 125, (at, x, y) => ({ x: (at - 108) * 0.1 - x, y: -y }));
  assert.ok(hit);
  assert.ok(Math.abs(hit.at - 111) < 0.001);
  assert.ok(hit.quality > 0.999);
});

test('samples batched at the same timestamp still cover the entire swipe', () => {
  const sameTime = { ...horizontalSwipe, from: { ...horizontalSwipe.from, at: horizontalSwipe.to.at } };
  assert.deepEqual(getSweptRacketContact(sameTime, 95, 125, stationaryShuttle), { at: 120, quality: 1 });
});

test('clipping a swipe to the active flight never re-times its path across the shuttle', () => {
  assert.equal(getSweptRacketContact(horizontalSwipe, 117, 135, stationaryShuttle), null);
  assert.equal(getSweptRacketContact(horizontalSwipe, 95, 105, stationaryShuttle), null);
  assert.equal(getSweptRacketContact(horizontalSwipe, 121, 135, stationaryShuttle), null);
});

test('a held racket can intercept the shuttle between frames before it lands', () => {
  const held = { from: { at: 100, courtX: 0, courtY: 0 }, to: { at: 140, courtX: 0, courtY: 0 } };
  const offset = (at: number) => ({ x: (at - 122) / 4, y: 0 });
  assert.equal(getSweptRacketContact(held, 95, 125, offset)?.at, 122);
  assert.equal(getSweptRacketContact(held, 95, 115, offset), null);
});

test('short sweep samples follow a curved shuttle without widening the hit ellipse', () => {
  const held = { from: { at: 100, courtX: 0, courtY: 0 }, to: { at: 160, courtX: 0, courtY: 0 } };
  const offset = (at: number) => ({ x: 0, y: ((at - 130) / 15) ** 2 });
  assert.deepEqual(getSweptRacketContact(held, 100, 160, offset), { at: 130, quality: 1 });
  assert.equal(getSweptRacketContact(held, 100, 160, (at) => ({ x: 1.01, y: offset(at).y })), null);
});
