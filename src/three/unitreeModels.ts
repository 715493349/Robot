import * as THREE from 'three';
import type { RobotJoint, RobotModelId, RobotPosture, VelocityInput } from '../types/unitree';

export interface RobotRig {
  root: THREE.Group;
  clickables: THREE.Object3D[];
  partMeshes: Map<string, THREE.Mesh[]>;
  // Shared dynamic parts
  lidarSpinner?: THREE.Object3D;
  lidarBeam?: THREE.Mesh;
  headlightMat?: THREE.MeshStandardMaterial;
  // Exploded view offsets: { obj, basePos, offsetVec }
  explodeTargets: Array<{ obj: THREE.Object3D; basePos: THREE.Vector3; delta: THREE.Vector3 }>;
  // Go2 articulated joints
  bodyGroup: THREE.Group;
  go2Legs?: Record<
    'FL' | 'FR' | 'RL' | 'RR',
    {
      hip: THREE.Group;
      thigh: THREE.Group;
      knee: THREE.Group;
    }
  >;
  // G1 articulated joints
  g1Parts?: {
    waist: THREE.Group;
    torso: THREE.Group;
    head: THREE.Group;
    armL: THREE.Group;
    forearmL: THREE.Group;
    armR: THREE.Group;
    forearmR: THREE.Group;
    thighL: THREE.Group;
    kneeL: THREE.Group;
    ankleL: THREE.Group;
    thighR: THREE.Group;
    kneeR: THREE.Group;
    ankleR: THREE.Group;
  };
  dispose: () => void;
}

function createMaterialLibrary() {
  const carbonBody = new THREE.MeshStandardMaterial({
    color: 0x1e2430,
    roughness: 0.58,
    metalness: 0.22,
  });

  const titaniumShell = new THREE.MeshPhysicalMaterial({
    color: 0x9aa4b4,
    roughness: 0.26,
    metalness: 0.82,
    clearcoat: 0.35,
    clearcoatRoughness: 0.22,
  });

  const darkAnodized = new THREE.MeshStandardMaterial({
    color: 0x11151d,
    roughness: 0.34,
    metalness: 0.72,
  });

  const copperAccent = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.28,
    metalness: 0.85,
  });

  const cobaltAccent = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.32,
    metalness: 0.4,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
  });

  const rubberFoot = new THREE.MeshStandardMaterial({
    color: 0x0b0e13,
    roughness: 0.9,
    metalness: 0.04,
  });

  const lidarDome = new THREE.MeshPhysicalMaterial({
    color: 0x0a1019,
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.82,
  });

  const computePcb = new THREE.MeshStandardMaterial({
    color: 0x0f5132,
    roughness: 0.45,
    metalness: 0.28,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x7dd3fc,
    emissiveIntensity: 1.4,
    roughness: 0.18,
    metalness: 0.1,
  });

  const lidarBeamMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  return {
    carbonBody,
    titaniumShell,
    darkAnodized,
    copperAccent,
    cobaltAccent,
    rubberFoot,
    lidarDome,
    computePcb,
    headlightMat,
    lidarBeamMat,
  };
}

function registerPartMesh(
  mesh: THREE.Mesh,
  partKey: string,
  partMeshes: Map<string, THREE.Mesh[]>,
  clickables: THREE.Object3D[],
) {
  mesh.userData.partKey = partKey;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // Clone material per part group? No, we assign cloned material lazily or on selection;
  // Actually cloning lightweight standard materials per part key keeps selection highlight clean!
  const list = partMeshes.get(partKey) ?? [];
  list.push(mesh);
  partMeshes.set(partKey, list);
  clickables.push(mesh);
}

function createRoundedBoxShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

export function buildGo2Rig(): RobotRig {
  const mats = createMaterialLibrary();
  const root = new THREE.Group();
  const clickables: THREE.Object3D[] = [];
  const partMeshes = new Map<string, THREE.Mesh[]>();
  const explodeTargets: RobotRig['explodeTargets'] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = Object.values(mats);

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  const trackMat = (m: THREE.Material): THREE.Material => {
    const cloned = m.clone();
    materials.push(cloned);
    return cloned;
  };

  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.36, 0);
  root.add(bodyGroup);

  // 1. Main Chassis Frame (Beveled Extrude)
  const chassisGroup = new THREE.Group();
  bodyGroup.add(chassisGroup);

  const bodyShape = createRoundedBoxShape(0.21, 0.44, 0.036);
  const bodyGeo = trackGeo(
    new THREE.ExtrudeGeometry(bodyShape, {
      depth: 0.095,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 3,
    }),
  );
  bodyGeo.center();
  bodyGeo.rotateX(Math.PI / 2);
  const chassisMesh = new THREE.Mesh(bodyGeo, trackMat(mats.carbonBody));
  registerPartMesh(chassisMesh, 'chassis_frame', partMeshes, clickables);
  chassisGroup.add(chassisMesh);

  // Top Titanium Armor Deck (lifts up on explode)
  const deckGroup = new THREE.Group();
  deckGroup.position.set(0, 0.062, 0);
  bodyGroup.add(deckGroup);
  explodeTargets.push({
    obj: deckGroup,
    basePos: deckGroup.position.clone(),
    delta: new THREE.Vector3(0, 0.16, 0),
  });

  const deckShape = createRoundedBoxShape(0.18, 0.38, 0.025);
  const deckGeo = trackGeo(
    new THREE.ExtrudeGeometry(deckShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 2,
    }),
  );
  deckGeo.center();
  deckGeo.rotateX(Math.PI / 2);
  const deckMesh = new THREE.Mesh(deckGeo, trackMat(mats.titaniumShell));
  registerPartMesh(deckMesh, 'chassis_frame', partMeshes, clickables);
  deckGroup.add(deckMesh);

  // Rear anodized grab handle
  const handleGeo = trackGeo(new THREE.TorusGeometry(0.055, 0.008, 10, 24, Math.PI));
  handleGeo.rotateY(Math.PI / 2);
  handleGeo.rotateX(Math.PI / 2);
  const handleMesh = new THREE.Mesh(handleGeo, trackMat(mats.darkAnodized));
  handleMesh.position.set(0, 0.01, -0.22);
  registerPartMesh(handleMesh, 'chassis_frame', partMeshes, clickables);
  deckGroup.add(handleMesh);

  // 2. Internal Compute Core (Jetson Orin NX + Heatsink, visible on explode)
  const computeGroup = new THREE.Group();
  computeGroup.position.set(0, 0.028, 0.02);
  bodyGroup.add(computeGroup);
  explodeTargets.push({
    obj: computeGroup,
    basePos: computeGroup.position.clone(),
    delta: new THREE.Vector3(0, 0.085, 0),
  });

  const pcbGeo = trackGeo(new THREE.BoxGeometry(0.13, 0.012, 0.17));
  const pcbMesh = new THREE.Mesh(pcbGeo, trackMat(mats.computePcb));
  registerPartMesh(pcbMesh, 'compute_core', partMeshes, clickables);
  computeGroup.add(pcbMesh);

  const finGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.016, 0.11));
  const heatsinkMesh = new THREE.Mesh(finGeo, trackMat(mats.copperAccent));
  heatsinkMesh.position.set(0, 0.014, 0);
  registerPartMesh(heatsinkMesh, 'compute_core', partMeshes, clickables);
  computeGroup.add(heatsinkMesh);

  // 3. Underside 8S Smart Battery Pack (drops down on explode)
  const batteryGroup = new THREE.Group();
  batteryGroup.position.set(0, -0.055, -0.01);
  bodyGroup.add(batteryGroup);
  explodeTargets.push({
    obj: batteryGroup,
    basePos: batteryGroup.position.clone(),
    delta: new THREE.Vector3(0, -0.14, 0),
  });

  const batGeo = trackGeo(new THREE.BoxGeometry(0.13, 0.048, 0.24));
  const batMesh = new THREE.Mesh(batGeo, trackMat(mats.darkAnodized));
  registerPartMesh(batMesh, 'battery_pack', partMeshes, clickables);
  batteryGroup.add(batMesh);

  const batStripGeo = trackGeo(new THREE.BoxGeometry(0.134, 0.008, 0.06));
  const batStrip = new THREE.Mesh(batStripGeo, trackMat(mats.cobaltAccent));
  batStrip.position.set(0, -0.008, 0.04);
  registerPartMesh(batStrip, 'battery_pack', partMeshes, clickables);
  batteryGroup.add(batStrip);

  // 4. Front Head Camera + LED Matrix Bar
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.01, 0.245);
  bodyGroup.add(headGroup);
  explodeTargets.push({
    obj: headGroup,
    basePos: headGroup.position.clone(),
    delta: new THREE.Vector3(0, 0.03, 0.11),
  });

  const faceGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.072, 0.045));
  const faceMesh = new THREE.Mesh(faceGeo, trackMat(mats.darkAnodized));
  registerPartMesh(faceMesh, 'head_camera', partMeshes, clickables);
  headGroup.add(faceMesh);

  const lensGeo = trackGeo(new THREE.CylinderGeometry(0.017, 0.017, 0.018, 20));
  lensGeo.rotateX(Math.PI / 2);
  const lensMesh = new THREE.Mesh(lensGeo, trackMat(mats.lidarDome));
  lensMesh.position.set(0, 0.008, 0.022);
  registerPartMesh(lensMesh, 'head_camera', partMeshes, clickables);
  headGroup.add(lensMesh);

  const ledGeo = trackGeo(new THREE.BoxGeometry(0.125, 0.011, 0.008));
  const ledMesh = new THREE.Mesh(ledGeo, mats.headlightMat);
  ledMesh.position.set(0, -0.018, 0.024);
  registerPartMesh(ledMesh, 'head_camera', partMeshes, clickables);
  headGroup.add(ledMesh);

  // 5. Unitree 4D LiDAR L1 Nose Dome
  const lidarGroup = new THREE.Group();
  lidarGroup.position.set(0, -0.015, 0.282);
  bodyGroup.add(lidarGroup);
  explodeTargets.push({
    obj: lidarGroup,
    basePos: lidarGroup.position.clone(),
    delta: new THREE.Vector3(0, 0.05, 0.17),
  });

  const lidarCollarGeo = trackGeo(new THREE.CylinderGeometry(0.038, 0.042, 0.024, 28));
  lidarCollarGeo.rotateX(Math.PI / 2);
  const lidarCollar = new THREE.Mesh(lidarCollarGeo, trackMat(mats.titaniumShell));
  registerPartMesh(lidarCollar, 'lidar_l1', partMeshes, clickables);
  lidarGroup.add(lidarCollar);

  const lidarSpinner = new THREE.Group();
  lidarSpinner.position.set(0, 0, 0.014);
  lidarGroup.add(lidarSpinner);

  const mirrorGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.014, 0.018));
  const mirrorMesh = new THREE.Mesh(mirrorGeo, trackMat(mats.copperAccent));
  registerPartMesh(mirrorMesh, 'lidar_l1', partMeshes, clickables);
  lidarSpinner.add(mirrorMesh);

  const domeGeo = trackGeo(new THREE.SphereGeometry(0.037, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.55));
  domeGeo.rotateX(Math.PI / 2);
  const domeMesh = new THREE.Mesh(domeGeo, trackMat(mats.lidarDome));
  domeMesh.position.set(0, 0, 0.008);
  registerPartMesh(domeMesh, 'lidar_l1', partMeshes, clickables);
  lidarGroup.add(domeMesh);

  // Subtle 4D LiDAR scan cone
  const beamGeo = trackGeo(new THREE.ConeGeometry(0.45, 0.9, 32, 1, true));
  beamGeo.translate(0, -0.45, 0);
  beamGeo.rotateX(-Math.PI / 2);
  const lidarBeam = new THREE.Mesh(beamGeo, mats.lidarBeamMat);
  lidarBeam.position.set(0, 0, 0.02);
  lidarGroup.add(lidarBeam);

  // 6. 4 Articulated Legs (12 M8010-6 Actuators)
  const legConfigs: Array<{ code: 'FL' | 'FR' | 'RL' | 'RR'; x: number; z: number; side: number }> = [
    { code: 'FL', x: 0.118, z: 0.185, side: 1 },
    { code: 'FR', x: -0.118, z: 0.185, side: -1 },
    { code: 'RL', x: 0.118, z: -0.185, side: 1 },
    { code: 'RR', x: -0.118, z: -0.185, side: -1 },
  ];

  const go2Legs = {} as NonNullable<RobotRig['go2Legs']>;

  for (const cfg of legConfigs) {
    const hipGroup = new THREE.Group();
    hipGroup.position.set(cfg.x, -0.01, cfg.z);
    bodyGroup.add(hipGroup);
    explodeTargets.push({
      obj: hipGroup,
      basePos: hipGroup.position.clone(),
      delta: new THREE.Vector3(cfg.side * 0.11, 0, cfg.z > 0 ? 0.04 : -0.04),
    });

    // Hip actuator cylinder
    const hipDrumGeo = trackGeo(new THREE.CylinderGeometry(0.044, 0.044, 0.056, 24));
    hipDrumGeo.rotateX(Math.PI / 2);
    const hipDrum = new THREE.Mesh(hipDrumGeo, trackMat(mats.titaniumShell));
    registerPartMesh(hipDrum, `${cfg.code}_hip`, partMeshes, clickables);
    hipGroup.add(hipDrum);

    const hipRingGeo = trackGeo(new THREE.TorusGeometry(0.036, 0.004, 8, 24));
    const hipRing = new THREE.Mesh(hipRingGeo, trackMat(mats.cobaltAccent));
    hipRing.position.set(0, 0, cfg.z > 0 ? 0.029 : -0.029);
    registerPartMesh(hipRing, `${cfg.code}_hip`, partMeshes, clickables);
    hipGroup.add(hipRing);

    // Thigh pivot
    const thighGroup = new THREE.Group();
    thighGroup.position.set(cfg.side * 0.055, 0, 0);
    hipGroup.add(thighGroup);

    const thighServoGeo = trackGeo(new THREE.CylinderGeometry(0.046, 0.046, 0.05, 24));
    thighServoGeo.rotateZ(Math.PI / 2);
    const thighServo = new THREE.Mesh(thighServoGeo, trackMat(mats.darkAnodized));
    registerPartMesh(thighServo, `${cfg.code}_thigh`, partMeshes, clickables);
    thighGroup.add(thighServo);

    const thighBarGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.21, 0.048));
    const thighBar = new THREE.Mesh(thighBarGeo, trackMat(mats.carbonBody));
    thighBar.position.set(cfg.side * 0.012, -0.105, 0);
    registerPartMesh(thighBar, `${cfg.code}_thigh`, partMeshes, clickables);
    thighGroup.add(thighBar);

    const thighTrimGeo = trackGeo(new THREE.BoxGeometry(0.008, 0.16, 0.026));
    const thighTrim = new THREE.Mesh(thighTrimGeo, trackMat(mats.titaniumShell));
    thighTrim.position.set(cfg.side * 0.029, -0.105, 0);
    registerPartMesh(thighTrim, `${cfg.code}_thigh`, partMeshes, clickables);
    thighGroup.add(thighTrim);

    // Knee pivot
    const kneeGroup = new THREE.Group();
    kneeGroup.position.set(cfg.side * 0.012, -0.21, 0);
    thighGroup.add(kneeGroup);

    const kneeJointGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.044, 20));
    kneeJointGeo.rotateZ(Math.PI / 2);
    const kneeJoint = new THREE.Mesh(kneeJointGeo, trackMat(mats.titaniumShell));
    registerPartMesh(kneeJoint, `${cfg.code}_knee`, partMeshes, clickables);
    kneeGroup.add(kneeJoint);

    const calfGeo = trackGeo(new THREE.CylinderGeometry(0.019, 0.013, 0.21, 16));
    const calfMesh = new THREE.Mesh(calfGeo, trackMat(mats.darkAnodized));
    calfMesh.position.set(0, -0.105, 0);
    registerPartMesh(calfMesh, `${cfg.code}_knee`, partMeshes, clickables);
    kneeGroup.add(calfMesh);

    const footGeo = trackGeo(new THREE.SphereGeometry(0.024, 20, 16));
    const footMesh = new THREE.Mesh(footGeo, trackMat(mats.rubberFoot));
    footMesh.position.set(0, -0.215, 0);
    registerPartMesh(footMesh, `${cfg.code}_knee`, partMeshes, clickables);
    kneeGroup.add(footMesh);

    go2Legs[cfg.code] = { hip: hipGroup, thigh: thighGroup, knee: kneeGroup };
  }

  return {
    root,
    clickables,
    partMeshes,
    lidarSpinner,
    lidarBeam,
    headlightMat: mats.headlightMat,
    explodeTargets,
    bodyGroup,
    go2Legs,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export function buildG1Rig(): RobotRig {
  const mats = createMaterialLibrary();
  const pearlArmor = new THREE.MeshPhysicalMaterial({
    color: 0xc5cedb,
    roughness: 0.24,
    metalness: 0.65,
    clearcoat: 0.55,
    clearcoatRoughness: 0.16,
  });
  const smokedGlass = new THREE.MeshPhysicalMaterial({
    color: 0x05080f,
    roughness: 0.05,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.9,
  });

  const root = new THREE.Group();
  const clickables: THREE.Object3D[] = [];
  const partMeshes = new Map<string, THREE.Mesh[]>();
  const explodeTargets: RobotRig['explodeTargets'] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [...Object.values(mats), pearlArmor, smokedGlass];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = (m: THREE.Material): THREE.Material => {
    const cloned = m.clone();
    materials.push(cloned);
    return cloned;
  };

  // Root pelvis pivot at 0.68m above ground so feet touch y = 0.00m
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.68, 0);
  root.add(bodyGroup);

  // 1. Pelvis & 3-DoF Waist Actuator (g1_waist)
  const waist = new THREE.Group();
  bodyGroup.add(waist);

  const pelvisCoreGeo = trackGeo(new THREE.BoxGeometry(0.21, 0.082, 0.135));
  const pelvisCore = new THREE.Mesh(pelvisCoreGeo, trackMat(mats.darkAnodized));
  registerPartMesh(pelvisCore, 'g1_waist', partMeshes, clickables);
  waist.add(pelvisCore);

  const pelvisShellShape = createRoundedBoxShape(0.23, 0.072, 0.025);
  const pelvisShellGeo = trackGeo(
    new THREE.ExtrudeGeometry(pelvisShellShape, {
      depth: 0.145,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    }),
  );
  pelvisShellGeo.center();
  const pelvisShell = new THREE.Mesh(pelvisShellGeo, trackMat(pearlArmor));
  pelvisShell.position.set(0, 0.005, 0);
  registerPartMesh(pelvisShell, 'g1_waist', partMeshes, clickables);
  waist.add(pelvisShell);

  // Exposed hollow-shaft waist actuator column
  const waistDrum = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.062, 0.068, 0.078, 28)),
    trackMat(mats.darkAnodized),
  );
  waistDrum.position.set(0, 0.078, 0);
  registerPartMesh(waistDrum, 'g1_waist', partMeshes, clickables);
  waist.add(waistDrum);

  const waistEncoderRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.064, 0.006, 10, 32)),
    trackMat(mats.copperAccent),
  );
  waistEncoderRing.rotation.x = Math.PI / 2;
  waistEncoderRing.position.set(0, 0.085, 0);
  registerPartMesh(waistEncoderRing, 'g1_waist', partMeshes, clickables);
  waist.add(waistEncoderRing);

  // 2. Sculpted Thoracic Torso & Internal Compute Core (g1_torso_compute)
  const torso = new THREE.Group();
  torso.position.set(0, 0.25, 0);
  waist.add(torso);
  explodeTargets.push({
    obj: torso,
    basePos: torso.position.clone(),
    delta: new THREE.Vector3(0, 0.09, 0),
  });

  // Inner carbon spine chassis
  const spineGeo = trackGeo(new THREE.BoxGeometry(0.21, 0.26, 0.125));
  const spineMesh = new THREE.Mesh(spineGeo, trackMat(mats.carbonBody));
  registerPartMesh(spineMesh, 'g1_torso_compute', partMeshes, clickables);
  torso.add(spineMesh);

  // Internal Orin Compute PCB (visible during exploded view)
  const internalCompute = new THREE.Group();
  internalCompute.position.set(0, 0.01, 0.02);
  torso.add(internalCompute);
  const pcbMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.14, 0.16, 0.022)),
    trackMat(mats.computePcb),
  );
  registerPartMesh(pcbMesh, 'g1_torso_compute', partMeshes, clickables);
  internalCompute.add(pcbMesh);

  // Split Pearl-Titanium Chest Armor Plates (Left & Right halves separate forward/outward on explode)
  const buildChestPlate = (side: 1 | -1) => {
    const plateGroup = new THREE.Group();
    plateGroup.position.set(side * 0.068, 0.018, 0.056);
    torso.add(plateGroup);
    explodeTargets.push({
      obj: plateGroup,
      basePos: plateGroup.position.clone(),
      delta: new THREE.Vector3(side * 0.075, 0.01, 0.11),
    });

    const plateShape = createRoundedBoxShape(0.122, 0.225, 0.024);
    const plateGeo = trackGeo(
      new THREE.ExtrudeGeometry(plateShape, {
        depth: 0.042,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 3,
      }),
    );
    plateGeo.center();
    const plateMesh = new THREE.Mesh(plateGeo, trackMat(pearlArmor));
    plateMesh.rotation.y = side * -0.14;
    registerPartMesh(plateMesh, 'g1_torso_compute', partMeshes, clickables);
    plateGroup.add(plateMesh);
  };
  buildChestPlate(1);
  buildChestPlate(-1);

  // Center Sternum Crest + Status Light Bar
  const sternumGroup = new THREE.Group();
  sternumGroup.position.set(0, 0.01, 0.078);
  torso.add(sternumGroup);
  explodeTargets.push({
    obj: sternumGroup,
    basePos: sternumGroup.position.clone(),
    delta: new THREE.Vector3(0, 0.02, 0.15),
  });

  const sternumCrest = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.046, 0.18, 0.025)),
    trackMat(mats.darkAnodized),
  );
  registerPartMesh(sternumCrest, 'g1_torso_compute', partMeshes, clickables);
  sternumGroup.add(sternumCrest);

  const sternumLed = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.008, 0.11, 0.008)),
    trackMat(mats.cobaltAccent),
  );
  sternumLed.position.set(0, 0.01, 0.014);
  registerPartMesh(sternumLed, 'g1_torso_compute', partMeshes, clickables);
  sternumGroup.add(sternumLed);

  // Clavicle collar shoulders bridge
  const collarBridge = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.32, 0.042, 0.13)),
    trackMat(mats.darkAnodized),
  );
  collarBridge.position.set(0, 0.135, 0);
  registerPartMesh(collarBridge, 'g1_torso_compute', partMeshes, clickables);
  torso.add(collarBridge);

  // 3. Contoured Rear 13S Quick-Swap Battery Pack (g1_battery)
  const batGroup = new THREE.Group();
  batGroup.position.set(0, 0.005, -0.105);
  torso.add(batGroup);
  explodeTargets.push({
    obj: batGroup,
    basePos: batGroup.position.clone(),
    delta: new THREE.Vector3(0, 0, -0.17),
  });

  const batShape = createRoundedBoxShape(0.17, 0.22, 0.028);
  const batGeo = trackGeo(
    new THREE.ExtrudeGeometry(batShape, {
      depth: 0.068,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 2,
    }),
  );
  batGeo.center();
  const batMesh = new THREE.Mesh(batGeo, trackMat(mats.carbonBody));
  registerPartMesh(batMesh, 'g1_battery', partMeshes, clickables);
  batGroup.add(batMesh);

  const batPlate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.135, 0.15, 0.014)),
    trackMat(pearlArmor),
  );
  batPlate.position.set(0, -0.01, -0.04);
  registerPartMesh(batPlate, 'g1_battery', partMeshes, clickables);
  batGroup.add(batPlate);

  const batStrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.085, 0.01, 0.01)),
    trackMat(mats.cobaltAccent),
  );
  batStrip.position.set(0, 0.082, -0.04);
  registerPartMesh(batStrip, 'g1_battery', partMeshes, clickables);
  batGroup.add(batStrip);

  // 4. Sculpted Head + Smoked Visor + Dual Stereo Eyes + Livox MID-360 (g1_head_sensor)
  const head = new THREE.Group();
  head.position.set(0, 0.245, 0.008);
  torso.add(head);
  explodeTargets.push({
    obj: head,
    basePos: head.position.clone(),
    delta: new THREE.Vector3(0, 0.14, 0),
  });

  // Neck 2-DoF column
  const neckCol = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.04, 0.07, 20)),
    trackMat(mats.titaniumShell),
  );
  neckCol.position.set(0, -0.068, 0);
  registerPartMesh(neckCol, 'g1_head_sensor', partMeshes, clickables);
  head.add(neckCol);

  // Helmet rear shell
  const helmetGeo = trackGeo(new THREE.SphereGeometry(0.084, 28, 22));
  helmetGeo.scale(0.88, 1.04, 1.06);
  const helmetMesh = new THREE.Mesh(helmetGeo, trackMat(mats.darkAnodized));
  registerPartMesh(helmetMesh, 'g1_head_sensor', partMeshes, clickables);
  head.add(helmetMesh);

  // Smoked Glass Full-Face Curved Visor
  const visorShieldGeo = trackGeo(new THREE.SphereGeometry(0.081, 28, 22, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.18, Math.PI * 0.62));
  visorShieldGeo.rotateY(Math.PI / 2);
  visorShieldGeo.scale(0.89, 1.03, 1.07);
  const visorShield = new THREE.Mesh(visorShieldGeo, trackMat(smokedGlass));
  visorShield.position.set(0, 0.0, 0.008);
  registerPartMesh(visorShield, 'g1_head_sensor', partMeshes, clickables);
  head.add(visorShield);

  // Dual Glowing Stereo Optical Eyes behind smoked glass
  const eyeGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.01, 16));
  eyeGeo.rotateX(Math.PI / 2);
  const eyeL = new THREE.Mesh(eyeGeo, mats.headlightMat);
  eyeL.position.set(0.025, 0.008, 0.078);
  registerPartMesh(eyeL, 'g1_head_sensor', partMeshes, clickables);
  head.add(eyeL);

  const eyeR = new THREE.Mesh(eyeGeo, mats.headlightMat);
  eyeR.position.set(-0.025, 0.008, 0.078);
  registerPartMesh(eyeR, 'g1_head_sensor', partMeshes, clickables);
  head.add(eyeR);

  // Chin RealSense D435i Depth Camera Window
  const depthBar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.056, 0.016, 0.018)),
    trackMat(mats.titaniumShell),
  );
  depthBar.position.set(0, -0.044, 0.07);
  registerPartMesh(depthBar, 'g1_head_sensor', partMeshes, clickables);
  head.add(depthBar);

  // Top Livox MID-360 3D LiDAR Turret
  const lidarBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.038, 0.043, 0.016, 26)),
    trackMat(mats.titaniumShell),
  );
  lidarBase.position.set(0, 0.088, -0.004);
  registerPartMesh(lidarBase, 'g1_head_sensor', partMeshes, clickables);
  head.add(lidarBase);

  const lidarPuck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.036, 0.038, 0.032, 26)),
    trackMat(mats.lidarDome),
  );
  lidarPuck.position.set(0, 0.11, -0.004);
  registerPartMesh(lidarPuck, 'g1_head_sensor', partMeshes, clickables);
  head.add(lidarPuck);

  const lidarSpinner = new THREE.Group();
  lidarSpinner.position.set(0, 0.11, -0.004);
  head.add(lidarSpinner);
  const mirrorCore = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.034, 0.014, 0.014)),
    trackMat(mats.copperAccent),
  );
  registerPartMesh(mirrorCore, 'g1_head_sensor', partMeshes, clickables);
  lidarSpinner.add(mirrorCore);

  const beamGeo = trackGeo(new THREE.CylinderGeometry(0.75, 0.1, 0.28, 36, 1, true));
  const lidarBeam = new THREE.Mesh(beamGeo, mats.lidarBeamMat);
  lidarBeam.position.set(0, 0.11, -0.004);
  head.add(lidarBeam);

  // 5. 5-DoF Arms + Iconic Shoulder Pods + Dex3-1 Three-Fingered Hands
  const buildArm = (side: 1 | -1, partKey: string) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.205, 0.105, 0);
    torso.add(arm);
    explodeTargets.push({
      obj: arm,
      basePos: arm.position.clone(),
      delta: new THREE.Vector3(side * 0.16, 0.02, 0),
    });

    // Iconic G1 cylindrical/domed shoulder actuator pod
    const shoulderDrum = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.068, 24)),
      trackMat(mats.darkAnodized),
    );
    shoulderDrum.rotation.z = Math.PI / 2;
    registerPartMesh(shoulderDrum, partKey, partMeshes, clickables);
    arm.add(shoulderDrum);

    const shoulderCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.044, 0.048, 0.02, 24)),
      trackMat(pearlArmor),
    );
    shoulderCap.rotation.z = Math.PI / 2;
    shoulderCap.position.set(side * 0.036, 0, 0);
    registerPartMesh(shoulderCap, partKey, partMeshes, clickables);
    arm.add(shoulderCap);

    // Sculpted Upper Arm
    const upperFrame = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.027, 0.22, 18)),
      trackMat(mats.carbonBody),
    );
    upperFrame.position.set(side * 0.014, -0.12, 0);
    registerPartMesh(upperFrame, partKey, partMeshes, clickables);
    arm.add(upperFrame);

    const upperArmor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.022, 0.17, 0.046)),
      trackMat(pearlArmor),
    );
    upperArmor.position.set(side * 0.032, -0.12, 0);
    registerPartMesh(upperArmor, partKey, partMeshes, clickables);
    arm.add(upperArmor);

    // Forearm & Elbow Joint
    const forearm = new THREE.Group();
    forearm.position.set(side * 0.014, -0.235, 0);
    arm.add(forearm);

    const elbowDrum = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.052, 20)),
      trackMat(mats.titaniumShell),
    );
    elbowDrum.rotation.z = Math.PI / 2;
    registerPartMesh(elbowDrum, partKey, partMeshes, clickables);
    forearm.add(elbowDrum);

    const lowerArm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.028, 0.021, 0.205, 18)),
      trackMat(mats.darkAnodized),
    );
    lowerArm.position.set(0, -0.105, 0);
    registerPartMesh(lowerArm, partKey, partMeshes, clickables);
    forearm.add(lowerArm);

    const forearmArmor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.02, 0.145, 0.038)),
      trackMat(pearlArmor),
    );
    forearmArmor.position.set(side * 0.016, -0.102, 0);
    registerPartMesh(forearmArmor, partKey, partMeshes, clickables);
    forearm.add(forearmArmor);

    // Dex3-1 Three-Fingered Force-Controlled Dexterous Hand
    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.222, 0);
    forearm.add(handGroup);

    const wristCollar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.02, 0.022, 0.018, 16)),
      trackMat(mats.titaniumShell),
    );
    registerPartMesh(wristCollar, partKey, partMeshes, clickables);
    handGroup.add(wristCollar);

    const palm = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.028, 0.052, 0.044)),
      trackMat(mats.darkAnodized),
    );
    palm.position.set(0, -0.032, 0);
    registerPartMesh(palm, partKey, partMeshes, clickables);
    handGroup.add(palm);

    // Opposable thumb + 2 dexterous fingers
    const fingerGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.005, 0.038, 10));
    const thumb = new THREE.Mesh(fingerGeo, trackMat(mats.titaniumShell));
    thumb.position.set(-side * 0.012, -0.045, 0.026);
    thumb.rotation.x = 0.45;
    registerPartMesh(thumb, partKey, partMeshes, clickables);
    handGroup.add(thumb);

    const finger1 = new THREE.Mesh(fingerGeo, trackMat(mats.titaniumShell));
    finger1.position.set(0, -0.072, 0.013);
    finger1.rotation.z = -side * 0.15;
    registerPartMesh(finger1, partKey, partMeshes, clickables);
    handGroup.add(finger1);

    const finger2 = new THREE.Mesh(fingerGeo, trackMat(mats.titaniumShell));
    finger2.position.set(0, -0.072, -0.013);
    finger2.rotation.z = -side * 0.15;
    registerPartMesh(finger2, partKey, partMeshes, clickables);
    handGroup.add(finger2);

    return { arm, forearm };
  };

  const leftArm = buildArm(1, 'g1_arm_left');
  const rightArm = buildArm(-1, 'g1_arm_right');

  // 6. High-Torque 6-DoF Legs with 120 N·m Knee Drums & Parallel 2-DoF Ankles
  const buildLeg = (side: 1 | -1, partKey: string) => {
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.102, -0.055, 0);
    waist.add(thigh);
    explodeTargets.push({
      obj: thigh,
      basePos: thigh.position.clone(),
      delta: new THREE.Vector3(side * 0.11, -0.07, 0),
    });

    // Hip actuator housing
    const hipPod = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.068, 22)),
      trackMat(mats.darkAnodized),
    );
    hipPod.rotation.x = Math.PI / 2;
    registerPartMesh(hipPod, partKey, partMeshes, clickables);
    thigh.add(hipPod);

    // Sculpted Thigh Structural Beam + Pearl-Titanium Outer Fairing
    const thighBeam = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.046, 0.036, 0.295, 20)),
      trackMat(mats.carbonBody),
    );
    thighBeam.position.set(0, -0.155, 0);
    registerPartMesh(thighBeam, partKey, partMeshes, clickables);
    thigh.add(thighBeam);

    const thighArmor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.03, 0.23, 0.088)),
      trackMat(pearlArmor),
    );
    thighArmor.position.set(side * 0.032, -0.15, 0.008);
    registerPartMesh(thighArmor, partKey, partMeshes, clickables);
    thigh.add(thighArmor);

    // 120 N·m Knee Joint Drum
    const knee = new THREE.Group();
    knee.position.set(0, -0.31, 0);
    thigh.add(knee);

    const kneeDrum = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.076, 26)),
      trackMat(mats.darkAnodized),
    );
    kneeDrum.rotation.z = Math.PI / 2;
    registerPartMesh(kneeDrum, partKey, partMeshes, clickables);
    knee.add(kneeDrum);

    const kneeTorqueRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.04, 0.0055, 10, 28)),
      trackMat(mats.copperAccent),
    );
    kneeTorqueRing.rotation.y = Math.PI / 2;
    kneeTorqueRing.position.set(side * 0.039, 0, 0);
    registerPartMesh(kneeTorqueRing, partKey, partMeshes, clickables);
    knee.add(kneeTorqueRing);

    // Tapered Shin Armor + Twin Rear Parallel Ankle Linkage Pushrods
    const shinMain = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.036, 0.024, 0.27, 20)),
      trackMat(mats.darkAnodized),
    );
    shinMain.position.set(0, -0.145, 0);
    registerPartMesh(shinMain, partKey, partMeshes, clickables);
    knee.add(shinMain);

    const shinFrontArmor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.056, 0.21, 0.024)),
      trackMat(pearlArmor),
    );
    shinFrontArmor.position.set(0, -0.135, 0.028);
    registerPartMesh(shinFrontArmor, partKey, partMeshes, clickables);
    knee.add(shinFrontArmor);

    const pushrodGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.23, 10));
    const rodL = new THREE.Mesh(pushrodGeo, trackMat(mats.titaniumShell));
    rodL.position.set(0.018, -0.155, -0.028);
    registerPartMesh(rodL, partKey, partMeshes, clickables);
    knee.add(rodL);

    const rodR = new THREE.Mesh(pushrodGeo, trackMat(mats.titaniumShell));
    rodR.position.set(-0.018, -0.155, -0.028);
    registerPartMesh(rodR, partKey, partMeshes, clickables);
    knee.add(rodR);

    // 2-DoF Ankle & Bipedal Foot Sole (bottom sits flush at y = 0.00m)
    const ankle = new THREE.Group();
    ankle.position.set(0, -0.285, 0);
    knee.add(ankle);

    const ankleJoint = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.026, 18, 14)),
      trackMat(mats.titaniumShell),
    );
    registerPartMesh(ankleJoint, partKey, partMeshes, clickables);
    ankle.add(ankleJoint);

    const footUpper = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.082, 0.018, 0.165)),
      trackMat(mats.titaniumShell),
    );
    footUpper.position.set(0, -0.01, 0.032);
    registerPartMesh(footUpper, partKey, partMeshes, clickables);
    ankle.add(footUpper);

    const footRubberSole = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.088, 0.014, 0.185)),
      trackMat(mats.rubberFoot),
    );
    footRubberSole.position.set(0, -0.023, 0.034);
    registerPartMesh(footRubberSole, partKey, partMeshes, clickables);
    ankle.add(footRubberSole);

    return { thigh, knee, ankle };
  };

  const leftLeg = buildLeg(1, 'g1_leg_left');
  const rightLeg = buildLeg(-1, 'g1_leg_right');

  return {
    root,
    clickables,
    partMeshes,
    lidarSpinner,
    lidarBeam,
    headlightMat: mats.headlightMat,
    explodeTargets,
    bodyGroup,
    g1Parts: {
      waist,
      torso,
      head,
      armL: leftArm.arm,
      forearmL: leftArm.forearm,
      armR: rightArm.arm,
      forearmR: rightArm.forearm,
      thighL: leftLeg.thigh,
      kneeL: leftLeg.knee,
      ankleL: leftLeg.ankle,
      thighR: rightLeg.thigh,
      kneeR: rightLeg.knee,
      ankleR: rightLeg.ankle,
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export function updateRobotKinematics(
  rig: RobotRig,
  modelId: RobotModelId,
  posture: RobotPosture,
  explodedFactor: number,
  joints: RobotJoint[],
  velocity: VelocityInput,
  elapsed: number,
  delta: number,
): void {
  const damp = (curr: number, target: number, lambda = 8) => THREE.MathUtils.damp(curr, target, lambda, delta);

  // Exploded view damping
  for (const item of rig.explodeTargets) {
    const tx = item.basePos.x + item.delta.x * explodedFactor;
    const ty = item.basePos.y + item.delta.y * explodedFactor;
    const tz = item.basePos.z + item.delta.z * explodedFactor;
    item.obj.position.set(
      damp(item.obj.position.x, tx, 9),
      damp(item.obj.position.y, ty, 9),
      damp(item.obj.position.z, tz, 9),
    );
  }

  // LiDAR spin
  if (rig.lidarSpinner) {
    if (modelId === 'g1-edu-01') {
      rig.lidarSpinner.rotation.y += delta * 14;
    } else {
      rig.lidarSpinner.rotation.z += delta * 14;
    }
  }

  const moveMag = Math.min(1, Math.hypot(velocity.vx, velocity.vy, velocity.vyaw));
  const effectivePosture: RobotPosture = moveMag > 0.08 && posture !== 'estop' ? 'trot' : posture;

  if (modelId === 'go2-pro-01' && rig.go2Legs) {
    const legs = rig.go2Legs;
    const jointMap = new Map(joints.map((j) => [j.partKey, j.currentAngleDeg]));

    let targetBodyY = 0.36;
    let targetBodyPitch = 0;
    let targetBodyRoll = 0;

    if (effectivePosture === 'crouch' || effectivePosture === 'estop') {
      targetBodyY = 0.16;
    } else if (effectivePosture === 'stretch') {
      targetBodyY = 0.28;
      targetBodyPitch = 0.22;
    } else if (effectivePosture === 'greet') {
      targetBodyY = 0.36;
      targetBodyPitch = -0.14;
    } else if (effectivePosture === 'trot') {
      const freq = 7.5 + moveMag * 3.5;
      targetBodyY = 0.35 + Math.abs(Math.sin(elapsed * freq)) * 0.018;
      targetBodyPitch = -velocity.vx * 0.08;
      targetBodyRoll = velocity.vy * 0.06;
    } else if (effectivePosture === 'climb') {
      targetBodyY = 0.39 + Math.sin(elapsed * 4.5) * 0.02;
      targetBodyPitch = -0.06;
    }

    rig.bodyGroup.position.y = damp(rig.bodyGroup.position.y, targetBodyY, 8);
    rig.bodyGroup.rotation.x = damp(rig.bodyGroup.rotation.x, targetBodyPitch, 8);
    rig.bodyGroup.rotation.z = damp(rig.bodyGroup.rotation.z, targetBodyRoll, 8);

    const legCodes: Array<'FL' | 'FR' | 'RL' | 'RR'> = ['FL', 'FR', 'RL', 'RR'];
    for (const code of legCodes) {
      const leg = legs[code];
      const diagPhase = code === 'FL' || code === 'RR' ? 0 : Math.PI;

      let hipTarget = THREE.MathUtils.degToRad(jointMap.get(`${code}_hip`) ?? 0);
      let thighTarget = THREE.MathUtils.degToRad((jointMap.get(`${code}_thigh`) ?? 42) - 42);
      let kneeTarget = THREE.MathUtils.degToRad((jointMap.get(`${code}_knee`) ?? -84) + 84);

      let baseThigh = 0.56;
      let baseKnee = -1.12;

      if (effectivePosture === 'crouch' || effectivePosture === 'estop') {
        baseThigh = 1.25;
        baseKnee = -2.35;
      } else if (effectivePosture === 'stretch') {
        if (code === 'FL' || code === 'FR') {
          baseThigh = -0.25;
          baseKnee = -0.35;
        } else {
          baseThigh = 0.85;
          baseKnee = -1.45;
        }
      } else if (effectivePosture === 'greet' && code === 'FR') {
        baseThigh = -1.15;
        baseKnee = -0.55 + Math.sin(elapsed * 5.2) * 0.28;
        hipTarget = 0.14;
      } else if (effectivePosture === 'trot') {
        const freq = 7.5 + moveMag * 3.5;
        const swing = Math.sin(elapsed * freq + diagPhase) * (0.28 + moveMag * 0.22);
        const lift = Math.max(0, Math.cos(elapsed * freq + diagPhase)) * 0.35;
        baseThigh = 0.52 + swing;
        baseKnee = -1.08 - lift;
        hipTarget += velocity.vy * 0.12 * Math.sin(elapsed * freq + diagPhase);
      } else if (effectivePosture === 'climb') {
        const swing = Math.sin(elapsed * 4.5 + diagPhase) * 0.42;
        const lift = Math.max(0, Math.cos(elapsed * 4.5 + diagPhase)) * 0.52;
        baseThigh = 0.62 + swing;
        baseKnee = -1.24 - lift;
      } else {
        baseThigh += thighTarget * 0.7;
        baseKnee += kneeTarget * 0.7;
      }

      leg.hip.rotation.z = damp(leg.hip.rotation.z, hipTarget, 10);
      leg.thigh.rotation.x = damp(leg.thigh.rotation.x, baseThigh, 10);
      leg.knee.rotation.x = damp(leg.knee.rotation.x, baseKnee, 10);
    }
  } else if (modelId === 'g1-edu-01' && rig.g1Parts) {
    const g1 = rig.g1Parts;
    const jointMap = new Map(joints.map((j) => [j.partKey, j.currentAngleDeg]));

    let bodyY = 0.675;
    let bodyPitch = 0;
    let waistYaw = THREE.MathUtils.degToRad(jointMap.get('g1_waist') ?? 0);
    let headYaw = 0;
    let armLAngle = THREE.MathUtils.degToRad(jointMap.get('g1_arm_left') ?? 12) * 0.35;
    let armRAngle = THREE.MathUtils.degToRad(jointMap.get('g1_arm_right') ?? 12) * 0.35;
    let armLRoll = 0.09;
    let armRRoll = -0.09;
    let forearmL = -0.28;
    let forearmR = -0.28;

    // Slight athletic knee flexion for natural humanoid ready stance
    let legLAngle = -0.14;
    let kneeLAngle = 0.28;
    let ankleLAngle = -0.14;
    let legRAngle = -0.14;
    let kneeRAngle = 0.28;
    let ankleRAngle = -0.14;

    if (effectivePosture === 'crouch' || effectivePosture === 'estop') {
      bodyY = 0.50;
      bodyPitch = 0.12;
      legLAngle = -0.68;
      kneeLAngle = 1.24;
      ankleLAngle = -0.56;
      legRAngle = -0.68;
      kneeRAngle = 1.24;
      ankleRAngle = -0.56;
      armLAngle = -0.28;
      armRAngle = -0.28;
      forearmL = -0.65;
      forearmR = -0.65;
    } else if (effectivePosture === 'greet') {
      armRAngle = -1.95 + Math.sin(elapsed * 4.5) * 0.16;
      armRRoll = -0.35;
      forearmR = -0.82 + Math.sin(elapsed * 5.2) * 0.22;
      headYaw = -0.14;
      waistYaw += 0.08;
    } else if (effectivePosture === 'stretch') {
      const wave = Math.sin(elapsed * 2.2);
      waistYaw = wave * 0.28;
      armLAngle = -0.75 + wave * 0.32;
      armRAngle = -0.75 - wave * 0.32;
      armLRoll = 0.36;
      armRRoll = -0.36;
      forearmL = -0.65;
      forearmR = -0.65;
    } else if (effectivePosture === 'trot' || effectivePosture === 'climb') {
      const freq = effectivePosture === 'climb' ? 4.2 : 5.8 + moveMag * 2.6;
      const amp = effectivePosture === 'climb' ? 0.48 : 0.36 + moveMag * 0.14;
      const stride = Math.sin(elapsed * freq) * amp;
      bodyY = 0.665 + Math.abs(Math.cos(elapsed * freq)) * 0.028;
      bodyPitch = effectivePosture === 'climb' ? 0.14 : 0.05 + velocity.vx * 0.06;
      waistYaw += -stride * 0.22;

      legLAngle = stride - 0.12;
      kneeLAngle = Math.max(0.14, -stride * 0.95 + 0.32);
      ankleLAngle = -(legLAngle + kneeLAngle) * 0.65;

      legRAngle = -stride - 0.12;
      kneeRAngle = Math.max(0.14, stride * 0.95 + 0.32);
      ankleRAngle = -(legRAngle + kneeRAngle) * 0.65;

      armLAngle = -stride * 0.72;
      armRAngle = stride * 0.72;
      forearmL = -0.48;
      forearmR = -0.48;
    } else {
      // Subtle heroic active balance micro-sway
      bodyY = 0.675 + Math.sin(elapsed * 1.8) * 0.004;
      headYaw = Math.sin(elapsed * 0.8) * 0.05;
    }

    rig.bodyGroup.position.y = damp(rig.bodyGroup.position.y, bodyY, 8);
    rig.bodyGroup.rotation.x = damp(rig.bodyGroup.rotation.x, bodyPitch, 8);
    g1.waist.rotation.y = damp(g1.waist.rotation.y, waistYaw, 8);
    g1.head.rotation.y = damp(g1.head.rotation.y, headYaw, 6);
    g1.armL.rotation.x = damp(g1.armL.rotation.x, armLAngle, 8);
    g1.armL.rotation.z = damp(g1.armL.rotation.z, armLRoll, 8);
    g1.armR.rotation.x = damp(g1.armR.rotation.x, armRAngle, 8);
    g1.armR.rotation.z = damp(g1.armR.rotation.z, armRRoll, 8);
    g1.forearmL.rotation.x = damp(g1.forearmL.rotation.x, forearmL, 8);
    g1.forearmR.rotation.x = damp(g1.forearmR.rotation.x, forearmR, 8);
    g1.thighL.rotation.x = damp(g1.thighL.rotation.x, legLAngle, 8);
    g1.kneeL.rotation.x = damp(g1.kneeL.rotation.x, kneeLAngle, 8);
    g1.ankleL.rotation.x = damp(g1.ankleL.rotation.x, ankleLAngle, 8);
    g1.thighR.rotation.x = damp(g1.thighR.rotation.x, legRAngle, 8);
    g1.kneeR.rotation.x = damp(g1.kneeR.rotation.x, kneeRAngle, 8);
    g1.ankleR.rotation.x = damp(g1.ankleR.rotation.x, ankleRAngle, 8);
  }
}
