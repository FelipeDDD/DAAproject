import test from 'node:test';
import assert from 'node:assert/strict';
import { LichIntro } from '../src/swamp/LichIntro.js';
import { menuFixture } from './helpers/menuFixture.js';

function introFixture() {
  const fixture = menuFixture(LichIntro);
  fixture.scene.textures = {getBase64: (clip, frame) => clip + '#' + frame};
  return fixture;
}

test('the intro holds input through the five cards and the in-game line before starting a single fight', () => {
  const {menu, scene, doc} = introFixture();
  let fights = 0;
  let revealed = false;
  menu.root.animate = (frames, options) => {
    assert.equal(frames[0].opacity, 1);
    assert.equal(frames.at(-1).opacity, 0);
    assert.ok(options.duration > 2400);
    return {cancel() {}};
  };
  assert.ok(menu.start(() => {
    assert.ok(revealed);
    assert.ok(scene.input.enabled && scene.input.keyboard.enabled);
    fights++;
  }, {onReveal: () => { revealed = true; }}));
  assert.equal(menu.start(() => assert.fail('duplicate start')), false);
  assert.equal(menu.body.querySelector('h2').textContent, 'THE LICH LORD!');
  menu.advance();
  const backdrops = new Set();
  for (let i = 0; i < 5; i++) {
    assert.equal(fights, 0);
    assert.equal(scene.input.enabled, false);
    assert.equal(doc.activeElement, menu.next);
    assert.match(menu.body.querySelector('img').src, /^lich_lord_/);
    backdrops.add(menu.panel.dataset.backdrop);
    menu.next.events.click();
  }
  assert.equal(backdrops.size, 3);
  assert.ok(revealed && menu.active && !scene.input.enabled);
  menu.advance();
  assert.equal(fights, 0);
  menu.motion.onfinish();
  assert.equal(menu.active, false);
  menu.advance();
  assert.equal(fights, 1);
});

test('Escape during the reveal restores input and cancels the queued fight', () => {
  const {menu, scene} = introFixture();
  let cancelled = 0;
  menu.win.matchMedia = () => ({matches: true});
  menu.root.animate = frames => {
    assert.ok(frames.every(frame => frame.opacity === 0));
    return {cancel() { this.cancelled = true; }};
  };
  menu.start(() => assert.fail('cancelled fight started'), {onCancel: () => cancelled++});
  menu.advance();
  for (let i = 0; i < 5; i++) menu.advance();
  const reveal = menu.motion;
  menu.handleKey({key: 'Escape', type: 'keydown', preventDefault(){}, stopImmediatePropagation(){}});
  assert.ok(reveal.cancelled && scene.input.enabled);
  reveal.onfinish();
  assert.equal(cancelled, 1);
});

test('cancelling or leaving during a card discards the pending fight and allows a fresh intro', () => {
  const {menu, scene} = introFixture();
  const fail = () => assert.fail('cancelled fight started');
  menu.start(fail);
  menu.advance();
  menu.handleKey({key: 'Escape', type: 'keydown', preventDefault(){}, stopImmediatePropagation(){}});
  assert.ok(scene.input.enabled);
  menu.advance();
  assert.ok(menu.start(fail));
  assert.equal(menu.body.querySelector('h2').textContent, 'THE LICH LORD!');
  menu.destroy();
  menu.advance();
  assert.ok(scene.input.keyboard.enabled);
});

test('a moving card ignores extra advances, and cancelling an exit invalidates its completion', () => {
  const {menu, scene} = introFixture();
  menu.win.matchMedia = () => ({matches: false});
  menu.panel.animate = () => ({cancel() {}});
  for (const band of menu.bands) band.animate = () => ({cancel() { this.cancelled = true; }});
  menu.start(() => assert.fail('cancelled fight started'));
  menu.advance();
  menu.motion.onfinish(); // portrait exit, then first card entry
  const entering = menu.motion;
  menu.advance();
  assert.equal(menu.motion, entering);
  entering.onfinish();
  const pulses = menu.pulses;
  menu.advance();
  const leaving = menu.motion;
  menu.advance();
  assert.equal(menu.motion, leaving);
  menu.close();
  menu.start(() => assert.fail('new fight started early'));
  leaving.onfinish();
  assert.equal(menu.index, -1);
  assert.ok(menu.active && !scene.input.enabled);
  assert.ok(pulses.every(pulse => pulse.cancelled));
  menu.destroy();
});

test('a late portrait decode cannot advance a cancelled or restarted opening', async () => {
  const {menu, scene} = introFixture();
  let decoded;
  menu.art.decode = () => new Promise(resolve => { decoded = resolve; });
  menu.start(() => assert.fail('cancelled fight'));
  const stale = decoded;
  menu.advance();
  assert.equal(menu.root.dataset.opening, 'dark');
  menu.close();
  menu.start(() => {});
  stale();
  await Promise.resolve();
  assert.equal(menu.root.dataset.opening, 'dark');
  decoded();
  await Promise.resolve();
  assert.equal(menu.root.dataset.opening, 'ready');
  menu.advance();
  assert.equal(menu.index, 0);
  assert.equal(menu.body.querySelector('h2').textContent, 'The Lich Lord');
  menu.destroy();
  assert.ok(scene.input.enabled);
});
