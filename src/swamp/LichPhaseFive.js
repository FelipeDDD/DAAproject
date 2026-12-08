import { WorldPrompt } from '../ui/WorldPrompt.js';
import { preloadLabSheets, SheetSequence } from '../vfx/lab/SheetSequence.js';
import { GiantSpiderPreview } from './GiantSpiderPreview.js';
import { SPIDER_AI } from './GiantSpiderAI.js';
import { SPIDER_ATTACKS, traceSpiderGround } from './GiantSpiderAttacks.js';
import { ruinsColumnCenters } from './SpiderColumnIntercept.js';

export const LICH_PHASE_FIVE = {
  hp: SPIDER_AI.hp,
  spectralInterval: [5000, 7000],
  spectralReach: 195,
  rage: { threshold: .40, duration: 3600, speed: 175, biteDamage: 20, biteWindup: 520 },
};

const intro = [
  ['WAIT A MINUTE...', 1500],
  ["YOU'VE GOT TO BE KIDDING ME.", 1800],
  ['THIS ENTIRE TIME... MY STAFF WAS IN SAFE MODE?!', 2600],
  ['HA! THERE WE GO!', 1600],
  ['NOW... LET ME SHOW YOU WHAT REAL SUMMONING LOOKS LIKE!', 2900],
];
const staffPowerAt = intro.slice(0, 3).reduce((sum, [, ms]) => sum + ms, 0);
const summonAt = intro.reduce((sum, [, ms]) => sum + ms, 0);
const summonTime = 1250;
const spiderRevealAt = 650;
const combatLines = {
  proud: ["FINALLY! A SUMMON THAT ACTUALLY KNOWS WHAT IT'S DOING!", 3900],
  transform: ["OOOH... LOOKS LIKE SOMEONE'S GETTING A LITTLE CRANKY!", 3600],
  enraged: ["THAT'S THE SPIRIT! LET THE RAGE FLOW THROUGH YOU!", 3900],
};

export function phaseFiveIntroLine(age) {
  for (const [text, duration] of intro) {
    if (age < duration) return text;
    age -= duration;
  }
  return '';
}

export function preloadPhaseFiveVisuals(scene, baseUrl) {
  preloadLabSheets(scene, baseUrl, ['pfx-doorway']);
}

function summonPoint(lich, player) {
  const points = [{ x: 1120, y: 982 }, { x: 950, y: 982 }, { x: 1040, y: 1020 },
    { x: 1035, y: 935 }, { x: 1090, y: 952 }];
  const clear = points.filter(point => !traceSpiderGround(lich.bout, point, point, SPIDER_ATTACKS.footRadius).blocked);
  return clear.find(point => Math.hypot(point.x - player.x, point.y - player.y) >= 70) ?? clear[0];
}

export class LichPhaseFive {
  state = 'intro';
  age = 0;

  constructor(scene, lich, sprite, reducedMotion, config = LICH_PHASE_FIVE) {
    Object.assign(this, { scene, lich, sprite, reducedMotion, config });
    const point = this.point = summonPoint(lich, scene.player);
    this.speech = new WorldPrompt(scene, '', { className: 'boss-speech-prompt', clamp: true });
    this.direction = scene.player.x < lich.enemy.x ? 'left' : 'right';
    const staff = { x: lich.enemy.x + (this.direction === 'left' ? -19 : 23), y: lich.enemy.y - 47 };
    this.staffFx = new SheetSequence(scene, [
      { sheet: 'spark', at: 1850, ms: 310, scale: .32, tint: 0xd7b6ff, fade: true },
      { sheet: 'spark', at: 2370, ms: 310, scale: .38, tint: 0xe7d0ff, fade: true },
      { sheet: 'pfx-charge', at: staffPowerAt, ms: 1450, scale: 1.02, tint: 0xd5a2ff, fade: true },
      { sheet: 'pfx-charge', at: summonAt - 1550, ms: 1700, scale: 1.35, tint: 0xffcf89, fade: true },
      { sheet: 'spark', at: summonAt - 130, ms: 380, scale: .85, tint: 0xffe6be, fade: true },
    ], staff, staff, 1);
    if (point) this.summonFx = new SheetSequence(scene, [
      { sheet: 'pfx-runes', at: 0, ms: 1010, scale: 1.72, tint: 0xe9c48b, fade: true, floor: true },
      { sheet: 'pfx-doorway', at: 130, ms: 1030, scale: 1.34, tint: 0xc98dff, fade: true, floor: true },
      { sheet: 'pfx-spawn', at: 330, ms: 730, scale: 1.58, tint: 0xe6b8ff, fade: true, opacity: .8 },
      { sheet: 'quake', at: spiderRevealAt + 130, ms: 360, scale: .86, tint: 0xd8ad91, fade: true, floor: true },
      { sheet: 'smoke', at: spiderRevealAt + 160, ms: 425, scale: 1.2, tint: 0xb69bc7, fade: true, opacity: .62 },
    ], point, point, 1);
    lich.stop();
    lich.bout.suspended = true;
  }

  finishIntro() {
    this.staffFx.destroy();
    this.summonFx?.destroy();
    this.showSpeech('');
    const { lich, scene, point } = this;
    lich.bout.suspended = false;
    if (!point) { this.finish(); return; }
    this.spider ??= new GiantSpiderPreview(scene, lich.bout, point);
    this.spider.sprite.setAlpha(1);
    this.spider.setAI(true, {
      hp: this.config.hp,
      canStartAttack: kind => kind === 'bite' || (!lich.attack && !lich.shots.length),
      limitDamage: damage => this.limitSpiderDamage(damage),
      columns: ruinsColumnCenters(scene.source),
      onColumnIntercept: () => { this.spiderReactionMs ??= 1000; },
    });
    this.enterCombat();
  }

  limitSpiderDamage(damage) {
    if (this.state !== 'combat') return 0;
    if (this.enraged) return damage;
    const fighter = this.spider.fighter;
    const floor = Math.ceil(fighter.spec.maxHp * this.config.rage.threshold);
    if (fighter.enemy.hp - damage > floor) return damage;
    this.transform();
    return Math.max(0, fighter.enemy.hp - floor);
  }

  transform() {
    const { fighter, attacks } = this.spider;
    // An interrupted vault can be over solid geometry; return to its clear takeoff.
    if (attacks.attack?.phase === 'flight') attacks.point = { ...attacks.attack.from };
    fighter.stop();
    fighter.clearFollowUp();
    fighter.syncBody();
    fighter.moving = false;
    fighter.combatSuspended = true;
    fighter.burning = fighter.slow = null;
    fighter.stunMs = 0;
    this.lich.stop();
    this.state = 'transform';
    this.age = 0;
    this.spider.rageProgress = 0;
    this.spider.rageMotion = !this.reducedMotion;
    const point = fighter.enemy;
    this.rageFx = new SheetSequence(this.scene, [
      { sheet: 'pfx-runes', at: 0, ms: 1650, scale: 1.35, tint: 0xf05e5f, fade: true },
      { sheet: 'pfx-charge', at: 300, ms: 2100, scale: 1.4, tint: 0xff434c, fade: true },
      { sheet: 'pfx-spawn', at: this.config.rage.duration - 880, ms: 800, scale: 1.15, tint: 0xff513b, fade: true },
    ], point, point, 1);
    this.say(combatLines.transform);
  }

  finishTransform() {
    const { fighter, attacks } = this.spider;
    const { speed, biteDamage, biteWindup } = this.config.rage;
    this.enraged = true;
    this.spider.rageProgress = 1;
    this.rageFx.destroy();
    this.rageFx = null;
    fighter.speed = speed;
    fighter.combatSuspended = false;
    fighter.availableAt = fighter.clock + SPIDER_AI.openingMs;
    attacks.config = { ...attacks.config, bite: { ...attacks.config.bite, damage: biteDamage, windup: biteWindup } };
    this.enterCombat();
    this.say(combatLines.enraged);
  }

  enterCombat() {
    this.state = 'combat';
    this.age = 0;
    this.setSpectralDelay();
  }

  setSpectralDelay() {
    const [min, max] = this.config.spectralInterval;
    this.spectralDelay = min + (max - min) * this.lich.bout.aiRandom();
  }

  canCast(player) {
    if (this.state !== 'combat' || this.spectralDelay > 0) return false;
    const { fighter, attacks } = this.spider;
    return fighter.enemy.hp && !attacks.busy && !fighter.followUp && !fighter.columnIntercept?.plan && !fighter.webNear(player, 16) &&
      this.lich.bout.speedFactor >= 1 && this.lich.canContact(player);
  }

  say([text, duration]) {
    this.line = text;
    this.lineTime = duration;
  }

  showSpeech(text) {
    if (this.speech.root.textContent !== text) this.speech.setText(text);
    this.speech.setPosition(this.sprite.x, this.sprite.y - 91).setVisible(Boolean(text));
  }

  update(dt) {
    if (this.state === 'complete') return;
    this.age += dt;
    if (this.state === 'intro') {
      this.showSpeech(phaseFiveIntroLine(this.age));
      this.staffFx.update(this.age);
      this.summonFx?.update(this.age - summonAt);
      if (this.point && this.age >= summonAt + spiderRevealAt) {
        this.spider ??= new GiantSpiderPreview(this.scene, this.lich.bout, this.point);
        this.spider.sprite.setAlpha(Math.min(1, (this.age - summonAt - spiderRevealAt) / 420));
      }
      if (this.age >= summonAt + summonTime) { this.finishIntro(); return; }
      const tapping = this.age >= 1800 && this.age < 2850;
      this.sprite.anims.stop();
      this.sprite.setTexture('lich_lord_special_' + this.direction,
        this.age >= 9180 ? (this.age >= summonAt ? 5 : 2) : tapping && !this.reducedMotion ? 1 + Math.floor(this.age / 170) % 2 : 0);
      return;
    }
    if (this.state === 'combat') {
      if (!this.spider.fighter.enemy.hp) { this.finish(); return; }
      this.spectralDelay = Math.max(0, this.spectralDelay - dt);
      if (!this.enraged && !this.proud && this.age >= 2200 && this.spider.attacks.attack) {
        this.proud = true;
        this.say(combatLines.proud);
      }
    }
    if (this.state === 'transform') {
      this.spider.rageProgress = Math.min(1, this.age / this.config.rage.duration);
      this.rageFx.update(this.age);
      if (this.spider.rageProgress === 1) this.finishTransform();
    }
    this.spider?.update(dt);
    this.updateSpiderReaction(dt);
    this.lineTime = Math.max(0, (this.lineTime ?? 0) - dt);
    this.showSpeech(this.lineTime ? this.line : '');
  }

  updateSpiderReaction(dt) {
    if (this.spiderReactionMs > 0) this.spiderReactionMs = Math.max(0, this.spiderReactionMs - dt);
    const visible = this.state === 'combat' && this.spider && this.spiderReactionMs > 0;
    if (visible) {
      this.spiderSpeech ??= new WorldPrompt(this.scene, '^^', { className: 'boss-speech-prompt spider-reaction-prompt' });
      this.spiderSpeech.setPosition(this.spider.sprite.x, this.spider.sprite.y - 83);
      if (!this.spiderSpeech.requestedVisible) this.spiderSpeech.setVisible(true);
    } else if (this.spiderSpeech?.requestedVisible) this.spiderSpeech.setVisible(false);
  }

  finish() {
    this.state = 'complete';
    this.lich.stop();
    this.showSpeech('');
    this.removeSpider();
  }

  removeSpider() {
    this.spiderSpeech?.destroy();
    this.spiderSpeech = null;
    if (!this.spider) return;
    const reactions = this.scene.ruinsLich.practice?.reactions ?? this.scene.swampRun.reactions;
    reactions.clear(this.spider.sprite);
    this.spider.destroy();
    this.spider = null;
  }

  destroy() {
    this.staffFx.destroy();
    this.summonFx?.destroy();
    this.rageFx?.destroy();
    this.removeSpider();
    this.speech.destroy();
  }
}
