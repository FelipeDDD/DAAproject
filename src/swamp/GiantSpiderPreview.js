import { GiantSpiderAttacks, SPIDER_ATTACKS, spiderJumpTerrain } from './GiantSpiderAttacks.js';
import { circleFootObstacle, createFootCollision } from '../maps/footCollision.js';
import { GiantSpiderAttackView, preloadSpiderAttackView } from './GiantSpiderAttackView.js';
import { GiantSpiderAI } from './GiantSpiderAI.js';
import { PlayerHealthBar, WORLD_INDICATOR_DEPTH } from '../ui/PlayerHealthBar.js';
import { startDeathFromAbove } from './SpiderDeathFromAbove.js';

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
  preloadSpiderAttackView(scene);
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

  constructor(scene, bout, storyPoint) {
    this.scene = scene;
    this.bout = bout;
    this.story = Boolean(storyPoint);
    this.texture = spiderWalkModes[this.story ? '8' : spiderWalkSettings.mode].texture;
    const { x, y } = storyPoint ?? { x: lane.startX, y: lane.y };
    this.sprite = scene.add.sprite(x, y, this.texture, 0)
      .setOrigin(0.5, groundOrigin).setScale(scale).setDepth(y);
  }

  combat() {
    this.jumpTerrain ??= spiderJumpTerrain(this.scene.source, this.scene.physics.world.bounds);
    this.attacks ??= new GiantSpiderAttacks(this.bout, this.sprite, undefined, this.jumpTerrain);
    this.attackView ??= new GiantSpiderAttackView(this.scene);
    return this.attacks;
  }

  setAI(enabled, options) {
    if (enabled && !this.fighter) {
      this.fighter = new GiantSpiderAI(this.combat(), options);
      this.bout.enemies.push(this.fighter);
      this.healthBar = new PlayerHealthBar(this.sprite, { width: 52, height: 4, offsetY: 7, depth: WORLD_INDICATOR_DEPTH });
      this.healthBar.setVisible(true);
    }
    if (!this.fighter) return;
    this.fighter.enabled = enabled;
    if (!enabled) this.fighter.clearFollowUp();
  }

  startAttack(kind, player) {
    if (!this.bout || this.fighter?.finished) return false;
    if (kind === 'death-from-above' && (!import.meta.env.DEV || this.story)) return false;
    const spider = this.combat();
    if (kind === 'death-from-above') {
      const camera = this.scene.cameras.main;
      // Include margin for Felipe moving the camera while the sprite is in flight.
      const height = point => Math.max(230, point.y - camera.worldView.top + 105);
      if (!startDeathFromAbove(spider, player, height)) return false;
      this.rageProgress = 1;
      this.fighter?.clearFollowUp();
      return true;
    }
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
    if (this.attacks?.attack?.phase === 'flight' || this.attacks?.deathFromAbove?.airborne || this.fighter?.finished) return end;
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
      const special = this.attacks.deathFromAbove;
      const reducedMotion = this.attackView.reducedMotion;
      const shake = special?.phase === 'windup' && !reducedMotion
        ? Math.sin(special.age / 17) * special.progress * 2.5 : 0;
      this.sprite.setPosition(point.x + shake, point.y - lift)
        .setDepth(special?.airborne ? WORLD_INDICATOR_DEPTH - 1 : this.attacks.airborneDepth).setFlipX(facing > 0);
      this.sprite.setVisible(special?.visible ?? true);
      const attack = this.attacks.attack;
      const pulse = attack?.kind === 'barrage' && attack.phase === 'windup'
        ? Math.sin(Math.PI * (attack.age % 480) / 480) ** 2 : 0;
      const crouch = special?.phase === 'windup' ? special.progress :
        special?.phase === 'rise' ? Math.max(0, 1 - special.progress * 5) : 0;
      const flight = special?.airborne ? Math.min(1, lift / 200) : 0;
      this.sprite.setScale(scale * (1 + pulse * .045 + crouch * .09 + flight * .10),
        scale * (1 - pulse * .075 - crouch * .19 + flight * .17));
      const walk = spiderWalkModes[this.story ? '8' : spiderWalkSettings.mode];
      if (this.fighter?.moving) this.cycle = (this.cycle + (this.story ? 10 : spiderWalkSettings.fps) * delta / 8000) % 1;
      const walkFrame = this.fighter?.moving ? spiderWalkFrame(this.cycle, walk.frames) : 0;
      if (this.rageProgress != null) this.showRage(walk.texture, frame ?? walkFrame, frame != null);
      else this.showFrame(frame == null ? walk.texture : attackTexture, frame ?? walkFrame);
      if (this.fighter) {
        const { hp } = this.fighter.enemy;
        if (this.healthBar.visible === Boolean(special?.airborne)) this.healthBar.setVisible(!special?.airborne);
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

  showRage(walkTexture, frame, attacking) {
    const { x, y, depth, flipX } = this.sprite;
    const transforming = this.rageProgress < 1;
    const pose = transforming ? 5 : frame;
    const gold = transforming || attacking ? attackTexture : walkTexture;
    const red = enragedTexture(this.scene.textures, gold);
    if (!transforming) {
      this.rageOverlay?.destroy();
      this.rageOverlay = null;
      this.showFrame(red, pose);
      return;
    }
    this.showFrame(gold, pose);
    const shake = this.rageMotion ? Math.sin(this.rageProgress * 120) * 1.8 * this.rageProgress : 0;
    this.sprite.setX(x + shake);
    this.rageOverlay ??= this.scene.add.sprite(x, y, red, pose).setOrigin(0.5, groundOrigin).setScale(scale);
    this.rageOverlay.setPosition(x + shake, y).setDepth(depth + .01).setFlipX(flipX)
      .setTexture(red, pose).setAlpha(this.rageProgress);
  }

  destroy() {
    this.attacks?.destroy();
    if (this.fighter) this.bout.enemies = this.bout.enemies.filter(actor => actor !== this.fighter);
    this.healthBar?.destroy();
    this.rageOverlay?.destroy();
    this.attackView?.destroy();
    this.sprite.destroy();
  }
}

function enragedTexture(textures, key) {
  const red = key + '-enraged';
  if (textures.exists(red)) return red;
  const source = textures.get(key);
  const image = source.getSourceImage();
  const result = textures.createCanvas(red, image.width, image.height);
  const ctx = result.getContext();
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, image.width, image.height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
    // Keep dark outlines, ivory fangs and green venom. Remap the gold and warm plates.
    if (!a || r < 32 || (g > r && g > b) || (r > 164 && g > 144 && b > 110)) continue;
    const gold = g >= r * .70 && g > b * 1.38;
    data[i] = Math.min(255, r * (gold ? 1.25 : 1.2) + (r > 145 && g < r * .52 ? 18 : 0));
    data[i + 1] = g * (gold ? .31 : .67);
    data[i + 2] = b * (gold ? .74 : .95);
  }
  ctx.putImageData(pixels, 0, 0);
  for (const name of source.getFrameNames()) {
    const { cutX, cutY, cutWidth, cutHeight } = source.get(name);
    result.add(name, 0, cutX, cutY, cutWidth, cutHeight);
  }
  result.setFilter(1);
  result.refresh();
  return red;
}
