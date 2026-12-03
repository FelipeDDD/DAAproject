import pixelSheets from '../../tools/vfx-lab/sheets/pixelfx.json' with {type:'json'};

// Willosuna's demo v2-r2 manifest. All strips use 64px cells and feet at (32, 56).
const clips = {
  idle_down:  { frames: 6, fps: 6, loop: true },
  walk_right: { frames: 6, fps: 10, loop: true },
  special_up: { frames: 6, fps: 11 },
  hurt_down:  { frames: 3, fps: 10 },
  death_down: { frames: 6, fps: 9 },
};
const animations = {
  ...Object.fromEntries(['lich_lord', 'lich_lord_phase2'].flatMap(phase =>
    Object.entries(clips).map(([name, clip]) => [phase + '_' + name, clip]))),
  lich_lord_phase2_phase_shift_down: { frames: 6, fps: 10 },
};

export const lichClips = {
  idle: clips.idle_down, walk: clips.walk_right, special: clips.special_up,
  attack: { frames: 6, fps: 14 }, slam: { frames: 8, fps: 10 },
};
for (const [name, clip] of Object.entries(lichClips)) {
  for (const direction of ['down', 'left', 'up', 'right']) animations['lich_lord_' + name + '_' + direction] = clip;
}

export const LICH_LORD_SCALE = 1.5;
export const LICH_DEATH_MS = 1000 * clips.death_down.frames / clips.death_down.fps;

export const skullSheet=pixelSheets['pfx-skull'];
export function preloadLichLord(scene) {
  if(!scene.textures.exists('lich-flying-skull'))
    scene.load.spritesheet('lich-flying-skull',import.meta.env.BASE_URL+'tools/vfx-lab/sheets/pfx-skull.png',
      {frameWidth:skullSheet.width,frameHeight:skullSheet.height});
  for (const key of Object.keys(animations)) {
    if (scene.textures.exists(key)) continue;
    scene.load.spritesheet(key, `${import.meta.env.BASE_URL}tools/lich-preview/sprites/${key}.png`,
      { frameWidth: 64, frameHeight: 64 });
  }
}

export function createLichLordSprite(scene, x, y) {
  for (const [key, clip] of Object.entries(animations)) {
    if (scene.anims.exists(key)) continue;
    scene.anims.create({
      key, frames: scene.anims.generateFrameNumbers(key, { start: 0, end: clip.frames - 1 }),
      frameRate: clip.fps, repeat: clip.loop ? -1 : 0,
    });
  }
  return scene.add.sprite(x, y, 'lich_lord_idle_down')
    .setOrigin(32 / 64, 56 / 64).setScale(LICH_LORD_SCALE).setDepth(y)
    .play('lich_lord_idle_down');
}
