import { createLichLordSprite } from './lichLordArt.js';
import { createLichCombat, LICH_COMBAT, LICH_HOME, lichFrame, SKULL_FORMATION } from './lichCombat.js';
import { LichAttackEffects } from './LichAttackEffects.js';
import { LichIntro } from './LichIntro.js';
import { TargetReactions } from '../vfx/lab/targetReactions.js';
import { CombatBout } from '../vfx/lab/CombatBout.js';
import './lichIntro.css';

const phaseShift = 'lich_lord_phase2_phase_shift_down';
const playerMark = {x: 920, y: 970};

export class ForgottenRuinsLich {
  constructor(scene, editorControls) {
    this.scene = scene;
    this.intro = new LichIntro({scene});
    this.cancelIntro = () => {
      if(this.practice)this.leavePractice({resume:false});
      else this.intro.close({restoreFocus:false});
    };
    scene.events.on('pause', this.cancelIntro);
    this.sprite = createLichLordSprite(scene, LICH_HOME.x, LICH_HOME.y).setVisible(false);
    this.controls = document.createElement('fieldset');
    this.controls.hidden = true;
    const legend = document.createElement('legend');
    legend.textContent = 'Forgotten Ruins · Lich Lord';
    const info = document.createElement('small');
    info.textContent = 'Art by Willosuna';
    this.controls.append(legend);
    this.phase = 'lich_lord';
    for (const [label, clip] of [
      ['Idle', 'idle_down'], ['Walk', 'walk_right'], ['Cast (back)', 'special_up'],
      ['Hit', 'hurt_down'], ['Death', 'death_down'],
    ]) {
      this.addButton(label, () => this.play(clip));
    }
    this.transform = this.addButton('Transform to phase 2', () => this.sprite.play(phaseShift));
    this.addButton('Reset to phase 1', () => this.reset());
    this.previewButtons = [...this.controls.querySelectorAll('button')];
    this.fight = this.addButton('Start combat test', () => this.actor ? this.endFight() : this.startFight());
    this.skulls={...SKULL_FORMATION};
    for(const [key,label,min,max,step] of [
      ['count','Skulls per side',1,5,1],['spacing','Lane spacing (px)',66,74,2],
      ['speed','Flight speed (px/s)',100,300,10],['interval','Wave interval (ms)',700,2000,100],
    ]){
      const field=document.createElement('label'),input=document.createElement('input');
      input.type='number';
      Object.assign(input,{min,max,step,value:this.skulls[key]});
      input.onchange=()=>{
        if(input.value && input.validity.valid)this.skulls[key]=input.valueAsNumber;
        input.value=this.skulls[key];
      };
      field.append(label,input);
      this.controls.append(field);
    }
    this.formationButton=this.addButton('Test skull formation',()=>{
      if(this.actor)this.testFormation();
      else this.startFight(() => this.testFormation());
    });
    this.returnButton=this.addButton('Return to run',()=>this.leavePractice());
    this.returnButton.hidden=true;
    this.controls.append(info);
    this.editorControls=editorControls;
    editorControls.append(this.controls);
    this.sprite.on('animationcomplete', ({ key }) => {
      if (this.actor) return;
      if (key === phaseShift) {
        this.phase = 'lich_lord_phase2';
        this.transform.disabled = true;
        this.play('idle_down');
      } else if (key.endsWith('_hurt_down') || key.endsWith('_special_up')) {
        this.play('idle_down');
      }
    });
  }

  get available() {
    const run=this.scene.swampRun;
    return Boolean(this.practice||(run?.trailOpen&&run.run.canEnterRuins));
  }

  teleportForPractice() {
    if(!import.meta.env.DEV)return false;
    const {scene}=this;
    const {player,swampRun:run,swampMobs:{editor}}=scene;
    if(this.practice||this.actor||run.blocking||!scene.input.enabled)return false;
    const toolbar=document.getElementById('play-toolbar');
    if(!toolbar)return false;
    player.body.updateFromGameObject();
    const feet={x:playerMark.x+player.body.center.x-player.x,y:playerMark.y+player.body.center.y-player.y};
    if(!run.terrain.clear(feet)||!run.terrain.sees(feet,LICH_HOME))return false;

    const reactions=new TargetReactions(scene,run.reactions.nearest);
    const bout=new CombatBout((victim,amount,point,{critical})=>{
      reactions.hit(victim==='player'?player:this.sprite,critical,point,amount);
    },Math.random,Math.random,{space:run.bout.space,continuous:true});
    bout.reset([]);
    // The fallback attack is supplied to the test runner only.
    const skills=run.run.equippedSkills;
    skills[0]??='cleaver';
    this.practice={bout,skills,reactions,position:{x:player.x,y:player.y},facing:player.facing};
    run.casts.startPractice(bout,skills,amount=>reactions.drainResult(player,amount));
    editor.setOpen(false);
    editor.root.inert=true;
    run.controls.inert=true;
    this.controls.classList.add('swamp-run-controls');
    toolbar.append(this.controls);
    this.returnButton.hidden=false;
    run.placeAt(playerMark);
    player.setFacing('right');
    player.setDepth(player.y);
    scene.hint.hidden=true;
    run.prompt.setVisible(false);
    run.ruinsPrompt.setVisible(false);
    this.setAvailable(this.available);
    scene.gameHud?.setHealth(bout.playerHp,run.run.config.maxHp);
    run.updateSkillHud();
    return true;
  }

  leavePractice({resume=true}={}) {
    const practice=this.practice;
    if(!practice)return;
    this.practice=null;
    this.intro.close({restoreFocus:resume});
    this.endFight();
    this.cameraReturn?.stop();
    const {player,swampRun:run,swampMobs:{editor}}=this.scene;
    run.casts.endPractice();
    practice.reactions.clear();
    editor.root.inert=false;
    run.controls.inert=false;
    this.controls.classList.remove('swamp-run-controls');
    this.returnButton.hidden=true;
    this.editorControls.append(this.controls);
    if(player.body){
      run.placeAt(practice.position);
      player.setFacing(practice.facing);
      player.setDepth(player.y);
    }
    this.setAvailable(this.available);
    this.scene.gameHud?.setHealth(run.run.hp,run.run.config.maxHp);
    if(resume){
      run.updateSkillHud();
      document.getElementById('game')?.focus({preventScroll:true});
      run.openPendingChoice();
    }
  }

  testFormation() {
    const view=this.scene.cameras.main.worldView;
    if(this.actor?.queueSkulls(this.skulls,view))
      this.scene.swampMobs?.editor.setOpen(false);
  }

  startFight(afterStart) {
    const run = this.scene.swampRun;
    if (!this.available || run.blocking) return;
    if (this.distanceFromArena() > LICH_COMBAT.leash) {
      this.fight.textContent = 'Approach the Lich to start';
      return;
    }
    if (this.actor || this.intro.active) return;
    if (this.intro.start(() => {
      this.finishReveal(true);
      this.beginCombat();
      afterStart?.();
    }, {
      onReveal: () => this.stageReveal(),
      onCancel: () => {
        this.finishReveal(false);
        this.leavePractice();
      },
    })) {
      this.scene.player.setFacing(this.scene.player.facing,false);
      this.scene.swampMobs?.editor.setOpen(false);
    }
  }

  stageReveal() {
    this.cameraReturn?.stop();
    const {player, cameras, swampRun} = this.scene;
    const camera = cameras.main;
    this.staging = {x: player.x, y: player.y, facing: player.facing, follow: camera.followOffset.clone()};
    player.body.updateFromGameObject();
    const feet = {x: playerMark.x + player.body.center.x - player.x, y: playerMark.y + player.body.center.y - player.y};
    if (swampRun.terrain.clear(feet)) swampRun.placeAt(playerMark);
    player.setFacing(player.x < this.sprite.x ? 'right' : 'left');
    player.setDepth(player.y);
    this.play(player.x < this.sprite.x ? 'idle_left' : 'idle_right');
    camera.setFollowOffset((player.x - this.sprite.x) / 2, (player.y - this.sprite.y) / 2 + 25);
  }

  finishReveal(completed) {
    if (!this.staging) return;
    const {player, cameras, swampRun} = this.scene;
    const camera = cameras.main;
    const {follow, facing, x, y} = this.staging;
    this.staging = null;
    if (!completed && player.body) {
      swampRun?.placeAt({x, y});
      player.setFacing(facing);
      player.setDepth(player.y);
      this.play('idle_down');
    }
    if (completed && !this.intro.reducedMotion) {
      this.cameraReturn = this.scene.tweens.add({
        targets: camera.followOffset, x: follow.x, y: follow.y, duration: 460, ease: 'Sine.easeOut',
        onComplete: () => { this.cameraReturn = null; },
        onStop: () => {
          camera.setFollowOffset(follow.x, follow.y);
          this.cameraReturn = null;
        },
      });
    } else {
      camera.setFollowOffset(follow.x, follow.y);
    }
  }

  beginCombat() {
    const run = this.scene.swampRun;
    const bout=this.practice?.bout??run.bout;
    if(this.practice)bout.started=true;
    this.reset();
    this.actor = createLichCombat(bout,run.terrain);
    if (this.distanceFromArena()>LICH_COMBAT.attack.reach) this.actor.attackIndex=1;
    bout.enemies.push(this.actor);
    this.effects = new LichAttackEffects(this.scene);
    this.actor.onShotImpact=(point,depth)=>this.effects.impact(point,depth);
    for (const button of this.previewButtons) button.disabled = true;
    this.fight.textContent = 'End combat test';
  }

  distanceFromArena() {
    const {x,y}=this.scene.player;
    return Math.hypot(x-LICH_HOME.x,y-LICH_HOME.y);
  }

  endFight() {
    if(this.practice){
      this.leavePractice();
      return;
    }
    if (!this.actor) return;
    const {bout}=this.actor;
    bout.enemies=bout.enemies.filter(actor=>actor!==this.actor);
    if(bout===this.scene.swampRun?.bout)this.scene.swampRun.reactions.clear(this.sprite);
    this.actor.stop();
    this.actor=null;
    this.effects.destroy();
    this.effects=null;
    this.formationButton.disabled=false;
    for (const button of this.previewButtons) button.disabled=false;
    this.fight.textContent='Start combat test';
    this.sprite.setPosition(LICH_HOME.x,LICH_HOME.y).setDepth(LICH_HOME.y);
    this.reset();
  }

  updateCombat() {
    if (this.staging) {
      this.scene.player.updateCombatHudPosition();
    }
    const a=this.actor;
    if (!a) return;
    if (!a.bout.playerHp || !a.bout.enemies.includes(a) || this.distanceFromArena()>LICH_COMBAT.leash) {
      this.endFight();
      return;
    }
    const {enemy,attack}=a;
    this.formationButton.disabled=Boolean(a.formation)||!enemy.hp;
    this.sprite.setPosition(enemy.x,enemy.y).setDepth(enemy.y);
    this.effects.draw(a,null,this.scene.player);
    if (!enemy.hp) {
      this.sprite.play('lich_lord_death_down',true);
      if (a.elapsed>=a.deathMs) this.endFight();
    } else if (attack) {
      this.sprite.anims.stop();
      this.sprite.setTexture('lich_lord_'+attack.kind+'_'+a.direction,lichFrame(a));
    } else {
      this.sprite.play('lich_lord_'+(a.phase==='chase'?'walk':'idle')+'_'+a.direction,true);
    }
  }

  addButton(label, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.onclick = action;
    this.controls.append(button);
    return button;
  }

  play(clip) {
    this.sprite.play(this.phase + '_' + clip);
  }

  reset() {
    this.phase = 'lich_lord';
    this.transform.disabled = false;
    this.play('idle_down');
  }

  setAvailable(available) {
    if (this.sprite.visible === available) return;
    this.controls.hidden = !available;
    this.sprite.setVisible(available);
    if (available) this.reset();
    else { this.intro.close(); this.endFight(); this.sprite.stop(); }
  }

  destroy() {
    this.leavePractice({resume:false});
    this.intro.destroy();
    this.scene.events.off('pause', this.cancelIntro);
    this.cameraReturn?.stop();
    this.endFight();
    this.controls.remove();
    this.sprite.destroy();
  }
}
