import test from 'node:test';
import assert from 'node:assert/strict';
import { load,save } from '../convex/swampRuns.js';
import { sessionTokenHash } from '../convex/profileStore.js';
import { CAMPAIGN_SYNC_MS,guestCampaign,SwampCampaignSave } from '../src/swamp/SwampCampaignSave.js';
import { attachSwampRun,localSwampRun,prepareCheckpoint,saveSwampRun,SwampRun } from '../src/swamp/SwampRun.js';
import { SWAMP_RUN } from '../src/swamp/runConfig.js';
import { SKILLS } from '../src/vfx/lab/combatSkills.js';
import { CAMPAIGN_SKILL_IDS } from '../src/combat/skillCatalogSchema.js';
import { CharacterMenu } from '../src/CharacterMenu.js';

function storage(){
  const data=new Map();
  return {get length(){return data.size;},key:i=>[...data.keys()][i],getItem:k=>data.get(k)??null,
    setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}
const tokenA='a'.repeat(40),tokenB='b'.repeat(40);
async function backend(){
  const rows=new Map();
  for(const [id,token] of [['A',tokenA],['B',tokenB]]){
    rows.set(id,{passwordHash:'registered',_id:id});
    rows.set('session'+id,{table:'profileSessions',profileId:id,tokenHash:await sessionTokenHash(token),expiresAt:Date.now()+60000});
  }
  const ctx={db:{get:id=>rows.get(id),query:table=>({withIndex(_index,select){
    let matches=[...rows.values()].filter(r=>r.table===table);
    select({eq(k,v){matches=matches.filter(r=>r[k]===v);}});
    return {unique:()=>matches[0]??null};
  }}),async insert(table,data){const id=String(rows.size);rows.set(id,{...data,table,_id:id});},
  async patch(id,data){Object.assign(rows.get(id),data);}}};
  return token=>({load:()=>load._handler(ctx,{token}),save:draft=>save._handler(ctx,{...draft,token})});
}
const session=(source,options={})=>new SwampCampaignSave({source,owner:'profile.A',storage:storage(),
  legacy:storage(),decide:()=>assert.fail('Unexpected save conflict'),delay:60000,...options});
function advanced(){
  const run=new SwampRun();
  const ultimate=SWAMP_RUN.checkpoints.at(-1);
  assert.ok(prepareCheckpoint(run,ultimate));
  assert.ok(run.collect(ultimate.id));
  assert.ok(run.choose('ultimate','meteor'));
  run.bossDrop={x:376,y:1120};
  run.reachRuinsPortal();run.setHealth(32);
  run.firedTraps.add('ambush-1');run.ambushReadyAt.set('decoy-2',123456);
  run.skillIndicators='hidden';run.swapMiddleSkills();
  return run;
}

test('authenticated campaign round trips across devices; fresh entry and isolated practice do not write',async()=>{
  const account=await backend(),first=session(account(tokenA)),second=session(account(tokenA));
  await first.open();
  first.record(advanced().snapshot());await first.flush();
  const run=await second.open();
  assert.deepEqual(run.snapshot(),advanced().snapshot());
  const game={};
  attachSwampRun(game,run,(snapshot,options)=>second.record(snapshot,options));
  saveSwampRun(localSwampRun(game)); // Initial HUD refresh.
  const practice=new SwampRun();
  practice.setHealth(1);saveSwampRun(practice);
  assert.equal(second.pending,undefined);
  assert.equal((await account(tokenA).load()).revision,1);
  assert.equal(await account(tokenB).load(),null);
  await assert.rejects(account('x'.repeat(40)).load(),/SESSION_INVALID/);
  await assert.rejects(account('x'.repeat(40)).save({snapshot:run.snapshot(),revision:0,replace:true}),/SESSION_INVALID/);
  assert.deepEqual(CAMPAIGN_SKILL_IDS.toSorted(),Object.keys(SKILLS).filter(id=>!SKILLS[id].sandboxOnly).toSorted());
});

test('server rejects invalid snapshots, skipped checkpoints and accidental replacement by empty campaign',async()=>{
  const source=(await backend())(tokenA);
  const write=snapshot=>source.save({snapshot,revision:0,replace:false});
  for(const bad of [{hp:-1},{reachedRuinsPortal:true},{defeated:['swamp-mini-boss']},
    {choices:[{skill:'not-a-skill',category:'starter'},null,null,null]},{ambushReadyAt:[['event',-3]]}]){
    await assert.rejects(write({...new SwampRun().snapshot(),...bad}),/Invalid Swamp/);
  }
  await write(advanced().snapshot());
  assert.ok((await source.save({snapshot:new SwampRun().snapshot(),revision:1,replace:false})).conflict);
  assert.equal((await source.load()).revision,1);
});

test('legacy ownership is explicit; migration keeps old save until confirmed and successfully written',async()=>{
  const source=(await backend())(tokenA),local=storage(),legacy=storage(),key=SWAMP_RUN.storageKey;
  const snapshot=advanced().snapshot();
  delete snapshot.firedTraps;
  legacy.setItem(key,JSON.stringify(snapshot));
  const first=session(source,{legacy,decide:()=>false});
  await first.open();
  assert.ok(legacy.getItem(key));assert.equal(await source.load(),null);
  const broken=session({...source,save:()=>Promise.reject(Error('offline'))},{legacy,storage:local,decide:()=>true});
  await assert.rejects(broken.open(),/offline/);
  assert.equal(legacy.getItem(key),null);
  assert.equal(local.length,1);
  const imported=session(source,{legacy:storage(),storage:local});
  assert.equal((await imported.open()).canEnterRuins,true);
  assert.equal(legacy.getItem(key),null);
  assert.equal((await source.load()).revision,1);
});

test('guests resume on the same browser without a profile and restart survives another session',async()=>{
  const local=storage(),source=guestCampaign(local,'guest',null);
  const first=session(source,{owner:'guest',storage:local});
  await first.open();first.record(advanced().snapshot());await first.flush();
  const next=session(source,{owner:'guest',storage:local});
  const run=await next.open();
  assert.equal(run.canEnterRuins,true);
  run.restart();next.record(run.snapshot(),{restart:true});await next.flush();
  assert.deepEqual((await session(source).open()).snapshot(),new SwampRun().snapshot());
  assert.equal(await (await backend())(tokenA).load(),null);
});

test('offline changes survive reload; stale devices cannot undo an intentional remote restart',async()=>{
  const source=(await backend())(tokenA),local=storage();
  const a=session(source);
  await a.open();a.record(advanced().snapshot());await a.flush();
  let online=false;
  const b=session({...source,save:draft=>online?source.save(draft):Promise.reject(Error('offline'))},{storage:local});
  const run=await b.open();
  run.setHealth(23);b.record(run.snapshot());await b.flush();
  assert.equal(local.length,1);
  a.run.restart();a.record(a.run.snapshot(),{restart:true});await a.flush();
  online=true;await b.flush();assert.ok(b.conflict);
  b.close();
  const restored=session(source,{storage:local,decide:(kind,device,cloud)=>{
    assert.equal(kind,'conflict');assert.equal(device.hp,23);assert.equal(cloud.choices[0],null);
    return false;
  }});
  assert.equal((await restored.open()).skills[0],null);
  assert.equal(local.length,0);
  assert.equal((await source.load()).revision,2);
});

test('further changes and a confirmed restart while a save is in flight use the acknowledged revision',async()=>{
  const source=(await backend())(tokenA);
  let release;
  const response=new Promise(resolve=>{release=resolve;});
  const client=session({...source,async save(draft){const result=await source.save(draft);await response;return result;}});
  const run=await client.open();
  run.choose('starter','fireball');client.record(run.snapshot());
  const sending=client.flush();
  run.restart();client.record(run.snapshot(),{restart:true});
  run.choose('starter','lash');client.record(run.snapshot());
  release();await sending;await client.flush();
  const saved=await source.load();
  assert.equal(saved.revision,2);
  assert.deepEqual(saved.snapshot,run.snapshot());
  assert.equal(client.storage.length,0);
});

test('lost acknowledgement recovers idempotently and failed initial read never creates an empty save',async()=>{
  const source=(await backend())(tokenA),local=storage();
  const lost=session({...source,async save(draft){await source.save(draft);throw Error('response lost');}},{storage:local});
  await lost.open();lost.record(advanced().snapshot());await lost.flush();lost.close();
  const offline=session({...source,load:()=>Promise.reject(Error('offline'))},{storage:local});
  await assert.rejects(offline.open(),/offline/);
  offline.record(new SwampRun().snapshot());
  assert.equal(local.length,1);
  const recovered=session(source,{storage:local});
  assert.deepEqual((await recovered.open()).snapshot(),advanced().snapshot());
  assert.equal((await source.load()).revision,1);
  assert.equal(local.length,0);
});

test('character selection waits for the logged-in profile campaign before claiming a character',async()=>{
  const calls=[];
  let release;
  const wait=new Promise(resolve=>{release=resolve;});
  const profile={profileId:'A'};
  const menu=Object.assign(Object.create(CharacterMenu.prototype),{
    profile,authToken:tokenA,mode:'profile',render(){},message:{},
    prepareCampaign:async(owner,token)=>{assert.equal(owner,profile);assert.equal(token,tokenA);await wait;},
    presence:{api:{profiles:{claimCharacter:'claim'}},client:{action:async name=>{calls.push(name);return {ok:false};}}},
  });
  const choosing=menu.choose({id:'michael'});
  assert.equal(menu.pending,true);
  assert.deepEqual(calls,[]);
  release();await choosing;
  assert.deepEqual(calls,['claim']);
});

test('a player may explicitly keep an offline branch; independent pending profiles stay isolated',async()=>{
  const server=await backend(),source=server(tokenA),local=storage();
  const draft=session(source,{storage:local});await draft.open();
  draft.record(advanced().snapshot());draft.close();
  const other=session(server(tokenB),{owner:'profile.B',storage:local});
  assert.deepEqual((await other.open()).snapshot(),new SwampRun().snapshot());
  assert.equal(local.length,1);
  await source.save({snapshot:new SwampRun().snapshot(),revision:0,replace:true});
  const restored=session(source,{storage:local,decide:kind=>kind==='conflict'});
  assert.deepEqual((await restored.open()).snapshot(),advanced().snapshot());
  assert.equal((await source.load()).revision,2);
});

test('15 minutes of HP changes batch into three writes; 15 minutes idle add no calls',async({mock})=>{
  mock.timers.enable({apis:['setTimeout','Date']});
  const calls={reads:0,writes:0};
  const client=session({
    async load(){calls.reads++;return null;},
    async save(){return {revision:++calls.writes};},
  },{delay:CAMPAIGN_SYNC_MS});
  const run=await client.open();
  for(let second=0;second<900;second++){
    run.setHealth(99-second%73);
    client.record(run.snapshot());
    mock.timers.tick(1000);
    await client.busy;
    assert.equal(calls.writes,Math.floor((second+1)/300));
  }
  mock.timers.tick(900000);
  assert.deepEqual(calls,{reads:1,writes:3});
  client.close();
});

test('milestones preempt the periodic send and group nearby changes; reverted HP makes no request',async({mock})=>{
  mock.timers.enable({apis:['setTimeout','Date']});
  const calls=[];
  const local=storage();
  const client=session({load:async()=>null,async save(draft){
    calls.push(draft);
    return {revision:calls.length};
  }},{storage:local,delay:CAMPAIGN_SYNC_MS});
  const run=await client.open();
  run.setHealth(80);client.record(run.snapshot());
  assert.equal(local.length,1);
  mock.timers.tick(1000);
  run.setHealth(100);client.record(run.snapshot());
  assert.equal(local.length,0);
  mock.timers.tick(CAMPAIGN_SYNC_MS);
  assert.equal(calls.length,0);

  run.setHealth(70);client.record(run.snapshot());
  run.choose('starter','fireball');client.record(run.snapshot(),{milestone:true});
  mock.timers.tick(1000);
  run.setHealth(90);client.record(run.snapshot());
  mock.timers.tick(1000);
  await client.busy;
  assert.equal(calls.length,1);
  assert.deepEqual(calls[0].snapshot,run.snapshot());

  client.record(run.snapshot(),{milestone:true});
  mock.timers.tick(CAMPAIGN_SYNC_MS);
  assert.equal(calls.length,1);
  run.restart();client.record(run.snapshot(),{restart:true});
  mock.timers.tick(2000);
  await client.busy;
  assert.equal(calls.length,2);
  assert.equal(calls[1].replace,true);
  client.close();
});

test('a failed send keeps the local snapshot and uses a single periodic retry',async({mock})=>{
  mock.timers.enable({apis:['setTimeout','Date']});
  const local=storage();
  const attempts=[];
  const client=session({load:async()=>null,async save(draft){
    attempts.push(draft);
    if(attempts.length===1)throw Error('offline');
    return {revision:1};
  }},{storage:local,delay:CAMPAIGN_SYNC_MS});
  const run=await client.open();
  run.setHealth(75);client.record(run.snapshot());
  mock.timers.tick(CAMPAIGN_SYNC_MS);
  await client.busy;
  assert.equal(attempts.length,1);
  run.choose('starter','fireball');client.record(run.snapshot(),{milestone:true});
  assert.deepEqual(JSON.parse(local.getItem(local.key(0))).snapshot,run.snapshot());
  mock.timers.tick(CAMPAIGN_SYNC_MS-1);
  assert.equal(attempts.length,1);
  mock.timers.tick(1);
  await client.busy;
  assert.equal(attempts.length,2);
  assert.deepEqual(attempts[1].snapshot,run.snapshot());
  assert.equal(local.length,0);
  client.close();
});
