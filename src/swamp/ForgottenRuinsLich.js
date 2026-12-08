import { createLichLordSprite } from './lichLordArt.js';
import { createLichCombat, LICH_COMBAT, LICH_HOME, lichFrame, SKULL_FORMATION, SKULL_FORMATION_V2 } from './lichCombat.js';
import { LichAttackEffects } from './LichAttackEffects.js';
import { LichIntro } from './LichIntro.js';
import { TargetReactions } from '../vfx/lab/targetReactions.js';
import { CombatBout } from '../vfx/lab/CombatBout.js';
import { LichFirstSummoning, summoningView } from './LichFirstSummoning.js';
import { LichCatSummoning } from './LichCatSummoning.js';
import { LichArenaCat } from './LichArenaCat.js';
import { LICH_CUT_INS, LichPhaseCutIn } from './LichPhaseCutIn.js';
import { createLichMiniSlime } from './lichMiniSlime.js';
import { swampMiniSlimeFrame } from './SwampCritterPreview.js';
import { SheetSequence } from '../vfx/lab/SheetSequence.js';
import { createStephenCombat, STEPHEN } from './lichStephen.js';
import { LichStephenDeparture, LichStephenSummoning, StephenCombatDialogue } from './LichStephenScenes.js';
import { LichBatView, LichPhaseFourDialogue, LichPhaseFourIntro } from './LichPhaseFourView.js';
import { GiantSpiderPreview } from './GiantSpiderPreview.js';
import { LichPhaseFive } from './LichPhaseFive.js';
import './lichIntro.css';

const phaseShift = 'lich_lord_phase2_phase_shift_down';
const playerMark = {x: 920, y: 970};
const devDamage = 10;
const phaseThreeArt = import.meta.glob('./phase3-art/*.png',{eager:true,query:'?url',import:'default'});

export class ForgottenRuinsLich {
  constructor(scene, editorControls) {
    this.scene = scene;
    this.batViews = new Map();
    this.intro = new LichIntro({scene});
    this.cancelIntro = () => {
      if(this.practice)this.leavePractice({resume:false});
      else this.clearEncounter();
    };
    scene.events.on('pause', this.cancelIntro);
    this.sprite = createLichLordSprite(scene, LICH_HOME.x, LICH_HOME.y).setVisible(false);
    this.controls = document.createElement('fieldset');
    this.controls.hidden = true;
    const legend = document.createElement('legend');
    legend.textContent = 'Forgotten Ruins · Lich Lord';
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
    this.fight = this.addButton('Start combat test', () =>
      this.actor || this.summoning ? this.endFight() : this.startFight());
    this.phaseArt = new Map(Object.entries(LICH_CUT_INS).map(([id, {beats}]) =>
      [id, beats.map(({art, alt}) => {
        if (!art) return null;
        const url = id === 'stephen-charge' ? phaseThreeArt['./phase3-art/' + art] : this.intro.baseUrl + 'assets/lich/' + art;
        if (!url) return null;
        const image = document.createElement('img');
        image.src = url;
        image.alt = alt;
        return image;
      })]));
    this.formationButton=this.addButton('Test skull waves', () =>
      this.actor ? this.startSkullWaves() : this.startFight(() => this.testFormation()));
    this.returnButton=this.addButton('Return to run',()=>this.leavePractice());
    this.returnButton.hidden=true;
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

  get introducing() {
    return this.intro.active || Boolean(this.summoning || this.actor?.pendingPhase || this.phaseFourIntro ||
      this.actor?.phaseFive?.state === 'intro');
  }

  get spiderInArena() { return this.spiderPreview ?? this.actor?.phaseFive?.spider; }

  get canHitBoss() {
    return Boolean(this.actor && !this.actor.finished && !this.introducing && !this.actor.phaseFive &&
      (!this.actor.phaseFour || this.actor.phaseFour.state==='combat'));
  }

  nextPhase() {
    return this.canHitBoss && this.actor.crossNextThreshold(this.scene.player);
  }

  damageBoss() {
    return this.canHitBoss && this.actor.takeHit(devDamage, this.scene.player);
  }

  skipScene() {
    if (this.intro.active) return this.intro.complete();
    if (this.actor?.phaseFive?.state === 'intro') {
      this.actor.phaseFive.finishIntro();
      this.scene.swampRun.updateSkillHud();
      return true;
    }
    if (this.actor?.phaseFive?.state === 'transform') {
      this.actor.phaseFive.finishTransform();
      return true;
    }
    if (this.phaseFourIntro) {
      this.finishPhaseFourIntro();
      return true;
    }
    if (this.summoning) {
      this.finishSummoning();
      return true;
    }
    if (this.phaseSummoning) {
      this.finishPhaseSummoning();
      return true;
    }
    if (this.stephenScene) {
      this.finishStephenScene();
      return true;
    }
    if (!this.actor?.pendingPhase) return false;
    if (!this.cutIn) {
      this.startPhaseCutIn();
      if (this.stephenScene) {
        this.finishStephenScene();
        return true;
      }
      if (!this.cutIn) return true;
    }
    if (this.cutIn.config.repositionAt != null) this.stagePhase();
    this.finishPhaseCutIn();
    return true;
  }

  startPracticePhase(phase) {
    if (!import.meta.env.DEV || ![1,2,3,4,5,'spider-enraged','skulls','skulls-v2','spider'].includes(phase)) return false;
    const run = this.scene.swampRun;
    if (!run) return false;
    // Keep an unclaimed reward pending while the separate practice bout runs.
    if (run.choices.active && run.choices.step === run.run.pendingChoice &&
      !run.choices.restart && !run.choices.portalActions) run.choices.close({restoreFocus:false});
    if (!this.practice && !this.teleportForPractice()) {
      run.openPendingChoice();
      return false;
    }
    const restartSpiderAI = phase === 'spider' && this.spiderPreview?.fighter?.enabled;
    this.clearEncounter();
    this.practice.bout.reset([]);
    this.practice.reactions.clear();
    run.casts.reset();
    run.placeAt(playerMark);
    this.scene.gameHud?.setHealth(this.practice.bout.playerHp,run.run.config.maxHp);
    if (phase === 'spider') {
      this.practice.bout.started = true;
      this.spiderPreview = new GiantSpiderPreview(this.scene, this.practice.bout);
      if (restartSpiderAI) this.spiderPreview.setAI(true);
    } else if (phase === 1) {
      this.stageReveal();
      this.startSummoning();
    } else {
      this.beginCombat();
      if (phase === 2 || phase === 3) {
        if (phase === 3) {
          this.actor.enemy.hp = this.actor.nextPhaseHp;
          this.actor.phaseIndex = 1;
        }
        this.actor.crossNextThreshold(this.scene.player);
      }
      else if (phase === 4) {
        this.actor.enemy.hp=Math.floor(LICH_COMBAT.hp*LICH_COMBAT.phases[1].hpRatio);
        this.startPhaseFourIntro();
      } else if (phase === 5 || phase === 'spider-enraged') {
        this.actor.enemy.hp=Math.floor(LICH_COMBAT.hp*LICH_COMBAT.phases[1].hpRatio);
        this.startPhaseFive();
        if (phase === 'spider-enraged') {
          const five = this.actor.phaseFive;
          five.finishIntro();
          const fighter = five.spider?.fighter;
          if (fighter) this.actor.bout.hitEnemy({ damage: fighter.enemy.hp }, fighter, fighter.enemy, this.scene.player);
        }
      } else {
        const v2 = phase === 'skulls-v2';
        if (v2) this.actor.phaseIndex = LICH_COMBAT.phases.length;
        const camera = this.scene.cameras.main;
        const halfWidth = camera.width / (2 * camera.zoom);
        this.testFormation({left: playerMark.x - halfWidth, right: playerMark.x + halfWidth},
          v2 ? SKULL_FORMATION_V2 : SKULL_FORMATION);
      }
    }
    run.updateSkillHud();
    return true;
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
    const bout=new CombatBout((victim,amount,point,{actor,critical,status})=>{
      if(this.spiderPreview&&victim==='player'&&status==='Slowed'&&!amount)return;
      const sprite=victim==='player'?player:this.reactionSprite(actor);
      if(sprite)reactions.hit(sprite,critical,point,amount);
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
    this.clearEncounter();
    this.practice=null;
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

  startSkullWaves(variant = 'skulls') {
    const v2 = variant === 'skulls-v2';
    if (this.introducing || this.actor?.phaseFour || this.actor?.phaseFive || (v2 && this.stephen)) return false;
    if (!this.actor) return this.startPracticePhase(variant);
    return !this.scene.swampRun?.blocking &&
      this.testFormation(undefined, v2 ? SKULL_FORMATION_V2 : SKULL_FORMATION);
  }

  testFormation(view = this.scene.cameras.main.worldView, settings = SKULL_FORMATION) {
    if (!this.actor?.queueSkulls(settings, view)) return false;
    this.scene.swampMobs?.editor.setOpen(false);
    return true;
  }

  startFight(afterStart) {
    const run = this.scene.swampRun;
    if (!this.available || run.blocking || this.spiderPreview) return;
    if (this.distanceFromArena() > LICH_COMBAT.leash) {
      this.fight.textContent = 'Approach the Lich to start';
      return;
    }
    if (this.actor || this.introducing) return;
    if (this.intro.start(() => this.startSummoning(afterStart), {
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

  startSummoning(afterStart) {
    this.summoning = new LichFirstSummoning(this.scene, this.sprite, this.intro.reducedMotion);
    this.afterSummoning = afterStart;
    this.fight.textContent = 'Cancel summoning';
    for (const button of this.previewButtons) button.disabled = true;
  }

  finishSummoning() {
    const afterStart = this.afterSummoning;
    const slimeSprite = this.summoning.takeSlime();
    this.summoning.destroy();
    this.summoning = this.afterSummoning = null;
    this.finishReveal(true);
    this.beginCombat(slimeSprite);
    afterStart?.();
  }

  cancelSummoning() {
    if (!this.summoning) return;
    this.summoning.destroy();
    this.summoning = this.afterSummoning = null;
    this.fight.textContent = 'Start combat test';
    for (const button of this.previewButtons) button.disabled = false;
    this.finishReveal(false);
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

  beginCombat(slimeSprite) {
    const run = this.scene.swampRun;
    const bout=this.practice?.bout??run.bout;
    if(this.practice)bout.started=true;
    this.reset();
    this.actor = createLichCombat(bout,run.terrain);
    if (this.distanceFromArena()>LICH_COMBAT.attack.reach) this.actor.attackIndex=1;
    bout.enemies.push(this.actor);
    if (slimeSprite) {
      const actor = createLichMiniSlime(bout, run.terrain, {x: slimeSprite.x, y: slimeSprite.y});
      this.miniSlime = {actor, sprite: slimeSprite};
      bout.enemies.push(actor);
    }
    this.effects = new LichAttackEffects(this.scene);
    this.actor.onShotImpact=(point,depth)=>this.effects.impact(point,depth);
    this.actor.onWardBlock=()=>this.effects.block();
    for (const button of this.previewButtons) button.disabled = true;
    this.fight.textContent = 'End combat test';
  }

  reactionSprite(actor) {
    if (!actor) return null;
    const spider = this.spiderInArena;
    if (actor === spider?.fighter) return spider.sprite;
    if (actor === this.actor) return this.sprite;
    if (actor === this.stephen?.actor) return this.stephen.view.body;
    if (this.batViews.has(actor)) return this.batViews.get(actor).body;
    return actor === this.miniSlime?.actor ? this.miniSlime.sprite : null;
  }

  removeMiniSlime({dissolve = false} = {}) {
    if (!this.miniSlime) return;
    const {actor, sprite} = this.miniSlime;
    const {bout, enemy} = actor;
    if (dissolve && enemy.hp) {
      this.slimeDeparture = new SheetSequence(this.scene, [
        {sheet: 'pfx-spawn', at: 0, ms: 460, scale: .32, tint: 0xc892ff, fade: true},
        {sheet: 'spark', at: 0, ms: 260, scale: .25, tint: 0xbaf4ff, fade: true},
      ], enemy, this.sprite, 1);
    }
    actor.stop();
    bout.enemies = bout.enemies.filter(enemy => enemy !== actor);
    (this.practice?.reactions ?? this.scene.swampRun.reactions).clearStatuses(sprite);
    sprite.destroy();
    this.miniSlime = null;
  }

  updateMiniSlime() {
    if (!this.miniSlime) return;
    const {actor, sprite} = this.miniSlime;
    const {enemy} = actor;
    if (!enemy.hp && actor.elapsed >= actor.deathMs) {
      this.removeMiniSlime();
      return;
    }
    sprite.setPosition(enemy.x, enemy.y).setDepth(enemy.y);
    sprite.setFrame(swampMiniSlimeFrame(enemy.poseMs)).setAlpha(enemy.hp ? 1 : 1 - actor.elapsed / actor.deathMs);
  }

  startPhaseCutIn() {
    const {actor, scene} = this;
    const {cutIn,departure} = actor.pendingPhase;
    const {player, swampRun} = scene;
    player.setVelocity(0, 0).setFacing(player.facing, false);
    swampRun.casts.interrupt();
    actor.stop();
    actor.stunMs = 0;
    actor.burning = null;
    (this.practice?.reactions ?? swampRun.reactions).clear(this.sprite);
    this.effects.draw(actor, null, player);
    this.removeMiniSlime({dissolve: true});
    if (departure === 'stephen') {
      const chair = this.detachStephen();
      if (chair) this.stephenScene = new LichStephenDeparture(scene,chair,this.sprite,this.intro.reducedMotion);
      else this.startPhaseFourIntro();
    } else {
      this.openPhaseCutIn(cutIn);
      this.play('idle_' + actor.direction);
    }
    this.formationButton.disabled = true;
  }

  openPhaseCutIn(cutIn) {
    const {scene} = this;
    this.cutIn = new LichPhaseCutIn(scene.game.canvas.parentElement, LICH_CUT_INS[cutIn],
      this.phaseArt.get(cutIn), this.intro.reducedMotion);
    this.phaseAlpha = {player: scene.player.alpha, lich: this.sprite.alpha};
  }

  updatePhaseCutIn(delta) {
    const {cutIn, scene} = this;
    const {player, cameras} = scene;
    const {veil, done} = cutIn.update(delta);
    this.slimeDeparture?.update(cutIn.age);
    player.setAlpha(this.phaseAlpha.player * (1 - veil));
    this.sprite.setAlpha(this.phaseAlpha.lich * (1 - veil));
    if (cutIn.config.repositionAt != null && cutIn.age >= cutIn.config.repositionAt) this.stagePhase();
    if (this.phaseCamera) {
      const {fromX, fromY, to} = this.phaseCamera;
      const t = Math.min(1, (cutIn.age - cutIn.config.repositionAt) / 600);
      const ease = 1 - (1 - t) ** 2;
      cameras.main.setFollowOffset(fromX + (to.x - fromX) * ease, fromY + (to.y - fromY) * ease);
    }
    player.updateCombatHudPosition();
    if (done) this.finishPhaseCutIn();
  }

  stagePhase() {
    if (this.phaseCamera) return;
    const {player, cameras} = this.scene;
    const {x, y} = player;
    Object.assign(this.actor.enemy, LICH_HOME);
    this.sprite.setPosition(LICH_HOME.x, LICH_HOME.y).setDepth(LICH_HOME.y);
    this.stageReveal();
    this.actor.direction = player.x < this.sprite.x ? 'left' : 'right';
    this.phaseCamera = {
      fromX: this.staging.follow.x + player.x - x, fromY: this.staging.follow.y + player.y - y,
      to: cameras.main.followOffset.clone(),
    };
  }

  finishPhaseCutIn() {
    const {config} = this.cutIn;
    const {cutIn, summon} = this.actor.pendingPhase;
    if (this.phaseCamera) {
      const {to} = this.phaseCamera;
      this.scene.cameras.main.setFollowOffset(to.x, to.y);
    }
    this.clearPhaseCutIn();
    if (config === LICH_CUT_INS[cutIn] && summon === 'cat') {
      this.phaseSummoning = new LichCatSummoning(this.scene, this.sprite, this.intro.reducedMotion);
    } else if (summon === 'stephen') {
      const {enemy,bout}=this.actor;
      if (!bout.space.trace(STEPHEN.lichPost,STEPHEN.lichPost,12).blocked) Object.assign(enemy,STEPHEN.lichPost);
      this.sprite.setPosition(enemy.x,enemy.y).setDepth(enemy.y);
      this.stephenScene = new LichStephenSummoning(this.scene,this.sprite,this.intro.reducedMotion);
    } else {
      this.actor.finishPhase();
      this.scene.swampRun.updateSkillHud();
    }
  }

  finishStephenScene() {
    const departing=this.actor.pendingPhase.departure==='stephen';
    if (!departing) {
      const {view,point}=this.stephenScene.takeChair();
      const actor=createStephenCombat(this.actor.bout,point,this.actor);
      actor.bout.enemies.push(actor);
      this.stephen={actor,view,dialogue:new StephenCombatDialogue(this.scene)};
      view.draw(point,actor.heading,actor.phase);
      view.drawArmor(actor);
    }
    this.stephenScene.destroy();
    this.stephenScene=null;
    if(departing)this.startPhaseFourIntro();
    else this.actor.finishPhase();
    this.scene.swampRun.updateSkillHud();
  }

  startPhaseFourIntro() {
    this.actor.combatSuspended=this.actor.bout.suspended=true;
    const {player}=this.scene;
    player.setVelocity(0,0).setFacing(player.facing,false);
    this.phaseFourIntro=new LichPhaseFourIntro(this.scene,this.sprite,this.intro.reducedMotion);
  }

  finishPhaseFourIntro() {
    this.phaseFourIntro.destroy();
    this.phaseFourIntro=null;
    Object.assign(this.actor.enemy,LICH_HOME);
    this.actor.beginPhaseFour();
    this.phaseFourDialogue=new LichPhaseFourDialogue(this.scene);
    this.scene.swampRun.updateSkillHud();
  }

  startPhaseFive() {
    const { actor, scene, sprite } = this;
    actor.phaseFour = null;
    actor.phaseIndex = LICH_COMBAT.phases.length;
    Object.assign(actor.enemy, LICH_HOME);
    sprite.setPosition(LICH_HOME.x, LICH_HOME.y).setDepth(LICH_HOME.y);
    scene.player.setVelocity(0, 0).setFacing(scene.player.facing, false);
    scene.swampRun.casts.interrupt();
    actor.phaseFive = new LichPhaseFive(scene, actor, sprite, this.intro.reducedMotion);
  }

  syncBatViews(dt,bats) {
    const reactions=this.practice?.reactions??this.scene.swampRun?.reactions;
    for (const [bat,view] of this.batViews) {
      if(bats.includes(bat))continue;
      reactions?.clear(view.body);
      view.destroy();
      this.batViews.delete(bat);
    }
    for (const bat of bats) {
      if(!this.batViews.has(bat))this.batViews.set(bat,new LichBatView(this.scene,bat));
      this.batViews.get(bat).update(dt,bat);
    }
  }

  detachStephen() {
    if (!this.stephen) return null;
    const chair=this.stephen;
    const {actor,view,dialogue}=chair;
    this.actor.visualLift=0;
    this.effects.clearHover();
    this.sprite.setPosition(this.actor.enemy.x,this.actor.enemy.y).setDepth(this.actor.enemy.y);
    actor.stop();
    view.clearDrive();
    dialogue.destroy();
    actor.bout.enemies=actor.bout.enemies.filter(enemy=>enemy!==actor);
    (this.practice?.reactions ?? this.scene.swampRun.reactions).clear(view.body);
    this.stephen=null;
    return chair;
  }

  updateStephen(dt) {
    if (!this.stephen) return;
    const {actor,view,dialogue}=this.stephen;
    const {enemy,heading,phase,elapsed}=actor;
    view.draw(enemy,heading,phase,elapsed,phase==='aim'?actor.aimEnd:undefined,
      actor.aimThreat?STEPHEN.dangerAimMs:STEPHEN.aimMs,actor.aimThreat,actor.strongImpact,actor.unstable);
    view.drive.drawFire(actor.firePatches,actor.fireTime);
    view.drawArmor(actor);
    dialogue.update(dt,actor,this.sprite);
  }

  finishPhaseSummoning() {
    const sprite = this.phaseSummoning.takeCat();
    if (sprite) this.cat = new LichArenaCat(sprite, this.scene.swampRun.terrain);
    this.phaseSummoning.destroy();
    this.phaseSummoning = null;
    this.finishReveal(true);
    this.openPhaseCutIn(this.actor.pendingPhase.afterSummon);
  }

  clearPhaseCutIn() {
    if (!this.cutIn) return;
    this.cutIn.destroy();
    this.slimeDeparture?.destroy();
    this.scene.player.setAlpha(this.phaseAlpha.player);
    this.sprite.setAlpha(this.phaseAlpha.lich);
    this.cutIn = this.slimeDeparture = this.phaseAlpha = this.phaseCamera = null;
  }

  distanceFromArena() {
    const {x,y}=this.scene.player;
    return Math.hypot(x-LICH_HOME.x,y-LICH_HOME.y);
  }

  endFight() {
    if(this.practice)this.leavePractice();
    else this.clearEncounter();
  }

  clearEncounter() {
    this.actor?.phaseFive?.destroy();
    this.spiderPreview?.destroy();
    this.spiderPreview = null;
    this.intro.close({restoreFocus:false,notifyCancel:false});
    this.cancelSummoning();
    this.phaseFourIntro?.destroy();
    this.phaseFourIntro=null;
    this.phaseFourDialogue?.destroy();
    this.phaseFourDialogue=null;
    this.syncBatViews(0,[]);
    this.clearPhaseCutIn();
    this.phaseSummoning?.destroy();
    this.cat?.destroy();
    this.phaseSummoning = this.cat = null;
    this.stephenScene?.destroy();
    this.stephenScene=null;
    this.detachStephen()?.view.destroy();
    this.finishReveal(false);
    if (!this.actor) return;
    const {bout}=this.actor;
    bout.suspended=false;
    this.removeMiniSlime();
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

  updateCombat(delta) {
    if (this.spiderPreview && !this.practice.bout.playerHp) {
      this.leavePractice();
      return;
    }
    if (this.staging) {
      this.scene.player.updateCombatHudPosition();
    }
    if (this.summoning) {
      if (this.summoning.update(delta)) this.finishSummoning();
      return;
    }
    const a=this.actor;
    if (!a) return;
    if (a.shouldEndEncounter(this.scene.player, Boolean(this.practice))) {
      this.endFight();
      return;
    }
    if(this.phaseFourIntro){
      if(this.phaseFourIntro.update(delta))this.finishPhaseFourIntro();
      return;
    }
    if (a.phaseFive?.state === 'intro') {
      a.phaseFive.update(Math.min(delta, 50));
      return;
    }
    if (a.pendingPhase) {
      if (this.phaseSummoning) {
        if (this.phaseSummoning.update(delta)) this.finishPhaseSummoning();
      } else {
        if (!this.cutIn && !this.stephenScene) this.startPhaseCutIn();
        if (this.stephenScene?.update(delta)) this.finishStephenScene();
        else if (this.cutIn) this.updatePhaseCutIn(delta);
      }
      return;
    }
    this.updateMiniSlime();
    this.cat?.update(delta);
    const camera=this.scene.cameras.main;
    if(a.phaseFour){
      const dt=Math.min(delta,50);
      if(!this.scene.swampRun.blocking&&this.scene.input.enabled){
        const {player}=this.scene;
        a.phaseFour.update(dt,player,summoningView(camera,player));
      }
      this.syncBatViews(dt,a.phaseFour.bats);
      if(a.phaseFour.state==='complete'&&this.phaseFourDialogue){
        this.phaseFourDialogue.destroy();
        this.phaseFourDialogue=null;
        this.startPhaseFive();
        return;
      }
      this.phaseFourDialogue?.update(a.phaseFour,a.enemy);
    }else a.updateSkullPressure(delta,camera.worldView);
    const {enemy}=a;
    this.formationButton.disabled=Boolean(a.formation||a.phaseFour||a.phaseFive)||!enemy.hp;
    const hovering = a.phaseFive ? Number(a.phaseFive.state !== 'complete') * 2 : this.stephen?.actor.armorRemaining;
    a.visualLift = hovering != null ? this.effects.updateHover(hovering, delta) : 0;
    this.sprite.setPosition(enemy.x,enemy.y-a.visualLift).setDepth(enemy.y);
    if (!this.scene.swampRun.blocking && this.scene.input.enabled) a.phaseFive?.update(Math.min(delta, 50));
    const {attack}=a;
    this.updateStephen(delta);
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
    else { this.endFight(); this.sprite.stop(); }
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
