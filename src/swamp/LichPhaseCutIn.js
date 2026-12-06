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
  const length = beats[index].line.length;
  return {
    index,
    characters: reducedMotion ? length : clamp(Math.floor((elapsed - 130) / typeMs), 0, length),
    blend: index ? smooth(elapsed / overlapMs) : 1,
    opacity: smooth(age / enterMs) * smooth((duration + exitMs - age) / exitMs),
    zoom: reducedMotion || !index ? 0 : ratio(elapsed / beats[index].ms),
    veil: smooth(1 - Math.abs(age - repositionAt) / 180),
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
    this.strip = node(doc, 'div', 'lich-phase-strip');
    this.strip.append(...images);
    const caption = node(doc, 'p', 'lich-phase-caption');
    caption.setAttribute('aria-hidden', 'true');
    this.written = node(doc, 'span', '');
    this.unwritten = node(doc, 'span', 'lich-card-unwritten');
    caption.append(this.written, this.unwritten);
    this.announcement = node(doc, 'span', 'lich-phase-announcement');
    this.announcement.setAttribute('role', 'status');
    this.root.append(this.strip, caption, this.announcement);
    this.update(0);
    container.append(this.root);
  }

  update(dt) {
    this.age += Math.min(dt, 50);
    const frame = phaseCutInFrame(this.config, this.age, this.reducedMotion);
    const {index, blend, opacity, zoom, veil, characters} = frame;
    const line = this.config.beats[index].line;
    this.root.style.setProperty('--cutin-veil', (.25 + veil * .43) * opacity);
    this.root.style.setProperty('--cutin-opacity', opacity);
    this.root.style.setProperty('--cutin-entry', this.reducedMotion ? '0px' : (1 - smooth(this.age / this.config.enterMs)) * 14 + 'px');
    this.strip.style.setProperty('--cutin-glow', .2 + zoom * .32);
    this.images.forEach((image, i) => {
      image.style.opacity = i === index ? blend : Number(i === index - 1 && blend < 1);
      image.style.transform = i === index ? `scale(${1 + zoom * .024})` : '';
    });
    if (this.captionIndex !== index || this.captionLength !== characters) {
      writeCaption(this.written, this.unwritten, line, characters);
      this.captionIndex = index;
      this.captionLength = characters;
      this.images.forEach((image, i) => image.setAttribute('aria-hidden', String(i !== index)));
    }
    if (this.announced !== index && characters === line.length) {
      this.announced = index;
      this.announcement.textContent = line;
    }
    return frame;
  }

  destroy() { this.root.remove(); }
}
