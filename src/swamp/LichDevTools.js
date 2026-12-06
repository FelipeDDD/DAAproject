import { node } from '../ui/GameMenuModal.js';
import { STEPHEN_HEIGHTS, stephenVisual } from './LichStephenScenes.js';

const swamp = 'swamp-v3-large';
const maps = new Set(['school', 'outside', 'office2', 'office3', 'secret-path', 'swamp', swamp]);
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
    const button = (label, action) => {
      const control = node(doc, 'button', '', label);
      control.type = 'button';
      control.onclick = () => {
        this.status.hidden = action() !== false;
        if (scene.input.enabled && !doc.querySelector('dialog:modal')) {
          doc.getElementById('game')?.focus({preventScroll: true});
        }
        this.refresh();
      };
      actions.append(control);
      return control;
    };
    button('TP Lich — Phase 1', () => this.teleport(1));
    button('TP Lich — Phase 2', () => this.teleport(2));
    button('TP Lich — Phase 3', () => this.teleport(3));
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
    this.next = button('Next Phase (DEV)', () => scene.ruinsLich?.nextPhase());
    this.damage = button('Damage Lich (DEV)', () => scene.ruinsLich?.damageBoss());
    this.damage.title = 'Apply 10 HP of damage to the Lich';
    this.skip = button('Skip Scene (DEV)', () => scene.ruinsLich?.skipScene());
    this.status = node(doc, 'small', '', 'Finish the current activity before starting Lich practice.');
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
      setDisabled(this.skip, !lich?.introducing);
      setDisabled(this.skulls, Boolean(lich?.introducing || lich?.actor?.formation));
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
