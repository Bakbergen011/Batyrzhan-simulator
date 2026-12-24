import * as THREE from 'three';
import { ColliderBox, ModernizationMode } from '../core/Types';
import { PUMPJACK_KINEMATICS } from '../config/equipmentConfig';
import { MechanicalSimulation } from '../simulation/MechanicalSimulation';
import { ProceduralTextures } from '../scene/Textures';

export class BeamPumpingUnit {
  public readonly group = new THREE.Group();
  private motorShaftGroup = new THREE.Group();
  private gearboxSheaveGroup = new THREE.Group();
  private crankGroup = new THREE.Group();
  private walkingBeamGroup = new THREE.Group();
  private pitmanLeft = new THREE.Group();
  private pitmanRight = new THREE.Group();
  private polishedRodGroup = new THREE.Group();
  private motorBodyMat: THREE.MeshStandardMaterial;
  private motorFinsMat: THREE.MeshStandardMaterial;
  private motorBadgeMesh: THREE.Mesh;
  private beltMat: THREE.MeshStandardMaterial;
  private beltPath: THREE.CurvePath<THREE.Vector3>;
  private beltMarkers: THREE.InstancedMesh;
  private beltMarkerPose = new THREE.Object3D();

  constructor(textures: ProceduralTextures) {
    const k = PUMPJACK_KINEMATICS;

    const concreteMat = new THREE.MeshStandardMaterial({
      map: textures.concrete,
      roughness: 0.9,
      metalness: 0.05,
    });
    const yellowSteelMat = new THREE.MeshStandardMaterial({
      map: textures.paintedSteelYellow,
      roughness: 0.48,
      metalness: 0.45,
    });
    const blueSteelMat = new THREE.MeshStandardMaterial({
      map: textures.paintedSteelBlue,
      roughness: 0.45,
      metalness: 0.5,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x262b33,
      roughness: 0.55,
      metalness: 0.65,
    });
    const machinedSteelMat = new THREE.MeshStandardMaterial({
      map: textures.brushedMetal,
      roughness: 0.25,
      metalness: 0.88,
    });
    const hazardMat = new THREE.MeshStandardMaterial({
      map: textures.hazardStripe,
      roughness: 0.55,
      metalness: 0.2,
    });
    this.beltMat = new THREE.MeshStandardMaterial({
      color: 0x16181c,
      roughness: 0.85,
      metalness: 0.1,
    });
    this.motorBodyMat = new THREE.MeshStandardMaterial({
      color: 0x3b4d5e,
      roughness: 0.45,
      metalness: 0.58,
      emissive: new THREE.Color(0x000000),
    });
    this.motorFinsMat = new THREE.MeshStandardMaterial({
      color: 0x334250,
      roughness: 0.5,
      metalness: 0.6,
    });

    // 1. Concrete Foundation Pad
    const padMain = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.36, 9.2), concreteMat);
    padMain.position.set(0, 0.18, -0.4);
    padMain.receiveShadow = true;
    padMain.castShadow = true;
    this.group.add(padMain);

    const wellPad = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.24, 2.2), concreteMat);
    wellPad.position.set(0, 0.12, k.wellheadPosLocal.z);
    wellPad.receiveShadow = true;
    this.group.add(wellPad);

    // Anchor bolts along skid
    const boltGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.1, 8);
    for (let z = -4.2; z <= 2.2; z += 1.6) {
      for (const x of [-1.05, 1.05]) {
        const bolt = new THREE.Mesh(boltGeo, machinedSteelMat);
        bolt.position.set(x, 0.4, z);
        this.group.add(bolt);
      }
    }

    // 2. Main Skid Base I-Beams
    for (const x of [-0.82, 0.82]) {
      const skid = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 7.6), darkSteelMat);
      skid.position.set(x, 0.5, -1.0);
      skid.castShadow = true;
      skid.receiveShadow = true;
      this.group.add(skid);
    }
    for (const z of [-4.4, -2.1, 0.05, 1.6]) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 0.24), darkSteelMat);
      cross.position.set(0, 0.48, z);
      cross.castShadow = true;
      this.group.add(cross);
    }

    // 3. Samson Post (Tripod A-Frame supporting walking beam pivot)
    const addStrut = (p1: THREE.Vector3, p2: THREE.Vector3, width: number, mat: THREE.Material) => {
      const dir = new THREE.Vector3().subVectors(p2, p1);
      const len = dir.length();
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, len, width), mat);
      mesh.position.copy(p1).addScaledVector(dir, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    };

    const pivotPt = new THREE.Vector3(0, k.samsonPostPivotLocal.y, k.samsonPostPivotLocal.z);
    addStrut(new THREE.Vector3(-0.78, 0.56, 1.25), new THREE.Vector3(-0.22, pivotPt.y - 0.1, pivotPt.z), 0.18, blueSteelMat);
    addStrut(new THREE.Vector3(0.78, 0.56, 1.25), new THREE.Vector3(0.22, pivotPt.y - 0.1, pivotPt.z), 0.18, blueSteelMat);
    addStrut(new THREE.Vector3(-0.62, 0.56, -1.05), new THREE.Vector3(-0.22, pivotPt.y - 0.1, pivotPt.z), 0.16, blueSteelMat);
    addStrut(new THREE.Vector3(0.62, 0.56, -1.05), new THREE.Vector3(0.22, pivotPt.y - 0.1, pivotPt.z), 0.16, blueSteelMat);
    // Horizontal cross braces
    addStrut(new THREE.Vector3(-0.55, 2.3, 0.8), new THREE.Vector3(0.55, 2.3, 0.8), 0.1, blueSteelMat);
    addStrut(new THREE.Vector3(-0.48, 2.3, -0.35), new THREE.Vector3(0.48, 2.3, -0.35), 0.1, blueSteelMat);

    // Service Ladder on Samson Post
    const ladderX = -0.78;
    for (const dx of [-0.16, 0.16]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 3.9, 8), yellowSteelMat);
      rail.position.set(ladderX + dx, 2.45, 0.2);
      rail.rotation.x = 0.06;
      rail.castShadow = true;
      this.group.add(rail);
    }
    for (let y = 0.8; y <= 4.2; y += 0.34) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.32, 6), yellowSteelMat);
      rung.rotation.z = Math.PI / 2;
      rung.position.set(ladderX, y, 0.2 + (y - 2.45) * 0.06);
      this.group.add(rung);
    }

    // Center Saddle Bearing Housing
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.56), darkSteelMat);
    saddle.position.copy(pivotPt);
    saddle.castShadow = true;
    this.group.add(saddle);

    // 4. Walking Beam + Horsehead (Pivots at Samson Post)
    this.walkingBeamGroup.position.copy(pivotPt);
    this.group.add(this.walkingBeamGroup);

    const beamLen = k.beamRearArmM + k.beamFrontArmM;
    const beamCenterZ = (k.beamFrontArmM - k.beamRearArmM) * 0.5;
    // Main web + top/bottom flanges
    const beamWeb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, beamLen), yellowSteelMat);
    beamWeb.position.set(0, 0.22, beamCenterZ);
    beamWeb.castShadow = true;
    this.walkingBeamGroup.add(beamWeb);

    for (const dy of [0.02, 0.44]) {
      const flange = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, beamLen + 0.1), yellowSteelMat);
      flange.position.set(0, dy, beamCenterZ);
      flange.castShadow = true;
      this.walkingBeamGroup.add(flange);
    }

    // Rear Equalizer Pin Housing
    const rearPinHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.24, 16), machinedSteelMat);
    rearPinHousing.rotation.z = Math.PI / 2;
    rearPinHousing.position.set(0, 0, -k.beamRearArmM);
    this.walkingBeamGroup.add(rearPinHousing);

    // Horsehead (curved arc profile at front of walking beam)
    const horseShape = new THREE.Shape();
    horseShape.moveTo(0, -0.55);
    horseShape.quadraticCurveTo(0.68, -0.1, 0.58, 0.95);
    horseShape.lineTo(0.12, 0.95);
    horseShape.quadraticCurveTo(0.28, 0.15, -0.18, -0.55);
    horseShape.closePath();

    const horseGeo = new THREE.ExtrudeGeometry(horseShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    horseGeo.center();
    const horsehead = new THREE.Mesh(horseGeo, yellowSteelMat);
    horsehead.rotation.y = Math.PI / 2;
    horsehead.position.set(0, 0.05, k.beamFrontArmM - 0.18);
    horsehead.castShadow = true;
    this.walkingBeamGroup.add(horsehead);

    // Hazard stripe on horsehead nose
    const noseStripe = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 0.22), hazardMat);
    noseStripe.position.set(0, -0.4, k.beamFrontArmM + 0.05);
    this.walkingBeamGroup.add(noseStripe);

    // 5. Wellhead & Polished Rod
    const whZ = k.wellheadPosLocal.z;
    const flangeMat = darkSteelMat;
    const wellCasing = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.95, 16), blueSteelMat);
    wellCasing.position.set(0, 0.65, whZ);
    wellCasing.castShadow = true;
    this.group.add(wellCasing);

    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.09, 16), flangeMat);
    flange.position.set(0, 1.12, whZ);
    this.group.add(flange);

    const stuffingBox = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.45, 16), machinedSteelMat);
    stuffingBox.position.set(0, 1.38, whZ);
    this.group.add(stuffingBox);

    // Side flowline tee & valve handwheel
    const teePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 12), blueSteelMat);
    teePipe.rotation.z = Math.PI / 2;
    teePipe.position.set(-0.45, 0.86, whZ);
    this.group.add(teePipe);
    const valveWheel = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 8, 16), new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4, metalness: 0.4 }));
    valveWheel.position.set(-0.32, 1.08, whZ);
    valveWheel.rotation.x = Math.PI / 2;
    this.group.add(valveWheel);

    // Moving Polished Rod + Carrier Bar + Bridle Cables
    this.polishedRodGroup.position.set(0, 0, whZ);
    this.group.add(this.polishedRodGroup);

    const polishedRod = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 2.35, 12), machinedSteelMat);
    polishedRod.position.set(0, 2.45, 0);
    polishedRod.castShadow = true;
    this.polishedRodGroup.add(polishedRod);

    const carrierBar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.14), darkSteelMat);
    carrierBar.position.set(0, 3.25, 0);
    this.polishedRodGroup.add(carrierBar);

    for (const bx of [-0.14, 0.14]) {
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.55, 6), machinedSteelMat);
      wire.position.set(bx, 4.02, 0);
      this.polishedRodGroup.add(wire);
    }

    // 6. Gearbox + Crank + Counterweights
    const gbPos = new THREE.Vector3(0, k.crankPivotLocal.y, k.crankPivotLocal.z);
    const gbPedestal = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.0, 1.35), darkSteelMat);
    gbPedestal.position.set(0, 0.95, gbPos.z);
    gbPedestal.castShadow = true;
    this.group.add(gbPedestal);

    const gbHousing = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.92, 1.15), blueSteelMat);
    gbHousing.position.set(0, 1.56, gbPos.z);
    gbHousing.castShadow = true;
    this.group.add(gbHousing);

    // Cooling ribs on gearbox
    for (let rz = -0.45; rz <= 0.45; rz += 0.18) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.65, 0.04), blueSteelMat);
      rib.position.set(0, 1.56, gbPos.z + rz);
      this.group.add(rib);
    }

    // Crank Shaft & Rotating Cranks + Heavy Counterweights
    this.crankGroup.position.copy(gbPos);
    this.group.add(this.crankGroup);

    const mainShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.56, 16), machinedSteelMat);
    mainShaft.rotation.z = Math.PI / 2;
    this.crankGroup.add(mainShaft);

    for (const side of [-0.66, 0.66]) {
      // Crank arm pointing along +Z at crankAngle = 0
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 1.32), yellowSteelMat);
      arm.position.set(side, 0, 0.52);
      arm.castShadow = true;
      this.crankGroup.add(arm);

      // Counterweight blocks bolted to outer crank tail
      const cw = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.64, 0.72), darkSteelMat);
      cw.position.set(side * 1.05, 0, 0.98);
      cw.castShadow = true;
      this.crankGroup.add(cw);

      const cwStripe = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.14, 0.73), hazardMat);
      cwStripe.position.set(side * 1.05, -0.22, 0.98);
      this.crankGroup.add(cwStripe);

      // Crank wrist pin at radius k.crankLengthM
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 12), machinedSteelMat);
      pin.rotation.z = Math.PI / 2;
      pin.position.set(side * 0.85, 0, k.crankLengthM);
      this.crankGroup.add(pin);
    }

    // 7. Pitman Connecting Rods (Left & Right) — dynamic length = exact pin distance!
    const buildPitman = (sideX: number, target: THREE.Group) => {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 1.0, 10), machinedSteelMat);
      rod.name = 'pitman_rod';
      rod.castShadow = true;
      target.add(rod);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.16, 12), yellowSteelMat);
      collar.position.y = -0.45;
      target.add(collar);
      target.position.x = sideX;
      this.group.add(target);
    };
    buildPitman(-0.56, this.pitmanLeft);
    buildPitman(0.56, this.pitmanRight);

    // 8. Gearbox Input Sheave & V-Belt Transmission
    this.gearboxSheaveGroup.position.set(-0.62, 1.48, gbPos.z - 0.58);
    this.group.add(this.gearboxSheaveGroup);
    const sheaveRadius = k.gearboxInputSheaveRadiusM;
    const sheaveRim = new THREE.Mesh(new THREE.CylinderGeometry(sheaveRadius, sheaveRadius, 0.14, 24), darkSteelMat);
    sheaveRim.rotation.z = Math.PI / 2;
    sheaveRim.castShadow = true;
    this.gearboxSheaveGroup.add(sheaveRim);
    for (let a = 0; a < 4; a++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.06), yellowSteelMat);
      spoke.rotation.x = (a * Math.PI) / 4;
      this.gearboxSheaveGroup.add(spoke);
    }

    // 9. Electric Motor (on adjustable rails behind gearbox)
    const motorPos = new THREE.Vector3(0, 0.98, -3.72);
    const motorMount = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 1.05), darkSteelMat);
    motorMount.position.set(0, 0.66, motorPos.z);
    this.group.add(motorMount);

    const motorGroup = new THREE.Group();
    motorGroup.position.copy(motorPos);
    this.group.add(motorGroup);

    const stator = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.74, 20), this.motorBodyMat);
    stator.rotation.z = Math.PI / 2;
    stator.castShadow = true;
    motorGroup.add(stator);
    for (const end of [-1, 1]) {
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.065, 20), machinedSteelMat);
      flange.rotation.z = Math.PI / 2;
      flange.position.x = end * 0.344;
      motorGroup.add(flange);
      for (const side of [-1, 1]) {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.075, 0.20), this.motorBodyMat);
        foot.position.set(end * 0.27, -0.24, side * 0.232);
        motorGroup.add(foot);
        const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.035, 6), machinedSteelMat);
        nut.position.set(end * 0.28, -0.194, side * 0.27);
        motorGroup.add(nut);
      }
    }

    // Cooling fins around stator
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.018, 0.055), this.motorFinsMat);
      fin.position.set(0, Math.cos(angle) * 0.285, Math.sin(angle) * 0.285);
      fin.rotation.x = -angle;
      motorGroup.add(fin);
    }

    // Fan cowl at motor non-drive end (+X)
    const fanCowl = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.295, 0.24, 20), this.motorBodyMat);
    fanCowl.rotation.z = Math.PI / 2;
    fanCowl.position.set(0.42, 0, 0);
    motorGroup.add(fanCowl);
    const grille = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.014, 20), darkSteelMat);
    grille.rotation.z = Math.PI / 2;
    grille.position.set(0.55, 0, 0);
    motorGroup.add(grille);
    const rings = new THREE.TorusGeometry(1, 0.055, 6, 20);
    const grilleRings = new THREE.InstancedMesh(rings, machinedSteelMat, 5);
    const dummy = new THREE.Object3D();
    dummy.position.set(0.56, 0, 0);
    dummy.rotation.y = Math.PI / 2;
    for (let i = 0; i < grilleRings.count; i++) {
      dummy.scale.setScalar(0.05 + i * 0.044);
      dummy.updateMatrix();
      grilleRings.setMatrixAt(i, dummy.matrix);
    }
    motorGroup.add(grilleRings);

    // Terminal junction box + cable gland on top of motor
    const termBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.22), darkSteelMat);
    termBox.position.set(0.05, 0.34, 0.08);
    motorGroup.add(termBox);
    const gland = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.085, 10), machinedSteelMat);
    gland.position.set(0.19, 0.32, 0.08);
    gland.rotation.z = Math.PI / 2;
    motorGroup.add(gland);

    const badgeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.8 });
    this.motorBadgeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.02), badgeMat);
    this.motorBadgeMesh.position.set(0, 0.14, 0.3);
    motorGroup.add(this.motorBadgeMesh);
    const nameplate = document.createElement('canvas');
    nameplate.width = 256;
    nameplate.height = 96;
    const label = nameplate.getContext('2d')!;
    label.fillStyle = '#b8c6c9';
    label.fillRect(0, 0, 256, 96);
    label.fillStyle = '#152831';
    label.font = 'bold 32px monospace';
    label.fillText('M1 · 3~', 12, 36);
    label.font = 'bold 22px monospace';
    label.fillText('380 V · 50 Hz', 12, 72);
    const nameplateMap = new THREE.CanvasTexture(nameplate);
    nameplateMap.colorSpace = THREE.SRGBColorSpace;
    const nameplateFace = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.10), new THREE.MeshBasicMaterial({ map: nameplateMap }));
    nameplateFace.position.set(0, 0.14, 0.312);
    motorGroup.add(nameplateFace);

    // Motor Drive Shaft & Pulley (-X side aligned with gearbox sheave)
    this.motorShaftGroup.position.set(-0.62, motorPos.y, motorPos.z);
    this.group.add(this.motorShaftGroup);
    const mShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.56, 12), machinedSteelMat);
    mShaft.rotation.z = Math.PI / 2;
    mShaft.position.x = 0.18;
    this.motorShaftGroup.add(mShaft);
    const pulleyRadius = sheaveRadius / k.motorToGearboxPulleyRatio;
    const mPulley = new THREE.Mesh(new THREE.CylinderGeometry(pulleyRadius, pulleyRadius, 0.12, 16), machinedSteelMat);
    mPulley.rotation.z = Math.PI / 2;
    this.motorShaftGroup.add(mPulley);
    // Marker on pulley so rotation is clearly visible
    const pulleyKey = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.035), yellowSteelMat);
    this.motorShaftGroup.add(pulleyKey);

    // V-Belts spanning motor pulley <-> gearbox sheave
    const pMotor = new THREE.Vector3(-0.62, motorPos.y, motorPos.z);
    const pGear = new THREE.Vector3(-0.62, 1.48, gbPos.z - 0.58);
    this.beltPath = this.getBeltPath(pMotor, pGear, pulleyRadius, sheaveRadius);
    for (const offset of [-0.029, 0.029]) {
      const belt = new THREE.Mesh(new THREE.TubeGeometry(this.beltPath, 48, 0.021, 5, true), this.beltMat);
      belt.position.x = offset;
      this.group.add(belt);
    }
    this.beltMarkers = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.012, 0.037, 0.048),
      new THREE.MeshStandardMaterial({ color: 0x62625a, roughness: 0.9 }), 8
    );
    this.beltMarkers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.beltMarkers.boundingSphere = new THREE.Sphere(pGear.clone(), 2.2);
    this.group.add(this.beltMarkers);

    // Semi-open industrial safety belt guard (so user can still see pulleys & belts spinning!)
    for (const side of [-1, 1]) {
      const guardRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.052, 1.95), hazardMat);
      guardRail.position.set(-0.76, 1.37 + side * 0.51, -3.15);
      this.group.add(guardRail);
      const guardPost = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.06, 0.05), hazardMat);
      guardPost.position.set(-0.76, 1.37, -3.15 + side * 0.95);
      this.group.add(guardPost);
    }

    // Safety perimeter bollards around crank sweep zone
    const bollardGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.05, 10);
    for (const [bx, bz] of [
      [-1.45, -3.4],
      [1.45, -3.4],
      [-1.45, -0.7],
      [1.45, -0.7],
    ]) {
      const bol = new THREE.Mesh(bollardGeo, hazardMat);
      bol.position.set(bx, 0.525, bz);
      bol.castShadow = true;
      this.group.add(bol);
    }
  }

  private getBeltPath(motor: THREE.Vector3, gear: THREE.Vector3, rMotor: number, rGear: number): THREE.CurvePath<THREE.Vector3> {
    const direction = gear.clone().sub(motor);
    const offset = (rMotor - rGear) / direction.length();
    direction.normalize();
    const normal = new THREE.Vector3(0, -direction.z, direction.y).multiplyScalar(Math.sqrt(1 - offset * offset));
    const a = direction.clone().multiplyScalar(offset).add(normal);
    const b = direction.clone().multiplyScalar(offset).sub(normal);
    const path = new THREE.CurvePath<THREE.Vector3>();
    const point = (center: THREE.Vector3, radius: number, vec: THREE.Vector3) => center.clone().addScaledVector(vec, radius);
    const arc = (center: THREE.Vector3, radius: number, first: THREE.Vector3, last: THREE.Vector3, exterior: number) => {
      const from = Math.atan2(first.z, first.y);
      let sweep = (Math.atan2(last.z, last.y) - from + Math.PI * 2) % (Math.PI * 2);
      const middle = from + sweep / 2;
      if ((Math.cos(middle) * direction.y + Math.sin(middle) * direction.z) * exterior < 0) sweep -= Math.PI * 2;
      const samples = Array.from({ length: 15 }, (_, index) => {
        const angle = from + sweep * index / 14;
        return point(center, radius, new THREE.Vector3(0, Math.cos(angle), Math.sin(angle)));
      });
      for (let i = 1; i < samples.length; i++) path.add(new THREE.LineCurve3(samples[i - 1], samples[i]));
    };
    path.add(new THREE.LineCurve3(point(motor, rMotor, a), point(gear, rGear, a)));
    arc(gear, rGear, a, b, 1);
    path.add(new THREE.LineCurve3(point(gear, rGear, b), point(motor, rMotor, b)));
    arc(motor, rMotor, b, a, -1);
    return path;
  }

  setModernizationMode(mode: ModernizationMode): void {
    if (mode === 'after') {
      // Modern high-efficiency IE3/IE4 blue-teal motor housing
      this.motorBodyMat.color.setHex(0x115e83);
      this.motorFinsMat.color.setHex(0x0d4b69);
      (this.motorBadgeMesh.material as THREE.MeshStandardMaterial).color.setHex(0x22c55e);
    } else {
      // Conventional grey industrial motor
      this.motorBodyMat.color.setHex(0x3b4d5e);
      this.motorFinsMat.color.setHex(0x334250);
      (this.motorBadgeMesh.material as THREE.MeshStandardMaterial).color.setHex(0x94a3b8);
    }
  }

  update(mech: MechanicalSimulation, motorTempC: number): void {
    const ms = mech.getState();

    // Rotate pulleys & crank synchronously
    this.motorShaftGroup.rotation.x = ms.motorShaftAngleRad;
    this.gearboxSheaveGroup.rotation.x = ms.gearboxInputAngleRad;
    const length = this.beltPath.getLength();
    for (let i = 0; i < this.beltMarkers.count; i++) {
      const phase = (ms.beltTravelM / length + i / this.beltMarkers.count) % 1;
      this.beltMarkerPose.position.copy(this.beltPath.getPoint(phase));
      this.beltMarkerPose.position.x -= 0.05;
      const tangent = this.beltPath.getTangent(phase);
      this.beltMarkerPose.rotation.x = Math.atan2(-tangent.y, tangent.z);
      this.beltMarkerPose.updateMatrix();
      this.beltMarkers.setMatrixAt(i, this.beltMarkerPose.matrix);
    }
    this.beltMarkers.instanceMatrix.needsUpdate = true;
    this.crankGroup.rotation.x = -ms.crankAngleRad;

    // Walking beam pitch
    this.walkingBeamGroup.rotation.x = ms.walkingBeamAngleRad;

    // Polished rod vertical motion
    this.polishedRodGroup.position.y = ms.polishedRodOffsetM;

    // Align pitman connecting rods exactly between crankPin and rearBeamPin
    const pins = mech.getLinkagePinsLocal();
    const pCrank = new THREE.Vector3(0, pins.crankPin.y, pins.crankPin.z);
    const pBeam = new THREE.Vector3(0, pins.rearBeamPin.y, pins.rearBeamPin.z);
    const span = pCrank.distanceTo(pBeam);
    const mid = new THREE.Vector3().addVectors(pCrank, pBeam).multiplyScalar(0.5);
    const dir = new THREE.Vector3().subVectors(pBeam, pCrank).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

    for (const pitman of [this.pitmanLeft, this.pitmanRight]) {
      pitman.position.y = mid.y;
      pitman.position.z = mid.z;
      pitman.quaternion.copy(quat);
      const rodMesh = pitman.getObjectByName('pitman_rod');
      if (rodMesh) rodMesh.scale.y = span;
    }

    // Subtle thermal tint when motor overheats (>80C)
    const heatFactor = Math.max(0, Math.min(1, (motorTempC - 75) / 45));
    this.motorBodyMat.emissive.setRGB(heatFactor * 0.45, heatFactor * 0.08, 0);
  }

  getColliders(): ColliderBox[] {
    return [
      { id: 'pumpjack_skid', minX: -1.65, maxX: 1.65, minZ: -5.0, maxZ: 4.15, maxY: 4.5 },
    ];
  }
}
