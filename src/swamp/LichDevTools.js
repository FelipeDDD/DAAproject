import { node } from '../ui/GameMenuModal.js';
import { STEPHEN_HEIGHTS, stephenVisual } from './LichStephenScenes.js';
import { spiderWalkModes, spiderWalkSettings } from './GiantSpiderPreview.js';
import { SPIDER_AI } from './GiantSpiderAI.js';

const swamp = 'swamp-v3-large';
const maps = new Set(['school', 'outside', 'office2', 'office3', 'secret-path', 'swamp', swamp]);
const practiceMessage = 'Finish the current activity before starting Lich practice.';
export const supportsLichDevTools = (env, mapKey) => env?.DEV === true && maps.has(mapKey);

export class LichDevTools {
  constructor(scene, arrival) {
    const doc = scene.game.canvas.ownerDocument;
    this.scene = scene;
    this.root = node(doc, 'details', 'boss-dev-tools lich-dev-tools');
    this.root.dataset.modalTools = '';
    this.root.open = Boolean(arrival.lichPracticePhase);
    this.root.append(node(doc, 'summary', '', 'Lich Lord DEV'));
    const actions = node(doc, 'div', 'lich-dev-actions');
    const button = (label, action, parent = actions, failureMessage = practiceMessage) => {
      const control = node(doc, 'button', '', label);
      control.type = 'button';
      control.onclick = () => {
        this.status.hidden = action() !== false;
        if (!this.status.hidden) this.status.textContent = failureMessage;
        if (scene.input.enabled && !doc.querySelector('dialog:modal')) {
          doc.getElementById('game')?.focus({preventScroll: true});
        }
        this.refresh();
      };
      parent.append(control);
      return control;
    };
    button('TP Lich — Phase 1', () => this.teleport(1));
    button('TP Lich — Phase 2', () => this.teleport(2));
    button('TP Lich — Phase 3', () => this.teleport(3));
    button('TP Lich — Phase 4', () => this.teleport(4));
    button('TP Lich — Phase 5', () => this.teleport(5));
    button('Test Enraged Spider', () => this.teleport('spider-enraged'));
    const restartPhaseFive = button('Restart Phase 5', () => this.teleport(5));
    const heightLabel = node(doc, 'label', '', 'Stephen height (px) ');
    const height = node(doc, 'select', '');
    height.append(...STEPHEN_HEIGHTS.map(value => node(doc, 'option', '', String(value))));
    height.value = String(stephenVisual.height);
    height.onchange = () => {
      stephenVisual.height = Number(height.value);
      if (scene.input.enabled) doc.getElementById('game')?.focus({preventScroll: true});
    };
    heightLabel.append(height);
    actions.append(heightLabel);
    this.skulls = button('Test skull waves', () => scene.mapKey === swamp
      ? scene.ruinsLich?.startSkullWaves() : this.teleport('skulls'));
    this.skullsV2 = button('Test skull waves V2', () => scene.mapKey === swamp
      ? scene.ruinsLich?.startSkullWaves('skulls-v2') : this.teleport('skulls-v2'));
    this.next = button('Next Phase (DEV)', () => scene.ruinsLich?.nextPhase());
    this.damage = button('Damage Lich (DEV)', () => scene.ruinsLich?.damageBoss());
    this.damage.title = 'Apply 10 HP of damage to the Lich';
    this.skip = button('Skip Scene (DEV)', () => scene.ruinsLich?.skipScene());
    this.spider = button('Test giant spider walk', () => this.teleport('spider'));
    const spiderControls = node(doc, 'div', 'lich-dev-actions');
    spiderControls.hidden = true;
    const attackRow = node(doc, 'div', '');
    Object.assign(attackRow.style, { display: 'flex', gap: '4px', flexWrap: 'wrap' });
    const attackButtons = [['Bite','bite'], ['Jump','jump'], ['Web','web'],
      ['Web + Jump','web-jump'], ['Web Barrage','barrage'], ['Death From Above','death-from-above']].map(([label, kind]) => button(label, () =>
      scene.ruinsLich?.spiderPreview?.startAttack(kind, scene.player) ?? false,
    attackRow, label === 'Bite' ? 'Stand to the left or right of the spider. It uses another attack if the bite cannot line up.' : practiceMessage));
    spiderControls.append(attackRow);
    const aiLabel = node(doc, 'label', '', 'Enable spider AI ');
    const ai = node(doc, 'input', '');
    ai.type = 'checkbox';
    ai.onchange = () => {
      scene.ruinsLich?.spiderPreview?.setAI(ai.checked);
      doc.getElementById('game')?.focus({preventScroll: true});
    };
    aiLabel.append(ai);
    spiderControls.append(aiLabel);
    spiderControls.append(node(doc, 'small', '', 'AI chase: ' + SPIDER_AI.speed + ' px/s'));
    const frameLabel = node(doc, 'label', '', 'Walk cycle ');
    const frames = node(doc, 'select', '');
    frames.style.width = '100%';
    for (const [value, { label }] of Object.entries(spiderWalkModes)) {
      const option = node(doc, 'option', '', label);
      option.value = value;
      frames.append(option);
    }
    frames.value = spiderWalkSettings.mode;
    frames.onchange = () => {
      spiderWalkSettings.mode = frames.value;
      doc.getElementById('game')?.focus({preventScroll: true});
    };
    frameLabel.append(frames);
    spiderControls.append(frameLabel);
    let previewSpeed;
    for (const [label, key, min, max] of [['8-frame FPS ', 'fps', 1, 24], ['Walk preview speed (px/s) ', 'speed', 10, 160]]) {
      const field = node(doc, 'label', '', label);
      const input = node(doc, 'input', '');
      Object.assign(input, {type: 'number', min, max, value: spiderWalkSettings[key]});
      if (key === 'speed') previewSpeed = input;
      input.style.width = '5em';
      input.onchange = () => {
        if (input.valueAsNumber >= min && input.valueAsNumber <= max) spiderWalkSettings[key] = input.valueAsNumber;
        input.value = String(spiderWalkSettings[key]);
      };
      field.append(input);
      spiderControls.append(field);
    }
    actions.append(spiderControls);
    this.status = node(doc, 'small', '', practiceMessage);
    this.status.setAttribute('role', 'status');
    this.status.hidden = true;
    this.root.append(actions, this.status);
    // A native modal in the top layer makes every element outside it inert.
    // Keep the same panel and expansion state by moving it into that dialog.
    const mount = () => {
      const parent = [...doc.querySelectorAll('dialog:modal')].at(-1) ?? doc.body;
      if (this.root.parentElement !== parent) parent.append(this.root);
    };
    this.dialogObserver = new MutationObserver(mount);
    this.dialogObserver.observe(doc.body, {subtree: true, attributes: true, attributeFilter: ['open']});
    this.refresh = () => {
      const lich = scene.ruinsLich;
      const setDisabled = (button, disabled) => {
        if (button.disabled !== disabled) button.disabled = disabled;
      };
      setDisabled(this.next, !(lich?.canHitBoss && lich.actor.nextPhaseHp != null));
      setDisabled(this.damage, !lich?.canHitBoss);
      setDisabled(this.skip, !lich?.introducing && lich?.actor?.phaseFive?.state !== 'transform');
      setDisabled(restartPhaseFive, !lich?.practice || !lich?.actor?.phaseFive);
      setDisabled(this.skulls, Boolean(lich?.introducing || lich?.actor?.formation || lich?.actor?.phaseFour || lich?.actor?.phaseFive));
      setDisabled(this.skullsV2, Boolean(this.skulls.disabled || lich?.stephen));
      const spiderActive = Boolean(lich?.spiderPreview);
      const fighter = lich?.spiderPreview?.fighter;
      ai.checked = Boolean(fighter?.enabled);
      setDisabled(ai, Boolean(fighter?.finished));
      setDisabled(previewSpeed, Boolean(lich?.spiderPreview?.attacks));
      for (const control of attackButtons) setDisabled(control, Boolean(lich?.spiderPreview?.attacks?.busy || fighter?.finished));
      if (spiderControls.hidden === spiderActive) {
        spiderControls.hidden = !spiderActive;
        this.spider.textContent = spiderActive ? 'Restart spider walk' : 'Test giant spider walk';
      }
    };
    scene.events.on('postupdate', this.refresh);
    mount();
    this.refresh();
  }

  teleport(phase) {
    const {scene} = this;
    if (!scene.sys.isActive()) return false;
    if (scene.mapKey === swamp) return scene.ruinsLich?.startPracticePhase(phase) ?? false;
    if (!scene.input.enabled || this.root.closest('dialog:modal') || scene.chat?.isInputActive ||
      scene.arenaEntry?.active || scene.characterItems?.transforming) return false;
    scene.travelTo({targetMap: swamp, targetSpawn: 'default', lichPracticePhase: phase});
    return true;
  }

  destroy() {
    this.dialogObserver.disconnect();
    this.scene.events.off('postupdate', this.refresh);
    this.root.remove();
  }
}
