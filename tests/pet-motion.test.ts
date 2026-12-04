import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PET_ACTIONS, PET_CATALOG, PET_RARITIES } from '../src/components/pets/petCatalog';
import { getPetSprite } from '../src/components/pets/petAssets';
import { choosePetAction, movePet, petActionDuration, petFacingScale, petMovementSpeed, PET_SLEEP_AFTER_MS } from '../src/components/pets/petMotion';

test('the catalog has four distinct pets at each of the four rarities', () => {
  assert.equal(new Set(PET_CATALOG.map((pet) => pet.id)).size, 16);
  for (const rarity of PET_RARITIES) {
    assert.equal(PET_CATALOG.filter((pet) => pet.rarity === rarity).length, 4);
  }
});

test('the companion chooses all activities and falls asleep after inactivity', () => {
  const pet = PET_CATALOG[0];
  assert.deepEqual([0, 0.5, 0.84, 0.95].map((roll) => choosePetAction(pet, 0, 'idle', roll)),
    ['idle', 'walk', 'run', 'sleep']);
  assert.equal(choosePetAction(pet, PET_SLEEP_AFTER_MS, 'walk', 0), 'sleep');
  assert.equal(choosePetAction(pet, 0, 'sleep', 0.99), 'idle');
  assert.equal(choosePetAction(pet, 0, 'jump', 0.99), 'idle');
  assert.equal(petActionDuration(pet, 'jump', 0.7), 805);
  assert.equal(petActionDuration(PET_CATALOG[4], 'jump', 0.7), 833);
  assert.equal(petActionDuration(pet, 'sleep', 0.5), 20_000);
});

test('the 16 original icons use individual authored sprite sheets, each with five complete sequences', () => {
  const publicManifest = readFileSync('public/assets/pets/manifest.json', 'utf8');
  const runtimeManifest = readFileSync('src/components/pets/petPack.json', 'utf8');
  const manifest = JSON.parse(runtimeManifest);
  assert.deepEqual(JSON.parse(publicManifest), manifest);
  assert.deepEqual(manifest.rarityWeights, { N: 60, R: 27, SR: 10, SSR: 3 });
  assert.deepEqual(Object.keys(manifest.pets).sort(), PET_CATALOG.map(({ id }) => id).sort());
  const poses = new Set<string>();
  for (const pet of PET_CATALOG) {
    assert.equal(manifest.pets[pet.id].name, pet.name);
    assert.equal(manifest.pets[pet.id].rarity, pet.rarity);
    const idle = getPetSprite(pet.id, 'idle');
    assert.notEqual(idle.sheet, manifest.pets[pet.id].sheetPng);
    assert.match(idle.icon, /^room-v2\/.*-base-still-v3\.webp$/);
    const webp = readFileSync(`public/assets/pets/${idle.sheet}`);
    for (const asset of [webp, readFileSync(`public/assets/pets/${idle.icon}`)]) {
      assert.equal(asset.toString('ascii',0,4), 'RIFF');
      assert.equal(asset.toString('ascii',8,12), 'WEBP');
    }
    assert.ok(['left', 'right'].includes(idle.nativeFacing));
    const durations = PET_ACTIONS.map((action, index) => {
      const { row, frames, frameMs, loop, duration, exposures, atlasFrames } = getPetSprite(pet.id, action);
      assert.equal(row, index);
      assert.equal(frames, 4);
      assert.equal(exposures.length, atlasFrames);
      assert.ok(exposures.every(ms => ms>0));
      assert.ok(frameMs > 0);
      assert.equal(loop, action !== 'jump');
      assert.equal(frames * frameMs, duration);
      return duration;
    });
    poses.add(durations.join('/'));
  }
  assert.equal(poses.size, 16);
});

test('left- and right-facing art mirrors only when moving against its native direction', () => {
  const scale = (petId: Parameters<typeof getPetSprite>[0], direction: number) =>
    petFacingScale(getPetSprite(petId, 'walk').nativeFacing, direction);
  assert.deepEqual([scale('red-fox', -1), scale('red-fox', 1)], [1, -1]);
  assert.deepEqual([scale('inferno-dragon', -1), scale('inferno-dragon', 1)], [-1, 1]);
  assert.deepEqual([scale('frost-penguin', -1), scale('frost-penguin', 1)], [1, -1]);
  assert.deepEqual([scale('orange-cat', -1), scale('orange-cat', 1)], [1, -1]);
  assert.deepEqual([scale('shiba', -1), scale('shiba', 1)], [1, -1]);
});

test('movement reverses at the horizontal bounds and handles small available widths', () => {
  assert.deepEqual(movePet(40, 1, 30, 1, 0, 100), { x: 70, direction: 1 });
  assert.deepEqual(movePet(90, 1, 30, 1, 0, 100), { x: 100, direction: -1 });
  assert.deepEqual(movePet(10, -1, 30, 1, 0, 100), { x: 0, direction: 1 });
  assert.deepEqual(movePet(15, -1, 30, 1, 15, 15), { x: 15, direction: 1 });
});

test('the cat lingers, the chick and bunny hop, and the penguin glides while the wolf bursts', () => {
  const get = (id: string) => PET_CATALOG.find((item) => item.id === id)!;
  assert.ok(petActionDuration(get('orange-cat'), 'idle', .5) > petActionDuration(get('shiba'), 'idle', .5));
  assert.equal(choosePetAction(get('little-chick'), 0, 'walk', .9), 'jump');
  assert.equal(choosePetAction(get('bunny'), 0, 'walk', .91), 'jump');
  assert.ok(petMovementSpeed(get('frost-penguin'), 'run', 0, 900) > petMovementSpeed(get('frost-penguin'), 'run', 800, 900));
  assert.ok(petMovementSpeed(get('netherflame-wolf'), 'run', 130, 660) > petMovementSpeed(get('aegis-turtle'), 'run', 130, 660));
  assert.equal(petMovementSpeed(get('bunny'), 'sleep', 400, 900), 0);
});
