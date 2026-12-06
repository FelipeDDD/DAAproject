import { node } from '../ui/GameMenuModal.js';
import { writeCaption } from './LichIntro.js';
import { clamp } from '../vfx/lab/combatGeometry.js';

export const LICH_CUT_INS = {
  'staff-power': {
    enterMs: 260, overlapMs: 320, exitMs: 340, typeMs: 24, repositionAt: 340,
    beats: [
      { ms: 2400, art: 'lich_phase2_cutin_01_scheming.png', alt: 'The Lich grins as he hatches a plan',
        line: 'ENOUGH OF THIS! THAT PATHETIC SLIME WAS CLEARLY A CALIBRATION ERROR IN MY NEW STAFF!' },
      { ms: 2700, art: 'lich_phase2_cutin_02_summon.png', alt: 'The Lich raises a staff crackling with purple lightning',
        line: "BUT NOW... I HAVE DISCOVERED THE STAFF'S TRUE POWER!" },
    ],
  },
  'old-tricks': {
    layout: 'split', enterMs: 260, overlapMs: 320, exitMs: 340, typeMs: 22,
    beats: [
      {ms: 2150, art: 'lich-before-skulls.png', alt: 'The Lich glowers from under his crown',
        line: 'SINCE MY NEW STAFF REFUSES TO COOPERATE...'},
      {ms: 1750, art: 'lich-before-skulls.png', alt: 'The Lich glowers from under his crown',
        keepPrevious: true, delay: 330, zoom: false, line: 'I SHALL RELY ON MY OLD TRICKS!'},
      {ms: 2900, art: 'lich-skulls-conjuring.png', alt: 'The Lich conjures a swarm of skulls',
        line: 'RISE, MY SKULLS! SHOW THIS MORTAL WHAT TRUE TERROR LOOKS LIKE!'},
    ],
  },
  'stephen-charge': {
    layout: 'split', aspectRatio: '1672 / 472', enterMs: 260, overlapMs: 320, exitMs: 340, typeMs: 22,
    beats: [
      {ms: 2050, art: 'lich-phase3-thinking.png', alt: 'The Lich pauses to consider his staff',
        line: 'AH... SO THAT WAS THE PROBLEM.'},
      {ms: 2000, art: 'lich-phase3-thinking.png', alt: 'The Lich pauses to consider his staff',
        keepPrevious: true, zoom: false, delay: 270, line: 'THE STAFF WAS MERELY RUNNING LOW ON CHARGE.'},
      {ms: 3000, art: 'lich-phase3-summoning.png', alt: 'The Lich raises his staff in a violet storm',
        line: 'NOW I SHALL SUMMON THE GREATEST MIND THE UNIVERSE HAS EVER KNOWN!'},
    ],
  },
};

const ratio = value => clamp(value, 0, 1);
const smooth = value => {
  const t = ratio(value);
  return t * t * (3 - 2 * t);
};

export function phaseCutInFrame(config, age, reducedMotion = false) {
  const { beats, enterMs, exitMs, overlapMs, repositionAt, typeMs } = config;
  const duration = beats.reduce((total, beat) => total + beat.ms, 0);
  let index = 0, elapsed = age;
  while (index < beats.length - 1 && elapsed >= beats[index].ms) {
    elapsed -= beats[index++].ms;
  }
  const beat = beats[index];
  const length = beat.line.length;
  return {
    index,
    characters: reducedMotion ? length : clamp(Math.floor((elapsed - (beat.delay ?? 130)) / typeMs), 0, length),
    blend: index ? smooth(elapsed / overlapMs) : 1,
    opacity: smooth(age / enterMs) * smooth((duration + exitMs - age) / exitMs),
    zoom: !reducedMotion && (beat.zoom ?? index > 0) ? ratio(elapsed / beat.ms) : 0,
    veil: repositionAt == null ? 0 : smooth(1 - Math.abs(age - repositionAt) / 180),
    done: age >= duration + exitMs,
  };
}

export class LichPhaseCutIn {
  constructor(container, config, images, reducedMotion) {
    const doc = container.ownerDocument;
    this.config = config;
    this.images = images;
    this.reducedMotion = reducedMotion;
    this.age = 0;
    this.root = node(doc, 'div', 'lich-phase-cutin');
    if (config.layout) this.root.dataset.layout = config.layout;
    if (images.some(Boolean)) {
      this.strip = node(doc, 'div', 'lich-phase-strip');
      if (config.aspectRatio) this.strip.style.setProperty('--cutin-aspect', config.aspectRatio);
      this.strip.append(...images.filter(Boolean));
      this.root.append(this.strip);
    }
    this.captions = node(doc, 'div', 'lich-phase-captions');
    (this.strip ?? this.root).append(this.captions);
    if (config.beats.some(beat => beat.keepPrevious)) this.previousCaption = this.createCaption(doc);
    this.caption = this.createCaption(doc);
    this.announcement = node(doc, 'span', 'lich-phase-announcement');
    this.announcement.setAttribute('role', 'status');
    this.root.append(this.announcement);
    this.update(0);
    container.append(this.root);
  }

  createCaption(doc) {
    const root = node(doc, 'p', 'lich-phase-caption');
    root.setAttribute('aria-hidden', 'true');
    const written = node(doc, 'span', '');
    const unwritten = node(doc, 'span', 'lich-card-unwritten');
    root.append(written, unwritten);
    this.captions.append(root);
    return {root, written, unwritten};
  }

  update(dt) {
    this.age += Math.min(dt, 50);
    const frame = phaseCutInFrame(this.config, this.age, this.reducedMotion);
    const {index, blend, opacity, zoom, veil, characters} = frame;
    const {line, keepPrevious} = this.config.beats[index];
    this.root.style.setProperty('--cutin-veil', (.25 + veil * .43) * opacity);
    this.root.style.setProperty('--cutin-opacity', opacity);
    this.root.style.setProperty('--cutin-entry', this.reducedMotion ? '0px' : (1 - smooth(this.age / this.config.enterMs)) * 14 + 'px');
    this.strip?.style.setProperty('--cutin-glow', .2 + zoom * .32);
    this.images.forEach((image, i) => {
      if (!image) return;
      image.style.opacity = i === index ? blend : Number(i === index - 1 && blend < 1);
      image.style.transform = i === index ? `scale(${1 + zoom * .024})` : '';
    });
    if (this.captionIndex !== index || this.captionLength !== characters) {
      const next = this.config.beats[index + 1];
      const reserveSecondLine = next?.keepPrevious === true;
      writeCaption(this.caption.written, this.caption.unwritten,
        reserveSecondLine ? next.line : line, reserveSecondLine ? 0 : characters);
      if (this.previousCaption) {
        this.previousCaption.root.hidden = !keepPrevious && !reserveSecondLine;
        const previous = keepPrevious ? this.config.beats[index - 1].line : line;
        writeCaption(this.previousCaption.written, this.previousCaption.unwritten,
          previous, keepPrevious ? previous.length : characters);
      }
      this.captionIndex = index;
      this.captionLength = characters;
      this.images.forEach((image, i) => image?.setAttribute('aria-hidden', String(i !== index)));
    }
    if (this.announced !== index && characters === line.length) {
      this.announced = index;
      this.announcement.textContent = line;
    }
    return frame;
  }

  destroy() { this.root.remove(); }
}
