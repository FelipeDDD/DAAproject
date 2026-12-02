import Phaser from 'phaser';
import { createTiledWorld, preloadTiledMap } from '../../src/maps/tiledWorld.js';
import { mapLayerDepth } from '../../src/maps/layerDepth.js';
import { characterById } from '../../src/characters.js';
import { characterVisual, idleFrame } from '../../src/characterVisuals.js';
import { cameraZoomForMap } from '../../src/game/settings.js';
import { FORGOTTEN_RUINS } from '../../src/swamp/runConfig.js';
import { createLichLordSprite, preloadLichLord } from '../../src/swamp/lichLordArt.js';
const michael = characterById('michael');
const visual = characterVisual(michael, 'new');
const base = import.meta.env.BASE_URL;

class LichStudy extends Phaser.Scene {
  preload() {
    this.mapKey = FORGOTTEN_RUINS.arena.targetMap;
    this.filename = this.mapKey + '.tmj';
    this.sourceKey = this.mapKey + '-source';
    preloadTiledMap(this, base);
    this.load.image('overlay', base + 'assets/maps/swamp-v3-large-background-overlay.png');
    this.load.spritesheet(visual.sprite, base + michael.newVisual.asset, {
      frameWidth: visual.frameWidth, frameHeight: visual.frameHeight,
    });
    preloadLichLord(this);
  }

  create() {
    createTiledWorld(this);
    const bg = this.source.layers.find(layer => layer.name === 'Background');
    this.add.image(bg.x + (bg.offsetx ?? 0), bg.y + (bg.offsety ?? 0), 'overlay')
      .setOrigin(0).setDepth(mapLayerDepth({ name: 'Overlay' }, this.source));
    const hero = this.add.image(0, 0, visual.sprite, idleFrame('down')).setOrigin(.5, 1).setScale(visual.scale);
    const lich = createLichLordSprite(this, 0, 0);
    const place = (x, y) => {
      lich.setPosition(x, y).setDepth(y);
      hero.setPosition(x - 86, y).setDepth(y);
    };
    place(1040, 890);
    this.cameras.main.setZoom(cameraZoomForMap(this.mapKey)).centerOn(1000, 875);
    this.cameras.main.setBounds(0, 0, this.source.width * this.source.tilewidth, this.source.height * this.source.tileheight);
    this.input.on('pointerdown', pointer => place(Math.round(pointer.worldX), Math.round(pointer.worldY)));

    const phase = document.querySelector('#phase');
    const clip = document.querySelector('#clip');
    const scale = document.querySelector('#scale');
    const play = () => lich.play(phase.value + '_' + clip.value);
    phase.onchange = clip.onchange = document.querySelector('#replay').onclick = play;
    scale.onchange = () => lich.setScale(Number(scale.value));
    scale.onchange();
    play();
  }
}

if (import.meta.env.DEV) new Phaser.Game({
  type: Phaser.AUTO, parent: 'arena', pixelArt: true, roundPixels: true,
  physics: { default: 'arcade' }, // The shared Tiled renderer sets world bounds.
  scale: { mode: Phaser.Scale.RESIZE }, scene: LichStudy,
});
