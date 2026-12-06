import atlas from '../../tools/vfx-lab/sheets/combat-pixelfx.json' with { type: 'json' };
import { slimeHopPose } from '../vfx/lab/slimeEnemy.js';

const catTexture = 'swamp-cat-walk';
const frameWidth = 192;
const frameHeight = 160;
export const swampCatVisual = {texture: catTexture, origin: [0.5, 144 / frameHeight], scale: 0.25};
export const catRestTexture = 'lich-cat-rest-prototype';
const catRestScale = {groom: 1.15, sleep: 1.35};
export function showCatRest(sprite, pose, age) {
  if (!sprite?.scene?.textures?.exists(catRestTexture)) return false;
  const row = ['idle', 'sit', 'groom', 'sleep'].indexOf(pose);
  const period = [1800, 1300, 840, 2400][row];
  const second = age % period >= period * (pose === 'idle' ? .92 : .5);
  const frame = row * 2 + Number(second);
  if (sprite.texture.key !== catRestTexture || sprite.frame.name !== frame) {
    // Both atlases share the same ground pivot, so scaling keeps the base planted.
    sprite.setTexture(catRestTexture, frame).setScale(swampCatVisual.scale * (catRestScale[pose] ?? 1));
  }
  return true;
}
const fps = 6;
export const swampCatWalkFrame = (row, elapsed) => row * 4 + Math.floor(elapsed * fps / 1000) % 4;
const speed = 30;
const side = 4 * 32;
const legDuration = side / speed * 1000;
const origin = { x: 888, y: 906 };

const route = [
  { x: origin.x, y: origin.y, row: 2 }, // Right
  { x: origin.x + side, y: origin.y, row: 0 }, // Down
  { x: origin.x + side, y: origin.y + side, row: 3 }, // Left
  { x: origin.x, y: origin.y + side, row: 1 }, // Up
];

export function swampCatPose(elapsed) {
  const loopTime = elapsed % (4 * legDuration);
  const leg = Math.floor(loopTime / legDuration);
  const legTime = loopTime - leg * legDuration;
  const from = route[leg];
  const to = route[(leg + 1) % route.length];
  const fraction = legTime / legDuration;
  return {
    x: from.x + (to.x - from.x) * fraction,
    y: from.y + (to.y - from.y) * fraction,
    frame: swampCatWalkFrame(from.row, legTime),
  };
}

export function preloadSwampCat(scene) {
  if (import.meta.env?.DEV && !scene.textures.exists(catRestTexture)) {
    scene.load.spritesheet(catRestTexture, import.meta.env.BASE_URL + 'assets/lich/lich-cat-rest-prototype.png',
      {frameWidth, frameHeight});
  }
  if (!scene.textures.exists(catTexture)) {
    scene.load.spritesheet(catTexture, import.meta.env.BASE_URL + 'assets/lich/lich-cat-walk-4dir.png',
      { frameWidth, frameHeight });
  }
}

const slimeArt = atlas['pfx-slime'];
export const swampMiniSlimeVisual = {
  texture: 'swamp-mob-slime',
  origin: [slimeArt.anchor[0] / slimeArt.width, slimeArt.anchor[1] / slimeArt.height],
  scale: 0.4,
};
export const swampMiniSlimeFrame = poseMs => Math.floor(poseMs / slimeArt.frameMs[0]);
const slimeCorners = [[948, 954], [968, 954], [968, 974], [948, 974]];
const slimeHopMs = 1200;

export function swampMiniSlimePose(elapsed) {
  const loopTime = elapsed % (slimeCorners.length * slimeHopMs);
  const leg = Math.floor(loopTime / slimeHopMs);
  const pose = 500 + 1280 * (loopTime % slimeHopMs) / slimeHopMs;
  const [x, y] = slimeCorners[leg];
  const [nextX, nextY] = slimeCorners[(leg + 1) % slimeCorners.length];
  // The atlas already includes lift and squash. Travel only during its airborne poses.
  const takeoff = slimeHopPose(0), landing = slimeHopPose(1);
  const progress = Math.max(0, Math.min(1, (pose - takeoff) / (landing - takeoff)));
  return {
    x: x + (nextX - x) * progress,
    y: y + (nextY - y) * progress,
    frame: swampMiniSlimeFrame(pose),
  };
}

class SwampCritterPreview {
  constructor(scene, controls, config) {
    this.scene = scene;
    this.config = config;
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.textContent = 'Show ' + config.label;
    this.button.setAttribute('aria-pressed', 'false');
    this.button.onclick = () => this.toggle();
    controls.append(this.button);
  }

  toggle() {
    if (this.sprite) {
      this.sprite.destroy();
      this.sprite = null;
    } else {
      this.elapsed = 0;
      const { pose, texture, origin, scale } = this.config;
      const { x, y, frame } = pose(0);
      this.sprite = this.scene.add.sprite(x, y, texture, frame)
        .setOrigin(...origin).setScale(scale).setDepth(y);
    }
    this.button.textContent = (this.sprite ? 'Hide ' : 'Show ') + this.config.label;
    this.button.setAttribute('aria-pressed', String(Boolean(this.sprite)));
  }

  update(delta, available) {
    if (this.button.disabled === available) this.button.disabled = !available;
    if (!this.sprite) return;
    if (!available) {
      this.toggle();
      return;
    }
    this.elapsed += delta;
    // Sample both the walk cycle and position from scene time so they stay in sync.
    const { x, y, frame } = this.config.pose(this.elapsed);
    this.sprite.setPosition(x, y).setDepth(y).setFrame(frame);
  }

  destroy() {
    this.sprite?.destroy();
    this.button.remove();
  }
}

export function createSwampCritterPreviews(scene, controls) {
  return [
    new SwampCritterPreview(scene, controls, {
      label: 'cat walk test', pose: swampCatPose, ...swampCatVisual,
    }),
    new SwampCritterPreview(scene, controls, {
      label: 'mini slime test', pose: swampMiniSlimePose, ...swampMiniSlimeVisual,
    }),
  ];
}
