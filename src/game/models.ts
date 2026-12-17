import * as THREE from 'three';
import { NpcProfile, SpeciesInfo, StructureType, WeaponId } from './types';

function makeStdMat(
  color: number,
  roughness: number,
  metalness: number,
  emissive = 0x000000,
  emissiveIntensity = 0,
  map?: THREE.Texture,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
    map: map || null,
  });
}

// ============================================================
// 1. COMPOSITE HERO SPACESHIP (12 parts, bottom-center pivot y=0)
// ============================================================
export function createSpaceshipModel(isSoftwareGl: boolean, techTex?: THREE.Texture): THREE.Group {
  const group = new THREE.Group();

  const hullMat = makeStdMat(0xe2e8f0, 0.28, 0.72, 0, 0, techTex);
  const darkTrimMat = makeStdMat(0x1e293b, 0.6, 0.42);
  const accentMat = makeStdMat(0x0284c7, 0.24, 0.78);
  const goldMat = makeStdMat(0xf59e0b, 0.22, 0.88);
  const thrusterGlowMat = makeStdMat(0x38bdf8, 0.15, 0.1, 0x38bdf8, 2.6);
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.06,
    metalness: 0.1,
    transmission: isSoftwareGl ? 0 : 0.75,
    transparent: true,
    opacity: isSoftwareGl ? 0.55 : 0.92,
    ior: 1.5,
    thickness: 0.6,
    clearcoat: 1.0,
  });

  const lathePoints = [
    new THREE.Vector2(0.0, 2.7),
    new THREE.Vector2(0.32, 2.1),
    new THREE.Vector2(0.7, 0.9),
    new THREE.Vector2(0.78, -0.6),
    new THREE.Vector2(0.6, -1.8),
    new THREE.Vector2(0.0, -1.9),
  ];
  const fuselageGeo = new THREE.LatheGeometry(lathePoints, 18);
  fuselageGeo.rotateX(Math.PI / 2);
  const fuselage = new THREE.Mesh(fuselageGeo, hullMat);
  fuselage.position.y = 0.95;
  fuselage.castShadow = true;
  group.add(fuselage);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12), canopyMat);
  canopy.scale.set(0.85, 0.68, 1.5);
  canopy.position.set(0, 1.38, 0.45);
  group.add(canopy);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.42, 0.55);
  wingShape.lineTo(2.55, -0.95);
  wingShape.lineTo(2.42, -1.52);
  wingShape.lineTo(0.45, -1.2);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  wingGeo.rotateX(Math.PI / 2);

  const rightWing = new THREE.Mesh(wingGeo, accentMat);
  rightWing.position.set(0, 0.92, 0);
  rightWing.castShadow = true;
  group.add(rightWing);

  const leftWing = rightWing.clone();
  leftWing.scale.x = -1;
  group.add(leftWing);

  // Wingtip Plasma Cannons
  [-2.3, 2.3].forEach((wx) => {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.2, 8), darkTrimMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(wx, 0.88, -0.8);
    group.add(barrel);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), thrusterGlowMat);
    tip.position.set(wx, 0.88, -0.2);
    group.add(tip);
  });

  // Dorsal fin + sensor dish
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.78, 1.15), darkTrimMat);
  fin.position.set(0, 1.62, -1.15);
  fin.rotation.x = -0.35;
  fin.castShadow = true;
  group.add(fin);

  const noseStripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 1.2), goldMat);
  noseStripe.position.set(0, 1.26, 1.5);
  noseStripe.rotation.x = 0.22;
  group.add(noseStripe);

  // Twin engine nacelles + glowing nozzles
  const flames: THREE.Mesh[] = [];
  [-0.92, 0.92].forEach((xOff) => {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.32, 1.55, 12), darkTrimMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(xOff, 0.95, -0.95);
    pod.castShadow = true;
    group.add(pod);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.045, 8, 16), goldMat);
    ring.position.set(xOff, 0.95, -1.72);
    group.add(ring);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.2, 10), thrusterGlowMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(xOff, 0.95, -2.25);
    group.add(flame);
    flames.push(flame);
  });

  const skidCoords: [number, number][] = [
    [0, 1.15],
    [-1.0, -1.0],
    [1.0, -1.0],
  ];
  skidCoords.forEach(([sx, sz]) => {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.85, 8), darkTrimMat);
    strut.position.set(sx * 0.85, 0.45, sz);
    group.add(strut);

    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.1, 10), accentMat);
    pad.position.set(sx * 0.85, 0.05, sz);
    group.add(pad);
  });

  group.userData.flames = flames;
  return group;
}

// ============================================================
// 2. SCULPTED ARTICULATED ASTRONAUT + ARMOR + RIFLE (y=0 grounded)
// ============================================================
export function createAstronautModel(): THREE.Group {
  const group = new THREE.Group();

  const suitWhite = makeStdMat(0xf1f5f9, 0.42, 0.24);
  const suitSlate = makeStdMat(0x94a3b8, 0.48, 0.45);
  const suitAccent = makeStdMat(0xf97316, 0.3, 0.38);
  const darkJoint = makeStdMat(0x1e293b, 0.68, 0.4);
  const visorMat = makeStdMat(0x0ea5e9, 0.08, 0.94, 0x0284c7, 0.72);
  const goldTrimMat = makeStdMat(0xfbbf24, 0.22, 0.88);
  const jetGlowMat = makeStdMat(0x38bdf8, 0.18, 0.1, 0x38bdf8, 2.2);

  // Sculpted Lathe torso (hips -> waist -> broad armored chest -> collar)
  const torsoPts = [
    new THREE.Vector2(0.0, 0.82),
    new THREE.Vector2(0.26, 0.86),
    new THREE.Vector2(0.23, 1.06),
    new THREE.Vector2(0.32, 1.38),
    new THREE.Vector2(0.28, 1.56),
    new THREE.Vector2(0.18, 1.62),
    new THREE.Vector2(0.0, 1.64),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 16);
  torsoGeo.scale(1.14, 1.0, 0.78);
  const torso = new THREE.Mesh(torsoGeo, suitWhite);
  torso.castShadow = true;
  group.add(torso);

  // Beveled front chestplate armor + glowing core gauge
  const plateShape = new THREE.Shape();
  plateShape.moveTo(-0.24, -0.18);
  plateShape.lineTo(0.24, -0.18);
  plateShape.lineTo(0.28, 0.14);
  plateShape.lineTo(0.14, 0.22);
  plateShape.lineTo(-0.14, 0.22);
  plateShape.lineTo(-0.28, 0.14);
  plateShape.closePath();
  const chestPlate = new THREE.Mesh(
    new THREE.ExtrudeGeometry(plateShape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2 }),
    suitAccent,
  );
  chestPlate.position.set(0, 1.34, 0.21);
  chestPlate.castShadow = true;
  group.add(chestPlate);

  const chestCore = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 12), jetGlowMat);
  chestCore.rotation.x = Math.PI / 2;
  chestCore.position.set(0, 1.36, 0.3);
  group.add(chestCore);

  // Armored utility belt & hip pouches
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.29, 0.11, 16), darkJoint);
  belt.scale.set(1.15, 1, 0.85);
  belt.position.y = 0.94;
  group.add(belt);
  [-0.27, 0.27].forEach((px) => {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.16), suitSlate);
    pouch.position.set(px, 0.92, 0.04);
    group.add(pouch);
  });

  // Sculpted Jetpack Assembly + twin nozzles + coolant tubes
  const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.22), darkJoint);
  packBody.position.set(0, 1.3, -0.29);
  packBody.castShadow = true;
  group.add(packBody);

  const packCell = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.38, 10), jetGlowMat);
  packCell.position.set(0, 1.32, -0.4);
  group.add(packCell);

  [-0.17, 0.17].forEach((tx) => {
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.36, 6, 10), suitSlate);
    tank.position.set(tx, 1.3, -0.34);
    group.add(tank);

    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.095, 0.16, 10), darkJoint);
    nozzle.position.set(tx, 0.98, -0.34);
    group.add(nozzle);

    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(tx * 1.15, 1.48, -0.28),
      new THREE.Vector3(tx * 1.35, 1.56, -0.02),
      new THREE.Vector3(tx * 0.95, 1.42, 0.22),
    ]);
    const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 10, 0.024, 6, false), darkJoint);
    group.add(hose);
  });

  const jetFlameL = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.54, 10), jetGlowMat);
  jetFlameL.rotation.x = Math.PI;
  jetFlameL.position.set(-0.17, 0.68, -0.34);
  jetFlameL.visible = false;
  group.add(jetFlameL);

  const jetFlameR = jetFlameL.clone();
  jetFlameR.position.x = 0.17;
  group.add(jetFlameR);

  // Layered EVA Helmet with Collar Ring, Brow Shield & Visor
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 10, 18), suitSlate);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.62, 0.01);
  group.add(collar);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.33, 22, 18), suitWhite);
  helmet.position.set(0, 1.89, 0);
  helmet.castShadow = true;
  group.add(helmet);

  const visorRim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.035, 8, 18, Math.PI * 1.35), goldTrimMat);
  visorRim.position.set(0, 1.9, 0.16);
  visorRim.rotation.z = -Math.PI * 0.175;
  group.add(visorRim);

  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.275, 18, 14), visorMat);
  visor.scale.set(0.98, 0.78, 0.88);
  visor.position.set(0, 1.89, 0.12);
  group.add(visor);

  [-0.31, 0.31].forEach((ex) => {
    const earPod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 10), suitAccent);
    earPod.rotation.z = Math.PI / 2;
    earPod.position.set(ex, 1.89, 0);
    group.add(earPod);
  });

  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.38, 8), darkJoint);
  ant.position.set(0.27, 2.15, -0.05);
  group.add(ant);
  const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), jetGlowMat);
  antTip.position.set(0.27, 2.35, -0.05);
  group.add(antTip);

  // Articulated Shoulder Pauldrons & Multi-part Arms
  const buildArm = (isRight: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(isRight ? 0.41 : -0.41, 1.51, 0);

    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), suitAccent);
    pauldron.rotation.z = isRight ? -0.35 : 0.35;
    pauldron.position.y = 0.02;
    pauldron.castShadow = true;
    pivot.add(pauldron);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.25, 10), suitWhite);
    upper.position.y = -0.14;
    upper.castShadow = true;
    pivot.add(upper);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), darkJoint);
    elbow.position.y = -0.28;
    pivot.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.078, 0.24, 10), suitSlate);
    forearm.position.y = -0.41;
    forearm.castShadow = true;
    pivot.add(forearm);

    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.15), suitAccent);
    glove.position.set(0, -0.56, 0.02);
    pivot.add(glove);

    return pivot;
  };

  const leftArmPivot = buildArm(false);
  group.add(leftArmPivot);

  const rightArmPivot = buildArm(true);
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, -0.54, 0.2);
  weaponMount.add(createWeaponModel('plasma_rifle'));
  rightArmPivot.add(weaponMount);
  group.add(rightArmPivot);

  // Articulated 2-Segment Legs with Kneepads & Magnetic EVA Boots
  const buildLeg = (side: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.18, 0.86, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.105, 0.34, 12), suitWhite);
    thigh.position.y = -0.19;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.12), suitAccent);
    kneePad.position.set(0, -0.38, 0.08);
    legPivot.add(kneePad);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.095, 0.34, 12), darkJoint);
    shin.position.y = -0.55;
    shin.castShadow = true;
    legPivot.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.34), suitWhite);
    boot.position.set(0, -0.78, 0.06);
    boot.castShadow = true;
    legPivot.add(boot);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.36), darkJoint);
    sole.position.set(0, -0.835, 0.06);
    legPivot.add(sole);

    return legPivot;
  };

  const leftLegPivot = buildLeg(-1);
  const rightLegPivot = buildLeg(1);
  group.add(leftLegPivot);
  group.add(rightLegPivot);

  group.userData = {
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    jetFlameL,
    jetFlameR,
    weaponMount,
  };
  return group;
}

// ============================================================
// 2B. CRAFTABLE 3D HANDHELD WEAPONS (4 distinct silhouettes)
// ============================================================
export function createWeaponModel(weaponId: WeaponId): THREE.Group {
  const group = new THREE.Group();
  const darkMat = makeStdMat(0x1e293b, 0.55, 0.5);
  const metalMat = makeStdMat(0xe2e8f0, 0.25, 0.78);

  if (weaponId === 'scatter_blaster') {
    const glowMat = makeStdMat(0xf43f5e, 0.15, 0.2, 0xf43f5e, 2.4);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.55), darkMat);
    group.add(body);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.22, 8), glowMat);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(0, -0.02, 0.12);
    group.add(drum);
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.07, 0.36, 8), metalMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.03, 0.42);
    group.add(muzzle);
  } else if (weaponId === 'rail_sniper') {
    const glowMat = makeStdMat(0xc084fc, 0.12, 0.25, 0xc084fc, 2.6);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 0.65), darkMat);
    group.add(body);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.28, 8), metalMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.14, 0.08);
    group.add(scope);
    [-0.045, 0.045].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.04, 0.85), metalMat);
      rail.position.set(rx, 0.02, 0.68);
      group.add(rail);
    });
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.72), glowMat);
    core.position.set(0, 0.02, 0.65);
    group.add(core);
  } else if (weaponId === 'nova_launcher') {
    const glowMat = makeStdMat(0xfbbf24, 0.15, 0.2, 0xfbbf24, 2.6);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.58), darkMat);
    group.add(body);
    const chamber = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.26, 8), glowMat);
    chamber.rotation.x = Math.PI / 2;
    chamber.position.set(0, 0.04, 0.24);
    group.add(chamber);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.44, 10), metalMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.04, 0.56);
    group.add(barrel);
  } else {
    // plasma_rifle
    const glowMat = makeStdMat(0x22d3ee, 0.15, 0.2, 0x22d3ee, 2.4);
    const rifleBody = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.62), darkMat);
    group.add(rifleBody);
    const rifleCore = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.28), glowMat);
    rifleCore.position.set(0, 0.04, 0.05);
    group.add(rifleCore);
    const rifleBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.42, 8), metalMat);
    rifleBarrel.rotation.x = Math.PI / 2;
    rifleBarrel.position.set(0, 0.02, 0.44);
    group.add(rifleBarrel);
    const rifleMuzzle = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), glowMat);
    rifleMuzzle.position.set(0, 0.02, 0.66);
    group.add(rifleMuzzle);
  }

  return group;
}

// ============================================================
// 3. DRIVABLE 14-PART PLANETARY ROVER / CAR (y=0 grounded)
// ============================================================
export function createRoverModel(isSoftwareGl: boolean, techTex?: THREE.Texture): THREE.Group {
  const group = new THREE.Group();

  const bodyMat = makeStdMat(0xf59e0b, 0.32, 0.58, 0, 0, techTex);
  const chassisMat = makeStdMat(0x1e293b, 0.72, 0.45);
  const metalMat = makeStdMat(0xcbd5e1, 0.25, 0.82);
  const tireMat = makeStdMat(0x0f172a, 0.92, 0.05);
  const headlightMat = makeStdMat(0xfef08a, 0.1, 0.1, 0xfef08a, 2.5);
  const taillightMat = makeStdMat(0xef4444, 0.2, 0.1, 0xef4444, 1.9);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.08,
    metalness: 0.1,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.5 : 0.88,
  });

  // Lower chassis frame
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 4.1), chassisMat);
  chassis.position.y = 0.72;
  chassis.castShadow = true;
  group.add(chassis);

  // Main armored cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.75, 2.2), bodyMat);
  cab.position.set(0, 1.25, 0.35);
  cab.castShadow = true;
  group.add(cab);

  // Front sloped hood & bullbar bumper
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.48, 1.1), bodyMat);
  hood.position.set(0, 1.05, 1.65);
  hood.rotation.x = 0.18;
  hood.castShadow = true;
  group.add(hood);

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.22, 0.28), metalMat);
  bumper.position.set(0, 0.72, 2.15);
  group.add(bumper);

  // Windshield canopy
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.52, 0.95), glassMat);
  windshield.position.set(0, 1.48, 1.12);
  windshield.rotation.x = -0.38;
  group.add(windshield);

  // Roll cage & roof rack
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.12, 1.45), metalMat);
  roof.position.set(0, 1.72, 0.15);
  group.add(roof);

  // Rear cargo bed + glowing energy tank
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.38, 1.45), chassisMat);
  bed.position.set(0, 1.08, -1.35);
  group.add(bed);

  const fuelTank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 1.35, 10),
    makeStdMat(0x06b6d4, 0.2, 0.4, 0x22d3ee, 1.6),
  );
  fuelTank.rotation.z = Math.PI / 2;
  fuelTank.position.set(0, 1.38, -1.35);
  group.add(fuelTank);

  // Roof mounted laser blaster & radar dish
  const turretPod = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.26, 10), chassisMat);
  turretPod.position.set(0, 1.88, 0.1);
  group.add(turretPod);
  const gunBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.85, 8), metalMat);
  gunBarrel.rotation.x = Math.PI / 2;
  gunBarrel.position.set(0, 1.92, 0.55);
  group.add(gunBarrel);

  // Headlights & Taillights
  [-0.68, 0.68].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), headlightMat);
    hl.position.set(lx, 0.96, 2.18);
    group.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), taillightMat);
    tl.position.set(lx, 0.96, -2.08);
    group.add(tl);
  });

  // 4 Rugged Off-Road Wheels sitting cleanly at y = 0
  const wheelCoords: [number, number][] = [
    [-1.22, 1.35],
    [1.22, 1.35],
    [-1.22, -1.3],
    [1.22, -1.3],
  ];
  const wheels: THREE.Group[] = [];
  wheelCoords.forEach(([wx, wz]) => {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, 0.55, wz);

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.44, 16), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    wGroup.add(tire);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.48, 8), metalMat);
    hub.rotation.z = Math.PI / 2;
    wGroup.add(hub);

    group.add(wGroup);
    wheels.push(wGroup);
  });

  group.userData.wheels = wheels;
  group.userData.fuelTank = fuelTank;
  return group;
}

// ============================================================
// 4. SCULPTED INTERACTIVE NPC COLONIST MODEL (y=0 grounded)
// ============================================================
export function createNpcModel(profile: NpcProfile): THREE.Group {
  const group = new THREE.Group();
  const suitMat = makeStdMat(profile.suitColor, 0.42, 0.28);
  const trimMat = makeStdMat(0xcbd5e1, 0.32, 0.55);
  const darkMat = makeStdMat(0x1e293b, 0.68, 0.38);
  const visorMat = makeStdMat(profile.visorColor, 0.1, 0.88, profile.visorColor, 0.85);
  const tabletMat = makeStdMat(0x38bdf8, 0.1, 0.1, 0x38bdf8, 1.8);

  const torsoPts = [
    new THREE.Vector2(0.0, 0.82),
    new THREE.Vector2(0.25, 0.86),
    new THREE.Vector2(0.22, 1.05),
    new THREE.Vector2(0.29, 1.38),
    new THREE.Vector2(0.25, 1.56),
    new THREE.Vector2(0.0, 1.6),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 16);
  torsoGeo.scale(1.1, 1, 0.78);
  const torso = new THREE.Mesh(torsoGeo, suitMat);
  torso.castShadow = true;
  group.add(torso);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.36), trimMat);
  vest.position.set(0, 1.32, 0.02);
  group.add(vest);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.27, 0.11, 14), darkMat);
  belt.scale.set(1.12, 1, 0.85);
  belt.position.y = 0.92;
  group.add(belt);

  const backUnit = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.16), darkMat);
  backUnit.position.set(0, 1.3, -0.25);
  group.add(backUnit);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.86, 0);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 16), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = -0.25;
  headGroup.add(collar);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 16), suitMat);
  helmet.castShadow = true;
  headGroup.add(helmet);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), visorMat);
  visor.scale.set(0.98, 0.78, 0.88);
  visor.position.z = 0.11;
  headGroup.add(visor);
  const brow = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.028, 6, 14, Math.PI), trimMat);
  brow.position.set(0, 0.08, 0.15);
  headGroup.add(brow);
  group.add(headGroup);

  // Articulated arms & holo-tablet
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.38, 1.5, 0);
  const lPauldron = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), trimMat);
  leftArmPivot.add(lPauldron);
  const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.46, 10), suitMat);
  leftArm.position.set(0, -0.24, 0.08);
  leftArm.rotation.x = -0.45;
  leftArmPivot.add(leftArm);
  const tabletFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.38), darkMat);
  tabletFrame.position.set(0.06, -0.36, 0.34);
  tabletFrame.rotation.x = 0.32;
  leftArmPivot.add(tabletFrame);
  const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.32), tabletMat);
  tablet.position.set(0.06, -0.34, 0.34);
  tablet.rotation.x = 0.32;
  leftArmPivot.add(tablet);
  group.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.38, 1.5, 0);
  rightArmPivot.add(lPauldron.clone());
  const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.46, 10), suitMat);
  rightArm.position.y = -0.24;
  rightArmPivot.add(rightArm);
  const rGlove = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), darkMat);
  rGlove.position.y = -0.5;
  rightArmPivot.add(rGlove);
  group.add(rightArmPivot);

  // Articulated legs + kneepads + boots
  [-0.17, 0.17].forEach((lx) => {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.36, 10), darkMat);
    thigh.position.set(lx, 0.66, 0);
    thigh.castShadow = true;
    group.add(thigh);
    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.11), trimMat);
    knee.position.set(lx, 0.46, 0.07);
    group.add(knee);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.34, 10), darkMat);
    shin.position.set(lx, 0.28, 0);
    group.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.14, 0.31), suitMat);
    boot.position.set(lx, 0.07, 0.05);
    group.add(boot);
  });

  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), tabletMat);
  beacon.position.y = 2.55;
  group.add(beacon);

  group.userData = { headGroup, rightArmPivot, beacon };
  return group;
}

// ============================================================
// 5. SCULPTED HOSTILE ROGUE INTERCEPTOR DRONE
// ============================================================
export function createRogueDroneModel(): THREE.Group {
  const group = new THREE.Group();
  const armorMat = makeStdMat(0x1e293b, 0.28, 0.86);
  const trimMat = makeStdMat(0x64748b, 0.4, 0.72);
  const redMat = makeStdMat(0x991b1b, 0.35, 0.55);
  const eyeMat = makeStdMat(0xef4444, 0.08, 0.2, 0xef4444, 2.6);

  // Sleek Lathe interceptor fuselage (not a raw octahedron!)
  const hullPts = [
    new THREE.Vector2(0.0, -0.52),
    new THREE.Vector2(0.55, -0.34),
    new THREE.Vector2(0.84, -0.05),
    new THREE.Vector2(0.76, 0.24),
    new THREE.Vector2(0.45, 0.46),
    new THREE.Vector2(0.0, 0.54),
  ];
  const core = new THREE.Mesh(new THREE.LatheGeometry(hullPts, 18), armorMat);
  core.position.y = 1.62;
  core.castShadow = true;
  group.add(core);

  const midRing = new THREE.Mesh(new THREE.TorusGeometry(0.83, 0.055, 8, 24), eyeMat);
  midRing.rotation.x = Math.PI / 2;
  midRing.position.y = 1.62;
  group.add(midRing);

  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 0.22, 12), redMat);
  topCap.position.y = 2.08;
  group.add(topCap);

  // Gimbaled armored optic eye housing
  const eyeBezel = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.06, 8, 16), trimMat);
  eyeBezel.position.set(0, 1.62, 0.76);
  group.add(eyeBezel);

  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), eyeMat);
  eye.position.set(0, 1.62, 0.72);
  group.add(eye);

  // Rotating gyro ring with 4 swept beveled fins + thruster vents
  const rotorGroup = new THREE.Group();
  rotorGroup.position.y = 1.62;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.065, 8, 28), trimMat);
  ring.rotation.x = Math.PI / 2;
  rotorGroup.add(ring);

  const finShape = new THREE.Shape();
  finShape.moveTo(0, -0.35);
  finShape.lineTo(0.45, -0.18);
  finShape.lineTo(0.35, 0.36);
  finShape.lineTo(-0.08, 0.28);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const fin = new THREE.Mesh(finGeo, i % 2 === 0 ? armorMat : redMat);
    fin.position.set(Math.cos(a) * 1.15, 0, Math.sin(a) * 1.15);
    fin.rotation.y = -a;
    rotorGroup.add(fin);
  }
  group.add(rotorGroup);

  // Twin articulated side plasma cannon pods
  [-0.92, 0.92].forEach((bx) => {
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.34), trimMat);
    mount.position.set(bx * 0.85, 1.42, 0.05);
    group.add(mount);
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.84, 10), armorMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(bx, 1.38, 0.28);
    group.add(pod);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), eyeMat);
    muzzle.position.set(bx, 1.38, 0.72);
    group.add(muzzle);
  });

  group.userData = { rotorGroup, eye };
  return group;
}

// ============================================================
// 5B. SCULPTED ALIEN STALKER PREDATOR (18 parts, carapace + articulated legs)
// ============================================================
export function createStalkerMobModel(accentColor = 0xf43f5e): THREE.Group {
  const group = new THREE.Group();
  const shellMat = makeStdMat(0x1b162e, 0.34, 0.58);
  const bellyMat = makeStdMat(0x312e4a, 0.55, 0.3);
  const glowMat = makeStdMat(accentColor, 0.12, 0.2, accentColor, 2.2);
  const boneMat = makeStdMat(0xe2e8f0, 0.38, 0.32);

  // Tapered organic Lathe thorax/abdomen
  const bodyPts = [
    new THREE.Vector2(0.0, -0.88),
    new THREE.Vector2(0.22, -0.68),
    new THREE.Vector2(0.46, -0.2),
    new THREE.Vector2(0.38, 0.22),
    new THREE.Vector2(0.44, 0.55),
    new THREE.Vector2(0.26, 0.78),
    new THREE.Vector2(0.0, 0.84),
  ];
  const bodyGeo = new THREE.LatheGeometry(bodyPts, 14);
  bodyGeo.rotateX(Math.PI / 2);
  bodyGeo.scale(1.05, 0.82, 1.0);
  const body = new THREE.Mesh(bodyGeo, bellyMat);
  body.position.y = 0.88;
  body.castShadow = true;
  group.add(body);

  // 4 Armored beveled dorsal chitin plates + glowing spine crests
  for (let i = 0; i < 4; i++) {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.42 - i * 0.04, 0.48 - i * 0.04, 0.26, 8, 1, false, -Math.PI * 0.45, Math.PI * 0.9), shellMat);
    plate.rotation.z = Math.PI / 2;
    plate.rotation.y = Math.PI / 2;
    plate.position.set(0, 1.04 - i * 0.04, 0.42 - i * 0.36);
    plate.castShadow = true;
    group.add(plate);

    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.44 - i * 0.05, 6), glowMat);
    crest.position.set(0, 1.38 - i * 0.04, 0.42 - i * 0.36);
    crest.rotation.x = -0.38;
    group.add(crest);
  }

  // Sculpted predator skull with brow ridges, 4 eyes & curved mandibles
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.05, 0.88);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), shellMat);
  cranium.scale.set(0.95, 0.78, 1.28);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.46, 8), shellMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.04, 0.36);
  headGroup.add(snout);

  [-0.17, 0.17].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), glowMat);
    eye.position.set(ex, 0.08, 0.28);
    headGroup.add(eye);
    const subEye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), glowMat);
    subEye.position.set(ex * 1.15, 0.02, 0.16);
    headGroup.add(subEye);

    const mandible = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.34, 6), boneMat);
    mandible.rotation.set(Math.PI * 0.65, 0, ex > 0 ? -0.35 : 0.35);
    mandible.position.set(ex * 0.9, -0.14, 0.38);
    headGroup.add(mandible);
  });
  group.add(headGroup);

  // Curved scorpion/xenomorph Tube tail with glowing stinger
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.92, -0.78),
    new THREE.Vector3(0, 1.28, -1.22),
    new THREE.Vector3(0, 1.78, -1.05),
    new THREE.Vector3(0, 1.92, -0.68),
  ]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 14, 0.1, 8, false), shellMat);
  tail.castShadow = true;
  group.add(tail);
  const stinger = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.36, 8), glowMat);
  stinger.rotation.x = Math.PI * 0.45;
  stinger.position.set(0, 1.94, -0.54);
  group.add(stinger);

  // 4 Articulated 2-segment legs with glowing knee joints & claws
  const legs: THREE.Group[] = [];
  const legOffsets: [number, number][] = [
    [-0.44, 0.48],
    [0.44, 0.48],
    [-0.44, -0.45],
    [0.44, -0.45],
  ];
  legOffsets.forEach(([lx, lz]) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, 0.78, lz);
    const side = lx > 0 ? 1 : -1;

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.42, 8), shellMat);
    thigh.position.set(side * 0.12, -0.16, 0);
    thigh.rotation.z = side * 0.42;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), glowMat);
    knee.position.set(side * 0.22, -0.34, 0);
    legPivot.add(knee);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.045, 0.48, 8), boneMat);
    shin.position.set(side * 0.15, -0.56, 0.03);
    shin.rotation.z = -side * 0.22;
    shin.castShadow = true;
    legPivot.add(shin);

    group.add(legPivot);
    legs.push(legPivot);
  });

  group.userData = { legs, tail, headGroup };
  return group;
}

// ============================================================
// 5C. SCULPTED TITANIUM CRYSTAL COLOSSUS GOLEM (y=0 grounded)
// ============================================================
export function createGolemMobModel(rockColor = 0x334155, coreColor = 0xf97316): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = makeStdMat(rockColor, 0.84, 0.18);
  const obsidianMat = makeStdMat(0x0f172a, 0.55, 0.45);
  const coreMat = makeStdMat(coreColor, 0.12, 0.25, coreColor, 2.3);

  // Sculpted Lathe armored torso chassis
  const torsoPts = [
    new THREE.Vector2(0.0, 1.05),
    new THREE.Vector2(0.68, 1.15),
    new THREE.Vector2(0.58, 1.55),
    new THREE.Vector2(1.08, 2.25),
    new THREE.Vector2(1.16, 2.72),
    new THREE.Vector2(0.75, 2.95),
    new THREE.Vector2(0.0, 3.0),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 10), stoneMat);
  torso.scale.set(1.08, 1, 0.82);
  torso.castShadow = true;
  group.add(torso);

  // Layered chest & back basalt armor slabs
  const chestSlab = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.95, 0.52), obsidianMat);
  chestSlab.position.set(0, 2.35, 0.58);
  chestSlab.castShadow = true;
  group.add(chestSlab);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), coreMat);
  core.position.set(0, 2.28, 0.86);
  group.add(core);

  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.075, 8, 18), coreMat);
  coreRing.position.set(0, 2.28, 0.85);
  group.add(coreRing);

  // Back crystal reactor spines
  [-0.45, 0, 0.45].forEach((sx, idx) => {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.22, idx === 1 ? 1.35 : 0.95, 6), coreMat);
    spike.position.set(sx, 2.85, -0.58);
    spike.rotation.x = -0.42;
    group.add(spike);
  });

  // Sculpted monolith helmet head + horns + glowing visor slit
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.54, 0.72, 8), obsidianMat);
  head.position.set(0, 3.35, 0.14);
  head.castShadow = true;
  group.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.2), coreMat);
  visor.position.set(0, 3.38, 0.44);
  group.add(visor);

  [-0.42, 0.42].forEach((hx) => {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.65, 6), coreMat);
    horn.position.set(hx, 3.66, 0.1);
    horn.rotation.z = hx > 0 ? -0.48 : 0.48;
    group.add(horn);
  });

  // Articulated Heavy Gauntlet Arms (`leftArmPivot`, `rightArmPivot`)
  const buildGolemArm = (side: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 1.36, 2.62, 0);

    const shoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 1), obsidianMat);
    shoulder.castShadow = true;
    pivot.add(shoulder);

    const shCrystal = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.68, 5), coreMat);
    shCrystal.position.set(side * 0.18, 0.48, 0);
    shCrystal.rotation.z = -side * 0.35;
    pivot.add(shCrystal);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.65, 8), stoneMat);
    upper.position.y = -0.38;
    pivot.add(upper);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), coreMat);
    elbow.position.y = -0.74;
    pivot.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.28, 0.85, 8), obsidianMat);
    forearm.position.y = -1.16;
    forearm.castShadow = true;
    pivot.add(forearm);

    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.58), stoneMat);
    fist.position.set(0, -1.65, 0.08);
    pivot.add(fist);

    return pivot;
  };

  const leftArmPivot = buildGolemArm(-1);
  const rightArmPivot = buildGolemArm(1);
  group.add(leftArmPivot);
  group.add(rightArmPivot);

  // Heavy articulated pillar legs + basalt boots
  [-0.56, 0.56].forEach((lx) => {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.62, 8), stoneMat);
    thigh.position.set(lx, 0.82, 0);
    thigh.castShadow = true;
    group.add(thigh);
    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.42), coreMat);
    knee.position.set(lx, 0.54, 0.14);
    group.add(knee);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.72), obsidianMat);
    boot.position.set(lx, 0.24, 0.08);
    boot.castShadow = true;
    group.add(boot);
  });

  const orbitShards = new THREE.Group();
  orbitShards.position.y = 2.45;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), coreMat);
    shard.scale.set(0.75, 1.5, 0.75);
    shard.position.set(Math.cos(a) * 1.82, 0.25, Math.sin(a) * 1.82);
    orbitShards.add(shard);
  }
  group.add(orbitShards);

  group.userData = { leftArmPivot, rightArmPivot, orbitShards, core };
  return group;
}

// ============================================================
// 5D. SCULPTED HOSTILE SPACE PIRATE MERCENARY (y=0 grounded)
// ============================================================
export function createHostileNpcModel(): THREE.Group {
  const group = new THREE.Group();
  const armorMat = makeStdMat(0x27272a, 0.36, 0.68);
  const darkMat = makeStdMat(0x111827, 0.7, 0.4);
  const crimsonMat = makeStdMat(0xdc2626, 0.3, 0.46);
  const visorMat = makeStdMat(0xef4444, 0.08, 0.85, 0xef4444, 2.2);

  // Sculpted armored torso
  const torsoPts = [
    new THREE.Vector2(0.0, 0.84),
    new THREE.Vector2(0.27, 0.88),
    new THREE.Vector2(0.23, 1.06),
    new THREE.Vector2(0.34, 1.4),
    new THREE.Vector2(0.28, 1.58),
    new THREE.Vector2(0.0, 1.62),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 14);
  torsoGeo.scale(1.15, 1, 0.8);
  const torso = new THREE.Mesh(torsoGeo, armorMat);
  torso.castShadow = true;
  group.add(torso);

  // Tactical crimson chest rig & glowing core slit
  const chestRig = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.38), crimsonMat);
  chestRig.position.set(0, 1.35, 0.04);
  group.add(chestRig);
  const coreSlit = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.06), visorMat);
  coreSlit.position.set(0, 1.36, 0.25);
  group.add(coreSlit);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.29, 0.12, 12), darkMat);
  belt.scale.set(1.14, 1, 0.86);
  belt.position.y = 0.92;
  group.add(belt);

  // Pirate tactical backpack + antenna
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 0.24), darkMat);
  pack.position.set(0, 1.32, -0.28);
  group.add(pack);
  const packAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.48, 6), crimsonMat);
  packAnt.position.set(-0.18, 1.72, -0.32);
  group.add(packAnt);

  // Swept Extruded Shoulder Pauldrons
  const pauldronShape = new THREE.Shape();
  pauldronShape.moveTo(0, -0.1);
  pauldronShape.lineTo(0.32, 0.05);
  pauldronShape.lineTo(0.22, 0.24);
  pauldronShape.lineTo(-0.08, 0.18);
  pauldronShape.closePath();
  const pGeo = new THREE.ExtrudeGeometry(pauldronShape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  pGeo.center();

  const leftPauldron = new THREE.Mesh(pGeo, crimsonMat);
  leftPauldron.position.set(-0.46, 1.59, 0);
  leftPauldron.rotation.z = -0.35;
  group.add(leftPauldron);

  const rightPauldron = leftPauldron.clone();
  rightPauldron.scale.x = -1;
  rightPauldron.position.x = 0.46;
  rightPauldron.rotation.z = 0.35;
  group.add(rightPauldron);

  // Armored tactical helmet + brow shield + glowing respirator optics
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.31, 18, 14), armorMat);
  helmet.position.set(0, 1.88, 0);
  helmet.castShadow = true;
  group.add(helmet);

  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.48), crimsonMat);
  crest.position.set(0, 2.13, 0.02);
  group.add(crest);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.13, 0.18), visorMat);
  visor.position.set(0, 1.91, 0.23);
  group.add(visor);

  const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.16, 8), darkMat);
  mask.rotation.x = Math.PI / 2;
  mask.position.set(0, 1.77, 0.24);
  group.add(mask);

  const buildPirateArm = (side: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.43, 1.52, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.24, 10), darkMat);
    upper.position.y = -0.14;
    pivot.add(upper);
    const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.25, 10), crimsonMat);
    bracer.position.y = -0.38;
    pivot.add(bracer);
    return pivot;
  };

  const leftArmPivot = buildPirateArm(-1);
  group.add(leftArmPivot);

  const rightArmPivot = buildPirateArm(1);
  const gun = createWeaponModel('scatter_blaster');
  gun.position.set(0, -0.46, 0.2);
  rightArmPivot.add(gun);
  rightArmPivot.rotation.x = -0.65;
  group.add(rightArmPivot);

  const buildPirateLeg = (side: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.19, 0.86, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.34, 10), armorMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    legPivot.add(thigh);
    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.12), crimsonMat);
    knee.position.set(0, -0.37, 0.08);
    legPivot.add(knee);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.09, 0.34, 10), darkMat);
    shin.position.y = -0.54;
    legPivot.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.34), crimsonMat);
    boot.position.set(0, -0.77, 0.05);
    legPivot.add(boot);
    return legPivot;
  };

  const leftLegPivot = buildPirateLeg(-1);
  const rightLegPivot = buildPirateLeg(1);
  group.add(leftLegPivot);
  group.add(rightLegPivot);

  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), visorMat);
  beacon.position.y = 2.62;
  group.add(beacon);

  group.userData = { leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot, beacon };
  return group;
}

// ============================================================
// 5E. BIOLUMINESCENT ENERGY GEYSER & CRYSTAL LANDMARK (y=0)
// ============================================================
export function createPlanetLandmarkModel(accentColor: number): THREE.Group {
  const group = new THREE.Group();
  const baseMat = makeStdMat(0x1e293b, 0.78, 0.25);
  const crystalMat = makeStdMat(accentColor, 0.12, 0.35, accentColor, 1.9);

  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 0.55, 10), baseMat);
  basin.position.y = 0.275;
  basin.receiveShadow = true;
  group.add(basin);

  const pool = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.1, 0.12, 16),
    new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 0.78 }),
  );
  pool.position.y = 0.56;
  group.add(pool);

  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const h = 2.6 + (i % 2) * 1.4;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.45, h, 5), crystalMat);
    spire.position.set(Math.cos(a) * 1.9, h * 0.45 + 0.3, Math.sin(a) * 1.9);
    spire.rotation.set(Math.sin(a) * 0.24, a, -Math.cos(a) * 0.24);
    spire.castShadow = true;
    group.add(spire);
  }

  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.09, 8, 24), crystalMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 3.6;
  group.add(ring);

  const geyser = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.95, 14, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  geyser.position.y = 7.4;
  group.add(geyser);

  group.userData = { ring, geyser };
  return group;
}

// ============================================================
// 5F. ANCIENT ALIEN MONOLITH SANCTUARY (scannable relic, y=0)
// ============================================================
export function createAncientMonolithModel(accentColor: number): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = makeStdMat(0x1e293b, 0.72, 0.35);
  const goldMat = makeStdMat(0xf59e0b, 0.25, 0.85);
  const glowMat = makeStdMat(accentColor, 0.1, 0.25, accentColor, 2.2);

  const dais = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.7, 0.55, 8), stoneMat);
  dais.position.y = 0.275;
  dais.receiveShadow = true;
  group.add(dais);

  const runeFloor = new THREE.Mesh(
    new THREE.TorusGeometry(2.45, 0.08, 8, 28),
    glowMat,
  );
  runeFloor.rotation.x = Math.PI / 2;
  runeFloor.position.y = 0.56;
  group.add(runeFloor);

  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, 5.4, 6), stoneMat);
    pillar.position.set(Math.cos(a) * 2.2, 2.9, Math.sin(a) * 2.2);
    pillar.rotation.set(Math.sin(a) * 0.14, a, -Math.cos(a) * 0.14);
    pillar.castShadow = true;
    group.add(pillar);

    const band = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 6, 12), goldMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(Math.cos(a) * 2.1, 4.2, Math.sin(a) * 2.1);
    group.add(band);
  }

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), glowMat);
  core.position.y = 3.8;
  group.add(core);

  const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.075, 8, 28), goldMat);
  ringA.position.y = 3.8;
  group.add(ringA);

  const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.06, 8, 28), glowMat);
  ringB.rotation.x = Math.PI / 3;
  ringB.position.y = 3.8;
  group.add(ringB);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.36, 36, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  beam.position.y = 22;
  group.add(beam);

  group.userData = { core, ringA, ringB };
  return group;
}

// ============================================================
// 5G. ORBITAL SPACE RESEARCH STATION & COMET (Space Mode)
// ============================================================
export function createSpaceStationModel(accentColor = 0x38bdf8): THREE.Group {
  const group = new THREE.Group();
  const hullMat = makeStdMat(0xe2e8f0, 0.28, 0.78);
  const darkMat = makeStdMat(0x1e293b, 0.6, 0.45);
  const solarMat = makeStdMat(0x0284c7, 0.16, 0.85, 0x0ea5e9, 0.35);
  const glowMat = makeStdMat(accentColor, 0.12, 0.2, accentColor, 2.2);

  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 11, 12), hullMat);
  group.add(spine);

  const hub = new THREE.Mesh(new THREE.SphereGeometry(1.75, 16, 12), darkMat);
  group.add(hub);

  const wheel = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.65, 10, 28), hullMat);
  ring.rotation.x = Math.PI / 2;
  wheel.add(ring);

  const lightRing = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.14, 8, 28), glowMat);
  lightRing.rotation.x = Math.PI / 2;
  lightRing.position.y = 0.55;
  wheel.add(lightRing);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 9.8, 8), darkMat);
    spoke.rotation.z = Math.PI / 2;
    spoke.rotation.y = a;
    wheel.add(spoke);
  }
  group.add(wheel);

  [-6.8, 6.8].forEach((sx) => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.12, 2.2), solarMat);
    wing.position.set(sx, 3.6, 0);
    group.add(wing);
  });

  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), glowMat);
  beacon.position.y = 6.2;
  group.add(beacon);

  group.userData = { wheel };
  return group;
}

export function createCometModel(colorHex = 0x7dd3fc): THREE.Group {
  const group = new THREE.Group();
  const coreMat = makeStdMat(0xe0f2fe, 0.25, 0.2, colorHex, 1.8);
  const core = new THREE.Mesh(new THREE.DodecahedronGeometry(1.6, 1), coreMat);
  group.add(core);

  const coma = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 14, 12),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.24, depthWrite: false }),
  );
  group.add(coma);

  const tail = new THREE.Mesh(
    new THREE.ConeGeometry(2.4, 24, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  tail.rotation.x = Math.PI / 2;
  tail.position.z = -12.5;
  group.add(tail);

  return group;
}

// ============================================================
// 6. STARPORT OUTPOST LANDMARKS (floodlights, crates, gazebo)
// ============================================================
export function createStarportOutpostProps(techTex?: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const metalMat = makeStdMat(0x94a3b8, 0.35, 0.78, 0, 0, techTex);
  const darkMat = makeStdMat(0x1e293b, 0.65, 0.45);
  const amberGlow = makeStdMat(0xf59e0b, 0.15, 0.2, 0xf59e0b, 2.2);
  const cyanGlow = makeStdMat(0x38bdf8, 0.15, 0.2, 0x38bdf8, 2.2);

  // 4 Perimeter Floodlight Towers around the landing pad
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const tx = Math.cos(a) * 10.5;
    const tz = Math.sin(a) * 10.5;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 4.2, 8), darkMat);
    pole.position.set(tx, 2.1, tz);
    pole.castShadow = true;
    group.add(pole);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 0.35), metalMat);
    head.position.set(tx, 4.2, tz);
    head.lookAt(0, 1, 0);
    group.add(head);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.2, 0.08), i % 2 === 0 ? cyanGlow : amberGlow);
    lamp.position.set(tx * 0.96, 4.15, tz * 0.96);
    lamp.lookAt(0, 1, 0);
    group.add(lamp);
  }

  // Supply crates cluster near Rover bay (-9, 0, 8)
  const cratePositions: [number, number, number][] = [
    [-11.5, 0.55, 6.5],
    [-12.8, 0.55, 7.6],
    [-12.1, 1.45, 7.1],
  ];
  cratePositions.forEach(([cx, cy, cz], idx) => {
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.1, 1.1),
      idx === 2 ? makeStdMat(0xf59e0b, 0.45, 0.4) : metalMat,
    );
    crate.position.set(cx, cy, cz);
    crate.rotation.y = idx * 0.3;
    crate.castShadow = true;
    group.add(crate);
  });

  // Rover Parking Bay Pad at (9.5, 0.08, 7.5)
  const bayPad = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.16, 6.4), darkMat);
  bayPad.position.set(9.5, 0.08, 7.5);
  bayPad.receiveShadow = true;
  group.add(bayPad);

  const bayTrim = new THREE.Mesh(new THREE.BoxGeometry(5.35, 0.08, 0.18), amberGlow);
  bayTrim.position.set(9.5, 0.17, 10.6);
  group.add(bayTrim);

  return group;
}

// ============================================================
// 7. UPGRADED 10-14 PART COMPOSITE BUILDABLE STRUCTURES (y=0)
// ============================================================
export function createStructureModel(
  type: StructureType,
  isSoftwareGl: boolean,
  isPreview = false,
  techTex?: THREE.Texture,
): THREE.Group {
  const group = new THREE.Group();

  const metalMat = makeStdMat(0xcbd5e1, 0.28, 0.82, 0, 0, techTex);
  const baseMat = makeStdMat(0x1e293b, 0.68, 0.42);
  const solarMat = makeStdMat(0x0369a1, 0.15, 0.88, 0x0284c7, 0.35);
  const amberMat = makeStdMat(0xf59e0b, 0.32, 0.65);
  const bioMat = makeStdMat(0x22c55e, 0.35, 0.15, 0x16a34a, 0.8);
  const beaconMat = makeStdMat(0xa855f7, 0.15, 0.25, 0xc084fc, 2.2);
  const redGlowMat = makeStdMat(0xef4444, 0.2, 0.2, 0xef4444, 2.2);
  const cyanGlowMat = makeStdMat(0x38bdf8, 0.15, 0.2, 0x38bdf8, 2.0);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.06,
    metalness: 0.05,
    transmission: isSoftwareGl || isPreview ? 0 : 0.78,
    transparent: true,
    opacity: isPreview ? 0.45 : isSoftwareGl ? 0.42 : 0.88,
    depthWrite: false,
  });

  if (type === 'solar_panel') {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.65, 0.32, 8), baseMat);
    pad.position.y = 0.16;
    group.add(pad);

    const battery = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.7, 0.95), metalMat);
    battery.position.set(0, 0.65, 0);
    battery.castShadow = true;
    group.add(battery);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.1, 10), metalMat);
    mast.position.y = 1.65;
    mast.castShadow = true;
    group.add(mast);

    const pivot = new THREE.Group();
    pivot.position.y = 2.65;
    pivot.rotation.x = 0.42;

    const frame = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.14, 2.1), baseMat);
    frame.castShadow = true;
    pivot.add(frame);

    const panelL = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.16, 1.85), solarMat);
    panelL.position.x = -0.96;
    pivot.add(panelL);

    const panelR = panelL.clone();
    panelR.position.x = 0.96;
    pivot.add(panelR);

    const indicator = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), cyanGlowMat);
    indicator.position.set(0, 0.2, 0);
    pivot.add(indicator);

    group.add(pivot);
    group.userData.animTarget = pivot;
  } else if (type === 'habitat_dome') {
    const foundation = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 4.1, 0.55, 16), baseMat);
    foundation.position.y = 0.275;
    foundation.receiveShadow = true;
    group.add(foundation);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.2, 10, 24), metalMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.62;
    group.add(ring);

    // Interior furniture: holo-table + illuminated core
    const innerCore = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 1.1, 10), metalMat);
    innerCore.position.y = 1.0;
    group.add(innerCore);
    const holoScreen = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.35, 12), cyanGlowMat);
    holoScreen.position.y = 1.75;
    group.add(holoScreen);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(3.25, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
      glassMat,
    );
    dome.position.y = 0.55;
    dome.renderOrder = 2;
    group.add(dome);

    // Side oxygen tanks
    [-3.5, 3.5].forEach((tx) => {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.1, 4, 8), amberMat);
      tank.position.set(tx, 1.1, 0);
      tank.castShadow = true;
      group.add(tank);
    });

    // Airlock entrance + stairs
    const airlock = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.75, 1.6), metalMat);
    airlock.position.set(0, 1.1, 3.1);
    airlock.castShadow = true;
    group.add(airlock);

    const step = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.28, 0.8), baseMat);
    step.position.set(0, 0.14, 4.15);
    group.add(step);

    const doorLight = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.1), cyanGlowMat);
    doorLight.position.set(0, 1.85, 3.92);
    group.add(doorLight);

    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.8, 8), metalMat);
    ant.position.set(0, 4.2, 0);
    group.add(ant);
  } else if (type === 'mineral_extractor') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.4, 2.8), baseMat);
    base.position.y = 0.2;
    group.add(base);

    [
      [-1.08, -1.08],
      [1.08, -1.08],
      [-1.08, 1.08],
      [1.08, 1.08],
    ].forEach(([lx, lz]) => {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.2, 8), metalMat);
      pillar.position.set(lx, 1.75, lz);
      pillar.castShadow = true;
      group.add(pillar);
    });

    const topCap = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.55, 2.5), amberMat);
    topCap.position.y = 3.45;
    topCap.castShadow = true;
    group.add(topCap);

    // Side ore silos
    [-1.4, 1.4].forEach((sx) => {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 1.8, 10), metalMat);
      silo.position.set(sx, 1.1, 0);
      group.add(silo);
    });

    const drillGroup = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 2.4, 10), metalMat);
    shaft.position.y = 2.0;
    drillGroup.add(shaft);
    const bit = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.25, 8), amberMat);
    bit.rotation.x = Math.PI;
    bit.position.y = 0.85;
    drillGroup.add(bit);
    group.add(drillGroup);

    group.userData.drill = drillGroup;
  } else if (type === 'bio_greenhouse') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.42, 3.6), baseMat);
    base.position.y = 0.21;
    group.add(base);

    const soil = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.28, 2.9), makeStdMat(0x3f2e21, 0.9, 0.0));
    soil.position.y = 0.46;
    group.add(soil);

    for (let i = -1; i <= 1; i += 2) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 1.25, 6), bioMat);
      stem.position.set(i * 0.72, 1.08, i * 0.45);
      group.add(stem);
      const bulb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), bioMat);
      bulb.position.set(i * 0.72, 1.8, i * 0.45);
      group.add(bulb);
    }

    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.5, 3.2), glassMat);
    frame.position.y = 1.65;
    frame.renderOrder = 2;
    group.add(frame);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.0, 4), metalMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.4;
    roof.castShadow = true;
    group.add(roof);
  } else if (type === 'defense_turret') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 0.5, 8), baseMat);
    base.position.y = 0.25;
    group.add(base);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.0, 1.35, 10), metalMat);
    pedestal.position.y = 1.15;
    pedestal.castShadow = true;
    group.add(pedestal);

    const turretHead = new THREE.Group();
    turretHead.position.y = 2.05;

    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.75, 1.4), baseMat);
    housing.castShadow = true;
    turretHead.add(housing);

    const sensor = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), redGlowMat);
    sensor.position.set(0, 0.42, 0.35);
    turretHead.add(sensor);

    [-0.36, 0.36].forEach((bx) => {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.6, 8), metalMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(bx, 0, 1.15);
      turretHead.add(barrel);

      const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), redGlowMat);
      muzzle.position.set(bx, 0, 1.96);
      turretHead.add(muzzle);
    });

    group.add(turretHead);
    group.userData.turretHead = turretHead;
  } else if (type === 'comm_relay') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 0.45, 8), baseMat);
    base.position.y = 0.225;
    group.add(base);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 3.8, 10), metalMat);
    mast.position.y = 2.1;
    mast.castShadow = true;
    group.add(mast);

    const dishPivot = new THREE.Group();
    dishPivot.position.y = 3.9;
    const dish = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.4),
      metalMat,
    );
    dish.rotation.x = Math.PI * 0.72;
    dishPivot.add(dish);

    const emitter = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), cyanGlowMat);
    emitter.position.set(0, 0.35, 0.75);
    dishPivot.add(emitter);

    group.add(dishPivot);
    group.userData.dishPivot = dishPivot;
  } else if (type === 'shield_generator') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.55, 0.48, 8), baseMat);
    base.position.y = 0.24;
    group.add(base);

    const corePedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.05, 1.4, 12), metalMat);
    corePedestal.position.y = 1.15;
    corePedestal.castShadow = true;
    group.add(corePedestal);

    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.6, 0.45), metalMat);
      pylon.position.set(Math.cos(a) * 1.45, 1.45, Math.sin(a) * 1.45);
      pylon.rotation.y = -a;
      pylon.castShadow = true;
      group.add(pylon);
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), cyanGlowMat);
      tip.position.set(Math.cos(a) * 1.45, 2.85, Math.sin(a) * 1.45);
      group.add(tip);
    }

    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 1), cyanGlowMat);
    orb.position.y = 2.95;
    group.add(orb);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.08, 8, 28), cyanGlowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 2.5;
    group.add(ring);

    const shieldDome = new THREE.Mesh(
      new THREE.SphereGeometry(5.6, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: isPreview ? 0.14 : 0.16,
        wireframe: true,
        depthWrite: false,
      }),
    );
    shieldDome.position.y = 0.3;
    group.add(shieldDome);

    group.userData.orb = orb;
    group.userData.ring = ring;
  } else if (type === 'rover_garage') {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.3, 6.2), baseMat);
    pad.position.y = 0.15;
    pad.receiveShadow = true;
    group.add(pad);

    [-2.4, 2.4].forEach((sx) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 5.6), amberMat);
      strip.position.set(sx, 0.34, 0);
      group.add(strip);
    });

    [-1.8, 1.8].forEach((az) => {
      [-2.3, 2.3].forEach((ax) => {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.4, 10), metalMat);
        pillar.position.set(ax, 1.9, az);
        pillar.castShadow = true;
        group.add(pillar);
      });
      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.32, 0.45), metalMat);
      crossBeam.position.set(0, 3.55, az);
      crossBeam.castShadow = true;
      group.add(crossBeam);
    });

    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.18, 4.2), baseMat);
    roof.position.y = 3.75;
    group.add(roof);

    const dishPivot = new THREE.Group();
    dishPivot.position.set(0, 4.25, 0);
    const scanner = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), amberMat);
    dishPivot.add(scanner);
    group.add(dishPivot);
    group.userData.dishPivot = dishPivot;
  } else if (type === 'fusion_reactor') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.9, 0.55, 12), baseMat);
    base.position.y = 0.275;
    group.add(base);

    const coreTank = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.85, 3.2, 16), cyanGlowMat);
    coreTank.position.y = 1.95;
    group.add(coreTank);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.18, 10, 28), solarMat);
    ring.position.y = 2.15;
    group.add(ring);

    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.9, 0.85), metalMat);
      fin.position.set(Math.cos(a) * 1.85, 1.75, Math.sin(a) * 1.85);
      fin.rotation.y = -a;
      fin.castShadow = true;
      group.add(fin);
    }

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.45, 0.45, 12), metalMat);
    cap.position.y = 3.65;
    group.add(cap);

    group.userData.ring = ring;
  } else if (type === 'missile_battery') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.1, 0.6, 8), baseMat);
    base.position.y = 0.3;
    group.add(base);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 1.25, 10), metalMat);
    pedestal.position.y = 1.2;
    pedestal.castShadow = true;
    group.add(pedestal);

    const turretHead = new THREE.Group();
    turretHead.position.y = 2.1;

    const mount = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.72, 1.2), baseMat);
    mount.castShadow = true;
    turretHead.add(mount);

    [-0.95, 0.95].forEach((px) => {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 1.45), amberMat);
      pod.position.set(px, 0.15, 0.1);
      pod.rotation.x = -0.22;
      pod.castShadow = true;
      turretHead.add(pod);
      for (let r = -1; r <= 1; r += 2) {
        for (let c = -1; c <= 1; c += 2) {
          const warhead = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), redGlowMat);
          warhead.position.set(px + c * 0.16, 0.15 + r * 0.18, 0.84);
          turretHead.add(warhead);
        }
      }
    });

    const radar = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.1, 0.32, 10), cyanGlowMat);
    radar.rotation.x = Math.PI * 0.35;
    radar.position.set(0, 0.68, -0.2);
    turretHead.add(radar);

    group.add(turretHead);
    group.userData.turretHead = turretHead;
    group.userData.isMissileBattery = true;
  } else if (type === 'med_bay') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.6, 0.45, 12), baseMat);
    base.position.y = 0.225;
    group.add(base);

    const podGlass = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.65, 2.5, 18), glassMat);
    podGlass.position.y = 1.65;
    podGlass.renderOrder = 2;
    group.add(podGlass);

    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), bioMat);
    orb.position.y = 1.75;
    group.add(orb);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 8, 20), bioMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.75;
    group.add(ring);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.75, 0.48, 12), metalMat);
    cap.position.y = 3.1;
    cap.castShadow = true;
    group.add(cap);

    [-1.85, 1.85].forEach((tx) => {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.35, 6, 10), bioMat);
      tank.position.set(tx, 1.35, 0);
      group.add(tank);
    });

    group.userData.orb = orb;
    group.userData.ring = ring;
  } else {
    // warp_beacon
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.2, 0.5, 6), baseMat);
    base.position.y = 0.25;
    group.add(base);

    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 0.78), metalMat);
      fin.position.set(Math.cos(a) * 1.05, 2.0, Math.sin(a) * 1.05);
      fin.rotation.y = -a;
      fin.castShadow = true;
      group.add(fin);
    }

    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), beaconMat);
    orb.position.y = 3.95;
    group.add(orb);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 8, 24), beaconMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 3.95;
    group.add(ring);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.42, 42, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xc084fc,
        transparent: true,
        opacity: isPreview ? 0.12 : 0.3,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beam.position.y = 24.5;
    group.add(beam);

    group.userData.orb = orb;
    group.userData.ring = ring;
  }

  if (isPreview) {
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
        if (m && m.clone) {
          const clone = m.clone();
          clone.transparent = true;
          clone.opacity = 0.55;
          clone.depthWrite = false;
          (obj as THREE.Mesh).material = clone;
        }
      }
    });
  }

  return group;
}

// ============================================================
// 8. COMPOSITE FLORA MODELS (y=0 grounded)
// ============================================================
export function createFloraModel(species: SpeciesInfo): THREE.Group {
  const group = new THREE.Group();
  const mainMat = makeStdMat(species.primaryColor, 0.72, 0.08);
  const accentMat = makeStdMat(species.accentColor, 0.3, 0.15, species.accentColor, 0.65);
  const trunkMat = makeStdMat(0x5c4033, 0.88, 0.02);

  switch (species.archetype) {
    case 'earth_tree': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 2.2, 8), trunkMat);
      trunk.position.y = 1.1;
      trunk.castShadow = true;
      group.add(trunk);
      [2.1, 3.0, 3.85].forEach((y, idx) => {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(1.45 - idx * 0.32, 1.5, 9), idx === 2 ? accentMat : mainMat);
        cone.position.y = y;
        cone.castShadow = true;
        group.add(cone);
      });
      break;
    }
    case 'earth_flower':
    case 'saturn_bloom': {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.0, 6), mainMat);
      stem.position.y = 0.5;
      group.add(stem);
      const center = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), accentMat);
      center.position.y = 1.05;
      group.add(center);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), accentMat);
        petal.scale.set(1, 0.35, 1.5);
        petal.position.set(Math.cos(a) * 0.38, 1.04, Math.sin(a) * 0.38);
        petal.rotation.y = -a;
        group.add(petal);
      }
      break;
    }
    case 'mercury_crystal': {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 0), trunkMat);
      rock.scale.set(1.3, 0.55, 1.3);
      rock.position.y = 0.25;
      group.add(rock);
      const crystalMat = makeStdMat(species.primaryColor, 0.14, 0.25, species.accentColor, 0.85);
      for (let i = 0; i < 5; i++) {
        const h = 1.3 + (i % 3) * 0.65;
        const shard = new THREE.Mesh(new THREE.ConeGeometry(0.26, h, 5), crystalMat);
        const a = (i * Math.PI * 2) / 5;
        shard.position.set(Math.cos(a) * 0.28, h * 0.45 + 0.2, Math.sin(a) * 0.28);
        shard.rotation.set((i % 2 === 0 ? 1 : -1) * 0.22, a, 0.18);
        shard.castShadow = true;
        group.add(shard);
      }
      break;
    }
    case 'mercury_cactus': {
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.5, 4, 8), mainMat);
      body.position.y = 1.05;
      body.castShadow = true;
      group.add(body);
      [-1, 1].forEach((side, idx) => {
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.65, 4, 8), mainMat);
        arm.position.set(side * 0.45, 1.15 + idx * 0.25, 0);
        arm.rotation.z = side * -0.55;
        group.add(arm);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), accentMat);
        tip.position.set(side * 0.65, 1.5 + idx * 0.25, 0);
        group.add(tip);
      });
      break;
    }
    case 'venus_mushroom': {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 1.9, 10), makeStdMat(0xfef3c7, 0.65, 0.05));
      stalk.position.y = 0.95;
      stalk.castShadow = true;
      group.add(stalk);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1.35, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mainMat);
      cap.scale.set(1, 0.55, 1);
      cap.position.y = 1.75;
      cap.castShadow = true;
      group.add(cap);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI * 2) / 4;
        const spot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), accentMat);
        spot.position.set(Math.cos(a) * 0.68, 2.25, Math.sin(a) * 0.68);
        group.add(spot);
      }
      break;
    }
    case 'venus_vine':
    case 'neptune_kelp': {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.35, 0.9, 0.25),
        new THREE.Vector3(-0.3, 1.9, -0.2),
        new THREE.Vector3(0.22, 2.9, 0.15),
      ]);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.16, 8, false), mainMat);
      tube.castShadow = true;
      group.add(tube);
      [0.9, 1.9, 2.9].forEach((py, idx) => {
        const pod = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), accentMat);
        pod.position.set(idx % 2 === 0 ? 0.35 : -0.3, py, 0.1);
        group.add(pod);
      });
      break;
    }
    case 'mars_fern': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, 0.45, 8), mainMat);
      base.position.y = 0.22;
      group.add(base);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 1.35), i % 2 === 0 ? mainMat : accentMat);
        frond.position.set(Math.cos(a) * 0.62, 0.62, Math.sin(a) * 0.62);
        frond.rotation.y = -a + Math.PI / 2;
        frond.rotation.x = -0.45;
        frond.castShadow = true;
        group.add(frond);
      }
      break;
    }
    case 'mars_bulb': {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 12), accentMat);
      bulb.position.y = 0.68;
      group.add(bulb);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI * 2) / 4;
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.1, 6), mainMat);
        leaf.position.set(Math.cos(a) * 0.46, 0.52, Math.sin(a) * 0.46);
        leaf.rotation.z = -Math.cos(a) * 0.4;
        leaf.rotation.x = Math.sin(a) * 0.4;
        group.add(leaf);
      }
      break;
    }
    case 'jupiter_stormtree': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.44, 2.5, 8), mainMat);
      trunk.position.y = 1.25;
      trunk.castShadow = true;
      group.add(trunk);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.08, 8, 16), accentMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 2.4;
      group.add(ring);
      const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), accentMat);
      orb.position.y = 2.75;
      group.add(orb);
      break;
    }
    case 'jupiter_coral':
    case 'neptune_anemone': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.48, 0.4, 10), mainMat);
      base.position.y = 0.2;
      group.add(base);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.9, 4, 8), mainMat);
        arm.position.set(Math.cos(a) * 0.4, 0.85, Math.sin(a) * 0.4);
        arm.rotation.z = -Math.cos(a) * 0.45;
        arm.rotation.x = Math.sin(a) * 0.45;
        group.add(arm);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), accentMat);
        tip.position.set(Math.cos(a) * 0.65, 1.35, Math.sin(a) * 0.65);
        group.add(tip);
      }
      break;
    }
    case 'saturn_palm': {
      for (let s = 0; s < 4; s++) {
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.18 - s * 0.02, 0.22 - s * 0.02, 0.72, 8), mainMat);
        seg.position.set(s * 0.14, 0.35 + s * 0.64, 0);
        seg.rotation.z = -0.14;
        seg.castShadow = true;
        group.add(seg);
      }
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 1.5), accentMat);
        frond.position.set(0.42 + Math.cos(a) * 0.68, 2.7, Math.sin(a) * 0.68);
        frond.rotation.y = -a + Math.PI / 2;
        frond.rotation.x = 0.35;
        group.add(frond);
      }
      break;
    }
    case 'uranus_cypress': {
      const spireMat = makeStdMat(species.primaryColor, 0.18, 0.35, species.accentColor, 0.45);
      for (let i = 0; i < 4; i++) {
        const tier = new THREE.Mesh(new THREE.ConeGeometry(0.95 - i * 0.18, 1.25, 6), i % 2 === 0 ? spireMat : accentMat);
        tier.position.y = 0.65 + i * 0.75;
        tier.castShadow = true;
        group.add(tier);
      }
      break;
    }
    case 'uranus_lotus':
    default: {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.9, 0.14, 10), mainMat);
      pad.position.y = 0.07;
      group.add(pad);
      const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), accentMat);
      jewel.position.y = 0.55;
      group.add(jewel);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const petal = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.8, 4), accentMat);
        petal.position.set(Math.cos(a) * 0.45, 0.35, Math.sin(a) * 0.45);
        petal.rotation.z = -Math.cos(a) * 0.75;
        petal.rotation.x = Math.sin(a) * 0.75;
        group.add(petal);
      }
      break;
    }
  }

  group.scale.setScalar(species.scale);
  return group;
}

// ============================================================
// 9. SCULPTED ORGANIC FAUNA MODELS (y=0 grounded, multi-part)
// ============================================================
export function createFaunaModel(species: SpeciesInfo): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = makeStdMat(species.primaryColor, 0.52, 0.14);
  const accentMat = makeStdMat(species.accentColor, 0.24, 0.24, species.accentColor, 0.48);
  const darkMat = makeStdMat(0x0f172a, 0.2, 0.65);

  if (species.isFlying) {
    if (species.archetype === 'venus_jelly') {
      const bell = new THREE.Mesh(
        new THREE.SphereGeometry(0.68, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
        bodyMat,
      );
      bell.position.y = 0.72;
      bell.castShadow = true;
      group.add(bell);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), accentMat);
      core.position.y = 0.64;
      group.add(core);
      for (let t = 0; t < 5; t++) {
        const a = (t * Math.PI * 2) / 5;
        const tentCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(Math.cos(a) * 0.3, 0.5, Math.sin(a) * 0.3),
          new THREE.Vector3(Math.cos(a) * 0.42, 0.12, Math.sin(a) * 0.42),
          new THREE.Vector3(Math.cos(a + 0.3) * 0.25, -0.35, Math.sin(a + 0.3) * 0.25),
        ]);
        const tent = new THREE.Mesh(new THREE.TubeGeometry(tentCurve, 10, 0.045, 6, false), accentMat);
        group.add(tent);
      }
      const leftWingPivot = new THREE.Group();
      const rightWingPivot = new THREE.Group();
      group.add(leftWingPivot);
      group.add(rightWingPivot);
      group.userData.animParts = { leftWingPivot, rightWingPivot, isFlying: true };
    } else {
      // Sculpted Lathe streamlined body (avian / manta / whale / drake / butterfly)
      const bodyPts = [
        new THREE.Vector2(0.0, -0.82),
        new THREE.Vector2(0.18, -0.52),
        new THREE.Vector2(0.38, -0.05),
        new THREE.Vector2(0.34, 0.38),
        new THREE.Vector2(0.2, 0.68),
        new THREE.Vector2(0.0, 0.78),
      ];
      const bodyGeo = new THREE.LatheGeometry(bodyPts, 16);
      bodyGeo.rotateX(Math.PI / 2);
      bodyGeo.scale(0.95, 0.72, 1.05);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 0.55;
      body.castShadow = true;
      group.add(body);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12), bodyMat);
      head.scale.set(0.9, 0.85, 1.25);
      head.position.set(0, 0.64, 0.78);
      group.add(head);

      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 8), accentMat);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.62, 1.05);
      group.add(beak);

      [-0.13, 0.13].forEach((ex) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), darkMat);
        eye.position.set(ex, 0.69, 0.92);
        group.add(eye);
      });

      // Swept Extruded Wings!
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0.28);
      wingShape.lineTo(1.25, 0.05);
      wingShape.lineTo(1.42, -0.28);
      wingShape.lineTo(0.62, -0.35);
      wingShape.lineTo(0, -0.22);
      wingShape.closePath();
      const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.045,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.02,
        bevelSegments: 2,
      });
      wingGeo.rotateX(Math.PI / 2);

      const rightWingPivot = new THREE.Group();
      rightWingPivot.position.set(0.24, 0.58, 0.12);
      const rightWing = new THREE.Mesh(wingGeo, accentMat);
      rightWing.castShadow = true;
      rightWingPivot.add(rightWing);
      group.add(rightWingPivot);

      const leftWingPivot = new THREE.Group();
      leftWingPivot.position.set(-0.24, 0.58, 0.12);
      const leftWing = rightWing.clone();
      leftWing.scale.x = -1;
      leftWingPivot.add(leftWing);
      group.add(leftWingPivot);

      // Fanned tail / whip tail
      const tailShape = new THREE.Shape();
      tailShape.moveTo(0, 0);
      tailShape.lineTo(0.32, -0.58);
      tailShape.lineTo(-0.32, -0.58);
      tailShape.closePath();
      const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.035, bevelEnabled: false });
      tailGeo.rotateX(Math.PI / 2);
      const tail = new THREE.Mesh(tailGeo, accentMat);
      tail.position.set(0, 0.55, -0.78);
      group.add(tail);

      group.userData.animParts = { leftWingPivot, rightWingPivot, isFlying: true };
    }
  } else {
    // Ground Fauna: Sculpted Lathe Body + Curved Neck + Snout + Features + Articulated 2-Part Legs
    const bodyPts = [
      new THREE.Vector2(0.0, -0.68),
      new THREE.Vector2(0.26, -0.52),
      new THREE.Vector2(0.38, -0.1),
      new THREE.Vector2(0.35, 0.25),
      new THREE.Vector2(0.38, 0.52),
      new THREE.Vector2(0.22, 0.72),
      new THREE.Vector2(0.0, 0.78),
    ];
    const bodyGeo = new THREE.LatheGeometry(bodyPts, 16);
    bodyGeo.rotateX(Math.PI / 2);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.76;
    body.castShadow = true;
    group.add(body);

    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.8, 0.45),
      new THREE.Vector3(0, 1.05, 0.58),
      new THREE.Vector3(0, 1.24, 0.68),
    ]);
    const neck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 8, 0.145, 10, false), bodyMat);
    neck.castShadow = true;
    group.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12), bodyMat);
    head.scale.set(0.88, 0.82, 1.22);
    head.position.set(0, 1.28, 0.76);
    head.castShadow = true;
    group.add(head);

    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.15, 0.24, 10), bodyMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 1.24, 0.96);
    group.add(snout);

    [-0.14, 0.14].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), darkMat);
      eye.position.set(ex, 1.33, 0.9);
      group.add(eye);
    });

    if (species.archetype === 'mars_tortoise' || species.archetype === 'mercury_beetle') {
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.52, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), accentMat);
      shell.scale.set(1.05, 0.82, 1.36);
      shell.position.set(0, 0.82, 0);
      shell.castShadow = true;
      group.add(shell);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.06, 8, 20), darkMat);
      rim.rotation.x = Math.PI / 2;
      rim.scale.set(1.05, 1.36, 1);
      rim.position.set(0, 0.82, 0);
      group.add(rim);
    } else if (species.archetype === 'mars_fox' || species.archetype === 'uranus_wolf') {
      [-0.12, 0.12].forEach((ex) => {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 6), accentMat);
        ear.position.set(ex, 1.48, 0.72);
        ear.rotation.z = -ex * 1.1;
        group.add(ear);
      });
    } else {
      [-0.12, 0.12].forEach((hx) => {
        const hornCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(hx, 1.42, 0.7),
          new THREE.Vector3(hx * 1.7, 1.62, 0.62),
          new THREE.Vector3(hx * 1.4, 1.78, 0.72),
        ]);
        const horn = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 8, 0.038, 6, false), accentMat);
        group.add(horn);
      });
    }

    // 4 Articulated 2-segment legs (`Group` pivots for smooth stride!)
    const legOffsets: [number, number][] = [
      [-0.22, 0.36],
      [0.22, 0.36],
      [-0.22, -0.36],
      [0.22, -0.36],
    ];
    const legs: THREE.Group[] = [];
    legOffsets.forEach(([lx, lz]) => {
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, 0.64, lz);

      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.34, 8), bodyMat);
      thigh.position.y = -0.17;
      thigh.castShadow = true;
      legPivot.add(thigh);

      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.32, 8), accentMat);
      shin.position.y = -0.46;
      legPivot.add(shin);

      const hoof = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.14), darkMat);
      hoof.position.set(0, -0.61, 0.02);
      legPivot.add(hoof);

      group.add(legPivot);
      legs.push(legPivot);
    });

    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.78, -0.62),
      new THREE.Vector3(0, 0.94, -0.88),
      new THREE.Vector3(0, 1.05, -1.04),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 8, 0.065, 8, false), accentMat);
    group.add(tail);

    group.userData.animParts = { legs, isFlying: false };
  }

  group.scale.setScalar(species.scale);
  return group;
}

// ============================================================
// 10. HARVESTABLE RESOURCE CRYSTAL NODE (y=0 grounded)
// ============================================================
export function createResourceNodeModel(kind: 'titanium' | 'crystals'): THREE.Group {
  const group = new THREE.Group();
  const baseMat = makeStdMat(0x334155, 0.85, 0.2);
  const oreMat =
    kind === 'titanium'
      ? makeStdMat(0x94a3b8, 0.22, 0.88, 0x38bdf8, 0.45)
      : makeStdMat(0x06b6d4, 0.12, 0.2, 0x22d3ee, 1.8);

  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), baseMat);
  rock.scale.set(1.25, 0.55, 1.25);
  rock.position.y = 0.26;
  rock.castShadow = true;
  group.add(rock);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI * 2) / 4 + 0.3;
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), oreMat);
    shard.scale.set(0.65, 1.7, 0.65);
    shard.position.set(Math.cos(a) * 0.28, 0.72, Math.sin(a) * 0.28);
    shard.rotation.set(0.25, a, -0.2);
    group.add(shard);
  }

  return group;
}
