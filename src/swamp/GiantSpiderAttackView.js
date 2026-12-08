import { boxCenter, playerBox } from '../vfx/lab/combatGeometry.js';
import { preloadLabSheets, SheetSequence } from '../vfx/lab/SheetSequence.js';
import { WORLD_INDICATOR_DEPTH } from '../ui/PlayerHealthBar.js';

const dust = [
  { sheet: 'quake', at: 0, ms: 310, scale: 0.64, tint: 0xdfbb8e, fade: true },
  { sheet: 'smoke', at: 45, ms: 410, scale: 0.7, tint: 0xb9a68b, offset: [-13, -2], drift: [-10, -5], fade: true },
  { sheet: 'smoke', at: 55, ms: 390, scale: 0.58, tint: 0xd4b992, offset: [13, -3], drift: [9, -5], fade: true },
];
const aerialImpact = [
  { sheet: 'quake', at: 0, ms: 460, scale: 1.22, tint: 0xe9b68e, fade: true, floor: true },
  { sheet: 'pfx-spawn', at: 0, ms: 390, frames: [.22, .58], scale: .86, tint: 0xeb98d0, fade: true },
  { sheet: 'spark', at: 20, ms: 340, scale: 1.25, tint: 0xffc7ea, offset: [0, -26], fade: true },
  { sheet: 'smoke', at: 55, ms: 525, scale: 1.15, tint: 0xb9a68b, offset: [-19, -4], drift: [-32, -12], fade: true },
  { sheet: 'smoke', at: 72, ms: 500, scale: .96, tint: 0xd4b992, offset: [20, -3], drift: [31, -15], fade: true },
];

export function preloadSpiderAttackView(scene) {
  preloadLabSheets(scene, import.meta.env.BASE_URL, new Set([...dust, ...aerialImpact].map(clip => clip.sheet)));
}

export class GiantSpiderAttackView {
  constructor(scene) {
    this.scene = scene;
    this.floor = scene.add.graphics().setDepth(-0.4);
    this.effects = scene.add.graphics();
    this.webOutlines = new WeakMap();
    this.reducedMotion = scene.game.canvas.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }

  draw(dt, spider, player) {
    const { floor, effects } = this;
    const { point, warning, lift, projectiles } = spider;
    floor.clear();
    effects.clear().setDepth(Math.max(player.y, ...projectiles.map(shot => shot.point.y)) + 2);
    for (const trap of spider.traps) {
      if (!this.webOutlines.has(trap)) this.webOutlines.set(trap, webOutline(trap, spider.bout.space));
      drawGroundWeb(floor, trap, this.webOutlines.get(trap));
    }
    const special = spider.deathFromAbove;
    if (special) drawDeathFromAbove(floor, effects, special, this.reducedMotion);
    if (!special && lift > 0 && !spider.bout.space.trace(point, point).blocked) {
      const height = lift / spider.config.jump.height;
      floor.fillStyle(0x17141c, 0.38 - height * 0.16).fillEllipse(point.x, point.y, 74 - height * 15, 23 - height * 4);
    }
    if (warning) {
      const { radius, flight, windup } = spider.jumpConfig;
      const preparation = spider.attack.comboJump ? windup : 0;
      const elapsed = spider.attack.age + (spider.attack.phase === 'flight' ? preparation : 0);
      const progress = Math.min(1, elapsed / (preparation + flight));
      drawLandingShadow(floor, warning, radius, progress);
    }
    if (spider.attack?.kind === 'barrage' && spider.attack.phase === 'windup') {
      const progress = spider.attack.age / spider.config.barrage.windup;
      effects.setDepth(point.y + 2);
      drawWeb(effects, point.x + spider.facing * 26, point.y - 20, 4 + progress * 10, progress);
    }
    for (const projectile of projectiles) {
      const { point: { x, y }, end } = projectile;
      const angle = Math.atan2(end.y - y, end.x - x);
      effects.lineStyle(2, 0x7d7589, 0.6).lineBetween(x, y, x - Math.cos(angle) * 18, y - Math.sin(angle) * 18);
      drawWeb(effects, x, y, spider.config.web.radius + 1, angle);
    }
    if (spider.webbed) {
      const { x, y } = boxCenter(playerBox(player));
      drawWeb(effects, x, y + 3, 14, -0.3);
    }
    if (spider.impact && this.impactPoint !== spider.impact) {
      this.impactPoint = spider.impact;
      this.impactFx?.destroy();
      const { aerial } = this.impactPoint;
      this.impactFx = new SheetSequence(this.scene, aerial ? aerialImpact : dust, this.impactPoint, this.impactPoint, 1);
      this.impactDuration = aerial ? 580 : 455;
      this.impactAge = 0;
      if (aerial && !this.reducedMotion) this.scene.cameras.main.shake(190, .0045);
    }
    if (this.impactFx) {
      this.impactFx.update(this.impactAge);
      this.impactAge += dt;
      if (this.impactAge >= this.impactDuration) {
        this.impactFx.destroy();
        this.impactFx = null;
      }
    }
  }

  destroy() {
    this.floor.destroy();
    this.effects.destroy();
    this.impactFx?.destroy();
    if (this.impactPoint?.aerial && this.impactAge < 190 && !this.reducedMotion) this.scene.cameras.main.shakeEffect.reset();
  }
}

function drawDeathFromAbove(floor, effects, special, reducedMotion) {
  const { phase, progress, shadow, landing, config, drops, spider } = special;
  if (phase === 'rise') {
    const { x, y } = spider.point;
    floor.fillStyle(0x17141c, .36 * (1 - progress)).fillEllipse(x, y, 78 - progress * 36, 24 - progress * 12);
  }
  if (phase === 'track' && shadow) drawLandingShadow(floor, shadow, config.radius, progress * .6, .86, .88);
  if ((phase === 'locked' || phase === 'fall') && (!special.dropPoint || special.dropPoint === landing)) {
    drawLandingShadow(floor, landing, config.radius, 1, .93, 1.4);
    const edge = phase === 'locked' ? Math.max(.22, 1 - special.age / 320) : .30 + progress * .20;
    floor.lineStyle(2, 0xab829c, edge * .66).strokeEllipse(landing.x, landing.y, config.radius * 2, config.radius * 1.86);
  }
  if (drops.length || phase === 'rise' || phase === 'fall') effects.setDepth(WORLD_INDICATOR_DEPTH - 2);
  if (!reducedMotion && (phase === 'rise' || phase === 'fall')) {
    const { x, y } = spider.point;
    const drawY = y - spider.lift;
    const trail = phase === 'rise' ? 65 * progress : -65 * progress;
    effects.lineStyle(2, 0xe3b7ce, .28 * progress)
      .lineBetween(x - 25, drawY - 13, x - 25, drawY - 13 + trail)
      .lineBetween(x + 24, drawY - 17, x + 24, drawY - 17 + trail * .72);
  }
  for (const { target: { x, y }, height, age } of drops) {
    const { web } = config;
    const t = age / web.warning;
    floor.fillStyle(0x2a2339, .34).fillEllipse(x, y, web.radius * 2, web.radius * 1.44)
      .lineStyle(2, 0xbbabd9, .38 + t * .46).strokeEllipse(x, y, web.radius * 2, web.radius * 1.44);
    drawWeb(floor, x, y, 5 + t * 9, 0, .64);
    const fall = (age - (web.warning - web.fall)) / web.fall;
    if (fall < 0) continue;
    const drawY = y - height * (1 - fall ** 2.4);
    effects.lineStyle(2, 0xd7b5ee, .62).lineBetween(x, drawY, x, drawY - 30 - fall * 21);
    drawWeb(effects, x, drawY, 8 + fall * 4, fall * 1.5);
  }
}

function drawLandingShadow(floor, { x, y }, radius, progress, squash = .59, strength = 1) {
  const pulse = Math.sin(progress * Math.PI) ** 2;
  const width = radius * (2.18 - progress * 0.14 + pulse * 0.1);
  const height = width * squash;
  const opacity = (0.84 + progress * 0.24 + pulse * 0.14) * strength;
  // Build a feathered edge on the floor layer, including over an armed web.
  for (let layer = 0; layer < 9; layer++) {
    const scale = 1 - layer * 0.078;
    floor.fillStyle(0x17141c, (0.023 + layer * 0.018) * opacity)
      .fillEllipse(x, y, width * scale, height * scale);
  }
}

function webOutline(area, space) {
  return Array.from({ length: 20 }, (_, i) => {
    const angle = i * Math.PI / 10;
    const edge = { x: area.x + Math.cos(angle) * area.radius,
      y: area.y + Math.sin(angle) * area.radius * area.squash };
    return space?.trace(area, edge).point ?? edge;
  });
}

function drawGroundWeb(g, area, outline) {
  const { x, y, age, lifetime, warningMs } = area;
  const fade = Math.min(1, (lifetime - age) / 650);
  const arming = Math.min(1, age / warningMs);
  const color = age < warningMs ? 0xa6c9ff : 0xf0e3ff;
  g.fillStyle(0x231e35, 0.25 * fade).fillPoints(outline, true)
    .lineStyle(2, color, (0.50 + 0.36 * arming) * fade).strokePoints(outline, true);
  g.lineStyle(1.45, color, 0.73 * fade);
  for (let i = 0; i < outline.length; i += 2) {
    g.lineBetween(x, y, outline[i].x, outline[i].y);
  }
  for (const size of [0.23, 0.43, 0.64, 0.82]) {
    const ring = outline.map((point, i) => {
      const strength = size * (i % 2 ? 0.92 : 1);
      return { x: x + (point.x - x) * strength, y: y + (point.y - y) * strength };
    });
    g.strokePoints(ring, true);
  }
  g.fillStyle(color, (1 - arming) * 0.8 * fade).fillCircle(x, y, 4 + arming * 5);
}

function drawWeb(graphics, x, y, radius, angle, alpha = 1) {
  const corners = Array.from({ length: 6 }, (_, index) => {
    const phase = angle + index * Math.PI / 3;
    return { x: x + Math.cos(phase) * radius, y: y + Math.sin(phase) * radius * 0.83 };
  });
  graphics.fillStyle(0xd3cce4, 0.22 * alpha).fillPoints(corners, true)
    .lineStyle(1.6, 0xf5ebff, 0.92 * alpha).strokePoints(corners, true);
  for (const corner of corners) graphics.lineBetween(x, y, corner.x, corner.y);
  graphics.strokePoints(corners.map(point => ({ x: (x + point.x) / 2, y: (y + point.y) / 2 })), true);
}
