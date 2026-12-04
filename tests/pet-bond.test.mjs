// Run in an isolated PostgreSQL-compatible database, never against a project.
// PGLITE_IMPORT may identify an isolated installation of @electric-sql/pglite.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_IMPORT||'@electric-sql/pglite');
const db=new PGlite();
const a='11111111-1111-1111-1111-111111111111',b='22222222-2222-2222-2222-222222222222';
const win='33333333-3333-3333-3333-333333333333',loss='44444444-4444-4444-4444-444444444444',yesterday='55555555-5555-5555-5555-555555555555';
async function auth(id){await db.exec('reset role');await db.query("select set_config('goodminton.test_user',$1,false)",[id]);await db.exec('set role authenticated');}
async function call(kind,id,game=null){return (await db.query('select public.goodminton_claim_pet_bond($1,$2,$3) as receipt',[kind,id,game])).rows[0].receipt;}
const snapshot=async()=> (await db.query('select public.goodminton_get_pet_bonds() as s')).rows[0].s;
try{
 await db.exec(`
  create role anon; create role authenticated;
  create schema goodminton_private;
  create table goodminton_private.pet_inventory(user_id uuid,pet_id text,primary key(user_id,pet_id));
  create table goodminton_private.pet_preferences(user_id uuid primary key,equipped_pet_id text,visible boolean);
  create table public.game_results(id uuid primary key,user_id uuid,played_at timestamptz,result text);
  create function public.goodminton_current_profile_id() returns uuid language sql stable as
   $$ select nullif(current_setting('goodminton.test_user',true),'')::uuid $$;
  insert into goodminton_private.pet_inventory values ('${a}','orange-cat'),('${a}','shiba'),('${b}','shiba');
  insert into goodminton_private.pet_preferences values ('${a}','orange-cat',true),('${b}','shiba',true);
  insert into public.game_results values ('${win}','${a}',now(),'win'),('${loss}','${b}',now(),'loss'),('${yesterday}','${a}',now()-interval '1 day','win');
 `);
 await db.exec(readFileSync(new URL('../supabase_pet_bond_migration.sql',import.meta.url),'utf8'));
 await db.exec('set role anon');
 await assert.rejects(db.query('select public.goodminton_get_pet_bonds()'),/permission denied/);
 await auth(a);
 assert.deepEqual((await snapshot()).points,{});
 await assert.rejects(db.query('select * from goodminton_private.pet_bonds'),/permission denied/);
 assert.equal((await call('walk','shiba')).awarded,0);
 assert.equal((await call('match','orange-cat',loss)).awarded,0);
 assert.equal((await call('match','orange-cat',yesterday)).awarded,0);
 await assert.rejects(call('garbage','orange-cat'),/INVALID_PET_BOND_EVENT/);
 const walk=await call('walk','orange-cat');assert.equal(walk.awarded,4);assert.equal(walk.state.points['orange-cat'],4);
 assert.equal((await call('walk','orange-cat')).awarded,0);
 assert.equal((await call('pet','orange-cat')).awarded,6);
 assert.equal((await call('grab','orange-cat')).awarded,8);
 // A game result cannot credit a pet that the player has not equipped.
 assert.equal((await call('match','shiba',win)).awarded,0);
 assert.equal((await call('match','orange-cat',win)).awarded,12);
 assert.equal((await call('match','orange-cat',win)).awarded,0);
 assert.deepEqual((await snapshot()).points,{'orange-cat':30});
 assert.equal((await snapshot()).earned,30);
 await auth(b);
 assert.deepEqual((await snapshot()).points,{});
 assert.equal((await call('match','shiba',loss)).awarded,12); // losses count too
 await db.exec('reset role');
 await db.query("update goodminton_private.pet_bonds set points=179 where user_id=$1 and pet_id='shiba'",[b]);
 await auth(b);
 assert.equal((await call('pet','shiba')).awarded,1);
 assert.equal((await call('grab','shiba')).awarded,0);
 assert.equal((await snapshot()).earned,13);
 assert.equal((await snapshot()).points.shiba,180);
 console.log('Isolated PostgreSQL: ownership, actual same-day result, loss credit, 30-point account cap, 180-point ceiling, RLS, and idempotency pass.');
}finally{await db.close();}
