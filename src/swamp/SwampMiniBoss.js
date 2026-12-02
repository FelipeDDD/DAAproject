import { SWAMP_MINI_BOSS } from './runConfig.js';
import { SwampBossEscape } from './SwampBossEscape.js';
import { SwampBossDialogue } from './SwampBossDialogue.js';
import { WorldPrompt } from '../ui/WorldPrompt.js';

export class SwampMiniBoss {
  constructor(mobs,run){
    Object.assign(this,{mobs,run});
    this.bubble=new WorldPrompt(mobs.scene,'',{className:'boss-speech-prompt',clamp:true});
    this.hideSpeech=()=>this.bubble.setVisible(false);
    mobs.scene.events.on('pause',this.hideSpeech);
    this.hud=document.createElement('div');
    this.hud.className='swamp-mini-boss-hud';
    this.hud.hidden=true;
    this.label=document.createElement('strong');
    this.label.textContent=SWAMP_MINI_BOSS.name;
    this.health=document.createElement('progress');
    this.health.setAttribute('aria-label',SWAMP_MINI_BOSS.name+' health');
    this.hud.append(this.label,this.health);
    document.getElementById('game-shell')?.append(this.hud);
  }

  get entry(){return this.mobs.entries.find(({mob})=>mob.spawnId===SWAMP_MINI_BOSS.id);}
  get active(){return Boolean(this.entry?.mob.enemy.hp&&this.mobs.bout.playerHp);}
  get southExitOpen(){return Boolean(this.entry?.mob.escape?.southOpen);}
  get introducing(){return this.entry?.mob.boss.dialogue.mode==='intro';}

  start({force=false,practice=false}={}){
    const {id,kind,spawn,activationRadius}=SWAMP_MINI_BOSS;
    const {scene,terrain,bout}=this.mobs;
    if(this.entry||!bout.playerHp||!terrain[kind].clear(spawn))return false;
    const defeated=this.run.defeated.has(id);
    if(practice?!defeated:defeated||this.run.next?.elite!==id)return false;
    const feet=scene.player.body.center;
    if(scene.passageCollision&&!scene.passageCollision.canCloseArena(feet))return false;
    if(!force&&(Math.hypot(feet.x-spawn.x,feet.y-spawn.y)>activationRadius||
      !terrain[kind].sees(spawn,feet)))return false;
    const mob=this.mobs.add({id,kind,...spawn,miniBoss:true});
    if(mob){
      mob.boss.dialogue=new SwampBossDialogue();
      mob.escape=new SwampBossEscape(mob);
      mob.adjustIncomingDamage=damage=>mob.escape.adjustDamage(damage);
    }
    this.practiceMob=practice?mob:null;
    return Boolean(mob);
  }

  update(dt,reactions){
    const entry=this.entry;
    if(!entry?.mob.enemy.hp)return;
    const {escape}=entry.mob;
    const playerNearby=escape.update(dt,this.mobs.scene.player.body.center);
    entry.mob.boss.dialogue.update(dt,playerNearby);
    if(escape.state&&!escape.cleaned){
      escape.cleaned=true;
      reactions.clearStatuses(entry.sprite);
      this.clearSummons(reactions);
    }
  }

  reset(reactions){
    this.clearSummons(reactions);
    const entry=this.entry;
    if(entry){
      reactions.clear(entry.sprite);
      this.mobs.removeWhere(mob=>mob===entry.mob);
    }
    return this.start({force:true,practice:this.run.defeated.has(SWAMP_MINI_BOSS.id)});
  }

  clearSummons(reactions){
    const spawnId=SWAMP_MINI_BOSS.id+':summon';
    for(const {mob,sprite} of this.mobs.entries)if(mob.spawnId===spawnId)reactions.clear(sprite);
    this.mobs.removeWhere(mob=>mob.spawnId===spawnId);
    this.mobs.clearDeathFields(area=>area.spawnId===spawnId);
  }

  updateHud(){
    const entry=this.entry,mob=entry?.mob;
    this.hud.hidden=!this.active;
    const text=this.active?mob.boss.dialogue.text:'';
    if(text){
      if(this.bubble.root.textContent!==text)this.bubble.setText(text);
      const {sprite}=entry;
      this.bubble.setPosition(sprite.x,sprite.y-sprite.displayHeight*sprite.originY-8);
    }
    if(this.bubble.requestedVisible!==Boolean(text))this.bubble.setVisible(Boolean(text));
    if(this.hud.hidden)return;
    const title=SWAMP_MINI_BOSS.name+' · '+mob.boss.phase.name;
    if(this.label.textContent!==title)this.label.textContent=title;
    if(this.health.max!==mob.spec.maxHp)this.health.max=mob.spec.maxHp;
    if(this.health.value!==mob.enemy.hp)this.health.value=mob.enemy.hp;
  }

  destroy(){
    this.mobs.scene.events.off('pause',this.hideSpeech);
    this.bubble.destroy();
    this.hud.remove();
  }
}
