import { GameMenuModal, node } from '../ui/GameMenuModal.js';
import { rng, zigzag } from '../vfx/lab/vendor/pixelfx/fx/lightning/_lib.js';

const cards = [
  { art: 'assets/lich-card-01.webp', portraitSide: 'left', lines: [
    'I AM THE DEVOURER OF A THOUSAND SOULS!',
    'I AM THE SUPREME OVERLORD OF THE SEVEN FORGOTTEN KINGDOMS!',
  ] },
  { art: 'assets/lich/lich-card-02.png', portraitSide: 'right', lines: [
    'I AM THE UNCHALLENGED MASTER OF ETERNAL DARKNESS!',
    'I AM THE ONE BEFORE WHOM EVEN DEATH MUST KNEEL!',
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
    closeAlt: 'The Lich towers over ranks of armed skeletons under purple storm clouds',
    wideAlt: 'The Lich covers his face as his skeleton army holds up union protest signs',
    lineIndex: 2,
  }, lines: [
    'I COMMAND AN INVINCIBLE ARMY OF THE UNDEAD!',
    'THOUSANDS OF WARRIORS OBEY MY EVERY COMMAND!',
    '...UNTIL THEY FORMED A UNION.',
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
const unionLineDelayMs = 1000;

export class LichIntro extends GameMenuModal {
  constructor(options) {
    super({...options, title: 'Lich Lord introduction'});
    this.root.className += ' lich-intro';
    this.root.style.animationDuration = blackoutMs + 'ms';
    this.body.setAttribute('aria-live', 'polite');
    this.next = this.button('Continue', 'lich-intro-next', () => this.advance());
    this.panel.replaceChildren(this.body);
    this.bands = [lightningBand(this.doc, 14), lightningBand(this.doc, 31)];
    this.root.replaceChildren(this.bands[0], this.panel, this.next, this.bands[1]);
    this.art = node(this.doc, 'img', 'lich-opening-art');
    this.art.alt = 'The crowned Lich Lord emerging from purple smoke';
    this.cardPortraits = cards.map(() => node(this.doc, 'img', 'lich-card-image'));
    this.unionPortrait = node(this.doc, 'img', 'lich-card-image lich-army-union');
  }

  start(onFinish, {onReveal, onCancel} = {}) {
    if (this.active) return false;
    this.index = -1;
    if (!this.open()) return false;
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
      this.next.textContent = 'Continue';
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
      this.panel.dataset.cardReveal = card.reveal.type;
      this.panel.dataset.revealStage = 'close';
      image.alt = card.reveal.closeAlt;
    }
    portrait.append(image);
    if (card.reveal?.type === 'army') {
      image.className = 'lich-card-image lich-army-invincible';
      this.unionPortrait.alt = '';
      portrait.append(this.unionPortrait, armyDischarge(this.doc));
    }
    this.cardGlow = node(this.doc, 'div', 'lich-card-glow');
    this.cardGlow.setAttribute('aria-hidden', 'true');
    const speech = this.speech = node(this.doc, 'p', 'lich-card-speech');
    this.completedLines = null;
    if (card.reveal) {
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
    if (this.punchline) this.body.append(this.punchline);
    this.lineIndex = 0;
  }

  writeLine(delay) {
    const card = cards[this.index];
    const line = card.lines[this.lineIndex];
    if (card.reveal && this.lineIndex > 0) {
      this.completedLines.textContent = card.lines.slice(0, this.lineIndex).join('\n');
      if (this.lineIndex === (card.reveal.lineIndex ?? 1)) {
        this.panel.dataset.revealStage = 'wide';
        if (card.reveal.type === 'army') {
          this.cardPortraits[this.index].alt = '';
          this.unionPortrait.alt = card.reveal.wideAlt;
          delay = unionLineDelayMs;
        } else {
          this.cardPortraits[this.index].alt = card.reveal.wideAlt;
        }
        if (this.punchline) {
          this.speech.replaceChildren(this.completedLines);
          this.punchline.append(this.visualLine, this.announcement);
        }
      }
    }
    this.written.textContent = '';
    this.unwritten.textContent = line;
    this.announcement.textContent = '';
    if (this.reducedMotion) {
      this.finishLine();
      return;
    }
    let length = 0;
    const write = () => {
      length++;
      if (length === line.length) {
        this.finishLine();
        return;
      }
      this.written.textContent = line.slice(0, length);
      this.unwritten.textContent = line.slice(length);
      this.lineTimer = setTimeout(write, characterDelayMs);
    };
    this.lineTimer = setTimeout(write, delay);
  }

  finishLine() {
    clearTimeout(this.lineTimer);
    this.lineTimer = null;
    const line = cards[this.index].lines[this.lineIndex];
    this.written.textContent = line;
    this.unwritten.textContent = '';
    this.announcement.textContent = line;
    if (cards[this.index].reveal?.type === 'army' && this.lineIndex === 1 &&
      !this.reducedMotion && !this.panel.dataset.armyDischarge) {
      this.stopCardLightning();
      this.panel.dataset.armyDischarge = 'active';
    }
  }

  revealPortrait() {
    const generation = this.generation;
    const reveal = () => {
      if (!this.active || this.generation !== generation) return;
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
        if (this.active && this.generation === generation) this.firstCard();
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
      if (this.reducedMotion || !this.bands[0].animate) return;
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
    if (!this.active || this.motion) return;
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

  reveal() {
    this.stopCardLightning();
    this.onReveal?.();
    const fade = this.reducedMotion ? 0 : revealMs;
    this.animate(this.root, [{opacity: fade ? 1 : 0}, {opacity: 0}], {
      duration: fade, easing: 'linear', fill: 'both',
    }, () => {
      const finish = this.onFinish;
      this.onCancel = null;
      this.close();
      finish();
    });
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
    if (this.active && event.repeat && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
    }
    super.handleKey(event);
    if (this.active && event.type === 'keydown' && event.key === 'Tab') {
      this.next.focus({preventScroll: true});
    }
  }

  close(options) {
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
    this.cardGlow = this.written = this.unwritten = this.announcement = null;
    this.completedLines = null;
    this.speech = this.punchline = this.visualLine = null;
    this.next.setAttribute('aria-disabled', 'false');
    this.onFinish = null;
    this.onReveal = null;
    const cancel = this.onCancel;
    this.onCancel = null;
    super.close(options);
    cancel?.();
  }
}
