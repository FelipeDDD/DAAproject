import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LAB_EFFECTS } from '../src/vfx/lab/effects.js';
import { SKILLS } from '../src/vfx/lab/combatSkills.js';
import { effectMatches,libraryItems } from '../src/vfx/lab/EffectHotbar.js';
import { previewDefaults,validatePreviewSettings } from '../src/vfx/lab/previewSettings.js';
import { preloadLabSheets } from '../src/vfx/lab/SheetSequence.js';
import { VfxPlayback } from '../src/vfx/lab/Playback.js';
import { resolveTiming } from '../src/vfx/lab/timing.js';
import { labSheets as sheets } from '../src/vfx/lab/sheetCatalog.js';

test('each preview and playable skill occurs exactly once in the shared library',()=>{
  const items=libraryItems(LAB_EFFECTS,SKILLS);
  assert.deepEqual(items.map(item=>item.id).sort(),Object.keys(LAB_EFFECTS).sort());
  assert.deepEqual(items.flatMap(item=>item.skillId?[item.skillId]:[]).sort(),Object.keys(SKILLS).sort());
  assert.equal(items.find(item=>item.id==='shield').skillId,'healing-parry');
  assert.equal(items.find(item=>item.id==='fire-ring').skillId,'fire-ring');
  const unrelated={id:'lookalike',name:LAB_EFFECTS.tesla.label,effect:{}};
  assert.equal(libraryItems(LAB_EFFECTS,{lookalike:unrelated}).at(-1).id,'lookalike');
});

test('classification can coexist with visual variants and cannot change gameplay rules',()=>{
  assert.equal(validatePreviewSettings({tesla:{status:'approved',Sentry:{effectMs:6300}}}),'');
  assert.equal(validatePreviewSettings({shield:{status:'testing'}}),'');
  assert.match(validatePreviewSettings({tesla:{status:'ultimate'}}),/Invalid library status/);
  assert.match(validatePreviewSettings({tesla:{Sentry:{status:'approved'}}}),/Unavailable/);
});

test('the unified library can search the full effect catalog and variant names',()=>{
  const effects=Object.values(LAB_EFFECTS);
  assert.equal(effects.filter(effect=>effectMatches(effect,'')).length,effects.length);
  assert.deepEqual(effects.filter(effect=>effectMatches(effect,'  relay array ')),[LAB_EFFECTS.tesla]);
  assert.ok(effectMatches(LAB_EFFECTS.tesla,'Sentry'));
  assert.ok(effectMatches(LAB_EFFECTS['fire-ring'],'Fire Ring'));
  assert.equal(effects.some(effect=>effectMatches(effect,'no-such-effect')),false);
});

test('preview settings accept supported visual overrides per variant and reject gameplay or invalid fields',()=>{
  assert.equal(validatePreviewSettings({tesla:{Sentry:{effectMs:6300},'Relay array':{effectMs:2500}},
    'campfire-ground':{Original:{projectileEnabled:false,areaRadiusPx:96}},
    'fire-ring':{Original:{castMs:450}}}),'');
  assert.match(validatePreviewSettings({tesla:{Sentry:{damage:100}}}),/Unavailable/);
  assert.match(validatePreviewSettings({tesla:{Sentry:{effectMs:9999}}}),/Invalid/);
  assert.match(validatePreviewSettings({tesla:{missing:{effectMs:2500}}}),/Unknown variant/);
  assert.match(validatePreviewSettings({missing:{Original:{}}}),/Unknown effect/);
  assert.match(validatePreviewSettings({'smoke-burst':{Original:{opacity:0.5}}}),/Unavailable/);
  assert.equal(previewDefaults(LAB_EFFECTS.tesla,'Sentry').effectMs,6000);
  assert.equal(previewDefaults(LAB_EFFECTS['fire-ring'],'Original').effectMs,3000);
});

test('every sheet is used, loads from the lab and has valid cells, pivots, posters and timings',()=>{
  const used=new Set();
  for(const effect of Object.values(LAB_EFFECTS)){
    for(const clips of Object.values(effect.variants??{})){
      for(const clip of clips){
        if(clip.sheet)used.add(clip.sheet);
        if(clip.missileSheet)used.add(clip.missileSheet);
      }
    }
  }
  assert.deepEqual([...used].sort(),Object.keys(sheets).sort());
  const loaded=new Set();
  const scene={textures:{exists:key=>loaded.has(key)},load:{spritesheet(key,url,config){
    assert.ok(!loaded.has(key),'a loaded texture is reused');
    loaded.add(key);
    const name=key.slice('vfx-lab-sheet-'.length);
    const {width,height,frameMs,anchor,poster:[index,x,y,w,h]}=sheets[name];
    assert.equal(url,'/tools/vfx-lab/sheets/'+name+'.png');
    const png=readFileSync(new URL('..'+url,import.meta.url));
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],
      [width*Math.min(8,frameMs.length),height*Math.ceil(frameMs.length/8)]);
    assert.deepEqual(config,{frameWidth:width,frameHeight:height,endFrame:frameMs.length-1});
    assert.ok(frameMs.length>1&&frameMs.every(ms=>ms>0));
    assert.ok(index>=0&&index<frameMs.length&&w>0&&h>0&&x+w<=width&&y+h<=height);
    assert.ok(anchor[0]>=0&&anchor[0]<=width&&anchor[1]>=0&&anchor[1]<=height);
  }}};
  preloadLabSheets(scene,'/');
  assert.equal(loaded.size,used.size);
  preloadLabSheets(scene,'/');
});

test('a layered meteor can switch variants, finish, loop and reset without leaving display objects',()=>{
  const live=new Set(),seen=new Map();
  function object(name){
    const obj={
      texture:{setFilter(){}},setScale(){return this;},setOrigin(){return this;},setDepth(){return this;},
      setFrame(frame){assert.ok(Number.isInteger(frame)&&frame>=0);return this;},
      setPosition(){return this;},clear(){return this;},lineStyle(){return this;},strokeEllipse(){return this;},
      lineBetween(){return this;},destroy(){assert.ok(live.delete(this));},
    };
    live.add(obj);seen.set(name,(seen.get(name)??0)+1);
    return obj;
  }
  const scene={add:{image:(x,y,key)=>object(key),graphics:()=>object('mark')}};
  let variant='Shower';
  const target={x:120,y:90},caster={x:30,y:80};
  const playback=new VfxPlayback(LAB_EFFECTS,(stage,anchor,ctx)=>stage.create(scene,anchor,0,caster,ctx),
    {settings:()=>({variant})});
  playback.play('meteor',{anchor:target});
  assert.equal(live.size,1);
  while(playback.active)playback.update(40,false);
  assert.equal(live.size,0);
  assert.equal(seen.get('vfx-lab-sheet-meteor'),3);
  variant='Original';
  playback.play('meteor',{anchor:target});
  const first=playback.active;
  while(playback.active===first)playback.update(40,true);
  assert.equal(seen.get('vfx-lab-sheet-meteor'),4);
  assert.equal(live.size,1);
  playback.stop();
  playback.stop();
  assert.equal(live.size,0);
});

test('portal preparation, channel duration and the twelve storm pulses keep their authored timing',()=>{
  const portal=LAB_EFFECTS.portal.variants['Ritual threshold'];
  assert.equal(portal[1].at,2450);
  assert.equal(resolveTiming(LAB_EFFECTS.portal,{variant:'Ritual threshold'}).durationMs,5250);
  assert.equal(resolveTiming(LAB_EFFECTS.beam,{variant:'Channel'}).durationMs,2500);
  assert.equal(resolveTiming(LAB_EFFECTS.beam).durationMs,1850);
  const strikes=LAB_EFFECTS.tempest.variants['Storm field'].filter(c=>c.sheet==='bolt');
  assert.equal(strikes.length,12);
  assert.ok(strikes.slice(1).every((c,i)=>c.at-strikes[i].at===300));
});

test('fireball chooses a single nearby point for the warning and secondary impact per cast',()=>{
  const positions=[];
  function object(){
    return {texture:{setFilter(){}},setPosition(x,y){positions.push([x,y]);return this;},
      setOrigin(){return this;},setDepth(){return this;},setScale(){return this;},setFrame(){return this;},
      clear(){return this;},lineStyle(){return this;},strokeEllipse(){return this;},lineBetween(){return this;},
      destroy(){}};
  }
  const scene={add:{image:(x,y)=>object().setPosition(x,y),graphics:object}};
  const random=[0,0.5];
  const view=LAB_EFFECTS.fireball.create(scene,{x:100,y:90},0,{x:30,y:80},{
    settings:{variant:'Echo blast'},random:()=>{assert.ok(random.length);return random.shift();},
  });
  const ratio=1870/LAB_EFFECTS.fireball.durationMs;
  view.update(680/ratio);
  assert.deepEqual(positions.at(-1),[133,90]);
  view.update(1070/ratio);
  assert.deepEqual(positions.at(-1),[133,90]);
  assert.equal(random.length,0);
  view.destroy();
});
