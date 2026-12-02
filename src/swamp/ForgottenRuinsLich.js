import { createLichLordSprite } from './lichLordArt.js';
import { createLichCombat, LICH_COMBAT, LICH_HOME, lichFrame } from './lichCombat.js';
import { LichAttackEffects } from './LichAttackEffects.js';

const phaseShift = 'lich_lord_phase2_phase_shift_down';

export class ForgottenRuinsLich {
  constructor(scene, editorControls) {
    this.scene = scene;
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
    this.controls.append(info);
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

  startFight() {
    const run = this.scene.swampRun;
    if (!run?.run.canEnterRuins || run.blocking) return;
    if (this.distanceFromArena() > LICH_COMBAT.leash) {
      this.fight.textContent = 'Approach the Lich to start';
      return;
    }
    this.reset();
    this.actor = createLichCombat(run.bout,run.terrain);
    if (this.distanceFromArena()>LICH_COMBAT.attack.reach) this.actor.attackIndex=1;
    run.bout.enemies.push(this.actor);
    this.effects = new LichAttackEffects(this.scene);
    this.actor.onShotImpact=(point,depth)=>this.effects.impact(point,depth);
    for (const button of this.previewButtons) button.disabled = true;
    this.fight.textContent = 'End combat test';
    this.scene.swampMobs?.editor.setOpen(false);
  }

  distanceFromArena() {
    const {x,y}=this.scene.player;
    return Math.hypot(x-LICH_HOME.x,y-LICH_HOME.y);
  }

  endFight() {
    if (!this.actor) return;
    const {bout}=this.actor;
    bout.enemies=bout.enemies.filter(actor=>actor!==this.actor);
    this.scene.swampRun?.reactions.clear(this.sprite);
    this.actor.stop();
    this.actor=null;
    this.effects.destroy();
    this.effects=null;
    for (const button of this.previewButtons) button.disabled=false;
    this.fight.textContent='Start combat test';
    this.sprite.setPosition(LICH_HOME.x,LICH_HOME.y).setDepth(LICH_HOME.y);
    this.reset();
  }

  updateCombat() {
    const a=this.actor;
    if (!a) return;
    if (!a.bout.playerHp || !a.bout.enemies.includes(a) || this.distanceFromArena()>LICH_COMBAT.leash) {
      this.endFight();
      return;
    }
    const {enemy,attack}=a;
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
    else { this.endFight(); this.sprite.stop(); }
  }

  destroy() {
    this.endFight();
    this.controls.remove();
    this.sprite.destroy();
  }
}
