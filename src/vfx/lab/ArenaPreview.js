import { LAB_EFFECTS } from './effects.js';
import { SKILLS } from './combatSkills.js';
import { CastRangeIndicator } from './CastRangeIndicator.js';
import { mountTimingControls } from './TimingControls.js';
import { VfxPlayback } from './Playback.js';
import { VFX_LAB_TARGET } from './layout.js';
import { clampSkillAim } from '../../pvp/skills/config.js';

// Playback shares the real caster and aim. It never invokes the combat runner.
export function mountArenaPreview(scene,controls,aim,nearest,signal,onStatusChange){
  let selected=Object.keys(LAB_EFFECTS)[0];
  const timing=mountTimingControls(controls,LAB_EFFECTS,{signal,selected:()=>selected,onStatusChange});
  function createEffectView(stage,anchor,{id,preparing,effect,captureAim,durationMs,settings}={}){
    const view=stage.create(scene,anchor??VFX_LAB_TARGET,nearest,scene.player,{
      durationMs,settings,captureAim,combatSkill:SKILLS[id],liveSettings:()=>timing.get(id),
    });
    if(!preparing||effect.castRangePx===undefined)return view;
    const range=new CastRangeIndicator(scene,scene.player);
    return {
      update:(...args)=>{
        view.update(...args);
        const point=stage.lockAnchor?anchor:(captureAim?.()??anchor);
        range.update(controls.showCastRange.checked?point:null,timing.get(id).castRangePx);
      },
      destroy(){
        range.destroy();
        view.destroy();
      },
    };
  }

  const playback=new VfxPlayback(LAB_EFFECTS,createEffectView,{
    canPrepare:()=>controls.casting.checked,settings:timing.get,
  });
  const captureAim=id=>{
    const point=aim.capture(),range=timing.get(id).castRangePx;
    return range===undefined?point:clampSkillAim(scene.player,point,range);
  };
  const range=new CastRangeIndicator(scene,scene.player,'vfx-lab-aim-preview');
  function play(id){
    const effect=LAB_EFFECTS[id];
    if(!effect||!scene.bout.playerHp||!scene.sys.isActive())return;
    playback.play(id,{anchor:scene.selectedDummy?{x:scene.selectedDummy.x,y:scene.selectedDummy.y}:VFX_LAB_TARGET,
      captureAim:effect.aim==='pointer'?()=>captureAim(id):undefined});
  }
  controls.play.addEventListener('click',()=>{
    play(selected);
    scene.focusArena();
  },{signal});
  controls.resetPreview.addEventListener('click',()=>{if(scene.sys.isActive())playback.stop();},{signal});
  controls.play.disabled=controls.resetPreview.disabled=false;
  signal.addEventListener('abort',()=>{playback.stop();range.destroy();},{once:true});
  return {
    select(id){
      if(selected!==id&&scene.sys.isActive())playback.stop();
      selected=id;
      timing.render();
    },
    play,stop:()=>playback.stop(),status:timing.status,variant:id=>timing.get(id).variant,settings:timing,
    update(delta){
      playback.update(delta,controls.loop.checked);
      const show=LAB_EFFECTS[selected]?.aimPreview&&controls.showCastRange.checked&&
        !playback.active&&document.activeElement===scene.game.canvas;
      if(show)range.update(captureAim(selected),timing.get(selected).castRangePx);
      else range.update(null);
    },
  };
}
