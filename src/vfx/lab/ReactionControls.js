import { applyCharacterVisual,updateCharacterVisual } from '../../characterVisuals.js';
import { characterById } from '../../characters.js';
import { VFX_LAB_TARGET } from './layout.js';
import { playerBox } from './combatGeometry.js';
import { REACTIONS } from './targetReactions.js';
import { timeAfterStun } from './combatEnemy.js';
import { iceMovementFactor,obstacleGroundStep } from './defensiveSkills.js';

export const dummyCharacters=['sarina','felipe'].map(characterById);

export function mountReactionControls(scene,c,count,signal){
  const targets=dummyCharacters.map((character,i)=>{
    const x=VFX_LAB_TARGET.x+i*32,y=VFX_LAB_TARGET.y+i*13;
    const sprite=scene.add.sprite(x,y,'student').setOrigin(0.5,1).setDepth(y);
    const visual=applyCharacterVisual(sprite,character,'new');
    const enemy={get x(){return sprite.x;},get y(){return sprite.y;},
      get displayHeight(){return sprite.displayHeight;},hp:Infinity};
    const actor={id:'dummy-'+i,training:true,enemy,spec:{box:playerBox},sprite};
    return {sprite,visual,x,y,phase:0,moving:false,label:i===0?'Sarina · B':'Felipe · A',actor};
  });
  c.status.replaceChildren(...Object.keys(REACTIONS).map(name=>new Option(name,name)));
  const selected=()=>targets[c.dummy.selectedIndex];
  const sync=()=>{
    scene.selectedDummy=selected()?.sprite;
    c.motion.checked=Boolean(selected()?.moving);
  };
  c.dummy.addEventListener('change',sync,{signal});
  c.motion.addEventListener('change',()=>{
    selected().moving=c.motion.checked;
    if(!c.motion.checked)updateCharacterVisual(selected().sprite,selected().visual,'down',false);
  },{signal});
  c.apply.addEventListener('click',()=>scene.reactions.apply(selected().sprite,c.status.value,Number(c.duration.value)),{signal});
  c.hit.addEventListener('click',()=>scene.previewHit(selected().sprite),{signal});
  function setCount(){
    scene.preview?.stop();
    const n=Number(count.value);
    const active=targets.slice(0,n);
    scene.target=active[0]?.sprite;
    scene.allyDummy=active[1]?.sprite;
    scene.bout.trainingTargets=active.map(t=>t.actor);
    targets.forEach((t,i)=>{
      t.sprite.setVisible(i<n);
      if(i>=n){
        scene.reactions.clear(t.sprite);
        t.moving=false;
        t.actor.burning=null;
        t.actor.stunMs=0;
        t.phase=0;
        t.sprite.setPosition(t.x,t.y).setDepth(t.y);
        updateCharacterVisual(t.sprite,t.visual,'down',false);
      }
    });
    c.dummy.replaceChildren(...active.map((t,i)=>new Option(t.label,String(i))));
    c.dummy.closest('fieldset').disabled=!n;
    sync();
  }
  count.addEventListener('change',setCount,{signal});
  setCount();
  return {
    update(dt){
      for(const t of targets){
        const moveMs=timeAfterStun(t.actor,dt);
        if(!t.moving)continue;
        t.phase+=moveMs*iceMovementFactor(scene.bout,t.sprite)/950;
        const desired={x:t.x+42*Math.sin(t.phase),y:t.y};
        const next=obstacleGroundStep(scene.bout,t.actor,t.sprite,desired);
        if(Math.abs(next.x-desired.x)>.001){
          const stoppedPhase=Math.asin(Math.max(-1,Math.min(1,(next.x-t.x)/42)));
          t.phase=Math.cos(t.phase)>0?Math.PI-stoppedPhase:stoppedPhase;
        }
        t.sprite.setPosition(next.x,next.y).setDepth(next.y);
        updateCharacterVisual(t.sprite,t.visual,Math.cos(t.phase)>=0?'right':'left',true);
      }
    },
    reset(){
      for(const t of targets){
        t.phase=0;t.moving=false;t.actor.burning=null;t.actor.stunMs=0;
        t.sprite.setPosition(t.x,t.y).setDepth(t.y);
        updateCharacterVisual(t.sprite,t.visual,'down',false);
      }
      sync();
    },
  };
}
