import assert from 'node:assert/strict';
import test from 'node:test';
import { companionFacingScale, directionToward } from '../src/components/pets/petMotion';
import { petMoodForScore } from '../src/components/pets/petRallyMood';

test('walking and dragging face the direction of travel for both sprite orientations', () => {
  for(const art of ['front','left','right'] as const){
    const start=companionFacingScale(art,directionToward(1,-15));
    const end=companionFacingScale(art,directionToward(-1,15));
    assert.equal(start,-end);
    assert.equal(start,art==='right'?-1:1);
  }
  assert.equal(directionToward(-1,0),-1);
  assert.equal(directionToward(1,-1),1);
  assert.equal(directionToward(1,-1,1),-1);
});
test('award point maps real scores to four reaction states and supports target changes', () => {
  assert.equal(petMoodForScore('player',1,0,3),'point');
  assert.equal(petMoodForScore('cpu',1,2,3),'miss');
  assert.equal(petMoodForScore('player',3,2,3),'win');
  assert.equal(petMoodForScore('cpu',2,3,3),'loss');
  assert.equal(petMoodForScore('player',3,2,5),'point');
  assert.equal(petMoodForScore('cpu',4,5,5),'loss');
});
