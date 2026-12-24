import type { ElectricalState, Language } from '../core/Types';
import { powerText } from '../i18n/power';
import { PRIMARY_PRESETS, type NetworkAction, type NodeId, type PowerNetwork, type PrimaryPreset, type Section } from '../simulation/PowerNetwork';
import './power.css';

const sections: Section[] = ['hv', 'transformer', 'lv', 'mcc'];
const actions = new Set<string>(['source', 'qs', 'ground', 'fuses', 'qf1', 'qf2', 'qf3', 'control']);
const hvNodes = new Set(['line', 'source', 'qs', 'ground', 'cable', 'fuses', 'hv']);
const primaryPath = ['line', 'source', 'qs', 'cable', 'fuses', 'transformer', 'qf1', 'bus', 'qf2', 'mcc', 'qf3', 'contactor', 'motor'];
const symbol: Record<string, string> = {
  line: '⋮', source: '▣', qs: '╱', ground: '⏚', cable: '═', fuses: '▥',
  transformer: '◉◉', qf1: '▣', bus: '━', qf2: '▣', mcc: '▤', qf3: '▣', contactor: '╱', motor: 'Ⓜ',
  control: '▣', pe: '⏚',
};
const tags: Record<string, string> = {
  ktp: 'КТП-01', hv: 'A', lv: 'C', line: 'ВЛ-01', source: 'Q0', qs: 'QS1', ground: 'QSG',
  cable: 'W1', fuses: 'QH1 / FU1–3', transformer: 'T1', qf1: 'QF1', bus: 'Ш1', qf2: 'QF2',
  mcc: 'MCC-01', qf3: 'QF3', control: 'QFC', contactor: 'KM1', overload: 'FR1', terminal: 'X1',
  motor: 'M1', meter: 'PA / PV', pe: 'PE', neutral: 'N',
};
const outputNodes: Record<string, NodeId> = {
  line: 'line', source: 'switchedLine', qs: 'cable', cable: 'cable', fuses: 'primary',
  hv: 'cable', transformer: 'secondary', qf1: 'bus', lv: 'bus', bus: 'bus', qf2: 'feeder',
  mcc: 'cabinet', qf3: 'cabinet', control: 'control', contactor: 'motor', overload: 'motor',
  motor: 'motor', meter: 'bus', terminal: 'cabinet', ktp: 'secondary',
};
const connections: Record<string, string> = {
  line: 'Q0', source: 'ВЛ-01 → QS1', qs: 'Q0 → W1', ground: 'W1 → ⏚', cable: 'QS1 → QH1',
  fuses: 'W1 → T1', transformer: 'QH1 → QF1', qf1: 'T1 → Ш1', bus: 'QF1 → QF2, QF4, QF5',
  qf2: 'Ш1 → MCC-01', mcc: 'QF2 → QF3 → KM1', qf3: 'QF2 → QFC, KM1',
  control: 'QF3 → KM1', contactor: 'QF3 → M1', overload: 'M1 → QF3, KM1',
  motor: 'KM1 → M1 → PU-01', terminal: 'QF3 → KM1 → M1', hv: 'W1 → QH1 → T1',
  lv: 'T1 → QF1 → Ш1', ktp: 'W1 → T1 → MCC-01', meter: 'Ш1 → PA / PV', neutral: 'T1 → N', pe: 'КТП / MCC-01 / M1 → PE',
};

interface PowerCallbacks {
  focus: (id: string) => void;
  exit: () => void;
  action: (action: NetworkAction) => void;
  door: (section: Section) => void;
  cutaway: (section: Section) => void;
  voltage: (kv: PrimaryPreset) => void;
  overlay: () => void;
}

function auxiliary(id: string): boolean { return /^aux\d+$/.test(id); }
function designation(id: string): string { return auxiliary(id) ? `QF${Number(id.slice(3)) + 3}` : tags[id] ?? id; }

export class PowerPanel {
  private readonly element = document.createElement('section');
  private mode: 'closed' | 'diagram' | 'focus' = 'closed';
  private tab: 'diagram' | 'training' = 'diagram';
  private selection = 'ktp';
  private language: Language = 'kk';
  private rendered = '';
  private lastContent = '';
  private readonly visited = new Set<string>();
  private readonly seen = new Set<string>();
  private readonly completed = new Set<string>();
  private intervention = new Set<string>();
  private message = '';
  private messageUntil = 0;
  private overlay = false;
  private cutaways = new Set<Section>();
  private visible = false;

  constructor(private n: PowerNetwork, parent: HTMLElement, private cb: PowerCallbacks) {
    this.element.className = 'power-panel ui-interactive';
    this.element.hidden = true;
    parent.append(this.element);
    this.element.addEventListener('click', event => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-power]');
      if (!button) return;
      const id = button.dataset.power!;
      const arg = button.value;
      if (id === 'diagram' || id === 'training') this.open(id);
      else if (id === 'focus') this.cb.focus(arg);
      else if (id === 'exit') this.cb.exit();
      else if (id === 'hide') this.close();
      else if (id === 'action') this.cb.action(arg as NetworkAction);
      else if (id === 'door') this.cb.door(arg as Section);
      else if (id === 'cutaway') this.cb.cutaway(arg as Section);
      else if (id === 'overlay') this.cb.overlay();
    });
    this.element.addEventListener('change', event => {
      if ((event.target as HTMLElement).id === 'power-voltage') this.cb.voltage(Number((event.target as HTMLSelectElement).value) as PrimaryPreset);
    });
  }

  t(key: string): string { return powerText[key]?.[this.language === 'kk' ? 0 : 1] ?? key; }
  title(id: string): string { return powerText[`named_${id}`] ? this.t(`named_${id}`) : designation(id); }
  get isShowing(): boolean { return this.mode !== 'closed'; }
  get isDiagram(): boolean { return this.mode === 'diagram'; }

  open(tab: 'diagram' | 'training' = 'diagram'): void {
    this.mode = 'diagram';
    this.tab = tab;
  }

  close(): void { this.mode = 'closed'; this.element.hidden = true; this.rendered = ''; }

  select(id: string): void {
    this.mode = 'focus';
    this.selection = id;
    this.visited.add(id);
  }

  block(key: string): void {
    this.message = key.replace(/^power\./, '');
    this.messageUntil = performance.now() + 5200;
    if (key.endsWith('interruptFirst')) this.seen.add('blockedQS');
  }

  acted(id: string, old: { running: boolean; vBus: number; vFeeder: number }, physical = false): void {
    const n = this.n;
    if (physical && (id === 'start' && n.contactor || id === 'stop' && old.running && !n.contactor)) this.seen.add(`physical-${id}`);
    if (id === 'qf1' && old.vBus !== n.voltage.bus || id === 'qf2' && old.vFeeder !== n.voltage.feeder) this.seen.add(id);
    if (id === 'grid' && !n.gridAvailable && old.running && !n.contactor) this.intervention.add('grid');
    if (id === 'grid' && n.voltage.cabinet && !n.contactor && this.intervention.has('grid')) this.seen.add('restored');
    if (id === 'estop' && n.emergencyStop) this.intervention.add('estop');
    if (id === 'release' && !n.emergencyStop && !n.contactor && this.intervention.has('estop')) this.seen.add('released');
  }

  private button(id: string, arg: string, label: string, extra = ''): string {
    return `<button type="button" data-power="${id}" value="${arg}" ${extra}>${label}</button>`;
  }

  private electricalStatus(id: string): { tone: string; text: string; volts: number } {
    const n = this.n;
    const node = outputNodes[id] ?? (id as NodeId);
    const volts = n.voltage[node] ?? 0;
    if (id === 'pe') return { tone: 'earth', text: this.t('connected'), volts: 0 };
    if (id === 'ground' && n.grounded || n.isGrounded(node)) {
      return { tone: 'earth', text: id === 'qs' ? this.t('open') : this.t('grounded'), volts };
    }
    const position = n.position[id];
    const protection = position === 'TRIPPED' || id === 'transformer' && !n.transformerAvailable
      || id === 'overload' && n.motorProtection || id === 'mcc' && (n.motorProtection || n.emergencyStop);
    return {
      tone: protection ? 'fault' : volts ? 'live' : 'off',
      text: protection ? this.t('trip') : position ? this.t(position === 'ON' ? 'on' : 'open')
        : id === 'ground' ? this.t('open') : this.t(volts ? 'live' : 'off'),
      volts,
    };
  }

  private nominal(id: string): string {
    const primary = `${this.n.primaryKv} кВ`;
    if (id === 'transformer' || id === 'ktp') return `${this.n.primaryKv} / 0,4 кВ`;
    if (id === 'pe' || id === 'neutral') return '—';
    return hvNodes.has(id) ? primary : '0,4 кВ';
  }

  private cell(id: string): string {
    const status = this.electricalStatus(id);
    const icon = symbol[id] ?? '▣';
    return this.button('focus', id, `<span aria-hidden="true">${icon}</span><strong>${designation(id)}</strong><small>${status.text}</small>`,
      `class="power-node" data-equipment="${id}" data-tone="${status.tone}" data-volts="${status.volts}" aria-label="${this.title(id)} · ${status.text}" title="${this.title(id)}"`);
  }

  private diagram(): string {
    const { n } = this;
    return `<p class="power-disclaimer">${this.t('assumption')}</p>
      <div class="power-options">
        ${this.button('overlay', '', this.t('showVoltage'), `aria-pressed="${this.overlay}"`)}
        <label><select id="power-voltage" aria-label="${this.t('voltage')}">${PRIMARY_PRESETS.map(kv =>
          `<option value="${kv}" ${kv === n.primaryKv ? 'selected' : ''}>${kv} / 0,4 кВ</option>`).join('')}</select></label>
        ${this.button('focus', 'ktp', this.t('overview'))}
      </div>
      <div class="power-sld" aria-label="${this.t('diagram')}">
        <div class="power-line">${primaryPath.map(id => this.cell(id)).join('')}</div>
        <div class="power-branches">
          <div class="power-branch"><small>W1</small>${this.cell('ground')}</div>
          <div class="power-branch"><small>Ш1</small>${n.auxiliaries.map(id => this.cell(id)).join('')}</div>
          <div class="power-branch"><small>QF3</small>${this.cell('control')}${this.cell('overload')}</div>
        </div>
      </div>
      <div class="power-legend">${['live', 'off', 'grounded', 'fault'].map((status, i) =>
        `<span data-tone="${['live', 'off', 'earth', 'fault'][i]}">${this.t(status)}</span>`).join('')}</div>`;
  }

  private exerciseList(): string {
    const items = ['line', 'hv', 'ground', 'ktp', 'lv', 'panel', 'trip', 'emergency', 'loss', 'maintenance'];
    return `<ol class="power-exercises">${items.map(id => `<li data-exercise="${id}" data-complete="${this.completed.has(id)}">
      <span>${this.t(`exercise.${id}`)}</span><strong>${this.t(this.completed.has(id) ? 'done' : 'pending')}</strong></li>`).join('')}</ol>
      <div class="power-options">
        ${this.button('action', 'grid', this.t(this.n.gridAvailable ? 'gridLoss' : 'gridRestore'))}
        ${this.button('action', 'sourceTrip', this.t('tripSource'))}
        ${this.button('action', 'motorTrip', this.t('tripMotor'))}
        ${this.button('action', 'transformerFault', this.t('tripTransformer'))}
        ${this.button('action', 'controlTrip', this.t('tripControl'))}
        ${this.button('action', 'reset', this.t('reset'))}
      </div>`;
  }

  private inspector(): string {
    const id = this.selection;
    const n = this.n;
    const s = this.electricalStatus(id);
    const section = this.getSection(id);
    const state = id === 'motor' ? n.contactor ? this.t('motorRunning') : this.motorRpm > 0 ? this.t('coasting') : s.text : s.text;
    const description = powerText[`about_${id}`] ? this.t(`about_${id}`) : '';
    return `<h3>${this.title(id)}</h3>
      ${description ? `<p>${description}</p>` : ''}
      <dl data-power-info="${id}" data-tone="${s.tone}" data-volts="${s.volts}">
        <div><dt>${this.t('state')}</dt><dd>${state} · ${s.volts ? `${s.volts} В` : '0 В'}</dd></div>
        <div><dt>${this.t('voltage')}</dt><dd>${this.nominal(id)}</dd></div>
        <div><dt>${this.t('protection')}</dt><dd>${this.t(s.tone === 'fault' ? 'trip' : 'clear')}</dd></div>
        <div><dt>${this.t('links')}</dt><dd>${connections[id] ?? `Ш1 → ${designation(id)}`}</dd></div>
      </dl>
      ${section && this.cutaways.has(section) ? `<p class="cutaway-caption">${this.t(n.doors[section] ? 'cutaway' : 'cutawayActive')}</p>` : ''}
      <div class="power-options">
        ${id === 'ktp' ? sections.slice(0, 3).map((part, i) => this.button('focus', part, ['A · ВН', 'B · T1', 'C · РУ'][i])).join('') : ''}
        ${actions.has(id) || auxiliary(id) ? this.button('action', id, this.t('switch')) : ''}
        ${['ground', 'qs', 'cable'].includes(id) ? this.button('action', 'verifyHV', this.t('verify')) : ''}
        ${section ? this.button('door', section, this.t(n.doors[section] ? 'closeDoor' : 'openDoor')) : ''}
        ${section ? this.button('cutaway', section, this.t('cutaway'), `aria-pressed="${this.cutaways.has(section)}"`) : ''}
        ${section === 'mcc' && n.emergencyStop ? this.button('action', 'release', this.t('release')) : ''}
      </div>`;
  }

  private getSection(id: string): Section | undefined {
    if (['hv', 'fuses', 'cable'].includes(id)) return 'hv';
    if (id === 'transformer') return 'transformer';
    if (['lv', 'qf1', 'bus', 'qf2', 'meter', 'neutral'].includes(id) || auxiliary(id)) return 'lv';
    if (['mcc', 'qf3', 'control', 'contactor', 'overload', 'terminal'].includes(id)) return 'mcc';
  }

  private motorRpm = 0;

  update(e: Readonly<ElectricalState>, language: Language, canShow: boolean, overlay: boolean, cutaways: Set<Section>): void {
    const n = this.n;
    this.language = language;
    this.overlay = overlay;
    this.cutaways = cutaways;
    this.motorRpm = e.motorSpeedRpm;
    if (n.motorProtection) this.seen.add('motorTrip');
    const visits = (ids: string[]) => ids.every(id => this.visited.has(id));
    const checks: Record<string, boolean> = {
      line: visits(['line']) && overlay, hv: visits(['source', 'qs', 'fuses']),
      ground: this.seen.has('blockedQS') && n.grounded && n.hvVerified,
      ktp: sections.slice(0, 3).every(section => this.seen.has(section)),
      lv: this.seen.has('qf1') && this.seen.has('qf2'),
      panel: this.seen.has('physical-start') && this.seen.has('physical-stop'),
      trip: this.seen.has('motorTrip') && visits(['overload']),
      emergency: this.seen.has('released') && !n.contactor,
      loss: this.seen.has('restored') && !n.contactor,
      maintenance: n.doors.mcc && n.lockedOut,
    };
    for (const section of sections) {
      if (this.visited.has(section) && (cutaways.has(section) || n.doors[section])) this.seen.add(section);
    }
    for (const [id, complete] of Object.entries(checks)) if (complete) this.completed.add(id);
    this.visible = canShow && this.mode !== 'closed';
    this.element.hidden = !this.visible;
    if (!this.visible) return;
    const mode = this.mode;
    const key = `${mode}:${this.tab}:${language}`;
    if (this.rendered !== key) {
      this.element.dataset.mode = mode;
      this.element.classList.toggle('power-overlay', mode === 'diagram');
      this.element.innerHTML = `<header><h2>${this.t(mode === 'diagram' ? this.tab : 'title')}</h2><div>
        ${this.button('diagram', '', this.t('diagram'), `aria-pressed="${mode === 'diagram' && this.tab === 'diagram'}"`)}
        ${this.button('training', '', this.t('training'), `aria-pressed="${mode === 'diagram' && this.tab === 'training'}"`)}
        ${this.button(mode === 'diagram' ? 'hide' : 'exit', '', '×', `aria-label="${this.t(mode === 'diagram' ? 'close' : 'dismiss')}"`)}</div></header>
        <div class="power-message" role="status" hidden></div><div class="power-content"></div>`;
      this.rendered = key;
      this.lastContent = '';
    }
    const message = this.element.querySelector<HTMLElement>('.power-message')!;
    message.hidden = performance.now() >= this.messageUntil;
    if (!message.hidden) {
      const copy = `${this.t('blocked')} · ${this.t(this.message)}`;
      if (message.textContent !== copy) message.textContent = copy;
    }
    const html = mode === 'diagram' ? this.tab === 'diagram' ? this.diagram() : this.exerciseList() : this.inspector();
    if (html !== this.lastContent) {
      const content = this.element.querySelector<HTMLElement>('.power-content')!;
      const active = document.activeElement as HTMLButtonElement;
      const focusId = content.contains(active) ? active.dataset.power : undefined;
      const focusValue = active?.value;
      content.innerHTML = html;
      if (focusId) Array.from(content.querySelectorAll<HTMLButtonElement>('button[data-power]')).find(button =>
        button.dataset.power === focusId && button.value === focusValue)?.focus({ preventScroll: true });
      this.lastContent = html;
    }
  }
}
