import { GameMenuModal, node } from '../ui/GameMenuModal.js';
import { rng, zigzag } from '../vfx/lab/vendor/pixelfx/fx/lightning/_lib.js';

export function writeCaption(written, unwritten, line, length) {
  written.textContent = line.slice(0, length);
  unwritten.textContent = line.slice(length);
}

const cards = [
  { art: 'assets/lich-card-01.webp', portraitSide: 'left', lines: [
    'I AM THE DEVOURER OF A THOUSAND SOULS!',
    'THE SUPREME OVERLORD OF THE SEVEN FORGOTTEN KINGDOMS!',
  ] },
  { art: 'assets/lich/lich-card-02.png', portraitSide: 'right', lines: [
    'I AM THE UNCHALLENGED MASTER OF ETERNAL DARKNESS!',
    'THE ONE BEFORE WHOM EVEN DEATH MUST KNEEL!',
  ] },
  { art: 'assets/lich/lich-dragon-verdict.png', portraitSide: 'left', reveal: {
    type: 'verdict',
    closeAlt: 'The Lich raises a clenched fist',
    wideAlt: 'The Lich holds up a legal verdict in court beside a crying dragon',
  }, lines: [
    'I ONCE DEFEATED A DRAGON...',
    '...IN A LEGAL DISPUTE!',
  ] },
  { art: 'assets/lich/lich-cactus-ritual.png', portraitSide: 'right', reveal: {
    type: 'ritual',
    closeAlt: 'The Lich looks down as he casts a spell',
    wideAlt: 'The Lich raises a tiny potted cactus over a glowing ritual circle on an altar',
  }, lines: [
    'I ALSO SUCCESSFULLY RESURRECTED...',
    '...A DEAD HOUSEPLANT!',
  ] },
  { art: 'assets/lich/stare.webp', reveal: {
    type: 'stare',
    closeAlt: 'The Lich stares intensely',
    wideAlt: 'The Lich stares at a wall covered in tally marks beside a large hourglass',
    lineIndex: 2,
  }, lines: [
    'WITH MY TERRIFYING GAZE...',
    'I SET A WORLD RECORD!',
    '...FOR THE LONGEST UNINTERRUPTED STARE AT A WALL!',
  ] },
  { art: 'assets/lich/lich-army.webp', portraitSide: 'left', reveal: {
    type: 'army',
    closeAlt: 'The crowned Lich raises a hand under purple storm clouds',
    wideAlt: 'The Lich towers over ranks of armed skeletons',
    unionAlt: 'The Lich covers his face as his skeleton army holds up union protest signs',
  }, lines: [
    'I COMMAND AN INVINCIBLE ARMY OF THE UNDEAD!',
    'THOUSANDS OF WARRIORS OBEY MY EVERY COMMAND!',
    '...UNTIL THEY FORMED A UNION.',
  ] },
  { art: 'assets/lich/lich-fearsome-beast.png', reveal: {
    type: 'beast',
    beats: [
      {stage: 'shadow', alt: 'A horned silhouette flickers on a dark stone wall', delay: 500, characterDelay: 55},
      {stage: 'terror', alt: 'Claws and horns emerge in the wavering lantern light', delay: 520, characterDelay: 42},
      {stage: 'lich', alt: 'The frightened Lich recoils from the shadow', delay: 720},
      {stage: 'threat', alt: 'The Lich and the monstrous shadow face each other', delay: 1050},
      {stage: 'reveal', alt: 'A tiny gray kitten lifts its paws and casts the enormous shadow beside the terrified Lich', delay: 0},
    ],
  }, lines: [
    'I HAVE TAMED THE MOST FEARSOME BEAST IN THE UNDERWORLD!',
    'A CREATURE WHOSE VERY SHADOW MAKES DEMONS TREMBLE!',
    'AND YET... EVEN I, THE LICH LORD, DARE NOT APPROACH IT!',
    'ONE WRONG MOVE... AND MY ENTIRE KINGDOM MAY FALL!',
    'BEHOLD... THE ONE CREATURE EVEN DEATH CANNOT COMMAND!',
  ] },
  { art: 'assets/lich/lich-seven-realms.png', reveal: {
    type: 'realms',
    beats: [
      {stage: 'conqueror', alt: 'The crowned Lich grins over his steepled fingers', delay: 500, characterDelay: 46},
      {stage: 'board', alt: 'The Lich surveys a golden castle and smaller fortresses on a game board', delay: 680, pauseAfter: 650},
      {stage: 'reveal', alt: 'The Lich wins a board game against a dejected skeleton, kitten, cactus and weeping helmet', pauseBefore: 650},
    ],
  }, lines: [
    'I HAD GROWN BORED AFTER CONQUERING SEVEN REALMS...',
    'NOT A SINGLE OPPONENT COULD DEFEAT ME!',
    '...THEY WERE ALL PLAYING FOR THE FIRST TIME.',
  ] },
  { art: 'assets/lich/lich-staff-delivery.png', reveal: {
    type: 'delivery',
    beats: [
      {stage: 'paperwork', alt: 'A skeleton courier presents a long German checklist beside a ribboned crate', delay: 500, characterDelay: 46},
      {stage: 'staff', alt: 'The jubilant Lich celebrates the certified delivery, with his new staff in front of the crate', delay: 720},
    ],
  }, lines: [
    'THE GERMAN FEDERAL OFFICE FOR ARCANE EQUIPMENT REGULATION HAS RECOGNIZED MY GREATNESS!',
    'THEY PROVIDED ME WITH THIS STAFF — CERTIFIED, REGISTERED, AND FULLY COMPLIANT WITH ARCANE SAFETY REGULATIONS.',
  ] },
  { art: 'assets/lich/lich-german-manual.png', reveal: {
    type: 'manual',
    beats: [
      {stage: 'manual', alt: 'The furious Lich tears a German instruction manual in half', delay: 430, characterDelay: 32},
      {stage: 'manual', alt: 'The furious Lich holds both halves of the torn manual', delay: 430,
        pauseAt: 'I SPEAK SIX DEAD LANGUAGES...'},
      {stage: 'threat', alt: 'The Lich points directly at you, his eyes glowing blue', pauseBefore: 200, keepPrevious: true,
        emphasis: {text: 'YOU!', stage: 'accuse'}, pauseAfter: 650},
    ],
  }, lines: [
    "WHY DIDN'T THEY SEND AN ENGLISH MANUAL TOO?!",
    "I SPEAK SIX DEAD LANGUAGES... YET AFTER 817 YEARS, I STILL CAN'T READ GERMAN!",
    'ENOUGH TRYING TO UNDERSTAND GERMAN... I SHALL TEST IT DIRECTLY ON YOU!',
  ] },
];

function boltLine(doc, {pts, w}, width) {
  const line = doc.createElementNS('http://www.w3.org/2000/svg', 'polyline');
  line.setAttribute('points', pts.map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join(' '));
  line.setAttribute('stroke-width', String(width * w));
  line.setAttribute('vector-effect', 'non-scaling-stroke');
  return line;
}

// Keep the forks in the letterbox bands, independent of the moving portrait.
function lightningBand(doc, seed) {
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'lich-intro-lightning');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 640 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  for (const path of zigzag(rng(seed), -10, 52, 650, 37, .055, .8).paths) {
    svg.append(boltLine(doc, path, 1.6));
  }
  return svg;
}

function titleDischarge(doc) {
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'lich-title-discharge');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 640 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  const random = rng(29);
  for (const [x, y, endX, endY] of [[0, 80, 146, 87], [451, 13, 640, 20]]) {
    for (const path of zigzag(random, x, y, endX, endY, .055, .65).paths) {
      svg.append(boltLine(doc, path, 1.65));
    }
  }
  return svg;
}

// Coordinates follow the painted portrait; the bolt can extend past its edges.
function crownDischarge(doc) {
  const svgNode = tag => doc.createElementNS('http://www.w3.org/2000/svg', tag);
  const svg = svgNode('svg');
  svg.setAttribute('class', 'lich-crown-discharge');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 400 500');
  const random = rng(7);
  const bolt = zigzag(random, -190, -8, 152, 72, .19, .95);
  const channel = svgNode('g');
  channel.setAttribute('class', 'lich-strike-channel');
  for (const path of bolt.paths) channel.append(boltLine(doc, path, 2.8));
  svg.append(channel);

  const arcs = svgNode('g');
  arcs.setAttribute('class', 'lich-strike-arcs');
  for (const [x, y, endX, endY] of [[152, 72, 179, 54], [250, 69, 283, 92], [283, 92, 343, 64]]) {
    for (const path of zigzag(random, x, y, endX, endY, .21, .35).paths) {
      const line = boltLine(doc, path, 1.45);
      line.setAttribute('pathLength', '1');
      arcs.append(line);
    }
  }
  svg.append(arcs);
  appendLightningSparks(svgNode, svg, random, bolt, [.24, .38, .56, .71, .86, 1]);
  return svg;
}

function appendLightningSparks(svgNode, svg, random, bolt, fractions) {
  const trunk = bolt.paths[0].pts;
  for (const fraction of fractions) {
    const [x, y] = trunk[Math.round((trunk.length - 1) * fraction)];
    const spark = svgNode('circle');
    spark.setAttribute('cx', x);
    spark.setAttribute('cy', y);
    spark.setAttribute('r', random.range(.75, 1.3));
    spark.setAttribute('style', '--dx:' + random.range(-15, 16).toFixed(1) + 'px;--dy:' + random.range(-22, -9).toFixed(1) + 'px');
    svg.append(spark);
  }
}

function armyDischarge(doc) {
  const svgNode = tag => doc.createElementNS('http://www.w3.org/2000/svg', tag);
  const svg = svgNode('svg');
  svg.setAttribute('class', 'lich-army-discharge');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 400 500');
  svg.setAttribute('preserveAspectRatio', 'none');
  const random = rng(156);
  for (const [x, y, endX, endY] of [[-32, 99, 123, 212], [433, 38, 291, 171], [419, 239, 190, 297]]) {
    const bolt = zigzag(random, x, y, endX, endY, .17, .9);
    const channel = svgNode('g');
    channel.setAttribute('class', 'lich-strike-channel');
    for (const path of bolt.paths) channel.append(boltLine(doc, path, 2.45));
    svg.append(channel);
    const arc = zigzag(random, endX, endY, endX - 40, endY + 27, .23, .6);
    const arcs = svgNode('g');
    arcs.setAttribute('class', 'lich-strike-arcs');
    for (const path of arc.paths) {
      const line = boltLine(doc, path, 1.4);
      line.setAttribute('pathLength', '1');
      arcs.append(line);
    }
    svg.append(arcs);
    appendLightningSparks(svgNode, svg, random, bolt, [.44, .78, 1]);
  }
  return svg;
}

const blackoutMs = 480;
const openingRevealMs = 7500;
const openingBeholdMs = 4100;
const openingSuspenseAtMs = 6000;
const revealMs = 620;
const cardLightningMs = 240;
const firstLineDelayMs = 500;
const characterDelayMs = 30;
const armyLineDelayMs = 450;
const unionLineDelayMs = 1000;
const cardCameraMs = 800;
const introSeenKey = 'daa.lich-intro-seen';

export class LichIntro extends GameMenuModal {
  constructor(options) {
    super({...options, title: 'Lich Lord introduction'});
    this.root.className += ' lich-intro';
    this.root.style.animationDuration = blackoutMs + 'ms';
    this.body.setAttribute('aria-live', 'polite');
    this.next = this.button('Continue (Space)', 'lich-intro-next', () => this.advance());
    this.skip = this.button('Skip to fight', 'lich-intro-next lich-intro-skip', () => this.skipToLastLine());
    this.skip.hidden = true;
    try { this.introSeen = this.win?.localStorage?.getItem(introSeenKey) === '1'; } catch { /* Storage is optional. */ }
    this.panel.replaceChildren(this.body);
    this.bands = [lightningBand(this.doc, 14), lightningBand(this.doc, 31)];
    this.root.replaceChildren(this.bands[0], this.panel, this.next, this.skip, this.bands[1]);
    this.art = node(this.doc, 'img', 'lich-opening-art');
    this.art.alt = 'The crowned Lich Lord emerging from purple smoke';
    this.cardPortraits = cards.map(() => node(this.doc, 'img', 'lich-card-image'));
    this.unionPortrait = node(this.doc, 'img', 'lich-card-image lich-army-union');
  }

  start(onFinish, {onReveal, onCancel} = {}) {
    if (this.active) return false;
    this.index = -1;
    if (!this.open()) return false;
    this.skip.hidden = !this.introSeen;
    this.onFinish = onFinish;
    this.onReveal = onReveal;
    this.onCancel = onCancel;
    this.cardPortraits.forEach((image, index) => {
      if (!image.src) image.src = this.baseUrl + cards[index].art;
      image.alt = 'The crowned Lich Lord';
    });
    if (!this.unionPortrait.src) this.unionPortrait.src = this.baseUrl + 'assets/lich/lich-union.webp';
    this.next.focus({preventScroll: true});
    this.revealPortrait();
    return true;
  }

  showOverview() {
    if (this.index === -1) {
      this.root.dataset.opening = 'dark';
      if (!this.art.src) this.art.src = this.baseUrl + 'tools/lich-preview/lich_lord_intro_sombrio.png';
      this.portrait = node(this.doc, 'div', 'lich-opening-portrait');
      this.portrait.append(this.art);
      const behold = node(this.doc, 'p', 'lich-opening-line lich-opening-behold', 'BEHOLD, MORTAL!');
      const suspense = node(this.doc, 'p', 'lich-opening-line lich-opening-suspense', 'I AM...');
      const flash = node(this.doc, 'div', 'lich-opening-flash');
      flash.setAttribute('aria-hidden', 'true');
      const title = node(this.doc, 'h2', 'lich-opening-title', 'THE LICH LORD!');
      title.append(titleDischarge(this.doc));
      this.body.replaceChildren(this.portrait, flash, crownDischarge(this.doc), behold, suspense, title);
      return;
    }
    this.showIllustratedCard(cards[this.index]);
  }

  showIllustratedCard(card) {
    this.panel.dataset.portraitSide = card.portraitSide ?? 'center';
    delete this.panel.dataset.cardReveal;
    delete this.panel.dataset.revealStage;
    delete this.panel.dataset.armyDischarge;
    const portrait = node(this.doc, 'div', 'lich-card-art');
    const image = this.cardPortraits[this.index];
    if (card.reveal) {
      const firstBeat = card.reveal.beats?.[0];
      this.panel.dataset.cardReveal = card.reveal.type;
      this.panel.dataset.revealStage = firstBeat?.stage ?? 'close';
      image.alt = firstBeat?.alt ?? card.reveal.closeAlt;
    }
    if (card.reveal?.beats) {
      const frame = node(this.doc, 'div', 'lich-camera-frame');
      frame.setAttribute('style', '--lich-camera-duration:' + cardCameraMs + 'ms');
      frame.append(image);
      portrait.append(frame);
    } else portrait.append(image);
    if (card.reveal?.type === 'army') {
      image.className = 'lich-card-image lich-army-invincible';
      this.unionPortrait.alt = '';
      portrait.append(this.unionPortrait, armyDischarge(this.doc));
    }
    this.cardGlow = node(this.doc, 'div', 'lich-card-glow');
    this.cardGlow.setAttribute('aria-hidden', 'true');
    const speech = this.speech = node(this.doc, 'p', 'lich-card-speech');
    this.completedLines = null;
    if (card.reveal && !card.reveal.beats) {
      this.completedLines = node(this.doc, 'span', 'lich-card-completed-lines', '');
      speech.append(this.completedLines);
    }
    const visualLine = this.visualLine = node(this.doc, 'span', '');
    visualLine.setAttribute('aria-hidden', 'true');
    this.written = node(this.doc, 'span', '');
    this.unwritten = node(this.doc, 'span', 'lich-card-unwritten', card.lines[0]);
    visualLine.append(this.written, this.unwritten);
    this.announcement = node(this.doc, 'span', 'lich-card-announcement');
    speech.append(visualLine, this.announcement);
    this.punchline = card.reveal?.type === 'stare' ? node(this.doc, 'p', 'lich-stare-punchline') : null;
    this.body.replaceChildren(this.cardGlow, portrait, speech);
    if (card.reveal?.beats?.some(beat => beat.keepPrevious)) {
      this.completedLines = node(this.doc, 'p', 'lich-card-previous');
      this.body.append(this.completedLines);
    }
    if (this.punchline) this.body.append(this.punchline);
    this.lineIndex = 0;
  }

  writeLine(delay) {
    const card = cards[this.index];
    if (this.index === cards.length - 1 && this.lineIndex === card.lines.length - 1) this.skip.hidden = true;
    const line = card.lines[this.lineIndex];
    let interval = characterDelayMs;
    const beat = card.reveal?.beats?.[this.lineIndex];
    if (beat) {
      this.panel.dataset.revealStage = beat.stage;
      this.cardPortraits[this.index].alt = beat.alt;
      interval = beat.characterDelay ?? characterDelayMs;
      delay = beat.delay ?? delay;
      if (beat.keepPrevious) this.completedLines.textContent = card.lines[this.lineIndex - 1];
    } else if (card.reveal?.type === 'army' && this.lineIndex === 1) {
      this.panel.dataset.revealStage = 'wide';
      this.cardPortraits[this.index].alt = card.reveal.wideAlt;
      delay = armyLineDelayMs;
    } else if (card.reveal?.type === 'army' && this.lineIndex === 2) {
      this.completedLines.textContent = card.lines[1];
      this.panel.dataset.revealStage = 'union';
      this.cardPortraits[this.index].alt = '';
      this.unionPortrait.alt = card.reveal.unionAlt;
      delay = unionLineDelayMs;
    } else if (card.reveal && this.lineIndex > 0) {
      this.completedLines.textContent = card.lines.slice(0, this.lineIndex).join('\n');
      if (this.lineIndex === (card.reveal.lineIndex ?? 1)) {
        this.panel.dataset.revealStage = 'wide';
        this.cardPortraits[this.index].alt = card.reveal.wideAlt;
        if (this.punchline) {
          this.speech.replaceChildren(this.completedLines);
          this.punchline.append(this.visualLine, this.announcement);
        }
      }
    }
    this.written.textContent = '';
    this.unwritten.textContent = line;
    this.announcement.textContent = '';
    let length = 0;
    const write = () => {
      if (this.reducedMotion) return this.finishLine();
      length++;
      if (length === line.length) {
        this.finishLine();
        return;
      }
      writeCaption(this.written, this.unwritten, line, length);
      if (beat?.emphasis && length === line.length - beat.emphasis.text.length + 1) {
        this.panel.dataset.revealStage = beat.emphasis.stage;
      }
      this.lineTimer = setTimeout(write, length === beat?.pauseAt?.length ? 520 : interval);
    };
    if (beat?.pauseBefore) {
      this.holdCaption(beat.pauseBefore + (this.reducedMotion ? 0 : cardCameraMs), write);
    } else if (this.reducedMotion || delay === 0) write();
    else this.lineTimer = setTimeout(write, delay);
  }

  holdCaption(duration, onEnd) {
    this.captionHolding = true;
    this.next.setAttribute('aria-disabled', 'true');
    this.lineTimer = setTimeout(() => {
      this.lineTimer = null;
      this.captionHolding = false;
      this.next.setAttribute('aria-disabled', 'false');
      onEnd?.();
    }, duration);
  }

  finishLine() {
    clearTimeout(this.lineTimer);
    this.lineTimer = null;
    const card = cards[this.index];
    const line = card.lines[this.lineIndex];
    this.written.textContent = line;
    this.unwritten.textContent = '';
    this.announcement.textContent = line;
    const beat = card.reveal?.beats?.[this.lineIndex];
    if (beat?.emphasis) this.panel.dataset.revealStage = beat.emphasis.stage;
    if (beat?.pauseAfter) this.holdCaption(beat.pauseAfter);
    if (card.reveal?.type === 'army' && this.lineIndex === 1 &&
      !this.reducedMotion && !this.panel.dataset.armyDischarge) {
      this.stopCardLightning();
      this.panel.dataset.armyDischarge = 'active';
    }
  }

  revealPortrait() {
    const generation = this.generation;
    const reveal = () => {
      if (!this.active || this.index !== -1 || this.generation !== generation) return;
      this.portrait.style.animationDuration = openingRevealMs + 'ms';
      this.root.dataset.opening = 'rising';
      const reduced = this.reducedMotion;
      if (this.portrait.animate) {
        this.openingTextTimers = [
          setTimeout(() => { this.root.dataset.openingLine = 'behold'; }, openingBeholdMs),
          setTimeout(() => { this.root.dataset.openingLine = 'suspense'; }, openingSuspenseAtMs),
        ];
      }
      this.animate(this.portrait, [
        {opacity: 0, filter: 'brightness(.12)', transform: 'scale(.965)'},
        {opacity: 0, filter: 'brightness(.12)', offset: .20},
        {opacity: .44, filter: 'brightness(.40)', offset: .44},
        {opacity: .81, filter: 'brightness(.68)', offset: .72},
        {opacity: 1, filter: 'brightness(1)', transform: 'scale(1)'},
      ], reduced ? {duration: 0, delay: openingRevealMs, fill: 'forwards'}
        : {duration: openingRevealMs, fill: 'both'}, () => {
        this.clearOpeningText();
        this.root.dataset.opening = 'ready';
        this.next.focus({preventScroll: true});
      });
    };
    if (this.art.decode) {
      this.art.decode().then(reveal, () => {
        if (this.active && this.index === -1 && this.generation === generation) this.firstCard();
      });
    } else reveal();
  }

  firstCard() {
    delete this.root.dataset.opening;
    this.index = 0;
    this.showOverview();
    this.enterCard();
  }

  get reducedMotion() {
    return this.win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }

  animate(target, frames, options, done) {
    if (!target.animate) {
      done();
      return;
    }
    const motion = target.animate(frames, options);
    this.motion = motion;
    this.next.setAttribute('aria-disabled', 'true');
    motion.onfinish = () => {
      if (this.motion !== motion) return;
      this.motion = null;
      motion.cancel();
      this.next.setAttribute('aria-disabled', 'false');
      done();
    };
  }

  slide(entering, delay, done) {
    if (this.reducedMotion) {
      done();
      return;
    }
    const fromLeft = this.index % 2 === 0;
    const side = (entering === fromLeft) ? '-105vw' : '105vw';
    const outside = {transform: 'translateX(' + side + ')'};
    const center = {transform: 'translateX(0)'};
    this.animate(this.panel, entering ? [outside, center] : [center, outside], {
      duration: entering ? 540 : 260, delay, fill: 'both',
      easing: entering ? 'cubic-bezier(.16,.84,.21,1)' : 'cubic-bezier(.55,.02,.82,.4)',
    }, done);
  }

  enterCard(delay = 0) {
    this.slide(true, delay, () => {
      this.writeLine(firstLineDelayMs);
      if (cards[this.index].reveal?.beats || this.reducedMotion || !this.bands[0].animate) return;
      this.scheduleCardLightning(Math.floor(Math.random() * this.bands.length), 260 + Math.random() * 380);
    });
  }

  scheduleCardLightning(bandIndex, delay) {
    this.cardLightningTimer = setTimeout(() => {
      if (this.reducedMotion) return;
      this.cardLightning?.cancel();
      this.cardLightning = this.bands[bandIndex].animate(
        [{opacity: 0}, {opacity: .58, offset: .18}, {opacity: .23, offset: .5}, {opacity: 0}],
        {duration: cardLightningMs},
      );
      if (this.cardGlow) {
        this.cardGlowPulse?.cancel();
        this.cardGlowPulse = this.cardGlow.animate?.(
          [{opacity: 0}, {opacity: .34, offset: .18}, {opacity: .11, offset: .5}, {opacity: 0}],
          {duration: cardLightningMs},
        );
      }
      // Leave both bands dark between pulses so the text stays the focus.
      this.scheduleCardLightning(1 - bandIndex, 1300 + Math.random() * 1000);
    }, delay);
  }

  advance() {
    if (!this.active || this.motion || this.captionHolding) return;
    if (this.index === -1) {
      if (this.root.dataset.opening === 'ready') {
        this.animate(this.panel, [{opacity: 1}, {opacity: 0}],
          {duration: this.reducedMotion ? 0 : 340, easing: 'ease-in', fill: 'both'}, () => this.firstCard());
      }
      return;
    }
    if (this.lineTimer != null) {
      this.finishLine();
      return;
    }
    if (this.lineIndex + 1 < cards[this.index].lines.length) {
      this.lineIndex++;
      this.writeLine(characterDelayMs);
      return;
    }
    if (this.index === cards.length - 1) {
      this.introSeen = true;
      try { this.win?.localStorage?.setItem(introSeenKey, '1'); } catch { /* Keep it in memory. */ }
      this.reveal();
      return;
    }
    this.stopCardLightning();
    this.slide(false, 0, () => {
      this.index++;
      this.showOverview();
      this.enterCard();
    });
  }

  skipToLastLine() {
    if (!this.active || this.skip.hidden) return;
    this.skip.hidden = true;
    this.motion?.cancel();
    this.motion = null;
    this.clearOpeningText();
    delete this.root.dataset.opening;
    this.stopCardLightning();
    clearTimeout(this.lineTimer);
    this.captionHolding = false;
    this.next.setAttribute('aria-disabled', 'false');
    this.index = cards.length - 1;
    this.showOverview();
    this.lineIndex = cards[this.index].lines.length - 1;
    this.writeLine(0);
    this.finishLine();
    this.next.focus({preventScroll: true});
  }

  reveal() {
    this.stopCardLightning();
    this.prepareReveal();
    const fade = this.reducedMotion ? 0 : revealMs;
    this.animate(this.root, [{opacity: fade ? 1 : 0}, {opacity: 0}], {
      duration: fade, easing: 'linear', fill: 'both',
    }, () => this.complete());
  }

  prepareReveal() {
    const reveal = this.onReveal;
    this.onReveal = null;
    reveal?.();
  }

  complete() {
    if (!this.active) return false;
    const finish = this.onFinish;
    this.prepareReveal();
    this.close({notifyCancel: false});
    finish?.();
    return true;
  }

  stopCardLightning() {
    clearTimeout(this.cardLightningTimer);
    this.cardLightningTimer = null;
    this.cardLightning?.cancel();
    this.cardLightning = null;
    this.cardGlowPulse?.cancel();
    this.cardGlowPulse = null;
  }

  clearOpeningText() {
    for (const timer of this.openingTextTimers ?? []) clearTimeout(timer);
    this.openingTextTimers = [];
    delete this.root.dataset.openingLine;
  }

  // The backdrop covers the arena; an incidental click outside the card does nothing.
  handleBackdrop() {}

  handleKey(event) {
    if (this.active && event.key === ' ' && !event.target?.closest?.('[data-modal-tools]')) {
      // Suppress native button activation on keyup after handling Space here.
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type === 'keydown' && !event.repeat) {
        if (event.target === this.skip) this.skipToLastLine();
        else this.advance();
      }
      return;
    }
    if (this.active && event.repeat && event.key === 'Enter') {
      event.preventDefault();
    }
    super.handleKey(event);
    if (this.active && event.type === 'keydown' && event.key === 'Tab' && !this.root.querySelector('[data-modal-tools]')) {
      const target = !this.skip.hidden && this.doc.activeElement !== this.skip ? this.skip : this.next;
      target.focus({preventScroll: true});
    }
  }

  close({notifyCancel = true, ...options} = {}) {
    delete this.root.dataset.opening;
    this.clearOpeningText();
    delete this.panel.dataset.portraitSide;
    delete this.panel.dataset.cardReveal;
    delete this.panel.dataset.revealStage;
    delete this.panel.dataset.armyDischarge;
    this.motion?.cancel();
    this.motion = null;
    this.stopCardLightning();
    clearTimeout(this.lineTimer);
    this.lineTimer = null;
    this.captionHolding = false;
    this.cardGlow = this.written = this.unwritten = this.announcement = null;
    this.completedLines = null;
    this.speech = this.punchline = this.visualLine = null;
    this.next.setAttribute('aria-disabled', 'false');
    this.skip.hidden = true;
    this.onFinish = null;
    this.onReveal = null;
    const cancel = this.onCancel;
    this.onCancel = null;
    super.close(options);
    if (notifyCancel) cancel?.();
  }
}
