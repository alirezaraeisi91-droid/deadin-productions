import * as THREE from 'three';
import type { AABB, MonsterState } from './types';

export interface MonsterUpdateInput {
  dt: number;
  elapsed: number;
  playerPos: THREE.Vector3;
  playerCrouching: boolean;
  playerHiddenInCloset?: boolean;
  flashlightOn: boolean;
  playerNoise: number; // 0..1
  wallBoxes: AABB[];
  patrolSpeed?: number;
  chaseSpeed?: number;
  forceTarget?: THREE.Vector3 | null;
  onStep: (proximity: number) => void;
  onSpotted?: () => void;
  onCatch: () => void;
}

const _toPlayer = new THREE.Vector3();
const _toTarget = new THREE.Vector3();
const _searchTarget = new THREE.Vector3();
const _jsDir = new THREE.Vector3();
const _steerOffsets = [0, 0.55, -0.55, 1.05, -1.05, 1.55, -1.55, Math.PI];
const _searchOffsets: [number, number][] = [
  [0, 0],
  [1.8, 0.8],
  [-1.6, 1.2],
  [-1.5, -1.4],
  [1.4, -1.8],
];

function isPointBlocked(px: number, py: number, pz: number, margin: number, wallBoxes: AABB[]): boolean {
  const probeY = py + 1.0;
  for (let i = 0; i < wallBoxes.length; i++) {
    const b = wallBoxes[i];
    if (probeY < b.minY || probeY > b.maxY) continue;
    if (px > b.minX - margin && px < b.maxX + margin && pz > b.minZ - margin && pz < b.maxZ + margin) {
      return true;
    }
  }
  return false;
}

function hasLineOfSight(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  wallBoxes: AABB[]
): boolean {
  if (Math.abs(ay - by) > 1.6) return false;
  const dx = bx - ax;
  const dz = bz - az;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) return true;
  const steps = Math.ceil(dist / 0.4);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const sx = ax + dx * t;
    const sy = ay + (by - ay) * t + 1.2;
    const sz = az + dz * t;
    for (let w = 0; w < wallBoxes.length; w++) {
      const b = wallBoxes[w];
      if (sy >= b.minY && sy <= b.maxY && sx >= b.minX && sx <= b.maxX && sz >= b.minZ && sz <= b.maxZ) {
        return false;
      }
    }
  }
  return true;
}

/**
 * The Hollow Host — articulated 40+ part procedural horror creature.
 * Mirrors the smiling crooked-hat retro cartoon mascot stepped into reality:
 * - Sculpted LatheGeometry torso & sinewy neck
 * - 7 pairs of protruding curved TubeGeometry ribs
 * - 6 dorsal vertebrae ridges
 * - Layered tattered coat tails with secondary stride lag
 * - Multi-jointed elongated arms with 5 splayed claws per hand
 * - Inverted-knee digitigrade legs with clawed feet
 * - Clearcoat cracked porcelain smiling mask with hinged dropping lower jaw
 * - Hollow obsidian eye cavities with glowing red-amber tracking irises
 * - Crooked battered vintage top hat echoing the TV cartoon host
 */
export class StalkerMonster {
  public readonly group: THREE.Group;
  public state: MonsterState = 'hidden';

  private readonly torsoPivot: THREE.Group;
  private readonly ribcageGroup: THREE.Group;
  private readonly headGroup: THREE.Group;
  private readonly lowerJawPivot: THREE.Group;
  private readonly coatTails: THREE.Mesh[] = [];
  private readonly leftUpperArm: THREE.Group;
  private readonly leftForearm: THREE.Group;
  private readonly rightUpperArm: THREE.Group;
  private readonly rightForearm: THREE.Group;
  private readonly leftThigh: THREE.Group;
  private readonly leftShin: THREE.Group;
  private readonly rightThigh: THREE.Group;
  private readonly rightShin: THREE.Group;
  private readonly eyeMat: THREE.MeshStandardMaterial;
  private readonly auraLight: THREE.PointLight;
  private readonly rimLight: THREE.PointLight;

  private readonly waypoints: THREE.Vector3[] = [
    new THREE.Vector3(0.5, 0.0, -2.5),
    new THREE.Vector3(1.8, 0.0, 4.2),
    new THREE.Vector3(-2.4, 0.0, -3.5),
    new THREE.Vector3(1.5, 3.2, 4.6),
    new THREE.Vector3(-1.8, 3.2, -1.8),
    new THREE.Vector3(1.4, -3.0, 0.8),
    new THREE.Vector3(-1.2, -3.0, -3.6),
  ];
  private wpIndex = 0;
  private lastKnownPos = new THREE.Vector3();
  private stateTimer = 0;
  private stepAccum = 0;
  private alertCooldown = 0;
  private chaseSpeed = 2.95;
  private forcedChase = false;
  private jawOpenAmt = 0;
  private searchPointIndex = 0;
  private searchPause = 0;

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  constructor() {
    this.group = new THREE.Group();

    const tGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const tMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    // Rich PBR material palette (varied roughness & clearcoat contrast!)
    const wetFleshMat = tMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x3b3532,
        roughness: 0.42,
        metalness: 0.08,
        clearcoat: 0.55,
        clearcoatRoughness: 0.35,
      })
    );
    const boneMat = tMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xc4ba9f,
        roughness: 0.62,
        metalness: 0.04,
      })
    );
    const porcelainMat = tMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd9d2c4,
        roughness: 0.24,
        metalness: 0.04,
        clearcoat: 0.88,
        clearcoatRoughness: 0.18,
      })
    );
    const coatMat = tMat(
      new THREE.MeshStandardMaterial({
        color: 0x16181c,
        roughness: 0.94,
        metalness: 0.04,
      })
    );
    const hatBandMat = tMat(
      new THREE.MeshStandardMaterial({
        color: 0x7a1c17,
        roughness: 0.82,
        metalness: 0.08,
      })
    );
    const obsidianMat = tMat(
      new THREE.MeshStandardMaterial({
        color: 0x050405,
        roughness: 0.12,
        metalness: 0.3,
      })
    );
    this.eyeMat = tMat(
      new THREE.MeshStandardMaterial({
        color: 0xffcbb5,
        emissive: 0xff3622,
        emissiveIntensity: 3.4,
        roughness: 0.15,
      })
    );

    // --- DIGITIGRADE ARTICULATED LEGS ---
    const buildLeg = (side: -1 | 1): { thigh: THREE.Group; shin: THREE.Group } => {
      const thigh = new THREE.Group();
      thigh.position.set(side * 0.2, 1.18, 0);

      const thighPts = [
        new THREE.Vector2(0.055, -0.58),
        new THREE.Vector2(0.072, -0.3),
        new THREE.Vector2(0.095, -0.04),
        new THREE.Vector2(0.06, 0.06),
      ];
      const thighMesh = new THREE.Mesh(tGeo(new THREE.LatheGeometry(thighPts, 10)), coatMat);
      const kneeKnob = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.072, 10, 8)), boneMat);
      kneeKnob.position.set(0, -0.58, 0.05);
      thigh.add(thighMesh, kneeKnob);

      const shin = new THREE.Group();
      shin.position.set(0, -0.58, 0.02);
      const shinPts = [
        new THREE.Vector2(0.036, -0.62),
        new THREE.Vector2(0.054, -0.36),
        new THREE.Vector2(0.064, -0.04),
      ];
      const shinMesh = new THREE.Mesh(tGeo(new THREE.LatheGeometry(shinPts, 10)), wetFleshMat);
      // Twisted clawed foot
      const foot = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.11, 0.055, 0.28)), boneMat);
      foot.position.set(0, -0.61, 0.09);
      for (let t = -1; t <= 1; t++) {
        const toe = new THREE.Mesh(tGeo(new THREE.ConeGeometry(0.015, 0.14, 5)), boneMat);
        toe.rotation.x = Math.PI * 0.5;
        toe.position.set(t * 0.035, -0.62, 0.26);
        shin.add(toe);
      }
      shin.add(shinMesh, foot);
      thigh.add(shin);
      return { thigh, shin };
    };

    const lLeg = buildLeg(-1);
    const rLeg = buildLeg(1);
    this.leftThigh = lLeg.thigh;
    this.leftShin = lLeg.shin;
    this.rightThigh = rLeg.thigh;
    this.rightShin = rLeg.shin;
    this.group.add(this.leftThigh, this.rightThigh);

    // --- HUNCHED ANATOMICAL TORSO ---
    this.torsoPivot = new THREE.Group();
    this.torsoPivot.position.set(0, 1.18, 0);

    // Sculpted waist-to-chest profile
    const torsoPts = [
      new THREE.Vector2(0.14, -0.06),
      new THREE.Vector2(0.11, 0.2),
      new THREE.Vector2(0.24, 0.56),
      new THREE.Vector2(0.32, 0.84),
      new THREE.Vector2(0.16, 0.96),
    ];
    const torsoMesh = new THREE.Mesh(tGeo(new THREE.LatheGeometry(torsoPts, 12)), wetFleshMat);
    torsoMesh.scale.set(1.12, 1, 0.68);
    this.torsoPivot.add(torsoMesh);

    // Ribcage with 7 pairs of curved protruding bone ribs
    this.ribcageGroup = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const y = 0.26 + i * 0.095;
      const spread = 0.19 + Math.sin((i / 5) * Math.PI) * 0.1;
      [-1, 1].forEach((side) => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, y, -0.14),
          new THREE.Vector3(side * spread * 0.95, y - 0.02, -0.02),
          new THREE.Vector3(side * spread * 0.72, y - 0.06, 0.16),
          new THREE.Vector3(side * 0.05, y - 0.05, 0.18),
        ]);
        const rib = new THREE.Mesh(tGeo(new THREE.TubeGeometry(curve, 10, 0.015, 6, false)), boneMat);
        this.ribcageGroup.add(rib);
      });
    }
    this.torsoPivot.add(this.ribcageGroup);

    // 6 Dorsal spine vertebrae ridges
    for (let i = 0; i < 6; i++) {
      const v = new THREE.Mesh(tGeo(new THREE.ConeGeometry(0.036, 0.13, 6)), boneMat);
      v.rotation.x = -Math.PI * 0.62;
      v.position.set(0, 0.18 + i * 0.125, -0.18 - Math.sin((i / 5) * Math.PI) * 0.03);
      this.torsoPivot.add(v);
    }

    // Broad tattered vintage tailcoat shoulders & lapels
    const shoulderMantle = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.84, 0.2, 0.34)), coatMat);
    shoulderMantle.position.set(0, 0.84, 0.02);
    this.torsoPivot.add(shoulderMantle);

    [-1, 1].forEach((side) => {
      const lapel = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.14, 0.56, 0.06)), coatMat);
      lapel.position.set(side * 0.22, 0.52, 0.16);
      lapel.rotation.z = side * 0.22;
      this.torsoPivot.add(lapel);
    });

    // Tattered coat ribbons swaying behind strides
    for (let i = -2; i <= 2; i++) {
      const len = i === 0 ? 1.05 : Math.abs(i) === 1 ? 0.92 : 0.78;
      const tail = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.13, len, 0.028)), coatMat);
      tail.position.set(i * 0.12, -len * 0.32 + 0.08, -0.15);
      tail.rotation.x = 0.08;
      this.coatTails.push(tail);
      this.torsoPivot.add(tail);
    }

    // --- MULTI-JOINTED CLAWED ARMS ---
    const buildArm = (side: -1 | 1): { upper: THREE.Group; forearm: THREE.Group } => {
      const upper = new THREE.Group();
      upper.position.set(side * 0.42, 0.82, 0.04);

      const pauldron = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.115, 10, 8)), coatMat);
      const uMesh = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.056, 0.042, 0.68, 8)), coatMat);
      uMesh.position.y = -0.34;
      const elbow = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.048, 8, 8)), boneMat);
      elbow.position.y = -0.68;
      upper.add(pauldron, uMesh, elbow);

      const forearm = new THREE.Group();
      forearm.position.set(0, -0.68, 0);
      const fMesh = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.04, 0.028, 0.76, 8)), wetFleshMat);
      fMesh.position.set(0, -0.38, 0.04);
      const cuff = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.058, 0.048, 0.12, 8)), coatMat);
      cuff.position.set(0, -0.08, 0);

      // Sculpted bony palm + 5 individually splayed long claws
      const palm = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.09, 0.16, 0.055)), boneMat);
      palm.position.set(0, -0.82, 0.08);
      for (let f = 0; f < 5; f++) {
        const angle = (f - 2) * 0.24;
        const fingerLen = f === 2 ? 0.26 : f === 0 ? 0.15 : 0.21;
        const finger = new THREE.Mesh(tGeo(new THREE.ConeGeometry(0.013, fingerLen, 5)), boneMat);
        finger.rotation.x = Math.PI + 0.22;
        finger.rotation.z = angle;
        finger.position.set(Math.sin(angle) * 0.06, -0.94 - fingerLen * 0.22, 0.12 + Math.abs(f - 2) * 0.01);
        forearm.add(finger);
      }

      forearm.add(fMesh, cuff, palm);
      upper.add(forearm);
      return { upper, forearm };
    };

    const lArm = buildArm(-1);
    const rArm = buildArm(1);
    this.leftUpperArm = lArm.upper;
    this.leftForearm = lArm.forearm;
    this.rightUpperArm = rArm.upper;
    this.rightForearm = rArm.forearm;
    this.torsoPivot.add(this.leftUpperArm, this.rightUpperArm);

    // --- SCULPTED HEAD: CRACKED PORCELAIN MASK + HINGED JAW + TOP HAT ---
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.96, 0.12);

    // Sinewy neck
    const neckPts = [
      new THREE.Vector2(0.088, 0),
      new THREE.Vector2(0.062, 0.14),
      new THREE.Vector2(0.072, 0.28),
    ];
    const neck = new THREE.Mesh(tGeo(new THREE.LatheGeometry(neckPts, 10)), wetFleshMat);
    this.headGroup.add(neck);

    // Neck tendon tubes
    [-0.052, 0.052].forEach((tx) => {
      const tCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(tx * 1.4, 0, -0.04),
        new THREE.Vector3(tx, 0.14, 0.04),
        new THREE.Vector3(tx * 1.1, 0.28, 0.06),
      ]);
      this.headGroup.add(new THREE.Mesh(tGeo(new THREE.TubeGeometry(tCurve, 6, 0.012, 5, false)), boneMat));
    });

    // Dark skull hood backing
    const cranium = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.21, 14, 14)), coatMat);
    cranium.scale.set(0.92, 1.16, 1.0);
    cranium.position.set(0, 0.42, -0.02);
    this.headGroup.add(cranium);

    // Upper sculpted porcelain mask
    const maskUpper = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.195, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62)), porcelainMat);
    maskUpper.scale.set(0.88, 1.18, 0.85);
    maskUpper.position.set(0, 0.42, 0.07);
    this.headGroup.add(maskUpper);

    // Carved grinning cheek arcs
    [-1, 1].forEach((side) => {
      const cheek = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.075, 10, 8)), porcelainMat);
      cheek.scale.set(1.1, 0.8, 0.72);
      cheek.position.set(side * 0.11, 0.35, 0.18);
      this.headGroup.add(cheek);
    });

    // Hinged lower jaw (unhinges wide during chase & jumpscare!)
    this.lowerJawPivot = new THREE.Group();
    this.lowerJawPivot.position.set(0, 0.33, 0.08);
    const jawMesh = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.22, 0.1, 0.17)), porcelainMat);
    jawMesh.position.set(0, -0.08, 0.06);
    const mouthCavity = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.19, 0.16, 0.12)), obsidianMat);
    mouthCavity.position.set(0, -0.01, 0.04);
    for (let tx = -3; tx <= 3; tx++) {
      const tooth = new THREE.Mesh(tGeo(new THREE.ConeGeometry(0.012, 0.046, 5)), boneMat);
      tooth.position.set(tx * 0.025, -0.03, 0.13);
      this.lowerJawPivot.add(tooth);
    }
    this.lowerJawPivot.add(jawMesh, mouthCavity);
    this.headGroup.add(this.lowerJawPivot);

    // Upper teeth row along smiling lip
    for (let tx = -3; tx <= 3; tx++) {
      const tooth = new THREE.Mesh(tGeo(new THREE.ConeGeometry(0.013, 0.052, 5)), boneMat);
      tooth.rotation.x = Math.PI;
      tooth.position.set(tx * 0.026, 0.34, 0.215);
      this.headGroup.add(tooth);
    }

    // Hollow obsidian eye sockets + crimson tracking pinpricks
    [-0.068, 0.068].forEach((ex) => {
      const socket = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.046, 10, 10)), obsidianMat);
      socket.scale.set(0.95, 1.38, 0.55);
      socket.position.set(ex, 0.45, 0.205);
      const pupil = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.015, 8, 8)), this.eyeMat);
      pupil.position.set(ex, 0.45, 0.232);
      this.headGroup.add(socket, pupil);
    });

    // Crooked vintage top hat echoing the TV cartoon host!
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0.03, 0.63, -0.01);
    hatGroup.rotation.set(-0.08, 0.12, -0.18);
    const brim = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.29, 0.28, 0.028, 16)), coatMat);
    const crown = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.18, 0.145, 0.28, 14)), coatMat);
    crown.position.y = 0.15;
    const band = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.156, 0.152, 0.055, 14)), hatBandMat);
    band.position.y = 0.045;
    hatGroup.add(brim, crown, band);
    this.headGroup.add(hatGroup);

    this.torsoPivot.add(this.headGroup);
    this.group.add(this.torsoPivot);

    // Subtle rim lighting so the terrifying silhouette pops cleanly against shadows
    this.auraLight = new THREE.PointLight(0xa62a20, 2.4, 6.8, 2);
    this.auraLight.position.set(0, 2.05, 0.6);
    this.rimLight = new THREE.PointLight(0x6e88a6, 1.2, 5.2, 2);
    this.rimLight.position.set(0, 2.35, -0.9);
    this.group.add(this.auraLight, this.rimLight);

    this.auraLight.intensity = 0;
    this.rimLight.intensity = 0;
    this.group.position.set(0, -60, 0);
    this.group.visible = true;
  }

  public hide(): void {
    this.state = 'hidden';
    this.forcedChase = false;
    this.auraLight.intensity = 0;
    this.rimLight.intensity = 0;
    this.group.position.set(0, -60, 0);
  }

  public spawnPatrol(x: number, y: number, z: number): void {
    this.group.position.set(x, y, z);
    this.state = 'patrol';
    this.forcedChase = false;
    this.auraLight.intensity = 1.6;
    this.rimLight.intensity = 1.2;
    this.eyeMat.emissiveIntensity = 2.6;
  }

  public spawnChase(x: number, y: number, z: number, speed = 3.1, forced = true): void {
    this.group.position.set(x, y, z);
    this.chaseSpeed = speed;
    this.forcedChase = forced;
    this.state = 'chase';
    this.auraLight.intensity = 3.4;
    this.rimLight.intensity = 1.2;
    this.eyeMat.emissiveIntensity = 4.6;
  }

  public poseAt(x: number, y: number, z: number, rotY: number, elapsed: number): void {
    this.state = 'hidden';
    this.group.position.set(x, y, z);
    this.group.rotation.y = rotY;
    this.auraLight.intensity = 2.8;
    this.rimLight.intensity = 1.2;
    this.eyeMat.emissiveIntensity = 4.2;
    this.torsoPivot.rotation.x = 0.22;
    this.headGroup.rotation.z = 0.18 + Math.sin(elapsed * 2.1) * 0.08;
    this.lowerJawPivot.rotation.x = 0.28 + Math.sin(elapsed * 3.4) * 0.08;
    const breath = 1 + Math.sin(elapsed * 2.4) * 0.045;
    this.ribcageGroup.scale.set(breath, 1, breath);
  }

  public update(input: MonsterUpdateInput): { distance: number; fear: number } {
    if (this.state === 'hidden') {
      return { distance: 26, fear: 0 };
    }

    const { dt, elapsed, playerPos, playerCrouching, playerHiddenInCloset, flashlightOn, playerNoise, wallBoxes, forceTarget, onStep, onSpotted, onCatch } =
      input;
    this.alertCooldown = Math.max(0, this.alertCooldown - dt);

    _toPlayer.subVectors(playerPos, this.group.position);
    const distance = _toPlayer.length();

    // Detection logic (stealth & hiding closet matter — slightly forgiving!)
    const isHidden = Boolean(playerHiddenInCloset);
    const seeDist = flashlightOn ? (playerCrouching ? 8.5 : 12.0) : playerCrouching ? 3.8 : 6.0;
    const canSee =
      !isHidden &&
      distance < seeDist &&
      hasLineOfSight(
        this.group.position.x,
        this.group.position.y,
        this.group.position.z,
        playerPos.x,
        playerPos.y,
        playerPos.z,
        wallBoxes
      );
    // Sprinting and loud movement can be heard through nearby rooms; crouching is quieter.
    const hearingRadius = 3.5 + playerNoise * 8.5;
    const canHear = !isHidden && playerNoise > 0.27 && distance < hearingRadius;

    if (this.forcedChase && !isHidden) {
      this.state = 'chase';
      this.lastKnownPos.copy(playerPos);
    } else if (isHidden) {
      if (this.state === 'chase') {
        this.state = 'search';
        this.stateTimer = 7.5;
        this.searchPointIndex = 0;
        this.searchPause = 0.35;
      }
    } else if (canSee) {
      if (this.state !== 'chase' && this.alertCooldown <= 0) {
        onSpotted?.();
        this.alertCooldown = 7.0;
      }
      this.state = 'chase';
      this.lastKnownPos.copy(playerPos);
      this.stateTimer = 6.8;
    } else if (this.state === 'chase') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.state = 'search';
        this.stateTimer = 7.0;
        this.searchPointIndex = 0;
        this.searchPause = 0;
      }
    } else if (canHear) {
      this.state = 'investigate';
      this.lastKnownPos.copy(playerPos);
      this.stateTimer = 6.0;
    } else if (this.state === 'investigate' || this.state === 'search') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) this.state = 'patrol';
    }

    let target = this.waypoints[this.wpIndex];
    let speed = input.patrolSpeed ?? 1.42;
    if (forceTarget) {
      target = forceTarget;
      speed = input.patrolSpeed ?? 1.55;
    } else if (this.state === 'chase') {
      target = playerPos;
      speed = input.chaseSpeed ?? this.chaseSpeed;
    } else if (this.state === 'investigate') {
      target = this.lastKnownPos;
      speed = (input.patrolSpeed ?? 1.42) * 1.22;
    } else if (this.state === 'search') {
      // Search the last known location in a small expanding pattern instead of standing still.
      const offset = _searchOffsets[this.searchPointIndex % _searchOffsets.length];
      _searchTarget.set(this.lastKnownPos.x + offset[0], this.lastKnownPos.y, this.lastKnownPos.z + offset[1]);
      target = _searchTarget;
      speed = 0.72;
    }

    _toTarget.subVectors(target, this.group.position);
    const dTarget = _toTarget.length();
    if (dTarget > 0.45) {
      const horiz = Math.hypot(_toTarget.x, _toTarget.z);
      if (horiz > 0.05) {
        const desiredYaw = Math.atan2(_toTarget.x, _toTarget.z);
        // Local steering probes prevent the creature from walking straight through walls (zero-alloc loop).
        let chosenYaw = desiredYaw;
        let bestScore = Infinity;
        const probeLength = Math.min(1.05, Math.max(0.55, speed * dt * 7));
        const posY = this.group.position.y;
        const posX = this.group.position.x;
        const posZ = this.group.position.z;
        for (let i = 0; i < _steerOffsets.length; i++) {
          const offset = _steerOffsets[i];
          const yaw = desiredYaw + offset;
          const px = posX + Math.sin(yaw) * probeLength;
          const pz = posZ + Math.cos(yaw) * probeLength;
          if (isPointBlocked(px, posY, pz, 0.24, wallBoxes)) continue;
          const angularPenalty = Math.abs(offset) * (this.state === 'chase' ? 0.7 : 1.0);
          const targetDistance = Math.hypot(target.x - px, target.z - pz);
          const score = targetDistance + angularPenalty;
          if (score < bestScore) {
            bestScore = score;
            chosenYaw = yaw;
          }
        }
        let diff = chosenYaw - this.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.group.rotation.y += diff * Math.min(1, dt * (this.state === 'chase' ? 7.8 : 4.2));
        const step = speed * dt;
        const nx = posX + Math.sin(this.group.rotation.y) * step;
        const nz = posZ + Math.cos(this.group.rotation.y) * step;
        if (!isPointBlocked(nx, posY, nz, 0.23, wallBoxes)) {
          this.group.position.x = nx;
          this.group.position.z = nz;
        }
        if (Math.abs(target.y - this.group.position.y) > 0.15) {
          this.group.position.y += THREE.MathUtils.clamp(target.y - this.group.position.y, -step * 0.45, step * 0.45);
        }
        this.stepAccum += step;
        if (this.stepAccum >= (this.state === 'chase' ? 1.05 : 1.38)) {
          this.stepAccum = 0;
          onStep(Math.max(0.08, 1 - distance / 16));
        }
      }
    } else if (this.state === 'patrol') {
      this.wpIndex = (this.wpIndex + 1) % this.waypoints.length;
    } else if (this.state === 'search') {
      this.searchPause += dt;
      if (this.searchPause > 0.9) {
        this.searchPause = 0;
        this.searchPointIndex = (this.searchPointIndex + 1) % 5;
      }
    }

    // --- PROCEDURAL ANATOMICAL KINEMATICS ---
    const isChasing = this.state === 'chase';
    const freq = isChasing ? 8.4 : 3.4;
    const stride = Math.sin(elapsed * freq);
    const amp = isChasing ? 0.56 : 0.34;

    // Digitigrade legs
    this.leftThigh.rotation.x = stride * amp - 0.14;
    this.leftShin.rotation.x = Math.max(0, -stride * 0.48) + 0.16;
    this.rightThigh.rotation.x = -stride * amp - 0.14;
    this.rightShin.rotation.x = Math.max(0, stride * 0.48) + 0.16;

    // Asymmetric stalking arms (right claw reaches hungrily forward when chasing)
    this.leftUpperArm.rotation.x = -stride * amp * 0.72 + (isChasing ? -0.65 : 0.12);
    this.leftForearm.rotation.x = isChasing ? -0.45 : -0.25;
    this.rightUpperArm.rotation.x = stride * amp * 0.65 + (isChasing ? -1.05 : 0.2);
    this.rightForearm.rotation.x = isChasing ? -0.32 : -0.35;

    // Breathing ribcage expansion + hunched stride bob
    const breath = 1 + Math.sin(elapsed * 2.8) * 0.04;
    this.ribcageGroup.scale.set(breath, 1, breath);
    this.torsoPivot.rotation.x = isChasing ? 0.3 : 0.16;
    this.torsoPivot.rotation.z = stride * 0.055;
    this.torsoPivot.position.y = 1.18 + Math.abs(stride) * 0.065;

    // Swaying tattered coat tails
    for (let i = 0; i < this.coatTails.length; i++) {
      this.coatTails[i].rotation.x = 0.14 + (isChasing ? 0.28 : 0.06) + Math.sin(elapsed * freq + i * 0.6) * 0.16;
    }

    // Creepy spasmodic neck tilt & hinged jaw drop + sinister eye flare when close
    const spasm = Math.sin(elapsed * 19.7) * Math.sin(elapsed * 4.9);
    const closeFactor = Math.max(0, 1 - distance / 9.0);
    this.headGroup.rotation.z = 0.16 + spasm * (isChasing ? 0.25 : 0.09 + closeFactor * 0.08);
    this.headGroup.rotation.y = this.state === 'search' ? Math.sin(elapsed * 2.1) * 0.85 : Math.sin(elapsed * 3.1) * (0.1 + closeFactor * 0.12);

    const targetJaw = isChasing ? 0.56 + Math.abs(Math.sin(elapsed * 16.5)) * 0.22 : closeFactor > 0.35 ? 0.24 : 0.06;
    this.jawOpenAmt = THREE.MathUtils.damp(this.jawOpenAmt, targetJaw, 7.5, dt);
    this.lowerJawPivot.rotation.x = this.jawOpenAmt;

    // Dynamic eye glow & dread aura intensify as the monster stalks closer
    const eyePulse = isChasing ? 3.8 + Math.sin(elapsed * 22) * 1.1 : 1.7 + closeFactor * 1.4;
    this.eyeMat.emissiveIntensity = eyePulse;
    this.auraLight.intensity = isChasing ? 2.6 + Math.sin(elapsed * 15) * 0.5 : 0.9 + closeFactor * 0.9;
    this.rimLight.intensity = isChasing ? 1.15 : 0.45 + closeFactor * 0.4;

    // Attack capture (must be on the same floor and NOT hidden inside closet!)
    if (!isHidden && distance < 1.08 && Math.abs(playerPos.y - this.group.position.y) < 1.4 && (isChasing || this.forcedChase)) {
      onCatch();
    }

    const prox = Math.max(0, 1 - distance / 16.0);
    const fear = Math.max(0, Math.min(1, prox * 0.88 + (isChasing ? 0.38 : 0)));
    return { distance, fear };
  }

  public positionForJumpscare(camera: THREE.Camera): void {
    _jsDir.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    this.group.position.copy(camera.position).addScaledVector(_jsDir, 0.72);
    this.group.position.y -= 2.02;
    this.group.lookAt(camera.position.x, this.group.position.y, camera.position.z);
    this.headGroup.rotation.set(-0.08, 0, Math.sin(performance.now() * 0.055) * 0.32);
    this.lowerJawPivot.rotation.x = 0.86; // Jaw unhinged wide!
    this.leftUpperArm.rotation.x = -1.25;
    this.rightUpperArm.rotation.x = -1.35;
    this.auraLight.intensity = 5.6;
    this.rimLight.intensity = 1.65;
    this.eyeMat.emissiveIntensity = 5.6;
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
