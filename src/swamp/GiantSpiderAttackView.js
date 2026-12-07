import { boxCenter, playerBox } from '../vfx/lab/combatGeometry.js';
import { SheetSequence } from '../vfx/lab/SheetSequence.js';

const dust = [
  { sheet: 'quake', at: 0, ms: 310, scale: 0.64, tint: 0xdfbb8e, fade: true },
  { sheet: 'smoke', at: 45, ms: 410, scale: 0.7, tint: 0xb9a68b, offset: [-13, -2], drift: [-10, -5], fade: true },
  { sheet: 'smoke', at: 55, ms: 390, scale: 0.58, tint: 0xd4b992, offset: [13, -3], drift: [9, -5], fade: true },
];

export class GiantSpiderAttackView {
  constructor(scene) {
    this.scene = scene;
    this.floor = scene.add.graphics().setDepth(-0.4);
    this.effects = scene.add.graphics();
    this.webOutlines = new WeakMap();
  }

  draw(dt, spider, player) {
    const { floor, effects } = this;
    const { point, warning, biteWarning, lift, projectiles } = spider;
    floor.clear();
    effects.clear().setDepth(Math.max(player.y, ...projectiles.map(shot => shot.point.y)) + 2);
    for (const trap of spider.traps) {
      if (!this.webOutlines.has(trap)) this.webOutlines.set(trap, webOutline(trap, spider.bout.space));
      drawGroundWeb(floor, trap, this.webOutlines.get(trap));
    }
    if (biteWarning) {
      const { front, tip, direction } = biteWarning;
      const { width } = spider.config.bite;
      const active = spider.attack.phase === 'strike';
      floor.fillStyle(0xf1ad78, active ? .22 : .12)
        .fillRect(Math.min(front.x, tip.x) - width, front.y - width, Math.abs(tip.x - front.x) + 2 * width, 2 * width)
        .lineStyle(2, 0xf1ad78, active ? .94 : .62)
        .lineBetween(front.x, front.y, tip.x, tip.y)
        .strokePoints([{ x: tip.x - direction * 10, y: tip.y - 8 },
          tip, { x: tip.x - direction * 10, y: tip.y + 8 }]);
    }
    if (lift > 0 && !spider.bout.space.trace(point, point).blocked) {
      const height = lift / spider.config.jump.height;
      floor.fillStyle(0x17141c, 0.38 - height * 0.16).fillEllipse(point.x, point.y, 74 - height * 15, 23 - height * 4);
    }
    if (warning) {
      const { radius, flight, windup } = spider.jumpConfig;
      const preparation = spider.attack.comboJump ? windup : 0;
      const elapsed = spider.attack.age + (spider.attack.phase === 'flight' ? preparation : 0);
      const progress = Math.min(1, elapsed / (preparation + flight));
      floor.fillStyle(0xd67a4c, 0.08 + 0.18 * progress).fillCircle(warning.x, warning.y, radius)
        .lineStyle(2, 0xf0ac66, 0.94).strokeCircle(warning.x, warning.y, radius)
        .lineStyle(1, 0xffdca2, 0.6).strokeCircle(warning.x, warning.y, radius * progress);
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
      this.impactFx = new SheetSequence(this.scene, dust, this.impactPoint, this.impactPoint, 1);
      this.impactAge = 0;
    }
    if (this.impactFx) {
      this.impactFx.update(this.impactAge);
      this.impactAge += dt;
      if (this.impactAge >= 455) {
        this.impactFx.destroy();
        this.impactFx = null;
      }
    }
  }

  destroy() {
    this.floor.destroy();
    this.effects.destroy();
    this.impactFx?.destroy();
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

function drawWeb(graphics, x, y, radius, angle) {
  const corners = Array.from({ length: 6 }, (_, index) => {
    const phase = angle + index * Math.PI / 3;
    return { x: x + Math.cos(phase) * radius, y: y + Math.sin(phase) * radius * 0.83 };
  });
  graphics.fillStyle(0xd3cce4, 0.22).fillPoints(corners, true)
    .lineStyle(1.6, 0xf5ebff, 0.92).strokePoints(corners, true);
  for (const corner of corners) graphics.lineBetween(x, y, corner.x, corner.y);
  graphics.strokePoints(corners.map(point => ({ x: (x + point.x) / 2, y: (y + point.y) / 2 })), true);
}
