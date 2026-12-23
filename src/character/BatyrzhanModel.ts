import * as THREE from 'three';
import { BATYRZHAN_CONFIG } from '../config/characterConfig';

export type CharacterAnimState = 'idle' | 'walk' | 'run' | 'interact' | 'inspect';

export class BatyrzhanModel {
  public readonly group = new THREE.Group();
  public readonly headlamp: THREE.SpotLight;
  private headlampLensMat: THREE.MeshStandardMaterial;

  private pelvisGroup = new THREE.Group();
  private torsoGroup = new THREE.Group();
  private headGroup = new THREE.Group();
  private leftShoulder = new THREE.Group();
  private leftElbow = new THREE.Group();
  private rightShoulder = new THREE.Group();
  private rightElbow = new THREE.Group();
  private leftHip = new THREE.Group();
  private leftKnee = new THREE.Group();
  private rightHip = new THREE.Group();
  private rightKnee = new THREE.Group();

  private animPhase = 0;
  private interactTimer = 0;
  private faceMat: THREE.MeshStandardMaterial;

  constructor() {
    const cfg = BATYRZHAN_CONFIG;
    const jacketMat = new THREE.MeshStandardMaterial({ color: cfg.jacketPrimaryHex, roughness: 0.78 });
    const jacketAccentMat = new THREE.MeshStandardMaterial({ color: cfg.jacketSecondaryHex, roughness: 0.75 });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: cfg.reflectiveStripeHex,
      roughness: 0.35,
      metalness: 0.25,
      emissive: 0x3b4408,
      emissiveIntensity: 0.22,
    });
    const trouserMat = new THREE.MeshStandardMaterial({ color: cfg.trouserHex, roughness: 0.85 });
    const bootMat = new THREE.MeshStandardMaterial({ color: cfg.bootHex, roughness: 0.65 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: cfg.gloveHex, roughness: 0.6 });
    const helmetMat = new THREE.MeshStandardMaterial({ color: cfg.helmetHex, roughness: 0.28, metalness: 0.1 });
    const hairMat = new THREE.MeshStandardMaterial({ color: cfg.hairHex, roughness: 0.85 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x2b211a, roughness: 0.7 });

    // Face material (supports photo replacement via BATYRZHAN_CONFIG.facePhotoUrl)
    this.faceMat = new THREE.MeshStandardMaterial({ color: cfg.skinToneHex, roughness: 0.65 });
    if (cfg.facePhotoUrl) {
      const loader = new THREE.TextureLoader();
      loader.load(cfg.facePhotoUrl, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        this.faceMat.map = tex;
        this.faceMat.color.setHex(0xffffff);
        this.faceMat.needsUpdate = true;
      });
    }

    // 1. Pelvis (Anatomical hip center at 0.94m)
    this.pelvisGroup.position.set(0, 0.94, 0);
    this.group.add(this.pelvisGroup);

    const pelvisMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.16, 0.16, 14), trouserMat);
    pelvisMesh.scale.set(1.05, 1, 0.72);
    pelvisMesh.castShadow = true;
    this.pelvisGroup.add(pelvisMesh);

    // Electrician Tool Belt + Pouches
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.164, 0.164, 0.055, 16), leatherMat);
    belt.scale.set(1.06, 1, 0.74);
    belt.position.y = 0.07;
    this.pelvisGroup.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.02), new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.8, roughness: 0.3 }));
    buckle.position.set(0, 0.07, 0.12);
    this.pelvisGroup.add(buckle);
    const pouchLeft = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.13, 0.1), leatherMat);
    pouchLeft.position.set(-0.185, 0.02, 0.02);
    this.pelvisGroup.add(pouchLeft);
    const pouchRight = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.11), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 }));
    pouchRight.position.set(0.185, 0.02, 0.03);
    this.pelvisGroup.add(pouchRight);

    // 2. Sculpted Torso (Tapered athletic ribcage + broad shoulders + reflective vest bands)
    this.torsoGroup.position.set(0, 0.08, 0);
    this.pelvisGroup.add(this.torsoGroup);

    const lowerTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.155, 0.25, 16), jacketMat);
    lowerTorso.scale.set(1.06, 1, 0.7);
    lowerTorso.position.y = 0.12;
    lowerTorso.castShadow = true;
    this.torsoGroup.add(lowerTorso);

    const upperChest = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.175, 0.27, 16), jacketAccentMat);
    upperChest.scale.set(1.08, 1, 0.72);
    upperChest.position.y = 0.36;
    upperChest.castShadow = true;
    this.torsoGroup.add(upperChest);

    // Reflective safety vest horizontal bands & shoulder straps
    for (const [sy, rad] of [[0.15, 0.174], [0.27, 0.194]] as [number, number][]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 0.035, 16), stripeMat);
      band.scale.set(1.08, 1, 0.73);
      band.position.y = sy;
      this.torsoGroup.add(band);
    }
    for (const sx of [-0.11, 0.11]) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.24, 0.265), stripeMat);
      brace.position.set(sx, 0.39, 0);
      this.torsoGroup.add(brace);
    }

    // Collar & Jacket Zipper Placket
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.095, 0.06, 14), jacketMat);
    collar.position.y = 0.51;
    this.torsoGroup.add(collar);
    const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.44, 0.012), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    zipper.position.set(0, 0.28, 0.145);
    this.torsoGroup.add(zipper);

    // 3. Sculpted Head + Protective Goggles + Hard Hat + Headlamp
    this.headGroup.position.set(0, 0.53, 0);
    this.torsoGroup.add(this.headGroup);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.08, 12), this.faceMat);
    neck.position.y = 0.03;
    this.headGroup.add(neck);

    // Rounded anatomical head
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.098, 16, 14), this.faceMat);
    cranium.scale.set(0.88, 1.12, 0.96);
    cranium.position.set(0, 0.155, 0.005);
    cranium.castShadow = true;
    this.headGroup.add(cranium);

    const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.052, 0.075, 12), this.faceMat);
    jaw.scale.set(0.92, 1, 0.98);
    jaw.position.set(0, 0.095, 0.015);
    this.headGroup.add(jaw);

    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.101, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    hairBack.rotation.x = -0.38;
    hairBack.position.set(0, 0.158, -0.015);
    this.headGroup.add(hairBack);

    // Ears
    for (const ex of [-0.085, 0.085]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), this.faceMat);
      ear.scale.set(0.45, 1.0, 0.7);
      ear.position.set(ex, 0.145, 0);
      this.headGroup.add(ear);
    }

    // Nose & Safety Glasses
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.038, 6), this.faceMat);
    nose.rotation.x = Math.PI * 0.42;
    nose.position.set(0, 0.135, 0.098);
    this.headGroup.add(nose);

    const glassesMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.6, transparent: true, opacity: 0.85 });
    const glasses = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.032, 0.028), glassesMat);
    glasses.position.set(0, 0.165, 0.088);
    this.headGroup.add(glasses);

    // Industrial Protective Hard Hat
    const helmetShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.118, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      helmetMat
    );
    helmetShell.position.set(0, 0.2, 0);
    helmetShell.scale.set(0.94, 0.9, 1.06);
    helmetShell.castShadow = true;
    this.headGroup.add(helmetShell);

    const helmetCrest = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.022, 0.19), helmetMat);
    helmetCrest.position.set(0, 0.295, 0.0);
    this.headGroup.add(helmetCrest);

    const helmetBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.12, 0.012, 16, 1, false, -0.7, 1.4), helmetMat);
    helmetBrim.position.set(0, 0.198, 0.04);
    helmetBrim.rotation.x = 0.14;
    this.headGroup.add(helmetBrim);

    // Headlamp & SpotLight
    const lampBox = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.032, 0.032), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
    lampBox.position.set(0, 0.24, 0.115);
    this.headGroup.add(lampBox);

    this.headlampLensMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 0 });
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.01, 10), this.headlampLensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.24, 0.132);
    this.headGroup.add(lens);

    this.headlamp = new THREE.SpotLight(0xfff7d6, 0, 18, Math.PI * 0.26, 0.45, 1.2);
    this.headlamp.position.set(0, 0.24, 0.15);
    const targetObj = new THREE.Object3D();
    targetObj.position.set(0, 0.05, 4.0);
    this.headGroup.add(targetObj);
    this.headlamp.target = targetObj;
    this.headGroup.add(this.headlamp);

    // 4. Sculpted Arms (Shoulder Ball + Tapered Sleeve + Elbow + Forearm + Dielectric Gloves)
    const buildArm = (side: -1 | 1, shoulderGroup: THREE.Group, elbowGroup: THREE.Group) => {
      shoulderGroup.position.set(side * 0.235, 0.44, 0);
      this.torsoGroup.add(shoulderGroup);

      const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), jacketAccentMat);
      shoulderCap.castShadow = true;
      shoulderGroup.add(shoulderCap);

      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.046, 0.26, 12), jacketMat);
      upperArm.position.y = -0.13;
      upperArm.castShadow = true;
      shoulderGroup.add(upperArm);

      const armStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.051, 0.05, 0.03, 12), stripeMat);
      armStripe.position.y = -0.18;
      shoulderGroup.add(armStripe);

      elbowGroup.position.set(0, -0.26, 0);
      shoulderGroup.add(elbowGroup);

      const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), jacketAccentMat);
      elbowGroup.add(elbowJoint);

      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.036, 0.24, 12), jacketAccentMat);
      forearm.position.y = -0.12;
      forearm.castShadow = true;
      elbowGroup.add(forearm);

      const gloveCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.06, 10), gloveMat);
      gloveCuff.position.y = -0.23;
      elbowGroup.add(gloveCuff);

      const gloveHand = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), gloveMat);
      gloveHand.scale.set(0.75, 1.35, 0.95);
      gloveHand.position.y = -0.285;
      gloveHand.castShadow = true;
      elbowGroup.add(gloveHand);
    };
    buildArm(-1, this.leftShoulder, this.leftElbow);
    buildArm(1, this.rightShoulder, this.rightElbow);

    // 5. Sculpted Legs (Thigh + Knee + Shin + Work Boots)
    const buildLeg = (side: -1 | 1, hipGroup: THREE.Group, kneeGroup: THREE.Group) => {
      hipGroup.position.set(side * 0.098, -0.04, 0);
      this.pelvisGroup.add(hipGroup);

      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.058, 0.42, 12), trouserMat);
      thigh.position.y = -0.21;
      thigh.castShadow = true;
      hipGroup.add(thigh);

      kneeGroup.position.set(0, -0.42, 0);
      hipGroup.add(kneeGroup);

      const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), trouserMat);
      kneeGroup.add(kneeJoint);

      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.046, 0.39, 12), trouserMat);
      shin.position.y = -0.195;
      shin.castShadow = true;
      kneeGroup.add(shin);

      const legStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.052, 0.032, 12), stripeMat);
      legStripe.position.y = -0.22;
      kneeGroup.add(legStripe);

      const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.055, 0.11, 12), bootMat);
      bootShaft.position.set(0, -0.41, 0.005);
      bootShaft.castShadow = true;
      kneeGroup.add(bootShaft);

      const bootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.06, 0.22), bootMat);
      bootFoot.position.set(0, -0.45, 0.045);
      bootFoot.castShadow = true;
      kneeGroup.add(bootFoot);
    };
    buildLeg(-1, this.leftHip, this.leftKnee);
    buildLeg(1, this.rightHip, this.rightKnee);
  }

  setHeadlampEnabled(enabled: boolean): void {
    this.headlamp.intensity = enabled ? 5.2 : 0;
    this.headlampLensMat.emissiveIntensity = enabled ? 1.5 : 0;
  }

  triggerInteract(): void {
    this.interactTimer = 0.65;
  }

  setFirstPersonVisibility(isFirstPerson: boolean): void {
    this.group.visible = !isFirstPerson;
  }

  update(dt: number, state: CharacterAnimState, speedRatio: number): void {
    if (this.interactTimer > 0) {
      this.interactTimer = Math.max(0, this.interactTimer - dt);
    }

    const activeState: CharacterAnimState = this.interactTimer > 0 ? 'interact' : state;

    if (activeState === 'walk' || activeState === 'run') {
      const freq = activeState === 'run' ? 11.5 : 7.6;
      this.animPhase += dt * freq * Math.max(0.5, speedRatio);
      const amp = activeState === 'run' ? 0.68 : 0.44;
      const s = Math.sin(this.animPhase);
      const c = Math.cos(this.animPhase);

      this.leftHip.rotation.x = s * amp;
      this.rightHip.rotation.x = -s * amp;
      this.leftKnee.rotation.x = Math.max(0, -c * amp * 0.9 + 0.12);
      this.rightKnee.rotation.x = Math.max(0, c * amp * 0.9 + 0.12);

      this.leftShoulder.rotation.x = -s * amp * 0.72;
      this.rightShoulder.rotation.x = s * amp * 0.72;
      this.leftElbow.rotation.x = -0.35 - Math.max(0, s * 0.25);
      this.rightElbow.rotation.x = -0.35 - Math.max(0, -s * 0.25);

      this.pelvisGroup.position.y = 0.94 + Math.abs(c) * (activeState === 'run' ? 0.045 : 0.025);
      this.torsoGroup.rotation.x = activeState === 'run' ? 0.12 : 0.04;
      this.headGroup.rotation.x = -this.torsoGroup.rotation.x * 0.7;
    } else if (activeState === 'interact') {
      this.torsoGroup.rotation.x = 0.14;
      this.rightShoulder.rotation.x = -0.95;
      this.rightElbow.rotation.x = -0.45;
      this.leftShoulder.rotation.x = -0.25;
      this.leftElbow.rotation.x = -0.5;
      this.leftHip.rotation.x = 0;
      this.rightHip.rotation.x = 0;
      this.leftKnee.rotation.x = 0;
      this.rightKnee.rotation.x = 0;
      this.pelvisGroup.position.y = 0.94;
    } else if (activeState === 'inspect') {
      this.torsoGroup.rotation.x = 0.22;
      this.headGroup.rotation.x = 0.15;
      this.rightShoulder.rotation.x = -0.65;
      this.rightElbow.rotation.x = -0.8;
      this.leftShoulder.rotation.x = -0.45;
      this.leftElbow.rotation.x = -0.6;
      this.leftHip.rotation.x = -0.15;
      this.rightHip.rotation.x = 0.12;
      this.leftKnee.rotation.x = 0.18;
      this.rightKnee.rotation.x = 0.05;
      this.pelvisGroup.position.y = 0.91;
    } else {
      this.animPhase += dt * 1.8;
      const b = Math.sin(this.animPhase);
      this.pelvisGroup.position.y = 0.94;
      this.torsoGroup.rotation.x = 0.015 * b;
      this.headGroup.rotation.x = -0.015 * b;
      this.leftHip.rotation.x *= 0.85;
      this.rightHip.rotation.x *= 0.85;
      this.leftKnee.rotation.x *= 0.85;
      this.rightKnee.rotation.x *= 0.85;
      this.leftShoulder.rotation.x = 0.04 * b;
      this.rightShoulder.rotation.x = -0.04 * b;
      this.leftElbow.rotation.x = -0.12;
      this.rightElbow.rotation.x = -0.12;
    }
  }
}
