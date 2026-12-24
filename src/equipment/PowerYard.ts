import * as THREE from 'three';
import { SITE_LAYOUT } from '../config/equipmentConfig';
import type { ColliderBox, ElectricalState } from '../core/Types';
import type { NodeId, PowerNetwork, Section } from '../simulation/PowerNetwork';
import type { ProceduralTextures } from '../scene/Textures';

type Point = [number, number, number];
type Material = THREE.MeshStandardMaterial;
type KtpSection = Exclude<Section, 'mcc'>;
export const DISCONNECTOR_POSITION = { x: 20.2, y: 0, z: -2.2 };
const phase = [-0.65, 0, 0.65];
const unitBox = new THREE.BoxGeometry();
const round = new THREE.CylinderGeometry(1, 1, 1, 12);
const rib = new THREE.CylinderGeometry(0.78, 1, 1, 12);
const yAxis = new THREE.Vector3(0, 1, 0);
const materials = {
  steel: new THREE.MeshStandardMaterial({ color: 0x87959b, metalness: 0.66, roughness: 0.49 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x313a3d, metalness: 0.28, roughness: 0.66 }),
  panel: new THREE.MeshStandardMaterial({ color: 0xa6b6b5, metalness: 0.31, roughness: 0.58 }),
  hv: new THREE.MeshStandardMaterial({ color: 0x829b9f, metalness: 0.31, roughness: 0.58 }),
  lv: new THREE.MeshStandardMaterial({ color: 0x91a99b, metalness: 0.31, roughness: 0.58 }),
  transformer: new THREE.MeshStandardMaterial({ color: 0x526e72, metalness: 0.37, roughness: 0.52 }),
  copper: new THREE.MeshStandardMaterial({ color: 0xbf8150, metalness: 0.65, roughness: 0.39 }),
  ceramic: new THREE.MeshStandardMaterial({ color: 0x532b1b, roughness: 0.28 }),
  epoxy: new THREE.MeshStandardMaterial({ color: 0xd3d0ba, roughness: 0.34 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x25292b, roughness: 0.88 }),
  earth: new THREE.MeshStandardMaterial({ color: 0x659342, metalness: 0.43, roughness: 0.48 }),
  warning: new THREE.MeshStandardMaterial({ color: 0xebaf35, metalness: 0.22, roughness: 0.51 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x3478a2, roughness: 0.55 }),
  red: new THREE.MeshStandardMaterial({ color: 0xba4c35, roughness: 0.46 }),
};
const m = materials;

function mesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: Material, size: Point, pos: Point) {
  const object = new THREE.Mesh(geo, mat);
  object.scale.set(...size);
  object.position.set(...pos);
  parent.add(object);
  return object;
}

function box(parent: THREE.Object3D, mat: Material, size: Point, pos: Point) {
  return mesh(parent, unitBox, mat, size, pos);
}

function cylinder(parent: THREE.Object3D, mat: Material, radius: number, height: number, pos: Point) {
  return mesh(parent, round, mat, [radius, height, radius], pos);
}

function rod(parent: THREE.Object3D, mat: Material, a: Point, b: Point, radius: number) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const direction = end.clone().sub(start);
  const center = start.lerp(end, 0.5);
  const object = cylinder(parent, mat, radius, direction.length(), [center.x, center.y, center.z]);
  object.quaternion.setFromUnitVectors(yAxis, direction.normalize());
  return object;
}

function batch(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: Material, parts: { pos: Point; scale: Point }[]) {
  const pieces = new THREE.InstancedMesh(geo, mat, parts.length);
  const dummy = new THREE.Object3D();
  parts.forEach(({ pos, scale }, i) => {
    dummy.position.set(...pos);
    dummy.scale.set(...scale);
    dummy.updateMatrix();
    pieces.setMatrixAt(i, dummy.matrix);
  });
  pieces.computeBoundingSphere();
  parent.add(pieces);
  return pieces;
}

function insulators(parent: THREE.Object3D, bases: Point[], height: number, radius: number, mat: Material, sheds = 6) {
  batch(parent, round, mat, bases.map(([x, y, z]) => ({ pos: [x, y + height / 2, z], scale: [radius * 0.43, height, radius * 0.43] })));
  batch(parent, rib, mat, bases.flatMap(([x, y, z]) => Array.from({ length: sheds }, (_, index) => ({
    pos: [x, y + height * (index + 1) / (sheds + 1), z],
    scale: [radius * (index % 2 ? 0.8 : 1), height / (sheds * 3), radius * (index % 2 ? 0.8 : 1)],
  }))));
  batch(parent, round, m.steel, bases.flatMap(([x, y, z]) => [y, y + height].map(at => ({
    pos: [x, at, z], scale: [radius * 0.64, 0.055, radius * 0.64],
  }))));
}

function plate(parent: THREE.Object3D, width: number, height: number, pos: Point, background = '#172729') {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = Math.round(384 * height / width);
  const ctx = canvas.getContext('2d')!;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map }));
  surface.position.set(...pos);
  parent.add(surface);
  let previous = '';
  const write = (text: string, color = '#edf2ec') => {
    if (previous === text + color) return;
    previous = text + color;
    const rows = text.split('\n');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.44;
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.min(51, canvas.height / (rows.length * 1.3))}px system-ui`;
    rows.forEach((row, i) => ctx.fillText(row, canvas.width / 2, canvas.height * (i + 0.5) / rows.length, canvas.width - 24));
    map.needsUpdate = true;
  };
  return { surface, write };
}

function curve(points: Point[], sag = 0) {
  if (points.length === 2 && sag) {
    const start = new THREE.Vector3(...points[0]);
    const end = new THREE.Vector3(...points[1]);
    const mid = start.clone().lerp(end, 0.5);
    mid.y -= 2 * sag;
    return new THREE.QuadraticBezierCurve3(start, mid, end);
  }
  return new THREE.CatmullRomCurve3(points.map(pos => new THREE.Vector3(...pos)), false, 'centripetal');
}

const doorIds: KtpSection[] = ['hv', 'transformer', 'lv'];
const compartmentCenters = [-2.19, 0, 2.19];
const statusColors = { live: 0xdc4145, off: 0x818b93, earth: 0x42b369, fault: 0xf4ba43 };

export class PowerYard {
  readonly group = new THREE.Group();
  readonly pickables: THREE.Object3D[] = [];
  readonly cutaways = new Set<KtpSection>();
  readonly colliders: ColliderBox[];
  visualize = false;
  private readonly doors = {} as Record<KtpSection, THREE.Group>;
  private readonly detail = {} as Record<KtpSection, THREE.Group>;
  private readonly leads: { object: THREE.Mesh; material: Material; node: NodeId; base: number }[] = [];
  private readonly handles = new Map<string, THREE.Object3D>();
  private readonly mainBlades: THREE.Group[] = [];
  private readonly earthBlades: THREE.Group[] = [];
  private readonly signs = new Map<string, ReturnType<typeof plate>['write']>();
  private readonly lamps: Material[] = [];
  private lockout = new THREE.Group();
  private checkAt = 0;

  constructor(textures: ProceduralTextures, network: PowerNetwork) {
    const concrete = new THREE.MeshStandardMaterial({ map: textures.concrete, roughness: 0.92 });
    this.buildLine(concrete);
    this.buildDisconnector(concrete);
    this.buildKtp(network, concrete);
    const { x, z } = SITE_LAYOUT.transformerPosition;
    const mcc = SITE_LAYOUT.cabinetPosition;
    const sw = DISCONNECTOR_POSITION;
    this.conductor(this.group, 'cable', [[sw.x, 0.18, sw.z + 0.9], [sw.x - 1.3, 0.16, sw.z + 1.5],
      [x - 2.19, 0.16, z + 1.72], [x - 2.19, 0.48, z + 1.14]], 0.04, 18);
    this.conductor(this.group, 'feeder', [[x + 2.19, 0.48, z + 1.16], [x + 2.19, 0.15, z + 1.63],
      [x + 1, 0.12, z + 2.1], [mcc.x + 0.65, 0.12, mcc.z - 0.8], [mcc.x, 0.34, mcc.z - 0.26]], 0.05, 18);
    this.conductor(this.group, 'motor', [[mcc.x - 0.34, 0.42, mcc.z - 0.28], [mcc.x - 0.55, 0.13, mcc.z - 0.7],
      [3, 0.1, -2.5], [0.58, 0.28, -3.8], [0.2, 1.25, -3.83]], 0.034, 20);
    this.colliders = [
      { id: 'ktp', minX: x - 3.37, maxX: x + 3.37, minZ: z - 1.54, maxZ: z + 1.39, maxY: 3.24 },
      { id: 'rlnd', minX: sw.x - 1.18, maxX: sw.x + 1.18, minZ: sw.z - 1.05, maxZ: sw.z + 0.59, maxY: 3.8 },
    ];
  }

  private pick<T extends THREE.Object3D>(id: string, object: T): T {
    object.userData.componentId = id;
    this.pickables.push(object);
    return object;
  }

  private conductor(parent: THREE.Object3D, node: NodeId, points: Point[], radius = 0.019, steps = 12, sag = 0, base = 0x353836) {
    const material = new THREE.MeshStandardMaterial({ color: base, roughness: 0.66, metalness: 0.35 });
    const object = new THREE.Mesh(new THREE.TubeGeometry(curve(points, sag), steps, radius, 5, false), material);
    parent.add(object);
    this.leads.push({ object, material, node, base });
  }

  private buildLine(concrete: Material): void {
    const lineX = DISCONNECTOR_POSITION.x;
    const span = [-7.8, -23.8, -41.8];
    const bases: Point[] = [];
    span.forEach((z, i) => {
      const near = new THREE.Group();
      const pole = mesh(near, rib, concrete, [0.22, 8.25, 0.22], [0, 4.11, 0]);
      pole.receiveShadow = true;
      if (i === 0) this.pick('line', pole);
      box(near, m.steel, [2.35, 0.13, 0.14], [0, 7.63, 0]);
      for (const x of [-0.89, 0.89]) rod(near, m.steel, [0, 7.03, 0], [x, 7.64, 0], 0.027);
      const far = new THREE.Group();
      box(far, concrete, [0.28, 8.2, 0.27], [0, 4.1, 0]);
      box(far, m.steel, [2.35, 0.13, 0.14], [0, 7.63, 0]);
      const lod = new THREE.LOD();
      lod.position.set(lineX, 0, z);
      lod.addLevel(near, 0).addLevel(far, 30, 0.13);
      this.group.add(lod);
      for (const x of phase) bases.push([lineX + x, 7.7, z]);
      if (i < span.length - 1) {
        for (const x of phase) this.conductor(this.group, 'line', [
          [lineX + x, 8.05, z], [lineX + x, 8.05, span[i + 1]],
        ], 0.024, 14, 0.75);
      }
    });
    insulators(this.group, bases, 0.35, 0.12, m.ceramic);
    const marker = plate(this.group, 0.47, 0.27, [lineX, 2.1, span[0] + 0.22], '#ecb73f');
    marker.write('ВЛ-01  ⚡\nЖОҒАРЫ КЕРНЕУ', '#201c0c');
  }

  private buildDisconnector(concrete: Material): void {
    const { x, z } = DISCONNECTOR_POSITION;
    const frame = new THREE.Group();
    frame.position.set(x, 0, z);
    this.group.add(frame);
    box(frame, concrete, [2.72, 0.22, 2.28], [0, 0.11, -0.27]).receiveShadow = true;
    for (const side of [-1, 1]) {
      box(frame, m.steel, [0.11, 2.52, 0.13], [side * 1.03, 1.46, 0.39]).castShadow = true;
      box(frame, m.steel, [0.11, 2.52, 0.13], [side * 1.03, 1.46, -0.91]);
      rod(frame, m.steel, [side * 1.03, 0.31, 0.39], [side * 1.03, 2.56, -0.91], 0.036);
      box(frame, m.dark, [0.24, 0.06, 0.24], [side * 1.03, 0.24, 0.39]);
    }
    for (const depth of [-0.89, 0.39]) box(frame, m.steel, [2.33, 0.18, 0.25], [0, 2.69, depth]);
    box(frame, m.dark, [2.2, 0.12, 0.1], [0, 2.08, 0.44]);
    insulators(frame, phase.flatMap(p => [[p, 2.77, -0.89], [p, 2.77, 0.39]]), 0.67, 0.15, m.ceramic);
    const source = this.pick('source', box(frame, m.hv, [1.78, 0.34, 0.43], [0, 3.79, -1.34]));
    source.castShadow = true;
    insulators(frame, phase.map(p => [p, 3.96, -1.34]), 0.42, 0.105, m.epoxy, 5);
    rod(frame, m.steel, [-1.08, 3.35, -0.88], [1.08, 3.35, -0.88], 0.038);
    rod(frame, m.earth, [-1.08, 2.13, 0.39], [1.08, 2.13, 0.39], 0.039);
    for (const p of phase) {
      this.conductor(frame, 'line', [[p, 8.05, -7.8 - z], [p, 5.43, -3.05], [p, 4.37, -1.34]], 0.022, 12);
      this.conductor(frame, 'switchedLine', [[p, 3.67, -1.3], [p, 3.53, -1.08], [p, 3.46, -0.89]], 0.027, 8);
      this.conductor(frame, 'cable', [[p, 3.46, 0.39], [p, 3.08, 0.78], [p * 0.65, 1.79, 0.69], [p * 0.2, 0.21, 0.9]], 0.03, 14);
      cylinder(frame, m.epoxy, 0.065, 0.24, [p, 3.28, 0.72]).rotation.x = 0.36;
      for (const contact of [-0.89, 0.39]) {
        this.pick('qs', box(frame, m.copper, [0.18, 0.09, 0.18], [p, 3.46, contact]));
        for (const jaw of [-1, 1]) box(frame, m.steel, [0.025, 0.11, 0.14], [p + jaw * 0.058, 3.53, contact]);
      }
      const blade = new THREE.Group();
      blade.position.set(p, 3.53, -0.89);
      for (const side of [-1, 1]) this.pick('qs', box(blade, m.copper, [0.031, 0.045, 1.33], [side * 0.032, 0, 0.64]));
      rod(blade, m.steel, [0, 0.03, 0.12], [0, 0.03, 0.99], 0.017);
      frame.add(blade);
      this.mainBlades.push(blade);
      const earth = new THREE.Group();
      earth.position.set(p, 2.13, 0.39);
      this.pick('ground', box(earth, m.earth, [0.072, 1.29, 0.064], [0, 0.65, 0]));
      box(earth, m.copper, [0.1, 0.18, 0.07], [0, 1.21, 0]);
      frame.add(earth);
      this.earthBlades.push(earth);
    }
    for (const [id, at, mat] of [['source', -0.77, m.red], ['qs', 0, m.steel], ['ground', 0.77, m.earth]] as const) {
      const housing = this.pick(id, box(frame, m.dark, [0.56, 0.62, 0.22], [at, 1.24, 0.61]));
      housing.castShadow = true;
      const control = new THREE.Group();
      control.position.set(at, 1.25, 0.74);
      this.pick(id, box(control, mat, [0.3, 0.055, 0.073], [0.11, 0, 0]));
      cylinder(control, m.rubber, 0.059, 0.12, [0.26, 0, 0]).rotation.x = Math.PI / 2;
      frame.add(control);
      this.handles.set(id, control);
      if (id !== 'source') rod(frame, mat, [at, 1.54, 0.62], [at, id === 'qs' ? 3.32 : 2.13, id === 'qs' ? -0.89 : 0.39], 0.027);
      this.signs.set(id, plate(frame, 0.52, 0.22, [at, 1.71, 0.74]).write);
    }
    const sign = plate(frame, 1.42, 0.30, [0, 2.43, 0.54], '#e7bd55');
    sign.write('⚡ РЛНД-01 / QS1\nЖОҒАРЫ КЕРНЕУ • ВЫСОКОЕ НАПРЯЖЕНИЕ', '#25200f');
    rod(frame, m.copper, [1.03, 0.73, 0.39], [1.03, 0.14, 0.85], 0.029);
  }

  private buildKtp(network: PowerNetwork, concrete: Material): void {
    const { x, z } = SITE_LAYOUT.transformerPosition;
    const shell = new THREE.Group();
    shell.position.set(x, 0, z);
    this.group.add(shell);
    box(shell, concrete, [7.03, 0.29, 3.38], [0, 0.145, -0.05]).receiveShadow = true;
    box(shell, m.dark, [6.69, 0.23, 3], [0, 0.395, -0.04]);
    box(shell, m.panel, [6.61, 2.55, 0.13], [0, 1.78, -1.48]).castShadow = true;
    box(shell, m.dark, [6.97, 0.14, 3.22], [0, 3.11, -0.07]).castShadow = true;
    box(shell, m.steel, [6.69, 0.06, 2.98], [0, 3.2, -0.1]);
    for (const side of [-3.29, -1.10, 1.10, 3.29]) {
      box(shell, m.panel, [0.105, 2.55, 2.97], [side, 1.77, -0.06]).castShadow = Math.abs(side) > 3;
      box(shell, m.dark, [0.09, 2.62, 0.08], [side, 1.76, 1.44]);
    }
    this.signs.set('ktp', plate(shell, 2.86, 0.26, [0, 2.94, 1.53]).write);
    doorIds.forEach((section, index) => {
      const x = compartmentCenters[index];
      const interior = new THREE.Group();
      interior.position.x = x;
      this.detail[section] = interior;
      shell.add(interior);
      const door = new THREE.Group();
      door.position.set(x - 1.02, 0.51, 1.43);
      shell.add(door);
      this.doors[section] = door;
      const color = section === 'hv' ? m.hv : section === 'lv' ? m.lv : m.panel;
      this.pick(`door:${section}`, box(door, color, [2.04, 2.27, 0.086], [1.02, 1.14, 0]));
      box(door, m.steel, [1.96, 0.035, 0.030], [1.02, 2.22, 0.06]);
      box(door, m.steel, [1.96, 0.035, 0.030], [1.02, 0.07, 0.06]);
      for (const y of [0.23, 1.19, 2.05]) cylinder(door, m.steel, 0.045, 0.15, [0.01, y, 0.055]);
      this.pick(`door:${section}`, box(door, m.dark, [0.091, 0.24, 0.08], [1.87, 1.09, 0.08]));
      const latch = cylinder(door, m.steel, 0.031, 0.038, [1.87, 1.14, 0.131]);
      latch.rotation.x = Math.PI / 2;
      const placard = plate(door, 1.23, 0.30, [1.02, 1.86, 0.052]);
      placard.write(['A  ·  ВН / ЖК\nЖОҒАРЫ КЕРНЕУ', 'B  ·  T1\nТРАНСФОРМАТОР', 'C  ·  РУ-0,4 кВ\nТАРАТУ ҚАЛҚАНЫ'][index]);
      const warning = plate(door, 0.75, 0.26, [1.02, 1.44, 0.052], '#e6ae39');
      warning.write(index === 0 ? '⚡  ҚАУІПТІ\nОПАСНО' : index === 1 ? 'T1  ·  OIL' : 'L1  L2  L3  N  PE', '#1d2115');
      if (section !== 'hv') batch(door, unitBox, m.dark, Array.from({ length: 10 }, (_, row) => ({
        pos: [1.02, 0.29 + row * 0.056, 0.051], scale: [1.28, 0.024, 0.04],
      })));
      const tie = box(shell, m.earth, [0.2, 0.044, 0.044], [x + 0.63, 0.49, 1.45]);
      this.pick('pe', tie);
    });
    for (const section of doorIds) this.detail[section].visible = false;
    this.buildHv(this.detail.hv);
    this.buildTransformer(this.detail.transformer);
    this.buildLv(this.detail.lv, network);
  }

  private buildHv(a: THREE.Group): void {
    box(a, m.steel, [1.9, 2.27, 0.055], [0, 1.67, -1.15]);
    const pitch = [-0.55, 0, 0.55];
    insulators(a, pitch.flatMap(p => [[p, 2.19, -0.36], [p, 1.01, -0.04]]), 0.24, 0.09, m.epoxy, 4);
    this.pick('fuses', box(a, m.dark, [1.75, 0.21, 0.2], [0, 2.05, -0.43]));
    for (const p of pitch) {
      const fuse = this.pick('fuses', cylinder(a, m.epoxy, 0.075, 0.63, [p, 1.58, 0.08]));
      fuse.rotation.x = 0.11;
      for (const y of [1.27, 1.89]) cylinder(a, m.copper, 0.082, 0.1, [p, y, 0.08]);
      this.conductor(a, 'cable', [[p * 0.6, 0.49, 0.81], [p, 0.76, 0.68], [p, 1.26, 0.08]], 0.033, 9);
      this.conductor(a, 'primary', [[p, 1.89, 0.08], [p, 2.45, -0.26], [1.04, 2.50 + p * 0.13, -0.62 + p * 0.22]], 0.024, 10, 0, 0xbe7949);
      cylinder(a, m.ceramic, 0.11, 0.19, [p * 0.6, 0.62, 0.81]);
    }
    const switchArm = this.pick('fuses', box(a, m.warning, [0.34, 0.07, 0.12], [0.6, 2.15, 0.23]));
    this.handles.set('fuses', switchArm);
    this.signs.set('fuses', plate(a, 1.55, 0.23, [0, 2.75, -0.20]).write);
    this.pick('pe', box(a, m.earth, [1.63, 0.05, 0.08], [0, 0.68, -0.70]));
  }

  private buildTransformer(a: THREE.Group): void {
    for (const x of [-0.58, 0.58]) box(a, m.dark, [0.18, 0.12, 1.44], [x, 0.56, 0.01]);
    this.pick('transformer', box(a, m.transformer, [1.63, 1.10, 1.02], [0, 1.17, -0.05]));
    box(a, m.transformer, [1.76, 0.10, 1.18], [0, 1.75, -0.05]);
    const fins = batch(a, unitBox, m.transformer, Array.from({ length: 12 }, (_, index) => ({
      pos: [-0.75 + index * 0.136, 1.18, 0.59], scale: [0.036, 0.88, 0.34],
    })));
    this.pick('transformer', fins);
    for (const y of [0.73, 1.62]) rod(a, m.steel, [-0.83, y, 0.65], [0.83, y, 0.65], 0.054);
    const conservator = this.pick('transformer', cylinder(a, m.transformer, 0.19, 1.22, [0.17, 2.34, -0.42]));
    conservator.rotation.z = Math.PI / 2;
    rod(a, m.transformer, [0.71, 2.34, -0.42], [0.71, 1.78, -0.42], 0.046);
    const positions = [-0.56, 0, 0.56];
    insulators(a, positions.map(p => [p, 1.81, 0.04]), 0.48, 0.118, m.ceramic);
    insulators(a, positions.map(p => [p, 1.81, 0.47]), 0.29, 0.086, m.epoxy, 4);
    for (const p of positions) {
      this.conductor(a, 'primary', [[-1.08, 2.5 + p * 0.13, -0.62 + p * 0.22], [p, 2.54, -0.06], [p, 2.29, 0.04]], 0.025, 9);
      this.conductor(a, 'secondary', [[p, 2.1, 0.47], [p, 2.61, 0.56], [1.08, 2.57 + p * 0.12, 0.53 + p * 0.13]], 0.028, 10);
    }
    const name = plate(a, 1.05, 0.25, [0, 1.48, 0.79]);
    this.pick('transformer', name.surface);
    this.signs.set('transformer', name.write);
    const temp = plate(a, 0.66, 0.17, [0, 1.17, 0.79]);
    this.pick('transformer', temp.surface);
    this.signs.set('oil', temp.write);
    this.pick('pe', box(a, m.earth, [0.25, 0.10, 0.06], [0.59, 0.68, 0.77]));
    rod(a, m.copper, [0.59, 0.67, 0.78], [0.78, 0.52, 1.28], 0.021);
  }

  private buildLv(a: THREE.Group, network: PowerNetwork): void {
    box(a, m.steel, [1.90, 2.21, 0.055], [0, 1.68, -1.05]);
    for (const [index, p] of phase.entries()) {
      box(a, m.dark, [0.10, 0.16, 0.18], [p, 1.95, -0.35]);
      this.pick('bus', box(a, m.copper, [1.58, 0.05, 0.045], [0, 1.85 + index * 0.105, -0.22]));
      this.conductor(a, 'secondary', [[-1.08, 2.57 + p * 0.12, 0.53 + p * 0.13], [p * 0.22, 2.51, 0.28], [p * 0.17, 2.35, 0.15]], 0.028, 9);
      this.pick('bus', cylinder(a, m.rubber, 0.057, 0.055, [p * 0.31, 2.44, 0.2])).rotation.x = Math.PI / 2;
      const lamp = m.epoxy.clone();
      lamp.emissive.setHex([0xdc4137, 0xedbe44, 0x55b8e9][index]);
      this.lamps.push(lamp);
      cylinder(a, lamp, 0.043, 0.034, [-0.57 + index * 0.12, 2.38, 0.56]).rotation.x = Math.PI / 2;
    }
    const devices = ['qf1', 'qf2', ...network.auxiliaries];
    devices.forEach((id, index) => {
      const x = index === 0 ? 0 : (index - devices.length / 2) * 0.53;
      const y = index === 0 ? 2.28 : 1.32;
      this.pick(id, box(a, m.dark, [0.38, 0.45, 0.27], [x, y, 0.08]));
      this.pick(id, box(a, m.panel, [0.32, 0.37, 0.10], [x, y, 0.25]));
      const handle = this.pick(id, box(a, m.rubber, [0.17, 0.12, 0.11], [x, y, 0.33]));
      this.handles.set(id, handle);
      for (const pin of [-0.11, 0, 0.11]) cylinder(a, m.steel, 0.026, 0.04, [x + pin, y + 0.18, 0.30]).rotation.x = Math.PI / 2;
      const sign = plate(a, 0.40, 0.13, [x, y - 0.31, 0.34]);
      this.signs.set(id, sign.write);
      if (index) {
        const node = index === 1 ? 'feeder' : id as NodeId;
        this.conductor(a, 'bus', [[x, 1.54, 0.10], [x, 1.74, -0.08], [x, 1.85, -0.22]], 0.029, 8);
        this.conductor(a, node, [[x, 1.09, 0.13], [x, 0.86, 0.34], [x * 0.62, 0.5, 0.79]], 0.034, 8);
      }
    });
    this.conductor(a, 'bus', [[0, 2.05, 0.11], [0, 1.98, -0.13], [0, 1.96, -0.23]], 0.035, 8);
    const meter = plate(a, 0.76, 0.34, [0, 2.78, 0.56]);
    this.pick('meter', meter.surface);
    this.signs.set('meter', meter.write);
    this.pick('neutral', box(a, m.blue, [1.5, 0.041, 0.08], [0, 0.75, 0.06]));
    this.pick('pe', box(a, m.earth, [1.5, 0.047, 0.08], [0, 0.62, 0.09]));
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.009, 6, 12, Math.PI), m.steel);
    shackle.position.set(0.21, 2.29, 0.4);
    this.lockout.add(shackle);
    box(this.lockout, m.red, [0.12, 0.10, 0.07], [0.21, 2.25, 0.40]);
    const loto = plate(this.lockout, 0.14, 0.12, [0.26, 2.15, 0.45], '#a83e31');
    loto.write('LOTO');
    this.lockout.visible = false;
    a.add(this.lockout);
    for (const side of [-1, 1]) box(a, m.dark, [0.14, 1.72, 0.16], [side * 0.93, 1.4, 0.08]);
    batch(a, unitBox, m.steel, Array.from({ length: 9 }, (_, index) => ({
      pos: [-0.64 + index * 0.16, 0.61, 0.15], scale: [0.072, 0.06, 0.043],
    })));
  }

  view(id: string): { eye: THREE.Vector3; lookAt: THREE.Vector3 } {
    const { x, z } = SITE_LAYOUT.transformerPosition;
    const sw = DISCONNECTOR_POSITION;
    let eye: Point, at: Point;
    if (id === 'line') [eye, at] = [[sw.x - 10.8, 7.6, sw.z + 6.5], [sw.x, 4.3, sw.z - 7.4]];
    else if (id === 'source' || id === 'qs' || id === 'ground') {
      [eye, at] = [[sw.x - 2.25, 2.88, sw.z + 4.65], [sw.x, id === 'ground' ? 1.78 : 2.36, sw.z]];
    } else if (id === 'motor') [eye, at] = [[2.75, 2.48, -6.05], [0, 1.66, -2.29]];
    else if (id === 'ktp') [eye, at] = [[x - 3.9, 2.96, z + 7.35], [x, 1.82, z + 0.1]];
    else {
      const slot = ['hv', 'fuses', 'cable', 'primary'].includes(id) ? -2.19
        : ['transformer', 'secondary', 'oil'].includes(id) ? 0 : 2.19;
      [eye, at] = [[x + slot + 0.09, 1.99, z + 3.30], [x + slot, 1.75, z + 0.35]];
    }
    return { eye: new THREE.Vector3(...eye), lookAt: new THREE.Vector3(...at) };
  }

  update(dt: number, time: number, n: PowerNetwork, e: Readonly<ElectricalState>, ru: boolean): void {
    const blend = 1 - Math.exp(-dt * 7);
    for (const blade of this.mainBlades) blade.rotation.x = THREE.MathUtils.lerp(blade.rotation.x, n.position.qs === 'ON' ? 0 : -1.18, blend);
    for (const blade of this.earthBlades) blade.rotation.x = THREE.MathUtils.lerp(blade.rotation.x, n.grounded ? 0 : 1.16, blend);
    for (const section of doorIds) {
      const door = this.doors[section];
      const cutaway = this.cutaways.has(section);
      door.rotation.y = THREE.MathUtils.lerp(door.rotation.y, n.doors[section] ? -1.81 : 0, blend);
      door.visible = !cutaway;
      this.detail[section].visible = cutaway || n.doors[section] || Math.abs(door.rotation.y) > 0.12;
    }
    for (const [id, handle] of this.handles) {
      const position = id === 'ground' ? n.grounded ? 'ON' : 'OFF' : n.position[id];
      const target = position === 'ON' ? 0.38 : position === 'TRIPPED' ? 0 : -0.50;
      handle.rotation.z = THREE.MathUtils.lerp(handle.rotation.z, target, blend);
    }
    this.lamps.forEach(mat => { mat.emissiveIntensity = n.voltage.bus ? 1.0 : 0; });
    this.lockout.visible = n.lockedOut;
    for (const { material, node, base } of this.leads) {
      const ground = n.isGrounded(node);
      const fault = node === 'primary' && !n.transformerAvailable || node === 'switchedLine' && n.position.source === 'TRIPPED';
      material.color.setHex(this.visualize ? fault ? statusColors.fault : ground ? statusColors.earth
        : n.voltage[node] ? statusColors.live : statusColors.off : base);
      material.emissive.setHex(this.visualize && n.voltage[node] ? statusColors.live : 0);
      material.emissiveIntensity = this.visualize ? 0.27 : 0;
    }
    if (time < this.checkAt) return;
    this.checkAt = time + 0.18;
    this.signs.get('ktp')?.(`КТП-01   •   ${n.primaryKv} / 0,4 кВ`);
    this.signs.get('transformer')?.(`T1 · ${n.primaryKv}/0,4 кВ\n${e.transformerSupplyAvailable ? 'ON' : 'OFF'}`);
    this.signs.get('oil')?.(`${ru ? 'МАСЛО' : 'МАЙ'}  ${e.transformerOilTempC.toFixed(0)} °C\n${ru ? 'УРОВЕНЬ' : 'ДЕҢГЕЙ'}  ▰▰▰▱`);
    this.signs.get('meter')?.(`U  ${n.voltage.bus.toFixed(0)} В  ·  I  ${e.lineCurrentA.toFixed(1)} А\n${e.energyConsumedKwh.toFixed(3)} кВт·сағ`);
    this.signs.get('ground')?.(`QSG · PE\n${n.grounded ? 'ON' : 'OFF'}`);
    for (const [id, sign] of this.signs) {
      const position = n.position[id];
      if (!position) continue;
      const name = id === 'source' ? 'Q0 / ВВ' : id === 'qs' ? 'QS1 / РЛНД' : id === 'fuses' ? 'QH1 · FU1–FU3' : id.replace('aux', 'QF').replace(/^qf/, 'QF');
      const tag = id.startsWith('aux') ? `QF${Number(id.slice(3)) + 3}` : name;
      sign(`${tag}  ${position}`, position === 'TRIPPED' ? '#f8c148' : '#e8efe7');
    }
  }
}
