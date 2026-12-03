import { GameMenuModal, node } from '../ui/GameMenuModal.js';
import { rng, zigzag } from '../vfx/lab/vendor/pixelfx/fx/lightning/_lib.js';

// Each portrait is one frame from the same 64px strips used by the encounter.
const cards = [
  { title: 'The Lich Lord', line: 'You made it past the thorns. I suppose that deserves an introduction.',
    clip: 'idle_down', frame: 0, backdrop: 'ruins' },
  { title: 'Keeper of the Last Gate', line: 'I sealed these halls when your kingdom was still a campfire.',
    clip: 'special_left', frame: 3, backdrop: 'spectral' },
  { title: 'Sovereign of the Hollow Choir', line: 'Every skull beneath these stones knows my name.',
    clip: 'attack_down', frame: 2, backdrop: 'spectral' },
  { title: 'Acting Deputy of Lost Property', line: 'The crown is hereditary. The clipboard, regrettably, is not.',
    clip: 'idle_left', frame: 2, backdrop: 'amber' },
  { title: 'The Lich Lord', line: 'I am nine hundred years old. My German teacher still corrects my articles.',
    clip: 'idle_down', frame: 3, backdrop: 'ruins' },
];

// Keep the forks in the letterbox bands, independent of the moving portrait.
function lightningBand(doc, seed) {
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'lich-intro-lightning');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 640 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  for (const {pts, w} of zigzag(rng(seed), -10, 52, 650, 37, .055, .8).paths) {
    const line = doc.createElementNS(svg.namespaceURI, 'polyline');
    line.setAttribute('points', pts.map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join(' '));
    line.setAttribute('stroke-width', String(1.6 * w));
    line.setAttribute('vector-effect', 'non-scaling-stroke');
    svg.append(line);
  }
  return svg;
}

const blackoutMs = 480;
const revealMs = 620;
const speechMs = 2400;

export class LichIntro extends GameMenuModal {
  constructor(options) {
    super({...options, title: 'Lich Lord introduction'});
    this.root.className += ' lich-intro';
    this.root.style.animationDuration = blackoutMs + 'ms';
    this.body.setAttribute('aria-live', 'polite');
    this.next = this.button('Continue', 'lich-intro-next', () => this.advance());
    this.panel.replaceChildren(this.body, this.next);
    this.bands = [lightningBand(this.doc, 14), lightningBand(this.doc, 31)];
    this.root.replaceChildren(this.bands[0], this.panel, this.bands[1]);
    this.art = node(this.doc, 'img', 'lich-opening-art');
    this.art.alt = 'The crowned Lich Lord emerging from purple smoke';
  }

  start(onFinish, {onReveal, onCancel} = {}) {
    if (this.active) return false;
    this.index = -1;
    if (!this.open()) return false;
    this.onFinish = onFinish;
    this.onReveal = onReveal;
    this.onCancel = onCancel;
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
      this.body.replaceChildren(this.portrait, node(this.doc, 'h2', 'lich-opening-title', 'THE LICH LORD!'));
      this.next.textContent = 'Continue';
      return;
    }
    const card = cards[this.index];
    this.panel.dataset.backdrop = card.backdrop;
    const portrait = node(this.doc, 'img', 'lich-intro-portrait');
    portrait.alt = '';
    portrait.src = this.scene.textures.getBase64('lich_lord_' + card.clip, card.frame);
    const copy = node(this.doc, 'div', 'lich-intro-copy');
    copy.append(node(this.doc, 'h2', '', card.title), node(this.doc, 'p', '', card.line));
    this.body.replaceChildren(portrait, copy);
    this.next.textContent = this.index === cards.length - 1 ? 'Begin fight' : 'Continue';
  }

  revealPortrait() {
    const generation = this.generation;
    const reveal = () => {
      if (!this.active || this.generation !== generation) return;
      this.root.dataset.opening = 'rising';
      this.animate(this.portrait, [
        {opacity: 0, filter: 'brightness(.12)', transform: 'scale(.965)'},
        {opacity: .65, filter: 'brightness(.48)', offset: .52},
        {opacity: 1, filter: 'brightness(1)', transform: 'scale(1)'},
      ], {duration: this.reducedMotion ? 0 : 2100, delay: this.reducedMotion ? 0 : blackoutMs,
        easing: 'ease-in-out', fill: 'both'}, () => {
        this.root.dataset.opening = 'ready';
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
      if (this.reducedMotion || !this.bands[0].animate) return;
      this.clearPulses();
      // Stagger the short pulses so both bands rarely peak at once.
      this.pulses = this.bands.map((band, i) => band.animate(
        [{opacity: 0}, {opacity: .73, offset: .16}, {opacity: .30, offset: .5}, {opacity: 0}],
        {duration: 280, delay: (this.index + i) % 2 * 95},
      ));
    });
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
    if (this.index === cards.length - 1) {
      this.reveal();
      return;
    }
    this.slide(false, 0, () => {
      this.index++;
      this.showOverview();
      this.enterCard();
    });
  }

  reveal() {
    this.clearPulses();
    this.onReveal?.();
    const fade = this.reducedMotion ? 0 : revealMs;
    const duration = fade + speechMs;
    // Keep the modal's input lock during the transparent portion of the shot.
    this.animate(this.root, [
      {opacity: fade ? 1 : 0},
      {opacity: 0, offset: fade / duration},
      {opacity: 0},
    ], {duration, easing: 'linear', fill: 'both'}, () => {
      const finish = this.onFinish;
      this.onCancel = null;
      this.close();
      finish();
    });
  }

  clearPulses() {
    for (const pulse of this.pulses ?? []) pulse.cancel();
    this.pulses = [];
  }

  // The backdrop covers the arena; an incidental click outside the card does nothing.
  handleBackdrop() {}

  handleKey(event) {
    if (this.active && event.repeat && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
    }
    super.handleKey(event);
  }

  close(options) {
    delete this.root.dataset.opening;
    this.motion?.cancel();
    this.motion = null;
    this.clearPulses();
    this.next.setAttribute('aria-disabled', 'false');
    this.onFinish = null;
    this.onReveal = null;
    const cancel = this.onCancel;
    this.onCancel = null;
    cancel?.();
    super.close(options);
  }
}
