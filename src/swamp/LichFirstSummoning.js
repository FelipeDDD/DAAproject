import { WorldPrompt } from '../ui/WorldPrompt.js';
import { labSheets } from '../vfx/lab/sheetCatalog.js';
import { preloadLabSheets, SheetSequence } from '../vfx/lab/SheetSequence.js';
import { slimeHopPose } from '../vfx/lab/slimeEnemy.js';
import { bowed, rng } from '../vfx/lab/vendor/pixelfx/fx/lightning/_lib.js';
import { swampMiniSlimeFrame, swampMiniSlimeVisual } from './SwampCritterPreview.js';

export const FIRST_SUMMONING = {
  circleAt: 2300, abyssAt: 4650, convergeAt: 8540, releaseAt: 9100,
  slimeAt: 9560, waitAt: 11560, waitEnd: 12710, reactionAt: 13030,
  replyAt: 14590, endAt: 15240,
};

const staffLine = 'PREPARE TO FACE THE POWER OF MY NEW STAFF!';
const realityLine = 'LET THE VERY FABRIC OF REALITY TREMBLE!';
const abyssLine = 'FROM THE DEPTHS OF THE ABYSS... ARISE, DEVOURER OF WORLDS!';
const reactionLine = 'WHAT THE FUCK IS THAT?!';
const violet = 0xba6bff;
const cyan = 0x7fdefa;
const twoPi = Math.PI * 2;
const clamp = value => Math.max(0, Math.min(1, value));
const lerp = (a, b, t) => a + (b - a) * t;
const duration = FIRST_SUMMONING;
const hopMs = 530;
const slimeIdleFrame = swampMiniSlimeFrame(500);
const nearestFilter = 1; // Phaser.Textures.FilterMode.NEAREST

const staffPixels = {
  left: [[21, 26], [25, 18], [33, 11], [11, 27], [12, 27], [17, 29]],
  right: [[44, 31], [38, 23], [32, 15], [53, 29], [52, 30], [47, 34]],
};

export function preloadFirstSummoning(scene, baseUrl) {
  preloadLabSheets(scene, baseUrl, ['pfx-runes', 'pfx-charge', 'pfx-spawn']);
}

export function firstSummoningState(age) {
  const { circleAt, abyssAt, convergeAt, slimeAt, waitAt, waitEnd, reactionAt, replyAt, endAt } = duration;
  const hopAge = age >= replyAt ? age - replyAt : age - slimeAt;
  return {
    line: age < circleAt ? staffLine : age < abyssAt ? realityLine : age < convergeAt ? abyssLine
      : age >= waitAt && age < waitEnd ? 'WAIT A SECOND...'
      : age >= reactionAt && age < replyAt ? reactionLine : '',
    slimeVisible: age >= slimeAt,
    slimeFrame: hopAge >= 0 && hopAge < hopMs
      ? swampMiniSlimeFrame(lerp(650, slimeHopPose(1) + 260, hopAge / hopMs)) : slimeIdleFrame,
    done: age >= endAt,
  };
}

export function firstSummoningPoint(lich, player, terrain, view) {
  const side = player.x < lich.x ? -1 : 1;
  for (const [dx, dy] of [[35, 40], [0, 44], [-35, 40], [50, 23], [-50, 23], [0, -43]]) {
    const point = { x: lich.x + side * dx, y: lich.y + dy };
    if (point.x < view.left + 18 || point.x > view.right - 18 ||
      point.y < view.top + 22 || point.y > view.bottom - 12) continue;
    if (Math.hypot(point.x - player.x, point.y - player.y) >= 26 &&
      terrain.clear(point) && terrain.sees(lich, point)) return point;
  }
  return null;
}

export function summoningView(camera, player) {
  // Use the staged framing even before the camera has rendered its new position.
  const centerX = player.x - camera.followOffset.x, centerY = player.y - camera.followOffset.y;
  const halfWidth = camera.width / (2 * camera.zoom), halfHeight = camera.height / (2 * camera.zoom);
  return {
    left: centerX - halfWidth, right: centerX + halfWidth, top: centerY - halfHeight, bottom: centerY + halfHeight,
  };
}

export function summoningStaffPoint(lich, direction, frame) {
  const [x, y] = staffPixels[direction][frame];
  return {x: lich.x + (x - 32) * lich.scaleX, y: lich.y + (y - 56) * lich.scaleY};
}

export function summoningSheet(scene, name, x, y, depth) {
  const sheet = labSheets[name];
  return scene.add.image(x, y, 'vfx-lab-sheet-' + name)
    .setOrigin(sheet.anchor[0] / sheet.width, sheet.anchor[1] / sheet.height)
    .setDepth(depth).setVisible(false);
}

export class LichFirstSummoning {
  constructor(scene, lich, reducedMotion) {
    this.scene = scene;
    this.lich = lich;
    this.reducedMotion = reducedMotion;
    this.age = 0;
    const player = scene.player;
    const camera = scene.cameras.main;
    this.direction = player.x < lich.x ? 'left' : 'right';
    this.point = firstSummoningPoint(lich, player, scene.swampRun.terrain, summoningView(camera, player));
    this.focus = this.point ?? { x: lich.x, y: lich.y };
    this.speech = new WorldPrompt(scene, '', {className: 'boss-speech-prompt', clamp: true});
    this.speech.setPosition(lich.x, lich.y - lich.displayHeight * lich.originY - 8);
    this.floor = scene.add.graphics().setDepth(-.4);
    this.runes = summoningSheet(scene, 'pfx-runes', lich.x, lich.y, -.39);
    this.air = scene.add.graphics().setDepth(lich.y + 1);
    this.charge = summoningSheet(scene, 'pfx-charge', lich.x, lich.y, lich.y + 2).setOrigin(58 / 104, 50 / 81);
    this.haze = summoningSheet(scene, 'smoke', lich.x, lich.y + 12, lich.y - 1).setTint(violet);
    if (this.point) {
      const {x, y} = this.point;
      const {texture, origin, scale} = swampMiniSlimeVisual;
      this.slime = scene.add.sprite(x, y, texture, slimeIdleFrame)
        .setOrigin(...origin).setScale(scale).setDepth(y).setVisible(false);
      this.plop = scene.add.text(x + 11, y - 10, 'Plop!', {
        fontFamily: 'Georgia, serif', fontSize: '10px', color: '#c4f4a8', stroke: '#172719', strokeThickness: 2,
      }).setDepth(y + 1).setVisible(false);
    }
    this.burst = new SheetSequence(scene, [
      {sheet: 'pfx-spawn', at: 0, ms: 590, frames: [.24, .58], scale: 1.12, opacity: .8, fade: true},
      {sheet: 'smoke', at: 80, ms: 650, scale: .8, tint: 0xbc96e8, offset: [-10, -5], drift: [-10, -11], fade: true},
      {sheet: 'smoke', at: 115, ms: 570, scale: .65, tint: 0x91cfdf, offset: [11, -4], drift: [9, -8], fade: true},
      {sheet: 'spark', at: 416, ms: 270, scale: .32, tint: 0xbaf38c, offset: [0, -4], fade: true},
    ], this.focus, lich, nearestFilter);
    this.lich.anims.stop();
    this.update(0);
  }

  update(delta) {
    const previousAge = this.age;
    this.age += Math.min(delta, 50);
    const state = firstSummoningState(this.age);
    if (state.done) return true;
    if (state.line !== this.speech.root.textContent) this.speech.setText(state.line).setVisible(Boolean(state.line));
    else if (state.line) this.speech.update();
    if (!this.reducedMotion && previousAge < duration.convergeAt && this.age >= duration.convergeAt) {
      this.scene.cameras.main.shake(420, .003);
      this.shookCamera = true;
    }
    const {releaseAt, slimeAt} = duration;
    const castFrame = this.age < releaseAt ? Math.min(2, Math.floor(this.age / 370))
      : Math.min(5, 3 + Math.floor((this.age - releaseAt) / 110));
    if (this.age >= slimeAt) this.lich.play('lich_lord_idle_' + this.direction, true);
    else this.lich.setTexture('lich_lord_special_' + this.direction, castFrame);
    const staff = summoningStaffPoint(this.lich, this.direction, castFrame);
    this.drawCharge(staff);
    this.burst.update(this.age - releaseAt);
    this.slime?.setFrame(state.slimeFrame).setVisible(state.slimeVisible);
    if (this.plop) {
      const t = (this.age - slimeAt) / 430;
      this.plop.setVisible(t >= 0 && t < 1).setAlpha(1 - clamp(t))
        .setY(this.point.y - 10 - 8 * clamp(t));
    }
    return false;
  }

  drawCharge(staff) {
    const {age, lich, focus} = this;
    const {circleAt, abyssAt, convergeAt, releaseAt} = duration;
    const air = this.air.clear();
    const floor = this.floor.clear();
    const charge = clamp(age / releaseAt);
    const circle = clamp((age - circleAt) / 600);
    const impact = (age - releaseAt) / 420;
    const collapse = clamp((age - convergeAt) / (releaseAt - convergeAt));
    this.charge.setVisible(age < releaseAt).setPosition(staff.x, staff.y)
      .setFrame(7 + Math.floor(age / 65) % 20).setScale(.15 + .45 * charge ** 2)
      .setAlpha((.38 + .54 * charge) * (1 - .55 * collapse));
    this.runes.setVisible(circle > 0 && impact < .65).setFrame(11 + Math.floor(age / 62) % 56)
      .setScale(1.12 + .22 * charge).setAlpha(.82 * circle * (1 - clamp(impact / .65)));
    this.haze.setVisible(age >= abyssAt && impact < .35).setFrame(4 + Math.floor(age / 130) % 5)
      .setScale(.85 + .25 * charge).setAlpha(.23 * clamp((age - abyssAt) / 700) * (1 - clamp(impact / .35)));

    if (circle && age < releaseAt) {
      const radius = 48 + charge * 14;
      if (age >= abyssAt) {
        const pulse = (age / 900) % 1;
        const width = 2 * radius * (.78 + .45 * pulse);
        floor.lineStyle(1.5, cyan, .53 * (1 - pulse) * (1 - collapse)).strokeEllipse(lich.x, lich.y, width, width * .44);
      }
      for (let i = 0; i < 16; i++) {
        const a = i * twoPi / 16 + age / 1130;
        const x = lich.x + Math.cos(a) * radius, y = lich.y + Math.sin(a) * radius * .44;
        floor.lineStyle(1.3, i % 3 ? violet : cyan, circle * (.36 + .37 * charge))
          .lineBetween(x, y, x + Math.cos(a) * 5, y + Math.sin(a) * 2.6);
      }
      const particles = age < abyssAt ? 12 : 24;
      for (let i = 0; i < particles; i++) {
        const t = (age / (970 - charge * 390) + i * .618) % 1;
        const a = i * 2.39996 + age / 730;
        const fromX = lich.x + Math.cos(a) * radius, fromY = lich.y + Math.sin(a) * radius * .44;
        const x = lerp(fromX, lerp(staff.x, focus.x, collapse), t) + Math.sin(t * Math.PI) * Math.cos(a) * 9;
        const y = lerp(fromY, lerp(staff.y, focus.y, collapse), t) - Math.sin(t * Math.PI) * 22;
        air.fillStyle(i % 3 ? violet : cyan, Math.sin(t * Math.PI) * circle * (.48 + .42 * charge))
          .fillCircle(x, y, 1 + .85 * charge);
      }
    }

    if (age >= abyssAt && age < releaseAt) this.drawArcs(staff, collapse);
    if (impact >= 0 && impact < 1) {
      const size = 14 + 98 * impact;
      floor.lineStyle(2, violet, .9 * (1 - impact)).strokeEllipse(focus.x, focus.y, size, size * .5)
        .lineStyle(1, cyan, .75 * (1 - impact)).strokeEllipse(focus.x, focus.y, size * .8, size * .4);
      air.fillStyle(0xabd6ff, .42 * (1 - impact) ** 3).fillCircle(focus.x, focus.y - 8, 8 + 22 * impact);
    }
  }

  drawArcs(staff, collapse) {
    const tick = Math.floor(this.age / (this.reducedMotion ? 200 : 96));
    if (this.arcTick !== tick) {
      this.arcTick = tick;
      const random = rng(tick + 41);
      this.arcs = Array.from({length: collapse > .1 ? 4 : 2 + tick % 2}, (_, i) => {
        const a = tick * 1.27 + i * twoPi / 4;
        const x = lerp(this.lich.x + Math.cos(a) * 55, this.focus.x, collapse);
        const y = lerp(this.lich.y + Math.sin(a) * 25, this.focus.y - 3, collapse);
        return bowed(random, staff.x, staff.y, x, y, (i - 1.5) * 9, .18, .45).paths
          .map(({pts, w}) => ({w, points: pts.map(([x, y]) => ({x, y}))}));
      });
    }
    const alpha = clamp((this.age - duration.abyssAt) / 850) * (.57 + collapse * .37);
    for (const [i, paths] of this.arcs.entries()) for (const {points, w} of paths) {
      this.air.lineStyle(4 * w, i % 2 ? violet : cyan, alpha * .28).strokePoints(points)
        .lineStyle(1.25 * w, i % 2 ? 0xead0ff : 0xb5f2ff, alpha).strokePoints(points);
    }
  }

  takeSlime() {
    const sprite = this.slime;
    this.slime = null;
    return sprite?.setFrame(slimeIdleFrame).setVisible(true);
  }

  destroy() {
    if (this.shookCamera && this.age < duration.convergeAt + 420) this.scene.cameras.main.shakeEffect.reset();
    this.burst.destroy();
    for (const object of [this.speech, this.floor, this.runes, this.air, this.charge, this.haze, this.slime, this.plop]) {
      object?.destroy();
    }
  }
}
