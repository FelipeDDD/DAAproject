import { toward } from '../vfx/lab/combatGeometry.js';
import { catRestTexture, showCatRest, swampCatVisual, swampCatWalkFrame } from './SwampCritterPreview.js';

const directions = [[0, 1], [0, -1], [1, 0], [-1, 0]]; // Atlas row order.
const walkSpeed = 24;

export class LichArenaCat {
  constructor(sprite, terrain, random = Math.random) {
    Object.assign(this, {sprite, terrain, random, row: 0});
    this.home = {x: sprite.x, y: sprite.y};
    this.pause(750);
  }

  pause(duration = 900 + this.random() * 1650) {
    this.target = null;
    this.restAge = 0;
    this.restPose = this.sprite.scene?.textures?.exists(catRestTexture)
      ? ['idle', 'sit', 'groom', 'sleep'][(this.pauseCount ?? 0) % 4] : null;
    this.pauseCount = (this.pauseCount ?? 0) + 1;
    this.remaining = this.restPose === 'sleep' ? Math.max(3000, duration) : duration;
    this.lookIn = duration > 1500 ? duration * .54 : Infinity;
    if (!showCatRest(this.sprite, this.restPose, 0)) this.sprite.setFrame(swampCatWalkFrame(this.row, 0));
  }

  chooseDestination() {
    const {sprite, terrain, home} = this;
    const offset = Math.floor(this.random() * directions.length);
    for (let i = 0; i < directions.length; i++) {
      const row = (offset + i) % directions.length;
      const [dx, dy] = directions[row];
      const distance = 25 + this.random() * 36;
      const target = {x: sprite.x + dx * distance, y: sprite.y + dy * distance};
      if (Math.abs(target.x - home.x) > 102 || Math.abs(target.y - home.y) > 76 ||
        !terrain.canReach(sprite, target)) continue;
      if (this.restPose) {
        this.sprite.setTexture(swampCatVisual.texture, swampCatWalkFrame(row, 0)).setScale(swampCatVisual.scale);
      }
      this.target = target;
      this.row = row;
      this.walkedMs = 0;
      return;
    }
    this.pause();
  }

  update(delta) {
    const dt = Math.min(delta, 50);
    if (!this.target) {
      this.remaining -= dt;
      this.lookIn -= dt;
      this.restAge += dt;
      if (this.restPose) showCatRest(this.sprite, this.restPose, this.restAge);
      else if (this.lookIn <= 0) {
        this.row = (this.row + 1 + Math.floor(this.random() * 3)) % directions.length;
        this.sprite.setFrame(swampCatWalkFrame(this.row, 0));
        this.lookIn = Infinity;
      }
      if (this.remaining <= 0) this.chooseDestination();
      return;
    }

    const {sprite, target} = this;
    const desired = toward(sprite, target, walkSpeed * dt / 1000);
    const point = this.terrain.move(sprite, desired, false);
    sprite.setPosition(point.x, point.y).setDepth(point.y);
    if (Math.hypot(point.x - desired.x, point.y - desired.y) > .01 ||
      Math.hypot(point.x - target.x, point.y - target.y) < .01) {
      this.pause();
      return;
    }
    this.walkedMs += dt;
    sprite.setFrame(swampCatWalkFrame(this.row, this.walkedMs));
  }

  destroy() { this.sprite.destroy(); }
}
