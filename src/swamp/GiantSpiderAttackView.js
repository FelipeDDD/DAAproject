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
  }

  draw(dt, spider, player) {
    const { floor, effects } = this;
    const { point, warning, lift, projectile } = spider;
    floor.clear();
    effects.clear().setDepth(Math.max(projectile?.point.y ?? 0, player.y) + 2);
    if (lift > 0) {
      const height = lift / spider.config.jump.height;
      floor.fillStyle(0x17141c, 0.38 - height * 0.16).fillEllipse(point.x, point.y, 74 - height * 15, 23 - height * 4);
    }
    if (warning) {
      const { radius, flight } = spider.config.jump;
      const progress = Math.min(1, spider.attack.age / flight);
      floor.fillStyle(0xd67a4c, 0.08 + 0.18 * progress).fillCircle(warning.x, warning.y, radius)
        .lineStyle(2, 0xf0ac66, 0.94).strokeCircle(warning.x, warning.y, radius)
        .lineStyle(1, 0xffdca2, 0.6).strokeCircle(warning.x, warning.y, radius * progress);
    }
    if (projectile) {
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
