import { WorldPrompt } from '../ui/WorldPrompt.js';
import { SheetSequence } from '../vfx/lab/SheetSequence.js';
import { bowed, rng, zigzag } from '../vfx/lab/vendor/pixelfx/fx/lightning/_lib.js';
import { firstSummoningPoint, summoningSheet, summoningStaffPoint, summoningView } from './LichFirstSummoning.js';
import { showCatRest, swampCatVisual } from './SwampCritterPreview.js';

export const CAT_SUMMONING = {
  announcementEnd: 3600, ringsAt: 530, stormAt: 3100, convergeAt: 7580, shakeAt: 8770,
  releaseAt: 9200, catAt: 9800, reactionAt: 10750, reactionEnd: 12450,
  commandAt: 12850, commandEnd: 15100, endAt: 16000,
};

const timing = CAT_SUMMONING;
const purple = 0xc476ff;
const violet = 0x8c4de2;
const cyan = 0x8be4f3;
const nearest = 1; // Phaser.Textures.FilterMode.NEAREST
const shakeMs = 540;
const tau = Math.PI * 2;
const unit = value => Math.max(0, Math.min(1, value));
const lerp = (a, b, t) => a + (b - a) * t;
const pale = 0xe9bcff;
const restFrame = 0; // The first front-facing pose has both forepaws down.
const strikeTimes = [3400, 4540, 5480, 6310, 7070, 7730, 8240, 8730];

export function catSummoningState(age) {
  const {announcementEnd, catAt, reactionAt, reactionEnd, commandAt, commandEnd, endAt} = timing;
  return {
    line: age < announcementEnd ? 'ARISE, MY MOST FEARSOME SERVANT! OBEY YOUR MASTER!'
      : age >= reactionAt && age < reactionEnd ? '...OH, NOT YOU AGAIN.'
      : age >= commandAt && age < commandEnd ? 'I SAID ATTACK HIM! NOT CLEAN YOURSELF!' : '',
    catVisible: age >= catAt,
    done: age >= endAt,
  };
}

function strokeBolt(graphics, paths, width, opacity, color) {
  for (const {pts, w} of paths) {
    graphics.lineStyle(width * 3 * w, violet, opacity * .24).strokePoints(pts);
    graphics.lineStyle(width * w, color, opacity * .91).strokePoints(pts);
  }
}

function graphicsPaths(paths) {
  return paths.map(({pts, w}) => ({w, pts: pts.map(([x, y]) => ({x, y}))}));
}

function ellipsePoint(center, radius, angle) {
  return {x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius * .43};
}

export class LichCatSummoning {
  constructor(scene, lich, reducedMotion) {
    Object.assign(this, {scene, lich, reducedMotion, age: 0});
    const {player, swampRun, cameras} = scene;
    this.direction = player.x < lich.x ? 'left' : 'right';
    const view = summoningView(cameras.main, player);
    this.point = firstSummoningPoint(lich, player, swampRun.terrain, view);
    this.focus = this.point ?? {x: lich.x, y: lich.y};
    this.speech = new WorldPrompt(scene, '', {className: 'boss-speech-prompt', clamp: true});
    this.speech.setPosition(lich.x, lich.y - lich.displayHeight * lich.originY - 8);

    this.floor = scene.add.graphics().setDepth(-.4);
    this.sky = scene.add.graphics().setDepth(lich.y - .2);
    this.runes = [purple, cyan].map((color, i) =>
      summoningSheet(scene, 'pfx-runes', lich.x, lich.y, -.39 + i * .01).setTint(color));
    this.charge = summoningSheet(scene, 'pfx-charge', lich.x, lich.y, lich.y + 2)
      .setOrigin(58 / 104, 50 / 81).setTint(0xdfb2ff);
    const cloudY = Math.max(view.top + 52, lich.y - 117);
    this.clouds = [-63, 76].map((dx, i) =>
      summoningSheet(scene, 'smoke', lich.x + dx, cloudY - i * 7, lich.y - .3)
        .setScale(3.2, 1.32).setTint(i ? 0x9675d0 : 0x996cbd).setFlipX(Boolean(i)));

    this.risingSparks = new SheetSequence(scene, [
      {sheet: 'pfx-spores', at: 1100, ms: 7850, scale: .58, offset: [-92, 24], drift: [50, -37]},
      {sheet: 'pfx-spores', at: 2050, ms: 7040, scale: .64, offset: [85, 20], drift: [-48, -42]},
      {sheet: 'pfx-spores', at: 4050, ms: 5100, scale: .53, offset: [-45, -10], drift: [29, -23]},
    ].map(clip => ({...clip, frames: [.28, .76], cycles: 4, opacity: .44, tint: 0xcc9eff, fade: true})),
    lich, lich, nearest);

    this.burst = new SheetSequence(scene, [
      {sheet: 'pfx-spawn', at: 0, ms: 600, frames: [.19, .56], scale: .94, tint: 0xce8aff, opacity: .84, fade: true},
      {sheet: 'smoke', at: 35, ms: 760, scale: 1.18, tint: 0x9c6ed0, offset: [-15, 2], drift: [-22, -9], opacity: .62, fade: true},
      {sheet: 'smoke', at: 55, ms: 680, scale: .95, tint: 0xa39dde, offset: [11, -7], drift: [21, -13], opacity: .58, fade: true},
      {sheet: 'pfx-spawn', at: 580, ms: 430, scale: .26, tint: cyan, opacity: .63, frames: [.24, .58], fade: true},
      {sheet: 'spark', at: 615, ms: 290, scale: .43, tint: cyan, offset: [0, -8], fade: true},
    ], this.focus, lich, nearest);
    if (this.point) {
      const {x, y} = this.point;
      const {texture, origin, scale} = swampCatVisual;
      this.cat = scene.add.sprite(x, y, texture, restFrame)
        .setOrigin(...origin).setScale(scale).setDepth(y).setVisible(false);
    }

    lich.anims.stop();
    this.update(0);
  }

  update(delta) {
    const previousAge = this.age;
    this.age += Math.min(delta, 50);
    const state = catSummoningState(this.age);
    if (state.done) return true;
    if (state.line !== this.speech.root.textContent) this.speech.setText(state.line).setVisible(Boolean(state.line));
    else if (state.line) this.speech.update();

    const {shakeAt, releaseAt} = timing;
    if (!this.reducedMotion && previousAge < shakeAt && this.age >= shakeAt) {
      this.scene.cameras.main.shake(shakeMs, .0055);
      this.shookCamera = true;
    }
    const frame = this.age < releaseAt ? Math.min(2, Math.floor(this.age / 350))
      : Math.min(5, 3 + Math.floor((this.age - releaseAt) / 100));
    if (this.age >= releaseAt + 420) this.lich.play('lich_lord_idle_' + this.direction, true);
    else this.lich.setTexture('lich_lord_special_' + this.direction, frame);

    this.drawMagic(summoningStaffPoint(this.lich, this.direction, frame));
    this.risingSparks.update(this.age);
    this.burst.update(this.age - releaseAt);
    this.cat?.setVisible(state.catVisible);
    if (this.age >= timing.commandAt) showCatRest(this.cat, 'groom', this.age - timing.commandAt);
    return false;
  }

  drawMagic(staff) {
    const {age, lich, focus} = this;
    const {ringsAt, stormAt, convergeAt, releaseAt} = timing;
    const floor = this.floor.clear(), sky = this.sky.clear();
    const power = unit(age / releaseAt);
    const collapse = unit((age - convergeAt) / (releaseAt - convergeAt)) ** 1.6;
    const storm = unit((age - stormAt) / 750) * (1 - unit((age - releaseAt) / 390));
    const aura = unit((age - ringsAt) / 760) * (1 - collapse);
    const center = {x: lerp(lich.x, focus.x, collapse), y: lerp(lich.y, focus.y, collapse)};
    const radius = (83 + 32 * power) * (1 - .84 * collapse);
    this.charge.setPosition(staff.x, staff.y).setVisible(age < releaseAt)
      .setFrame(8 + Math.floor(age / 64) % 18)
      .setScale(.24 + .88 * power ** 1.6).setAlpha(.38 + .47 * power);
    this.clouds.forEach((cloud, i) => cloud.setVisible(storm > 0)
      .setFrame(5 + Math.floor(age / (128 + i * 21)) % 6).setAlpha(storm * (.46 + .12 * power)));
    this.runes.forEach((ring, i) => {
      const frame = Math.floor(age / (i ? 96 : 67)) % 51;
      ring.setVisible(aura > 0).setPosition(center.x, center.y)
        .setFrame(i ? 64 - frame : 14 + frame)
        .setScale((i ? 1.04 : 1.76) * (1 + .26 * power) * (1 - .8 * collapse))
        .setAlpha(aura * (i ? .58 : .76));
    });

    if (aura > 0) {
      floor.lineStyle(2.2, violet, aura * .56).strokeEllipse(center.x, center.y, 2 * radius, .86 * radius)
        .lineStyle(1.05, purple, aura * .81).strokeEllipse(center.x, center.y, 1.94 * radius, .83 * radius);
      const pulse = (age / 950) % 1;
      const wave = radius * (.57 + .46 * pulse);
      floor.lineStyle(2, cyan, .53 * aura * (1 - pulse))
        .strokeEllipse(center.x, center.y, 2 * wave, wave * (.78 + .14 * pulse));
      for (let i = 0; i < 16; i++) {
        const angle = i * tau / 16 - age / 1920;
        const a = ellipsePoint(center, radius * .89, angle);
        const b = ellipsePoint(center, radius * .96, angle + (i % 2 ? -.023 : .023));
        floor.lineStyle(i % 4 ? 1.6 : 2.4, i % 4 ? purple : cyan, aura * (.44 + .34 * power))
          .lineBetween(a.x, a.y, b.x, b.y);
      }
      this.drawArcs(floor, sky, center, radius, staff, storm * aura, collapse);
    }
    this.drawStrikes(sky, staff, power);
    const impact = (age - releaseAt) / 560;
    if (impact >= 0 && impact < 1) {
      const wave = 18 + 122 * impact;
      floor.lineStyle(4, violet, .9 * (1 - impact)).strokeEllipse(focus.x, focus.y, wave, .44 * wave)
        .lineStyle(1.5, cyan, .76 * (1 - impact)).strokeEllipse(focus.x, focus.y, .81 * wave, .36 * wave);
    }
  }

  drawArcs(floor, sky, center, radius, staff, opacity, collapse) {
    if (opacity <= 0) return;
    const tick = Math.floor(this.age / (this.reducedMotion ? 270 : 140));
    if (tick !== this.arcTick) {
      this.arcTick = tick;
      const random = rng(tick + 210);
      this.groundArcs = graphicsPaths([0, Math.PI].flatMap(offset => {
        const angle = tick * 1.11 + offset;
        const from = ellipsePoint(center, radius, angle);
        const to = ellipsePoint(center, .49 * radius, angle + .36);
        return bowed(random, from.x, from.y, to.x, to.y, -9, .18, .4).paths;
      }));
      this.staffArc = graphicsPaths(bowed(random, staff.x, staff.y, center.x, center.y - 2, 22, .21, .53).paths);
    }
    strokeBolt(floor, this.groundArcs, 1.5, opacity * .87, cyan);
    if (collapse > 0) strokeBolt(sky, this.staffArc, 2.4, unit(collapse * 3) * .78, pale);
  }

  drawStrikes(sky, staff, power) {
    const index = strikeTimes.findLastIndex(time => time <= this.age);
    if (index < 0) return;
    const fade = unit(1 - (this.age - strikeTimes[index]) / (this.reducedMotion ? 380 : 310));
    if (!fade) return;
    if (index !== this.strikeIndex) {
      this.strikeIndex = index;
      const random = rng(index + 671);
      const cloud = this.clouds[index % this.clouds.length];
      const hitsStaff = index % 3 !== 1;
      const target = hitsStaff ? staff : {x: this.lich.x + (index === 1 ? 83 : -78), y: this.lich.y + 13};
      this.strike = graphicsPaths(zigzag(random, cloud.x, cloud.y - 17, target.x, target.y, .24, .9, 1.25).paths);
    }
    strokeBolt(sky, this.strike, 2.1 + 1.7 * power, fade * (.63 + .35 * power), pale);
  }

  takeCat() {
    const cat = this.cat;
    this.cat = null;
    return cat?.setVisible(true);
  }

  destroy() {
    if (this.shookCamera && this.age < timing.shakeAt + shakeMs) this.scene.cameras.main.shakeEffect.reset();
    this.risingSparks.destroy();
    this.burst.destroy();
    for (const object of [this.speech, this.floor, this.sky, this.charge, ...this.runes, ...this.clouds, this.cat]) {
      object?.destroy();
    }
  }
}
