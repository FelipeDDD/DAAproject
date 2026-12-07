import { GiantSpiderAttacks, SPIDER_ATTACKS, spiderJumpTerrain } from './GiantSpiderAttacks.js';
import { circleFootObstacle, createFootCollision } from '../maps/footCollision.js';
import { GiantSpiderAttackView } from './GiantSpiderAttackView.js';
import { GiantSpiderAI } from './GiantSpiderAI.js';
import { PlayerHealthBar } from '../ui/PlayerHealthBar.js';

const texture = 'dev-giant-spider-walk';
const refinedTexture = 'dev-giant-spider-walk-refined';
const attackTexture = 'dev-giant-spider-attacks';
const frameSize = 256;
const groundOrigin = 216 / frameSize;
const scale = 0.5;
const lane = { startX: 1152, endX: 900, y: 982 };

export const spiderWalkModes = {
  '4': { label: 'Original (4 frames)', texture, frames: 4 },
  '8': { label: 'Original (8 frames)', texture, frames: 8 },
  refined: { label: 'Refined (8 frames)', texture: refinedTexture, frames: 8 },
};
export const spiderWalkSettings = { mode: '8', fps: 10, speed: 52 };

export function preloadGiantSpiderPreview(scene) {
  if (!import.meta.env.DEV) return;
  for (const [key, file] of [
    [texture, 'giant-spider-walk.png'],
    [refinedTexture, 'giant-spider-walk-refined.png'],
    [attackTexture, 'giant-spider-attacks.png'],
  ]) {
    if (scene.textures.exists(key)) continue;
    scene.load.spritesheet(key, import.meta.env.BASE_URL + 'src/swamp/dev-art/' + file, {
      frameWidth: frameSize,
      frameHeight: frameSize,
    });
  }
}

export function spiderWalkFrame(cycle, frames) {
  const stride = 8 / frames;
  return Math.floor(cycle * frames) * stride;
}

export class GiantSpiderPreview {
  distance = 0;
  cycle = 0;

  constructor(scene, bout) {
    this.scene = scene;
    this.bout = bout;
    this.texture = spiderWalkModes[spiderWalkSettings.mode].texture;
    this.sprite = scene.add.sprite(lane.startX, lane.y, this.texture, 0)
      .setOrigin(0.5, groundOrigin).setScale(scale).setDepth(lane.y);
  }

  combat() {
    this.jumpTerrain ??= spiderJumpTerrain(this.scene.source, this.scene.physics.world.bounds);
    this.attacks ??= new GiantSpiderAttacks(this.bout, this.sprite, undefined, this.jumpTerrain);
    this.attackView ??= new GiantSpiderAttackView(this.scene);
    return this.attacks;
  }

  setAI(enabled) {
    if (enabled && !this.fighter) {
      this.fighter = new GiantSpiderAI(this.combat());
      this.bout.enemies.push(this.fighter);
      this.healthBar = new PlayerHealthBar(this.sprite, { width: 52, height: 4, offsetY: 7 });
      this.healthBar.setVisible(true);
    }
    if (!this.fighter) return;
    this.fighter.enabled = enabled;
    if (!enabled) this.fighter.clearFollowUp();
  }

  startAttack(kind, player) {
    if (!this.bout || this.fighter?.finished) return false;
    const spider = this.combat();
    if (!spider.begin(kind, player)) {
      if (kind !== 'bite' || spider.busy) return false;
      const nearby = Math.hypot(player.x - spider.point.x, player.y - spider.point.y) <= spider.config.jump.range;
      const alternative = nearby && this.bout.clearLine(spider.point, player) ? 'jump' : 'web';
      if (!spider.begin(alternative, player)) return false;
    }
    this.fighter?.clearFollowUp();
    return true;
  }

  resolvePlayerStep(start, end, bounds, playerRadius) {
    if (this.attacks?.attack?.phase === 'flight' || this.fighter?.finished) return end;
    const { x, y } = this.sprite;
    const radius = (this.attacks?.config.footRadius ?? SPIDER_ATTACKS.footRadius) + 5;
    const center = { x: x - (this.attacks?.facing ?? -1) * 7, y };
    const reach = radius + playerRadius + Math.hypot(end.x - start.x, end.y - start.y);
    if (Math.hypot(start.x - center.x, start.y - center.y) > reach) return end;
    return createFootCollision([circleFootObstacle(center, radius)], bounds, playerRadius)(start, end);
  }

  update(delta) {
    if (this.attacks) {
      const { player } = this.scene;
      if (!this.fighter) this.attacks.update(delta, player);
      const { frame, point, lift, facing } = this.attacks;
      this.sprite.setPosition(point.x, point.y - lift).setDepth(this.attacks.airborneDepth).setFlipX(facing > 0);
      const attack = this.attacks.attack;
      const pulse = attack?.kind === 'barrage' && attack.phase === 'windup'
        ? Math.sin(Math.PI * (attack.age % 480) / 480) ** 2 : 0;
      this.sprite.setScale(scale * (1 + pulse * .045), scale * (1 - pulse * .075));
      const walk = spiderWalkModes[spiderWalkSettings.mode];
      if (this.fighter?.moving) this.cycle = (this.cycle + spiderWalkSettings.fps * delta / 8000) % 1;
      const walkFrame = this.fighter?.moving ? spiderWalkFrame(this.cycle, walk.frames) : 0;
      this.showFrame(frame == null ? walk.texture : attackTexture, frame ?? walkFrame);
      if (this.fighter) {
        const { hp } = this.fighter.enemy;
        this.sprite.setAlpha(hp ? 1 : .35);
        if (hp !== this.healthBar.current) this.healthBar.setHealth(hp, this.fighter.spec.maxHp);
        this.healthBar.updatePosition();
      }
      this.attackView.draw(delta, this.attacks, player);
      return;
    }
    const { speed, fps, mode } = spiderWalkSettings;
    const walk = spiderWalkModes[mode];
    const seconds = delta / 1000;
    this.distance = (this.distance + speed * seconds) % (lane.startX - lane.endX);
    this.cycle = (this.cycle + fps * seconds / 8) % 1;
    this.sprite.setX(lane.startX - this.distance);
    this.showFrame(walk.texture, spiderWalkFrame(this.cycle, walk.frames));
  }

  showFrame(key, frame) {
    if (this.texture !== key) {
      this.texture = key;
      this.sprite.setTexture(key, frame);
    } else this.sprite.setFrame(frame);
  }

  destroy() {
    this.attacks?.destroy();
    if (this.fighter) this.bout.enemies = this.bout.enemies.filter(actor => actor !== this.fighter);
    this.healthBar?.destroy();
    this.attackView?.destroy();
    this.sprite.destroy();
  }
}
