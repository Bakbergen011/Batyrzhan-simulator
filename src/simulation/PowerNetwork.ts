export type Position = 'ON' | 'OFF' | 'TRIPPED';
export type SwitchId = 'source' | 'qs' | 'fuses' | 'qf1' | 'qf2' | 'qf3' | 'control' | `aux${number}`;
export type Section = 'hv' | 'transformer' | 'lv' | 'mcc';
export type NodeId = 'line' | 'switchedLine' | 'cable' | 'primary' | 'secondary' |
  'bus' | 'feeder' | 'cabinet' | 'control' | 'motor' | `aux${number}`;
export type NetworkAction = SwitchId | 'ground' | 'verifyHV' | 'grid' | 'transformerFault' |
  'sourceTrip' | 'controlTrip' | 'start' | 'stop' | 'estop' | 'release' | 'reset' | 'motorTrip';
export const PRIMARY_PRESETS = [6, 10] as const;
export type PrimaryPreset = typeof PRIMARY_PRESETS[number];
export type PowerEdge = { from: NodeId; to: NodeId; through: SwitchId | 'transformer' | 'km1' };

const radialSpine: PowerEdge[] = [
  { from: 'line', to: 'switchedLine', through: 'source' },
  { from: 'switchedLine', to: 'cable', through: 'qs' },
  { from: 'cable', to: 'primary', through: 'fuses' },
  { from: 'primary', to: 'secondary', through: 'transformer' },
  { from: 'secondary', to: 'bus', through: 'qf1' },
  { from: 'bus', to: 'feeder', through: 'qf2' },
  { from: 'feeder', to: 'cabinet', through: 'qf3' },
  { from: 'cabinet', to: 'control', through: 'control' },
  { from: 'cabinet', to: 'motor', through: 'km1' },
];

function blockSwitch(n: PowerNetwork, id: SwitchId, next: Position): string | undefined {
  const ktpOpen = n.doors.hv || n.doors.transformer || n.doors.lv;
  if (id === 'qs') {
    if (n.position.source !== 'OFF') return 'interruptFirst';
    if (n.grounded) return 'groundConflict';
    if (ktpOpen) return 'closeKtp';
  }
  if (id === 'source' && next === 'ON' && ktpOpen) return 'closeKtp';
  if (id === 'source' && next === 'ON' && n.grounded) return 'groundConflict';
  if (id === 'fuses' && next === 'ON' && (ktpOpen || !n.transformerAvailable)) {
    return ktpOpen ? 'closeKtp' : 'transformerTrip';
  }
  if (id === 'qf1' && next === 'ON' && n.lockedOut) return 'lockout';
  if (id === 'qf1' && next === 'ON' && (n.doors.lv || n.doors.mcc)) {
    return n.doors.lv ? 'closeKtp' : 'closeMcc';
  }
  if (['qf2', 'qf3', 'control'].includes(id) && next === 'ON' && n.doors.mcc) return 'closeMcc';
  if (id === 'qf3' && next === 'ON' && n.motorProtection) return 'protection';
}

// Positional interlocks are independent of the instant energization state.
// An interruption can clear while the player is still at the equipment.
export function interlock(n: PowerNetwork, action: NetworkAction, position?: Position): string | undefined {
  if (position) return blockSwitch(n, action as SwitchId, position);
  const ktpOpen = n.doors.hv || n.doors.transformer || n.doors.lv;
  if (action === 'verifyHV' && (n.position.source !== 'OFF' || n.position.qs !== 'OFF' || n.voltage.cable)) return 'isolateHV';
  if (action === 'ground') {
    if (ktpOpen) return 'closeKtp';
    if (!n.grounded && (n.position.qs !== 'OFF' || n.voltage.cable)) return 'groundConflict';
    if (!n.grounded && !n.hvVerified) return 'verifyHV';
  }
  if (action === 'start') {
    if (n.emergencyStop) return 'emergency';
    if (n.motorProtection || n.position.qf3 === 'TRIPPED' || n.position.control === 'TRIPPED') return 'protection';
    if (n.doors.mcc) return 'closeMcc';
    if (n.lockedOut) return 'lockout';
    if (!n.voltage.cabinet || !n.voltage.control || !n.phasesAvailable) return 'supply';
  }
  if (action === 'reset') {
    if (n.resetBlocked) return 'cool';
    if (n.contactor || n.doors.mcc) return 'stopAndClose';
    if (!n.transformerAvailable && (!n.grounded || !n.hvVerified || ktpOpen)) return 'isolateHV';
  }
}

export class PowerNetwork {
  readonly edges: PowerEdge[];
  readonly auxiliaries: `aux${number}`[];
  readonly position: Record<string, Position> = {
    source: 'ON', qs: 'ON', fuses: 'ON', qf1: 'ON', qf2: 'ON', qf3: 'ON', control: 'ON',
  };
  readonly doors: Record<Section, boolean> = { hv: false, transformer: false, lv: false, mcc: false };
  readonly voltage = {} as Record<NodeId, number>;
  primaryKv: PrimaryPreset = 10;
  readonly secondaryV = 400;
  gridAvailable = true;
  transformerAvailable = true;
  phasesAvailable = true;
  grounded = false;
  hvVerified = false;
  lockedOut = false;
  emergencyStop = false;
  motorProtection = false;
  resetBlocked = false;
  contactor = false;
  revision = 0;
  private startRequest = false;

  constructor(auxiliaryCount = 2) {
    this.auxiliaries = Array.from({ length: auxiliaryCount }, (_, index): `aux${number}` => `aux${index + 1}`);
    this.edges = [...radialSpine];
    for (const id of this.auxiliaries) {
      this.position[id] = 'OFF';
      this.edges.push({ from: 'bus', to: id, through: id });
    }
    this.recalculate();
  }

  get ready(): boolean { return !this.contactor && !interlock(this, 'start'); }

  isGrounded(node: NodeId): boolean {
    return this.grounded && this.hvVerified && (node === 'cable' || node === 'primary' && this.position.fuses === 'ON');
  }

  act(action: NetworkAction, requested?: Position): string | undefined {
    const isSwitch = Object.hasOwn(this.position, action);
    const next = isSwitch ? requested ?? (this.position[action] === 'OFF' ? 'ON' : 'OFF') : undefined;
    if (next === 'ON' && this.position[action] === 'TRIPPED') return 'resetHandle';
    const reason = interlock(this, action, next);
    if (reason) return reason;
    if (next) {
      this.position[action] = next;
      if (action === 'source' && next !== 'OFF' || action === 'qs' && next === 'ON') this.hvVerified = false;
    } else {
      switch (action) {
        case 'start': this.startRequest = true; break;
        case 'stop': this.startRequest = false; break;
        case 'estop': this.emergencyStop = true; this.startRequest = false; break;
        case 'release': this.emergencyStop = false; this.startRequest = false; break;
        case 'verifyHV': this.hvVerified = true; break;
        case 'ground': this.grounded = !this.grounded; break;
        case 'grid': this.gridAvailable = !this.gridAvailable; break;
        case 'sourceTrip': this.position.source = 'TRIPPED'; this.hvVerified = false; break;
        case 'controlTrip': this.position.control = 'TRIPPED'; break;
        case 'transformerFault':
          this.transformerAvailable = false;
          this.position.fuses = 'TRIPPED';
          break;
        case 'motorTrip':
          this.motorProtection = true;
          if (this.position.qf3 === 'ON') this.position.qf3 = 'TRIPPED';
          break;
        case 'reset':
          this.motorProtection = false;
          this.transformerAvailable = true;
          for (const id of Object.keys(this.position)) {
            if (this.position[id] === 'TRIPPED') this.position[id] = 'OFF';
          }
          break;
      }
    }
    this.recalculate();
  }

  setGridAvailable(available: boolean): void {
    if (this.gridAvailable !== available) this.act('grid');
  }

  setPrimary(kv: PrimaryPreset): string | undefined {
    if (this.position.source !== 'OFF' || this.doors.hv || this.doors.transformer || this.doors.lv) return 'preset';
    this.primaryKv = kv;
    this.recalculate();
  }

  setDoor(section: Section, open: boolean, authorized = false): string | undefined {
    if (open) {
      if (section === 'mcc') {
        if (!authorized || !this.lockedOut || this.position.qf1 !== 'OFF' || this.voltage.feeder) return 'mccIsolation';
      } else {
        if (!this.grounded || !this.hvVerified || this.position.qs !== 'OFF' || this.voltage.cable) return 'isolateHV';
        if (section === 'lv' && (this.position.qf1 !== 'OFF' || this.voltage.secondary)) return 'lvIsolation';
      }
    }
    this.doors[section] = open;
    this.recalculate();
  }

  private recalculate(): void {
    this.voltage.line = this.gridAvailable ? this.primaryKv * 1000 : 0;
    for (const { from, to, through } of this.edges) {
      if (through === 'km1') {
        if (!this.voltage.control || this.emergencyStop || this.motorProtection ||
            this.doors.mcc || this.lockedOut) this.startRequest = false;
        this.contactor = this.startRequest;
        this.voltage[to] = this.contactor ? this.voltage[from] : 0;
      } else if (through === 'transformer') {
        this.voltage[to] = this.transformerAvailable && this.voltage[from] ? this.secondaryV : 0;
      } else {
        this.voltage[to] = this.position[through] === 'ON' ? this.voltage[from] : 0;
      }
    }
    this.revision++;
  }
}
