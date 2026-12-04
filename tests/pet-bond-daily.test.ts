import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {BOND_TASK_POINTS, DAILY_BOND_MAX, taipeiBondDate, untilTaipeiMidnight} from '../src/components/pets/petBondDaily';

test('daily mission points match the existing database contract', () => {
  const sql=readFileSync('supabase_pet_bond_migration.sql','utf8');
  for (const [key,points] of Object.entries(BOND_TASK_POINTS)) assert.match(sql,new RegExp("when '"+key+"' then "+points+"\\b"));
  assert.equal(DAILY_BOND_MAX,30);
});
test('day changes at Taiwan midnight regardless of local timezone', () => {
  const before=new Date('2026-12-04T15:59:59.999Z');
  const boundary=new Date('2026-12-04T16:00:00.000Z');
  assert.equal(taipeiBondDate(before),'2026-12-04');
  assert.equal(taipeiBondDate(boundary),'2026-12-05');
  assert.equal(untilTaipeiMidnight(+before),1);
  assert.equal(untilTaipeiMidnight(+boundary),86_400_000);
});
