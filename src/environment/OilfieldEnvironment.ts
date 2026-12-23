import * as THREE from 'three';
import { ColliderBox } from '../core/Types';
import { SITE_LAYOUT } from '../config/equipmentConfig';
import { ProceduralTextures } from '../scene/Textures';

export class OilfieldEnvironment {
  public readonly group = new THREE.Group();
  private colliders: ColliderBox[] = [];
  private scrubMesh: THREE.InstancedMesh | null = null;
  private distantPumpBeams: THREE.Object3D[] = [];
  private pipeHeatLampMat: THREE.MeshStandardMaterial;

  constructor(textures: ProceduralTextures, scrubCount = 95, distantCount = 8) {
    const desertMat = new THREE.MeshStandardMaterial({
      map: textures.desertGround,
      roughness: 0.96,
      metalness: 0.0,
    });
    const gravelMat = new THREE.MeshStandardMaterial({
      map: textures.gravelPad,
      roughness: 0.95,
      metalness: 0.02,
    });
    const concreteMat = new THREE.MeshStandardMaterial({
      map: textures.concrete,
      roughness: 0.9,
      metalness: 0.05,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      roughness: 0.55,
      metalness: 0.65,
    });
    const blueSteelMat = new THREE.MeshStandardMaterial({
      map: textures.paintedSteelBlue,
      roughness: 0.5,
      metalness: 0.5,
    });
    const yellowMat = new THREE.MeshStandardMaterial({
      map: textures.paintedSteelYellow,
      roughness: 0.48,
      metalness: 0.45,
    });
    const copperMat = new THREE.MeshStandardMaterial({
      color: 0xb87333,
      roughness: 0.35,
      metalness: 0.85,
    });
    const ceramicMat = new THREE.MeshStandardMaterial({
      color: 0x7c2d12,
      roughness: 0.25,
      metalness: 0.15,
    });
    const hazardMat = new THREE.MeshStandardMaterial({
      map: textures.hazardStripe,
      roughness: 0.55,
    });

    // 1. Desert Terrain with subtle outer undulations
    const groundGeo = new THREE.PlaneGeometry(360, 360, 48, 48);
    groundGeo.rotateX(-Math.PI / 2);
    const posAttr = groundGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const dist = Math.hypot(x, z);
      if (dist > 28) {
        const ridge = Math.sin(x * 0.045) * Math.cos(z * 0.04) * 1.6 + Math.sin(x * 0.11 + z * 0.08) * 0.45;
        const blend = Math.min(1, (dist - 28) / 30);
        posAttr.setY(i, ridge * blend);
      }
    }
    groundGeo.computeVertexNormals();
    const ground = new THREE.Mesh(groundGeo, desertMat);
    ground.receiveShadow = true;
    this.group.add(ground);

    // 2. Compacted Gravel Well Pad & Access Road
    const pad = new THREE.Mesh(new THREE.BoxGeometry(28, 0.06, 26), gravelMat);
    pad.position.set(5, 0.02, 2);
    pad.receiveShadow = true;
    this.group.add(pad);

    const road = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.04, 140), gravelMat);
    road.position.set(14.5, 0.015, 76);
    road.receiveShadow = true;
    this.group.add(road);

    // 3. Transformer Substation (10 / 0.4 kV KTP style)
    const txPos = SITE_LAYOUT.transformerPosition;
    const txGroup = new THREE.Group();
    txGroup.position.set(txPos.x, 0, txPos.z);
    this.group.add(txGroup);

    const txPad = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.22, 3.8), concreteMat);
    txPad.position.y = 0.11;
    txPad.receiveShadow = true;
    txGroup.add(txPad);

    const txTank = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.55, 1.25), blueSteelMat);
    txTank.position.set(0, 1.0, 0);
    txTank.castShadow = true;
    txGroup.add(txTank);

    // Radiator cooling fins
    for (let rx = -0.68; rx <= 0.68; rx += 0.22) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.2, 1.56), steelMat);
      fin.position.set(rx, 0.98, 0);
      txGroup.add(fin);
    }

    // Conservator oil expansion tank on top
    const conservator = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.25, 14), blueSteelMat);
    conservator.rotation.z = Math.PI / 2;
    conservator.position.set(0, 2.02, -0.2);
    conservator.castShadow = true;
    txGroup.add(conservator);

    // HV & LV Ceramic Bushings
    for (let b = -1; b <= 1; b++) {
      const hvBush = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.48, 10), ceramicMat);
      hvBush.position.set(b * 0.45, 2.02, 0.35);
      txGroup.add(hvBush);
    }

    // HV Sign on Substation Fence
    const hvSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.55, 0.04),
      new THREE.MeshStandardMaterial({ map: textures.highVoltageSign, roughness: 0.4 })
    );
    hvSign.position.set(-1.1, 1.45, 1.92);
    txGroup.add(hvSign);

    // Safety Perimeter Fence around Transformer
    const addFencePost = (x: number, z: number, parent: THREE.Group, h = 1.65) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, h, 8), yellowMat);
      p.position.set(x, h / 2, z);
      p.castShadow = true;
      parent.add(p);
    };
    const fenceCoords = [
      [-2.0, -1.8], [0, -1.8], [2.0, -1.8],
      [-2.0, 0], [2.0, 0],
      [-2.0, 1.8], [0.2, 1.8], [2.0, 1.8],
    ];
    for (const [fx, fz] of fenceCoords) addFencePost(fx, fz, txGroup);
    const railBack = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.05, 0.05), yellowMat);
    railBack.position.set(0, 1.35, -1.8);
    txGroup.add(railBack);
    for (const sx of [-2.0, 2.0]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 3.6), yellowMat);
      sideRail.position.set(sx, 1.35, 0);
      txGroup.add(sideRail);
    }

    this.colliders.push({
      id: 'transformer_zone',
      minX: txPos.x - 2.1,
      maxX: txPos.x + 2.1,
      minZ: txPos.z - 1.9,
      maxZ: txPos.z + 1.9,
      maxY: 2.3,
    });

    // 4. Overhead 10 kV Power Line Poles & Catenary Cables
    const polePositions = [
      new THREE.Vector3(txPos.x, 0, txPos.z - 1.4),
      new THREE.Vector3(txPos.x + 12, 0, txPos.z - 18),
      new THREE.Vector3(txPos.x + 26, 0, txPos.z - 36),
    ];
    for (const pp of polePositions) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 8.2, 10), concreteMat);
      pole.position.set(pp.x, 4.1, pp.z);
      pole.castShadow = true;
      this.group.add(pole);

      const crossArm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.14), steelMat);
      crossArm.position.set(pp.x, 7.6, pp.z);
      crossArm.castShadow = true;
      this.group.add(crossArm);

      for (const ix of [-0.9, 0, 0.9]) {
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.22, 8), ceramicMat);
        ins.position.set(pp.x + ix, 7.77, pp.z);
        this.group.add(ins);
      }
    }

    // Catenary overhead cables between poles + 3-phase drop leads to transformer bushings
    const wireMat = new THREE.MeshBasicMaterial({ color: 0x18181b });
    for (let i = 0; i < polePositions.length - 1; i++) {
      const a = polePositions[i];
      const b = polePositions[i + 1];
      for (const ix of [-0.9, 0, 0.9]) {
        const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
        mid.y = 7.0;
        mid.x += ix;
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(a.x + ix, 7.85, a.z),
          mid,
          new THREE.Vector3(b.x + ix, 7.85, b.z)
        );
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.018, 5, false), wireMat);
        this.group.add(tube);
      }
    }
    const subPole = polePositions[0];
    for (const [ix, bx] of [[-0.9, -0.45], [0, 0], [0.9, 0.45]] as [number, number][]) {
      const dropCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(subPole.x + ix, 7.82, subPole.z),
        new THREE.Vector3(txPos.x + bx, 4.9, txPos.z - 0.55),
        new THREE.Vector3(txPos.x + bx, 2.24, txPos.z + 0.35)
      );
      const dropTube = new THREE.Mesh(new THREE.TubeGeometry(dropCurve, 12, 0.016, 5, false), wireMat);
      this.group.add(dropTube);
    }

    // 5. Armored Cable Tray / Conduit Trench: Transformer -> Cabinet -> Motor
    const cabPos = SITE_LAYOUT.cabinetPosition;
    const addCableRun = (p1: THREE.Vector3, p2: THREE.Vector3, radius = 0.045) => {
      const dir = new THREE.Vector3().subVectors(p2, p1);
      const len = dir.length();
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8), steelMat);
      mesh.position.copy(p1).addScaledVector(dir, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      mesh.castShadow = true;
      this.group.add(mesh);
    };
    addCableRun(new THREE.Vector3(txPos.x - 1.0, 0.14, txPos.z + 1.1), new THREE.Vector3(cabPos.x, 0.14, cabPos.z));
    addCableRun(new THREE.Vector3(cabPos.x, 0.14, cabPos.z), new THREE.Vector3(0.2, 0.14, -3.65));

    // 6. Oil Flowline Pipeline & Electrical Heat Tracing System
    const pipePoints = [
      new THREE.Vector3(-0.9, 0.86, 3.0),
      new THREE.Vector3(-3.8, 0.86, 3.0),
      new THREE.Vector3(-4.8, 0.55, 4.4),
      new THREE.Vector3(-12.0, 0.55, 9.5),
      new THREE.Vector3(-32.0, 0.55, 24.0),
    ];
    const pipeCurve = new THREE.CatmullRomCurve3(pipePoints);
    const pipeMesh = new THREE.Mesh(new THREE.TubeGeometry(pipeCurve, 32, 0.095, 10, false), blueSteelMat);
    pipeMesh.castShadow = true;
    this.group.add(pipeMesh);

    // Pipe concrete sleepers
    for (const sp of [new THREE.Vector3(-4.8, 0.25, 4.4), new THREE.Vector3(-9.5, 0.25, 7.8), new THREE.Vector3(-15.5, 0.25, 12.1)]) {
      const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.48, 0.3), concreteMat);
      sleeper.position.copy(sp);
      sleeper.castShadow = true;
      this.group.add(sleeper);
    }

    // Pipeline Electrical Heat Tracing Junction Box
    const phPos = SITE_LAYOUT.pipelineHeaterBoxPosition;
    const heatStand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 8), steelMat);
    heatStand.position.set(phPos.x, 0.6, phPos.z + 0.55);
    this.group.add(heatStand);
    const heatBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.22), yellowMat);
    heatBox.position.set(phPos.x, 1.22, phPos.z + 0.55);
    heatBox.castShadow = true;
    this.group.add(heatBox);

    this.pipeHeatLampMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xf97316,
      emissiveIntensity: 1.0,
    });
    const heatLamp = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), this.pipeHeatLampMat);
    heatLamp.position.set(phPos.x, 1.34, phPos.z + 0.67);
    this.group.add(heatLamp);

    // 7. Industrial Grounding Bus & Rod
    const gPos = SITE_LAYOUT.groundingPointPosition;
    const groundRod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 8), copperMat);
    groundRod.position.set(gPos.x, 0.27, gPos.z);
    this.group.add(groundRod);
    const groundPlate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.22), copperMat);
    groundPlate.position.set(gPos.x, 0.08, gPos.z);
    this.group.add(groundPlate);
    const groundSign = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.03), yellowMat);
    groundSign.position.set(gPos.x, 0.72, gPos.z);
    this.group.add(groundSign);

    // 8. Safety Information Board
    const sPos = SITE_LAYOUT.safetySignPosition;
    for (const dx of [-0.72, 0.72]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.05, 8), steelMat);
      post.position.set(sPos.x + dx, 1.02, sPos.z);
      post.castShadow = true;
      this.group.add(post);
    }
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 1.08, 0.06),
      new THREE.MeshStandardMaterial({ map: textures.safetySign, roughness: 0.4 })
    );
    signBoard.position.set(sPos.x, 1.48, sPos.z);
    signBoard.castShadow = true;
    this.group.add(signBoard);
    this.colliders.push({
      id: 'safety_sign',
      minX: sPos.x - 0.95,
      maxX: sPos.x + 0.95,
      minZ: sPos.z - 0.25,
      maxZ: sPos.z + 0.25,
      maxY: 2.1,
    });

    // 9. Maintenance Workbench
    const wbPos = SITE_LAYOUT.workbenchPosition;
    const wbGroup = new THREE.Group();
    wbGroup.position.set(wbPos.x, 0, wbPos.z);
    wbGroup.rotation.y = -0.3;
    this.group.add(wbGroup);
    const wbTop = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.85), steelMat);
    wbTop.position.set(0, 0.9, 0);
    wbTop.castShadow = true;
    wbGroup.add(wbTop);
    for (const lx of [-0.8, 0.8]) {
      for (const lz of [-0.34, 0.34]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.9, 0.07), blueSteelMat);
        leg.position.set(lx, 0.45, lz);
        leg.castShadow = true;
        wbGroup.add(leg);
      }
    }
    // Tool chest (detailed with lid & metal clasps) + multimeter & bench vice on workbench
    const toolbox = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.24, 0.26), new THREE.MeshStandardMaterial({ color: 0x8f1d1d, roughness: 0.45, metalness: 0.2 }));
    toolbox.position.set(-0.4, 1.06, -0.1);
    toolbox.castShadow = true;
    wbGroup.add(toolbox);
    const toolboxLid = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.28), new THREE.MeshStandardMaterial({ color: 0x731616, roughness: 0.4, metalness: 0.3 }));
    toolboxLid.position.set(-0.4, 1.2, -0.1);
    wbGroup.add(toolboxLid);
    const benchVice = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.22), blueSteelMat);
    benchVice.position.set(0.58, 1.01, 0.15);
    wbGroup.add(benchVice);
    const meterProp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.16), yellowMat);
    meterProp.position.set(0.15, 0.96, 0.06);
    wbGroup.add(meterProp);
    this.colliders.push({
      id: 'workbench',
      minX: wbPos.x - 1.0,
      maxX: wbPos.x + 1.0,
      minZ: wbPos.z - 0.65,
      maxZ: wbPos.z + 0.65,
      maxY: 1.3,
    });

    // 10. Field Electrician Service Pickup Truck
    this.buildServiceTruck(SITE_LAYOUT.serviceTruckPosition, yellowMat, blueSteelMat, steelMat, hazardMat);

    // 11. Instanced Desert Scrub & Distant Oilfield Infrastructure
    this.buildDesertScrub(scrubCount);
    this.buildDistantOilfield(distantCount, yellowMat, blueSteelMat, steelMat);
  }

  private buildServiceTruck(
    pos: { x: number; y: number; z: number },
    yellowMat: THREE.Material,
    blueMat: THREE.Material,
    steelMat: THREE.Material,
    hazardMat: THREE.Material
  ): void {
    const truck = new THREE.Group();
    truck.position.set(pos.x, 0, pos.z);
    truck.rotation.y = -Math.PI * 0.65;
    this.group.add(truck);

    const whiteBody = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.35, metalness: 0.25 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.7 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.85 });

    // Chassis + Cargo Bed + Cab
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.26, 4.7), steelMat);
    chassis.position.set(0, 0.56, 0);
    chassis.castShadow = true;
    truck.add(chassis);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.92, 1.85), whiteBody);
    cab.position.set(0, 1.15, 0.85);
    cab.castShadow = true;
    truck.add(cab);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.56, 1.05), whiteBody);
    hood.position.set(0, 0.96, 2.05);
    hood.castShadow = true;
    truck.add(hood);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.44, 0.08), glassMat);
    windshield.position.set(0, 1.32, 1.76);
    windshield.rotation.x = -0.22;
    truck.add(windshield);

    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.62, 2.25), whiteBody);
    bed.position.set(0, 0.99, -1.25);
    bed.castShadow = true;
    truck.add(bed);

    // Kumkol Service side stripe + tool box in bed + roof amber beacon
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.14, 4.1), blueMat);
    stripe.position.set(0, 0.86, -0.1);
    truck.add(stripe);

    const bedBox = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 0.72), yellowMat);
    bedBox.position.set(0, 1.4, -0.65);
    truck.add(bedBox);

    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 0.16, 12),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.8 })
    );
    beacon.position.set(0, 1.68, 0.9);
    truck.add(beacon);

    // Rear hazard bumper
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.18, 0.14), hazardMat);
    rearBumper.position.set(0, 0.62, -2.4);
    truck.add(rearBumper);

    // 4 Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 16);
    const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.3, 10);
    for (const wx of [-0.95, 0.95]) {
      for (const wz of [-1.45, 1.55]) {
        const w = new THREE.Mesh(wheelGeo, tireMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.42, wz);
        w.castShadow = true;
        truck.add(w);
        const r = new THREE.Mesh(rimGeo, steelMat);
        r.rotation.z = Math.PI / 2;
        r.position.set(wx, 0.42, wz);
        truck.add(r);
      }
    }

    this.colliders.push({
      id: 'service_truck',
      minX: pos.x - 2.4,
      maxX: pos.x + 2.4,
      minZ: pos.z - 2.2,
      maxZ: pos.z + 2.2,
      maxY: 1.9,
    });
  }

  private buildDesertScrub(count: number): void {
    const geo = new THREE.DodecahedronGeometry(0.32, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0x6b6f47, roughness: 0.95 });
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const angle = (i * 2.39996) % (Math.PI * 2);
      const radius = 19 + (i * 1.45);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      dummy.position.set(x, 0.14, z);
      const s = 0.7 + (i % 5) * 0.28;
      dummy.scale.set(s * 1.3, s * 0.75, s);
      dummy.rotation.y = i * 0.9;
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    this.scrubMesh = mesh;
    this.group.add(mesh);
  }

  private buildDistantOilfield(
    count: number,
    yellowMat: THREE.Material,
    blueMat: THREE.Material,
    steelMat: THREE.Material
  ): void {
    // Distant crude storage tanks & flare stack
    const tankGeo = new THREE.CylinderGeometry(4.2, 4.2, 6.2, 18);
    for (const [tx, tz] of [
      [-65, -75],
      [-54, -78],
      [-43, -74],
    ]) {
      const tank = new THREE.Mesh(tankGeo, steelMat);
      tank.position.set(tx, 3.1, tz);
      this.group.add(tank);
    }

    // Distant pumpjack silhouettes
    for (let i = 0; i < count; i++) {
      const angle = -0.3 + i * 0.72;
      const dist = 56 + (i % 3) * 28;
      const px = Math.cos(angle) * dist - 10;
      const pz = Math.sin(angle) * dist - 20;

      const dGroup = new THREE.Group();
      dGroup.position.set(px, 0, pz);
      dGroup.rotation.y = angle + 0.5;
      this.group.add(dGroup);

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.1, 0.6), blueMat);
      post.position.y = 2.05;
      dGroup.add(post);

      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 5.0), yellowMat);
      beam.position.set(0, 4.2, 0);
      dGroup.add(beam);
      this.distantPumpBeams.push(beam);
    }
  }

  update(timeSec: number, pipelineHeatActive: boolean, pipelineHeatFault: boolean): void {
    for (let i = 0; i < this.distantPumpBeams.length; i++) {
      this.distantPumpBeams[i].rotation.x = Math.sin(timeSec * 0.9 + i * 1.3) * 0.24;
    }
    if (pipelineHeatFault) {
      this.pipeHeatLampMat.color.setHex(0xef4444);
      this.pipeHeatLampMat.emissive.setHex(0xef4444);
      this.pipeHeatLampMat.emissiveIntensity = Math.sin(timeSec * 8) > 0 ? 1.4 : 0.1;
    } else if (pipelineHeatActive) {
      this.pipeHeatLampMat.color.setHex(0x22c55e);
      this.pipeHeatLampMat.emissive.setHex(0x22c55e);
      this.pipeHeatLampMat.emissiveIntensity = 1.0;
    } else {
      this.pipeHeatLampMat.emissiveIntensity = 0.05;
    }
  }

  getColliders(): ColliderBox[] {
    return this.colliders;
  }

  dispose(): void {
    this.scrubMesh?.dispose();
  }
}
