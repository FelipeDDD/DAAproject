import { GiantSpiderAttacks } from './GiantSpiderAttacks.js';
import { GiantSpiderAttackView } from './GiantSpiderAttackView.js';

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

  startAttack(kind, player) {
    if (!this.bout) return false;
    const spider = this.attacks ?? new GiantSpiderAttacks(this.bout, this.sprite);
    if (!spider.begin(kind, player)) return false;
    this.attacks = spider;
    this.attackView ??= new GiantSpiderAttackView(this.scene);
    return true;
  }

  update(delta) {
    if (this.attacks) {
      const { player } = this.scene;
      this.attacks.update(delta, player);
      const { frame, point, lift, facing } = this.attacks;
      this.sprite.setPosition(point.x, point.y - lift).setDepth(point.y).setFlipX(facing > 0);
      const key = frame == null ? texture : attackTexture;
      this.showFrame(key, frame ?? 0);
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
    this.attackView?.destroy();
    this.sprite.destroy();
  }
}
