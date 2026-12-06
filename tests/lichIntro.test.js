import test from 'node:test';
import assert from 'node:assert/strict';
import { LichIntro } from '../src/swamp/LichIntro.js';
import { menuFixture } from './helpers/menuFixture.js';

function introFixture() {
  const fixture = menuFixture(LichIntro);
  fixture.scene.textures = {getBase64: (clip, frame) => clip + '#' + frame};
  return fixture;
}

function leaveIllustratedCard(menu, lineCount = 2) {
  for (let i = 0; i < lineCount; i++) {
    if (menu.lineTimer != null) menu.advance();
    menu.advance();
  }
}

test('skipping the intro during its fade hands input to the summon once', () => {
  const {menu, scene} = introFixture();
  let revealed = 0, finished = 0, cancelled = 0;
  menu.root.animate = () => ({cancel() {}});
  menu.start(() => {
    assert.equal(scene.input.enabled, true);
    finished++;
  }, {onReveal: () => revealed++, onCancel: () => cancelled++});
  menu.reveal();
  const previousFade = menu.motion;
  assert.equal(menu.complete(), true);
  assert.equal(menu.complete(), false);
  previousFade.onfinish();
  assert.deepEqual({revealed, finished, cancelled}, {revealed: 1, finished: 1, cancelled: 0});
});

test('the intro runs through the staff delivery and manual before combat', ({mock}) => {
  mock.timers.enable({apis: ['setTimeout']});
  const {menu, scene, doc} = introFixture();
  let fights = 0;
  let revealed = false;
  menu.root.animate = (frames, options) => {
    assert.equal(frames[0].opacity, 1);
    assert.equal(frames.at(-1).opacity, 0);
    assert.equal(options.duration, 620);
    return {cancel() {}};
  };
  assert.ok(menu.start(() => {
    assert.ok(revealed);
    assert.ok(scene.input.enabled && scene.input.keyboard.enabled);
    fights++;
  }, {onReveal: () => { revealed = true; }}));
  assert.equal(menu.start(() => assert.fail('duplicate start')), false);
  assert.equal(menu.skip.hidden, true);
  assert.equal(menu.root.querySelector('button'), menu.next);
  assert.equal(menu.panel.querySelector('button'), undefined);
  assert.equal(menu.body.querySelector('h2').textContent, 'THE LICH LORD!');
  menu.advance();
  assert.equal(menu.index, 0);
  assert.match(menu.body.querySelector('img').src, /lich-card-01\.webp$/);
  assert.equal(menu.body.querySelector('h2'), undefined);
  assert.equal(scene.input.enabled, false);
  leaveIllustratedCard(menu);
  assert.equal(fights, 0);
  assert.equal(scene.input.enabled, false);
  assert.equal(doc.activeElement, menu.next);
  assert.match(menu.body.querySelector('img').src, /assets\/lich\/lich-card-02\.png$/);
  assert.equal(menu.panel.dataset.portraitSide, 'right');
  menu.next.events.click();
  assert.equal(menu.written.textContent, 'I AM THE UNCHALLENGED MASTER OF ETERNAL DARKNESS!');
  menu.next.events.click();
  menu.next.events.click();
  assert.equal(menu.written.textContent, 'THE ONE BEFORE WHOM EVEN DEATH MUST KNEEL!');
  assert.equal(revealed, false);
  menu.next.events.click();
  assert.equal(menu.index, 2);
  const verdict = menu.body.querySelector('img');
  assert.match(verdict.src, /lich-dragon-verdict\.png$/);
  assert.equal(menu.panel.dataset.cardReveal, 'verdict');
  assert.equal(menu.panel.dataset.revealStage, 'close');
  menu.next.events.click();
  assert.equal(menu.written.textContent, 'I ONCE DEFEATED A DRAGON...');
  assert.equal(menu.completedLines.textContent, '');
  assert.equal(menu.panel.dataset.revealStage, 'close');
  menu.next.events.click();
  assert.equal(menu.panel.dataset.revealStage, 'wide');
  assert.equal(menu.completedLines.textContent, 'I ONCE DEFEATED A DRAGON...');
  assert.equal(menu.written.textContent, '');
  assert.equal(menu.body.querySelector('img'), verdict);
  menu.next.events.click();
  assert.equal(menu.written.textContent, '...IN A LEGAL DISPUTE!');
  assert.equal(menu.completedLines.textContent, 'I ONCE DEFEATED A DRAGON...');
  assert.equal(revealed, false);
  menu.next.events.click();
  assert.equal(menu.index, 3);
  const ritual = menu.body.querySelector('img');
  assert.match(ritual.src, /lich-cactus-ritual\.png$/);
  assert.equal(menu.panel.dataset.cardReveal, 'ritual');
  assert.equal(menu.panel.dataset.revealStage, 'close');
  assert.equal(menu.completedLines.textContent, '');
  menu.next.events.click();
  assert.equal(menu.written.textContent, 'I ALSO SUCCESSFULLY RESURRECTED...');
  assert.equal(menu.panel.dataset.revealStage, 'close');
  menu.next.events.click();
  assert.equal(menu.panel.dataset.revealStage, 'wide');
  assert.equal(menu.body.querySelector('img'), ritual);
  assert.equal(menu.completedLines.textContent, 'I ALSO SUCCESSFULLY RESURRECTED...');
  assert.equal(menu.written.textContent, '');
  menu.next.events.click();
  assert.equal(menu.written.textContent, '...A DEAD HOUSEPLANT!');
  menu.next.events.click();
  assert.equal(menu.index, 4);
  const stare = menu.body.querySelector('img');
  assert.match(stare.src, /lich\/stare\.webp$/);
  assert.equal(menu.panel.dataset.cardReveal, 'stare');
  menu.next.events.click();
  assert.equal(menu.written.textContent, 'WITH MY TERRIFYING GAZE...');
  menu.next.events.click();
  assert.equal(menu.panel.dataset.revealStage, 'close');
  menu.next.events.click();
  assert.equal(menu.written.textContent, 'I SET A WORLD RECORD!');
  menu.next.events.click();
  assert.equal(menu.panel.dataset.revealStage, 'wide');
  assert.equal(menu.body.querySelector('img'), stare);
  assert.equal(menu.completedLines.textContent, 'WITH MY TERRIFYING GAZE...\nI SET A WORLD RECORD!');
  assert.equal(menu.punchline.contains(menu.written), true);
  menu.next.events.click();
  assert.equal(menu.written.textContent, '...FOR THE LONGEST UNINTERRUPTED STARE AT A WALL!');
  menu.next.events.click();
  assert.equal(menu.index, 5);
  assert.equal(menu.panel.dataset.cardReveal, 'army');
  assert.match(menu.body.querySelector('img').src, /lich-army\.webp$/);
  assert.match(menu.unionPortrait.src, /lich-union\.webp$/);
  leaveIllustratedCard(menu, 3);
  assert.equal(menu.panel.dataset.cardReveal, 'beast');
  leaveIllustratedCard(menu, 4);
  leaveIllustratedCard(menu, 1);
  assert.equal(menu.panel.dataset.cardReveal, 'realms');
  const boardGame = menu.body.querySelector('img');
  assert.match(boardGame.src, /lich-seven-realms\.png$/);
  assert.equal(menu.panel.dataset.revealStage, 'conqueror');
  leaveIllustratedCard(menu, 1);
  assert.equal(menu.panel.dataset.revealStage, 'board');
  assert.equal(menu.completedLines, null);
  menu.advance();
  assert.equal(menu.written.textContent, 'NOT A SINGLE OPPONENT COULD DEFEAT ME!');
  menu.advance();
  mock.timers.tick(649);
  menu.advance();
  assert.equal(menu.panel.dataset.revealStage, 'board');
  mock.timers.tick(1);
  menu.advance();
  assert.equal(menu.panel.dataset.revealStage, 'reveal');
  assert.equal(menu.body.querySelector('img'), boardGame);
  assert.equal(menu.written.textContent, '');
  mock.timers.tick(1449);
  menu.advance();
  assert.equal(menu.written.textContent, '');
  mock.timers.tick(1);
  assert.equal(menu.written.textContent, '.');
  leaveIllustratedCard(menu, 1);
  assert.equal(menu.panel.dataset.cardReveal, 'delivery');
  const delivery = menu.body.querySelector('img');
  assert.match(delivery.src, /lich-staff-delivery\.png$/);
  assert.equal(menu.panel.dataset.revealStage, 'paperwork');
  leaveIllustratedCard(menu, 1);
  assert.equal(menu.panel.dataset.revealStage, 'staff');
  assert.equal(menu.body.querySelector('img'), delivery);
  leaveIllustratedCard(menu, 1);
  assert.equal(menu.panel.dataset.cardReveal, 'manual');
  assert.match(menu.body.querySelector('img').src, /lich-german-manual\.png$/);
  leaveIllustratedCard(menu, 1);
  assert.equal(menu.panel.dataset.revealStage, 'manual');
  assert.equal(menu.completedLines.textContent ?? '', '');
  mock.timers.tick(430);
  const complaint = 'I SPEAK SIX DEAD LANGUAGES...';
  for (let i = 1; i < complaint.length; i++) mock.timers.tick(30);
  assert.equal(menu.written.textContent, complaint);
  mock.timers.tick(519);
  assert.equal(menu.written.textContent, complaint);
  mock.timers.tick(1);
  assert.equal(menu.written.textContent, complaint + ' ');
  leaveIllustratedCard(menu, 1);
  assert.equal(menu.panel.dataset.revealStage, 'threat');
  assert.equal(menu.completedLines.textContent, "I SPEAK SIX DEAD LANGUAGES... YET AFTER 817 YEARS, I STILL CAN'T READ GERMAN!");
  menu.advance();
  mock.timers.tick(999);
  assert.equal(menu.written.textContent, '');
  mock.timers.tick(1);
  const threat = 'ENOUGH TRYING TO UNDERSTAND GERMAN... I SHALL TEST IT DIRECTLY ON Y';
  for (let i = 1; i < threat.length; i++) mock.timers.tick(30);
  assert.equal(menu.written.textContent, threat);
  assert.equal(menu.panel.dataset.revealStage, 'accuse');
  mock.timers.tick(30);
  mock.timers.tick(30);
  mock.timers.tick(30);
  assert.match(menu.written.textContent, /YOU!$/);
  menu.advance();
  assert.equal(revealed, false);
  mock.timers.tick(650);
  menu.advance();
  assert.ok(revealed && menu.active && !scene.input.enabled);
  menu.advance();
  assert.equal(fights, 0);
  menu.motion.onfinish();
  assert.equal(menu.active, false);
  assert.equal(menu.panel.dataset.cardReveal, undefined);
  assert.equal(menu.panel.dataset.revealStage, undefined);
  assert.equal(menu.completedLines, null);
  menu.advance();
  assert.equal(fights, 1);
  assert.equal(menu.introSeen, true);
});

test('returning viewers can jump to the last line and still confirm the fight', async ({mock}) => {
  mock.timers.enable({apis: ['setTimeout']});
  const {menu, scene} = introFixture();
  let decode, fights = 0;
  menu.art.decode = () => new Promise(resolve => { decode = resolve; });
  menu.start(() => fights++);
  assert.equal(menu.skip.hidden, true);
  menu.close();
  menu.introSeen = true;
  menu.start(() => fights++);
  assert.equal(menu.skip.hidden, false);
  menu.skip.events.click();
  decode();
  await Promise.resolve();
  assert.equal(menu.panel.dataset.revealStage, 'accuse');
  assert.equal(menu.written.textContent, 'ENOUGH TRYING TO UNDERSTAND GERMAN... I SHALL TEST IT DIRECTLY ON YOU!');
  assert.equal(menu.skip.hidden, true);
  assert.equal(scene.input.enabled, false);
  assert.equal(fights, 0);
  mock.timers.tick(650);
  menu.advance();
  assert.equal(fights, 1);
  assert.equal(scene.input.enabled, true);
});

test('Escape during the reveal restores input and cancels the queued fight', ({mock}) => {
  mock.timers.enable({apis: ['setTimeout']});
  const {menu, scene} = introFixture();
  let cancelled = 0;
  menu.win.matchMedia = () => ({matches: true});
  menu.root.animate = frames => {
    assert.ok(frames.every(frame => frame.opacity === 0));
    return {cancel() { this.cancelled = true; }};
  };
  menu.start(() => assert.fail('cancelled fight started'), {onCancel: () => {
    assert.ok(scene.input.enabled && scene.input.keyboard.enabled);
    cancelled++;
  }});
  menu.advance();
  leaveIllustratedCard(menu);
  leaveIllustratedCard(menu);
  leaveIllustratedCard(menu);
  leaveIllustratedCard(menu);
  leaveIllustratedCard(menu, 3);
  leaveIllustratedCard(menu, 3);
  leaveIllustratedCard(menu, 4);
  menu.advance();
  menu.advance(); // Conqueror → board.
  mock.timers.tick(650);
  menu.advance(); // Pull back to the full illustration.
  mock.timers.tick(650);
  menu.advance();
  leaveIllustratedCard(menu, 2);
  leaveIllustratedCard(menu, 2);
  mock.timers.tick(200);
  mock.timers.tick(650);
  menu.advance();
  const reveal = menu.motion;
  menu.handleKey({key: 'Escape', type: 'keydown', preventDefault(){}, stopImmediatePropagation(){}});
  assert.ok(reveal.cancelled && scene.input.enabled);
  reveal.onfinish();
  assert.equal(cancelled, 1);
});

test('the beast progresses through five shots using one image and reveals the cat with its caption', ({mock}) => {
  mock.timers.enable({apis: ['setTimeout']});
  const {menu} = introFixture();
  menu.start(() => assert.fail('cancelled fight started'));
  menu.advance();
  for (const lines of [2, 2, 2, 2, 3, 3]) leaveIllustratedCard(menu, lines);
  const art = menu.body.querySelector('img');
  assert.match(art.src, /lich-fearsome-beast\.png$/);
  assert.equal(menu.cardLightningTimer, null);
  mock.timers.tick(500);
  assert.equal(menu.written.textContent, 'I');
  mock.timers.tick(54);
  assert.equal(menu.written.textContent, 'I');
  mock.timers.tick(1);
  assert.equal(menu.written.textContent, 'I ');
  assert.equal(menu.panel.dataset.revealStage, 'shadow');
  for (const stage of ['terror', 'lich', 'threat']) {
    menu.advance(); // Finish the current line before Continue can change the shot.
    menu.advance();
    assert.equal(menu.panel.dataset.revealStage, stage);
    assert.equal(menu.body.querySelector('img'), art);
    assert.equal(menu.written.textContent, '');
    assert.equal(menu.completedLines, null);
  }
  menu.advance(); // Complete the threat.
  menu.advance(); // Start revealing the kitten and writing its caption together.
  assert.equal(menu.panel.dataset.revealStage, 'reveal');
  assert.equal(menu.body.querySelector('img'), art);
  assert.equal(menu.written.textContent, 'B');
  mock.timers.tick(30);
  assert.equal(menu.written.textContent, 'BE');
  menu.advance();
  assert.equal(menu.written.textContent, 'BEHOLD... THE ONE CREATURE EVEN DEATH CANNOT COMMAND!');
  assert.equal(menu.lineTimer, null);
  menu.destroy();
  mock.timers.tick(5000);
  assert.equal(menu.lineTimer, null);
});

test('the army zooms out for line two and retains only that line for the union punchline', ({mock}) => {
  mock.timers.enable({apis: ['setTimeout']});
  for (const skip of [false, true]) {
    const {menu, scene} = introFixture();
    menu.start(() => assert.fail('cancelled fight started'));
    menu.advance();
    for (let i = 0; i < 4; i++) leaveIllustratedCard(menu);
    leaveIllustratedCard(menu, 3);
    menu.advance();
    assert.equal(menu.panel.dataset.revealStage, 'close');
    assert.equal(menu.written.textContent, 'I COMMAND AN INVINCIBLE ARMY OF THE UNDEAD!');
    menu.advance();
    assert.equal(menu.panel.dataset.armyDischarge, undefined);
    assert.equal(menu.panel.dataset.revealStage, 'wide');
    assert.equal(menu.completedLines.textContent, '');
    if (skip) menu.advance();
    else {
      mock.timers.tick(450);
      for (const _ of 'THOUSANDS OF WARRIORS OBEY MY EVERY COMMAND!') mock.timers.tick(30);
    }
    assert.equal(menu.written.textContent, 'THOUSANDS OF WARRIORS OBEY MY EVERY COMMAND!');
    assert.equal(menu.panel.dataset.armyDischarge, 'active');
    assert.equal(menu.panel.dataset.revealStage, 'wide');
    menu.advance();
    assert.equal(menu.panel.dataset.revealStage, 'union');
    assert.equal(menu.completedLines.textContent, 'THOUSANDS OF WARRIORS OBEY MY EVERY COMMAND!');
    assert.equal(menu.written.textContent, '');
    mock.timers.tick(999);
    assert.equal(menu.written.textContent, '');
    mock.timers.tick(1);
    assert.equal(menu.written.textContent, '.');
    menu.handleKey({key: 'Escape', type: 'keydown', preventDefault(){}, stopImmediatePropagation(){}});
    assert.equal(menu.panel.dataset.armyDischarge, undefined);
    assert.equal(menu.lineTimer, null);
    assert.equal(scene.input.enabled, true);
    menu.destroy();
  }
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

test('a moving card ignores extra advances, and cancelling an exit invalidates its completion', ({mock}) => {
  mock.timers.enable({apis: ['setTimeout']});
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
  mock.timers.tick(650);
  const pulse = menu.cardLightning;
  assert.ok(pulse);
  leaveIllustratedCard(menu);
  const leaving = menu.motion;
  menu.advance();
  assert.equal(menu.motion, leaving);
  menu.close();
  menu.start(() => assert.fail('new fight started early'));
  leaving.onfinish();
  assert.equal(menu.index, -1);
  assert.ok(menu.active && !scene.input.enabled);
  assert.ok(pulse.cancelled);
  menu.destroy();
});

test('card lightning repeats with varied gaps and stops between cards and on Escape', ({mock}) => {
  mock.timers.enable({apis: ['setTimeout']});
  const randomValues = [.25, .5, .1, .7];
  mock.method(Math, 'random', () => randomValues.shift() ?? .5);
  const {menu, scene} = introFixture();
  menu.win.matchMedia = () => ({matches: false});
  menu.panel.animate = () => ({cancel() {}});
  const pulses = [];
  menu.bands.forEach((band, index) => {
    band.animate = (_frames, options) => {
      assert.equal(options.duration, 240);
      pulses.push(index);
      return {cancel() {}};
    };
  });
  menu.start(() => assert.fail('cancelled fight started'));
  menu.advance();
  menu.motion.onfinish(); // Leave the opening.
  menu.motion.onfinish(); // First card in place.
  const glows = [];
  menu.cardGlow.animate = (_frames, options) => {
    glows.push({duration: options.duration, cancel() { this.cancelled = true; }});
    return glows.at(-1);
  };
  mock.timers.tick(449);
  assert.deepEqual(pulses, []);
  mock.timers.tick(1);
  assert.deepEqual(pulses, [0]);
  mock.timers.tick(1399);
  assert.deepEqual(pulses, [0]);
  mock.timers.tick(1);
  assert.deepEqual(pulses, [0, 1]);
  mock.timers.tick(1999);
  assert.deepEqual(pulses, [0, 1]);
  mock.timers.tick(1);
  assert.deepEqual(pulses, [0, 1, 0]);
  assert.deepEqual(glows.map(glow => glow.duration), [240, 240, 240]);

  leaveIllustratedCard(menu);
  assert.ok(glows.every(glow => glow.cancelled));
  mock.timers.tick(3000);
  assert.deepEqual(pulses, [0, 1, 0]);
  menu.motion.onfinish(); // First card out.
  menu.motion.onfinish(); // Second card in place.
  mock.timers.tick(650);
  assert.deepEqual(pulses, [0, 1, 0, 1]);
  menu.handleKey({key: 'Escape', type: 'keydown', preventDefault(){}, stopImmediatePropagation(){}});
  mock.timers.tick(3000);
  assert.deepEqual(pulses, [0, 1, 0, 1]);
  assert.equal(scene.input.enabled, true);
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
  assert.equal(menu.panel.dataset.portraitSide, 'left');
  menu.destroy();
  assert.ok(scene.input.enabled);
});

test('opening captions reach the title at 7.5s, hold for Continue and reset on cancel', ({mock}) => {
  mock.timers.enable({apis: ['setTimeout']});
  const {menu, doc, scene} = introFixture();
  const createElement = doc.createElement;
  doc.createElement = tag => Object.assign(createElement(tag), {animate: (_frames, timing) => ({timing, cancel() {}})});
  menu.start(() => assert.fail('cancelled fight started'));
  assert.equal(menu.motion.timing.duration, 7500);
  mock.timers.tick(4099);
  assert.equal(menu.root.dataset.openingLine, undefined);
  mock.timers.tick(1);
  assert.equal(menu.root.dataset.openingLine, 'behold');
  mock.timers.tick(1899);
  assert.equal(menu.root.dataset.openingLine, 'behold');
  mock.timers.tick(1);
  assert.equal(menu.root.dataset.openingLine, 'suspense');
  mock.timers.tick(1499);
  menu.advance();
  assert.equal(menu.index, -1);
  assert.equal(menu.root.dataset.opening, 'rising');
  mock.timers.tick(1);
  menu.motion.onfinish();
  assert.equal(menu.root.dataset.openingLine, undefined);
  assert.equal(menu.root.dataset.opening, 'ready');
  assert.ok(menu.body.querySelector('h2').querySelector('svg'));
  mock.timers.tick(1500);
  assert.equal(menu.index, -1);
  assert.equal(menu.root.dataset.opening, 'ready');
  assert.equal(doc.activeElement, menu.next);
  menu.close();
  menu.win.matchMedia = () => ({matches: true});
  menu.start(() => {});
  assert.deepEqual(menu.motion.timing, {duration: 0, delay: 7500, fill: 'forwards'});
  mock.timers.tick(6000);
  assert.equal(menu.root.dataset.openingLine, 'suspense');
  menu.motion.onfinish();
  menu.close();
  menu.start(() => {});
  menu.close();
  mock.timers.tick(7500);
  assert.equal(menu.root.dataset.openingLine, undefined);
  assert.equal(scene.input.enabled, true);
  menu.destroy();
});

test('Space behaves like Continue once per press and passes through outside the intro', () => {
  const {menu, listeners, scene} = introFixture();
  const space = (type = 'keydown', repeat = false) => {
    let prevented = false;
    let stopped = false;
    listeners.get(type)({
      key: ' ', type, repeat,
      preventDefault() { prevented = true; },
      stopImmediatePropagation() { stopped = true; },
    });
    return [prevented, stopped];
  };
  assert.deepEqual(space(), [false, false]);
  menu.start(() => assert.fail('cancelled fight started'));
  assert.equal(menu.next.textContent, 'Continue (Space)');
  assert.deepEqual(space(), [true, true]);
  assert.equal(menu.index, 0);
  assert.deepEqual(space('keydown', true), [true, true]);
  assert.deepEqual(space('keyup'), [true, true]);
  assert.equal(menu.written.textContent, '');
  space();
  assert.equal(menu.written.textContent, 'I AM THE DEVOURER OF A THOUSAND SOULS!');
  space('keydown', true);
  space('keyup');
  assert.equal(menu.lineIndex, 0);
  space();
  assert.equal(menu.lineIndex, 1);
  assert.equal(menu.written.textContent, '');
  menu.handleKey({key: 'Escape', type: 'keydown', preventDefault(){}, stopImmediatePropagation(){}});
  assert.equal(scene.input.keyboard.enabled, true);
  assert.deepEqual(space(), [false, false]);
  assert.deepEqual(space('keyup'), [false, false]);
  menu.destroy();
});

test('the first card types one line at a time, skips with Continue and stops typing on Escape', ({mock}) => {
  mock.timers.enable({apis: ['setTimeout']});
  const {menu, scene} = introFixture();
  menu.start(() => assert.fail('cancelled fight started'));
  menu.advance();
  const portrait = menu.body.querySelector('img');
  mock.timers.tick(499);
  assert.equal(menu.written.textContent, '');
  mock.timers.tick(1);
  assert.equal(menu.written.textContent, 'I');
  mock.timers.tick(30);
  assert.equal(menu.written.textContent, 'I ');
  menu.next.events.click();
  assert.equal(menu.written.textContent, 'I AM THE DEVOURER OF A THOUSAND SOULS!');
  menu.next.events.click();
  assert.equal(menu.written.textContent, '');
  mock.timers.tick(30);
  assert.equal(menu.written.textContent, 'T');
  menu.next.events.click();
  assert.equal(menu.written.textContent, 'THE SUPREME OVERLORD OF THE SEVEN FORGOTTEN KINGDOMS!');
  assert.equal(menu.body.querySelector('img'), portrait);
  menu.next.events.click();
  assert.equal(menu.index, 1);
  mock.timers.tick(500);
  mock.timers.tick(30);
  assert.equal(menu.written.textContent, 'I ');
  const written = menu.written;
  menu.handleKey({key: 'Escape', type: 'keydown', preventDefault(){}, stopImmediatePropagation(){}});
  mock.timers.tick(3000);
  assert.equal(written.textContent, 'I ');
  assert.equal(scene.input.enabled, true);
  menu.destroy();
});
