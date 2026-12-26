import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { HorrorAudioEngine } from './audio';
import { CreepyCartoonTV } from './cartoon';
import { buildPartyHouseLevel, type CampaignCollectible, type DoorEntity, type HouseLevelResult } from './houseLevel';
import { StalkerMonster } from './monster';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import type { GamePhase, HudSnapshot, LoreNote, SavedCheckpoint, StoryStage, SubTaskItem } from './types';

const BEST_TIME_KEY = 'party_cartoon_horror_best_v3';
const CHECKPOINT_KEY = 'party_cartoon_checkpoint_v3';
const TOTAL_CHAPTERS = 14;

const HorrorPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uFear: { value: 0 },
    uGlitch: { value: 0 },
    uChromatic: { value: 0.0012 },
    uGrain: { value: 0.036 },
    uVignette: { value: 0.44 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uFear;
    uniform float uGlitch;
    uniform float uChromatic;
    uniform float uGrain;
    uniform float uVignette;
    varying vec2 vUv;
    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }
    void main() {
      vec2 uv = vUv;
      // Subtle VHS horizontal tear during terror/blackout glitch spikes
      if (uGlitch > 0.01) {
        float row = floor(uv.y * 92.0);
        float tear = (rand(vec2(row, floor(uTime * 18.0))) - 0.5) * 0.032 * uGlitch;
        float band = step(0.84, rand(vec2(row * 0.37, floor(uTime * 9.0))));
        uv.x = clamp(uv.x + tear * band, 0.001, 0.999);
      }
      vec2 center = uv - 0.5;
      float dist = length(center);
      float pulse = sin(uTime * 7.8) * 0.5 + 0.5;
      vec2 ca = center * (uChromatic + uFear * 0.011 + uGlitch * 0.008 + uFear * pulse * 0.003) * dist;
      float r = texture2D(tDiffuse, uv - ca).r;
      vec3 gSample = texture2D(tDiffuse, uv).rgb;
      float b = texture2D(tDiffuse, uv + ca).b;
      vec3 col = clamp(vec3(r, gSample.g, b), vec3(0.0), vec3(1.0));
      // Lightweight micro-clarity sharpen using slight neighbor delta (no extra render pass)
      float blurLuma = dot(texture2D(tDiffuse, uv + vec2(0.0014, 0.0014)).rgb, vec3(0.299, 0.587, 0.114));
      float centerLuma = dot(col, vec3(0.299, 0.587, 0.114));
      col = clamp(col + (centerLuma - blurLuma) * 0.22, vec3(0.0), vec3(1.0));
      // Deep filmic S-curve contrast lift for terrifying blacks & punchy flashlight
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.26);
      // Split-tone cinematic horror grade: cold abyssal teal shadows, sickly warm tungsten highlights
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 shadowTint = col * vec3(0.82, 0.93, 1.09);
      vec3 highTint = col * vec3(1.07, 0.99, 0.9);
      vec3 graded = mix(shadowTint, highTint, smoothstep(0.16, 0.72, luma));
      graded = mix(vec3(luma), graded, 0.91);
      // Fear crimson vignette pulse + claustrophobic edge darkening
      graded = mix(graded, graded * vec3(1.42, 0.58, 0.54), smoothstep(0.24, 0.82, dist) * uFear * (0.46 + pulse * 0.16));
      float vig = smoothstep(0.96, 0.18, dist * (1.0 + uVignette + uFear * 0.36));
      graded *= mix(0.15, 1.0, vig);
      // Subtle scanline grit during glitch bursts
      if (uGlitch > 0.01) {
        float scan = sin(uv.y * 540.0 + uTime * 22.0) * 0.045 * uGlitch;
        graded += scan;
      }
      graded += (rand(uv * 512.0 + fract(uTime * 1.4)) - 0.5) * (uGrain + uFear * 0.045 + uGlitch * 0.05);
      gl_FragColor = vec4(clamp(graded, vec3(0.0), vec3(1.0)), 1.0);
    }
  `,
};

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const _moveDir = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

interface InteractTarget {
  type:
    | 'door'
    | 'tv'
    | 'lightSwitch'
    | 'radio'
    | 'stove'
    | 'basementKey'
    | 'wallClock'
    | 'junction'
    | 'basementBreaker'
    | 'valve'
    | 'safeBox'
    | 'sealPedestal'
    | 'masterKey'
    | 'frontDoor'
    | 'hidingCloset'
    | 'collectible';
  id?: string;
  valveIndex?: number;
  junctionIndex?: number;
  label: string;
  key: string;
}

export class HorrorEngine {
  private readonly container: HTMLElement;
  private readonly onSnapshot: (snapshot: HudSnapshot) => void;
  private readonly isSoftwareGl: boolean;
  private readonly audio = new HorrorAudioEngine();

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private horrorPass: ShaderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private textures!: ProceduralTextureSet;
  private cartoon!: CreepyCartoonTV;
  private level!: HouseLevelResult;
  private monster!: StalkerMonster;
  private dustPoints!: THREE.Points;
  private dustShaderMat: THREE.ShaderMaterial | null = null;

  private flashlightGroup!: THREE.Group;
  private flashlightSpot!: THREE.SpotLight;
  private flashlightFill!: THREE.PointLight;
  private beamConeMat!: THREE.MeshBasicMaterial;
  private hemiLight!: THREE.HemisphereLight;
  private fog!: THREE.FogExp2;

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private hudAccum = 0;

  // Campaign state
  private phase: GamePhase = 'title';
  private stage: StoryStage = 'bathroom_intro';
  private playerPos = new THREE.Vector3(-3.8, 3.2, 4.7);
  private playerYaw = -Math.PI * 0.5;
  private playerPitch = -0.02;
  private camHeight = 1.64;
  private headBobPhase = 0;
  private cameraShake = 0;

  private battery = 100;
  private batteriesReserve = 4;
  private flashlightOn = true;
  private stamina = 100;
  private isCrouching = false;
  private isHiding = false;
  private closetDoorTimer = 0;
  private closetDoorAngle = 0;
  private isSprinting = false;
  private ambushDone = false;
  private ch4AmbushDone = false;
  private ambushActive = false;
  private ambushKind: 'ch2' | 'ch4' = 'ch2';
  private ambushHideTimer = 0;
  private ambushGraceTimer = 0;
  private ambushPassTarget = new THREE.Vector3(1.1, 0.0, 1.38);
  private fearLevel = 0;
  private monsterDistance = 26;
  private jumpscareTimer = 0;
  private gameElapsed = 0;
  private bestTimeSeconds: number | null = null;
  private savedCheckpoint: SavedCheckpoint | null = null;

  // 14-chapter progress flags
  private partyCutDone = false;
  private livingLightOn = false;
  private radioOff = false;
  private phoneChecked = false;
  private stoveOff = false;
  private hasBasementKey = false;
  private clockChecked = false;
  private photosCollected = 0;
  private fusesCollected = 0;
  private junctionStates = [false, false];
  private junctionsReset = 0;
  private tapesCollected = 0;
  private basementPowerOn = false;
  private valveStates = [false, false, false];
  private valvesClosed = 0;
  private hasSilverSeal = false;
  private sealPlaced = false;
  private cylindersCollected = 0;
  private hasMasterKey = false;
  private frontDoorUnlocked = false;
  private notesFound = 0;
  private activeNote: LoreNote | null = null;

  private taskTimer: number | null = null;
  private cartoonLine: string | null = null;
  private cartoonMood: HudSnapshot['cartoonMood'] = null;
  private cartoonLineTimer = 0;
  private deathReason: string | null = null;
  private currentTarget: InteractTarget | null = null;
  private statusMessage: string | null = null;
  private statusTimer = 0;
  private webglError: string | null = null;

  private keys = new Set<string>();
  private pointerLocked = false;
  private isDragging = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private activeLookTouchId: number | null = null;
  private joyX = 0;
  private joyY = 0;
  private mobileSprint = false;
  private readonly isTouchDevice =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window || navigator.maxTouchPoints > 0);
  private sensitivity = 1.0;
  private raycaster = new THREE.Raycaster();
  private centerNDC = new THREE.Vector2(0, 0);

  // Dynamic blackout & scare system
  private blackoutActive = false;
  private blackoutTimer = 0;
  private blackoutCooldown = 28;
  private blackoutSpawnedMonster = false;
  private pendingBlackoutSpawnTimer = 0;
  private pendingBlackoutSpawnFloorY = 0;
  private pendingAmbushSpawnTimer = 0;
  private flashlightCutTimer = 0;
  private scareFlash = 0;
  private ambientScareTimer = 15;
  private swayX = 0;
  private swayY = 0;
  private lightningTimer = 18;
  private lightningFlash = 0;
  private beamOuterMat!: THREE.MeshBasicMaterial;
  private glitchLevel = 0;
  private currentFov = 68;
  private cameraRoll = 0;
  private fps = 60;
  private fpsAccumTime = 0;
  private fpsFrameCount = 0;
  private lastShadowCamX = 999;
  private lastShadowCamY = 999;
  private lastShadowCamZ = 999;
  private lastShadowYaw = 999;
  private lastShadowPitch = 999;
  private lastShadowMonsterX = 999;
  private lastShadowMonsterZ = 999;
  private shadowUpdateToggle = false;
  private lastTvColorHex = -1;

  constructor(container: HTMLElement, onSnapshot: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.isSoftwareGl = detectSoftwareGl();

    try {
      const savedBest = localStorage.getItem(BEST_TIME_KEY);
      if (savedBest && Number.isFinite(Number(savedBest))) this.bestTimeSeconds = Number(savedBest);
      const cp = localStorage.getItem(CHECKPOINT_KEY);
      if (cp) this.savedCheckpoint = JSON.parse(cp) as SavedCheckpoint;
    } catch {
      // ignore storage errors
    }

    try {
      this.initScene();
      this.bindEvents();
      this.lastTime = performance.now();
      this.emitSnapshot();
      this.scheduleNextFrame();
    } catch (err) {
      this.webglError = err instanceof Error ? err.message : 'راه‌اندازی گرافیک سه‌بعدی ناموفق بود.';
      this.emitSnapshot();
    }
  }

  private initScene(): void {
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030508);
    this.fog = new THREE.FogExp2(0x030508, 0.072);
    this.scene.fog = this.fog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.50;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(68, w / h, 0.08, 48);
    this.scene.add(this.camera);

    this.hemiLight = new THREE.HemisphereLight(0x456684, 0x160f0b, 0.28);
    this.scene.add(this.hemiLight);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.cartoon = new CreepyCartoonTV();
    this.level = buildPartyHouseLevel(this.textures, this.cartoon.texture, this.isSoftwareGl);
    this.scene.add(this.level.group);
    this.freezeStaticMatrices();

    this.monster = new StalkerMonster();
    this.scene.add(this.monster.group);

    this.buildFlashlightRig();
    this.buildDust();
    this.syncMissionItemVisibility();

    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      const bloomW = Math.max(160, Math.floor(w * 0.5));
      const bloomH = Math.max(120, Math.floor(h * 0.5));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(bloomW, bloomH), 0.42, 0.48, 0.74);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.horrorPass = new ShaderPass(HorrorPostShader);
      this.composer.addPass(this.horrorPass);
      this.renderer.compile(this.scene, this.camera);
    }

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private buildFlashlightRig(): void {
    this.flashlightGroup = new THREE.Group();
    this.flashlightGroup.position.set(0.24, -0.21, -0.34);

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.36, metalness: 0.86 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x70787d, roughness: 0.24, metalness: 0.92 });
    const lensMat = new THREE.MeshStandardMaterial({ color: 0xfff3d8, emissive: 0xffe6b3, emissiveIntensity: 2.2 });

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.027, 0.22, 12), bodyMat);
    grip.rotation.x = Math.PI / 2;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.07, 12), trimMat);
    head.rotation.x = Math.PI / 2;
    head.position.z = -0.13;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.031, 12), lensMat);
    lens.position.z = -0.166;
    lens.rotation.y = Math.PI;
    this.flashlightGroup.add(grip, head, lens);

    this.flashlightSpot = new THREE.SpotLight(0xfff1d6, 23.0, 20, Math.PI / 5.2, 0.65, 1.3);
    this.flashlightSpot.position.set(0, 0, -0.14);
    if (!this.isSoftwareGl) {
      this.flashlightSpot.castShadow = true;
      this.flashlightSpot.shadow.mapSize.set(512, 512);
      this.flashlightSpot.shadow.bias = -0.0007;
    }
    const target = new THREE.Object3D();
    target.position.set(-0.08, 0.02, -8);
    this.flashlightGroup.add(target);
    this.flashlightSpot.target = target;
    this.flashlightGroup.add(this.flashlightSpot);

    this.flashlightFill = new THREE.PointLight(0xffeacc, 1.15, 4.2, 2);
    this.flashlightFill.position.set(0, 0.02, -0.4);
    this.flashlightGroup.add(this.flashlightFill);

    const coneGeo = new THREE.ConeGeometry(0.62, 4.8, 16, 1, true);
    coneGeo.translate(0, -2.4, 0);
    coneGeo.rotateX(Math.PI / 2);
    this.beamConeMat = new THREE.MeshBasicMaterial({
      color: 0xfff0d2,
      transparent: true,
      opacity: 0.036,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const cone = new THREE.Mesh(coneGeo, this.beamConeMat);
    cone.position.set(0, 0, -0.18);
    this.flashlightGroup.add(cone);

    const outerConeGeo = new THREE.ConeGeometry(1.38, 6.2, 16, 1, true);
    outerConeGeo.translate(0, -3.1, 0);
    outerConeGeo.rotateX(Math.PI / 2);
    this.beamOuterMat = new THREE.MeshBasicMaterial({
      color: 0xffe4b8,
      transparent: true,
      opacity: 0.015,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const outerCone = new THREE.Mesh(outerConeGeo, this.beamOuterMat);
    outerCone.position.set(0, 0, -0.18);
    this.flashlightGroup.add(outerCone);

    this.camera.add(this.flashlightGroup);
  }

  private freezeStaticMatrices(): void {
    // Collect objects that move/rotate at runtime so we never freeze them.
    const dynamicRoots = new Set<THREE.Object3D>();
    for (let i = 0; i < this.level.doors.length; i++) dynamicRoots.add(this.level.doors[i].pivot);
    for (let i = 0; i < this.level.balloons.length; i++) dynamicRoots.add(this.level.balloons[i]);
    for (let i = 0; i < this.level.collectibles.length; i++) dynamicRoots.add(this.level.collectibles[i].group);
    for (let i = 0; i < this.level.junctionLevers.length; i++) dynamicRoots.add(this.level.junctionLevers[i]);
    for (let i = 0; i < this.level.valvePivots.length; i++) dynamicRoots.add(this.level.valvePivots[i]);
    dynamicRoots.add(this.level.livingSwitchRocker);
    dynamicRoots.add(this.level.kitchenKeyMesh);
    dynamicRoots.add(this.level.masterKeyMesh);
    dynamicRoots.add(this.level.safeDoorPivot);
    dynamicRoots.add(this.level.sealOrbMesh);
    dynamicRoots.add(this.level.basementBreakerLever);
    dynamicRoots.add(this.level.frontDoorPivot);
    dynamicRoots.add(this.level.closetLeftDoor);
    dynamicRoots.add(this.level.closetRightDoor);

    const isInsideDynamic = (obj: THREE.Object3D): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (dynamicRoots.has(cur)) return true;
        cur = cur.parent;
      }
      return false;
    };

    this.level.group.updateMatrixWorld(true);
    this.level.group.traverse((obj) => {
      if (obj === this.level.group) return;
      if (!isInsideDynamic(obj)) {
        obj.matrixAutoUpdate = false;
      }
    });
  }

  private buildDust(): void {
    // GPU-driven drifting dust motes: 320 layered particles with ZERO per-frame CPU loop or buffer upload!
    const count = 320;
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 12.6;
      pos[i * 3 + 1] = -2.8 + Math.random() * 9.0;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 12.6;
      seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.dustShaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uColor: { value: new THREE.Color(0xe6dfd0) },
      },
      vertexShader: `
        attribute float aSeed;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float speed = 0.032 + aSeed * 0.045;
          p.y = -2.8 + mod(p.y + 2.8 + uTime * speed, 9.0);
          p.x += sin(uTime * (0.35 + aSeed * 0.28) + aSeed * 25.0) * 0.18;
          p.z += cos(uTime * (0.29 + aSeed * 0.22) + aSeed * 19.0) * 0.18;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = max(0.5, -mv.z);
          gl_PointSize = clamp((16.0 + aSeed * 14.0) * uPixelRatio / dist, 1.5, 14.0);
          vAlpha = smoothstep(14.0, 2.2, dist) * (0.14 + 0.18 * sin(uTime * 1.1 + aSeed * 40.0));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          if (d > 0.5) discard;
          float glow = smoothstep(0.5, 0.05, d);
          gl_FragColor = vec4(uColor, glow * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(geo, this.dustShaderMat);
    this.dustPoints.frustumCulled = false;
    this.scene.add(this.dustPoints);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  };

  private handleContextRestored = (): void => {
    this.lastTime = performance.now();
    this.scheduleNextFrame();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.bloomPass?.resolution.set(Math.max(160, Math.floor(w * 0.5)), Math.max(120, Math.floor(h * 0.5)));
    if (this.dustShaderMat) this.dustShaderMat.uniforms.uPixelRatio.value = dpr;
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.keys.add(e.code);
    if (e.code === 'Escape') {
      if (this.phase === 'note') this.closeNote();
      else if (this.phase === 'playing') this.pauseGame();
      else if (this.phase === 'paused') this.resumeGame();
      return;
    }
    if (e.code === 'KeyF' && this.phase === 'playing') this.toggleFlashlight();
    else if (e.code === 'KeyR' && this.phase === 'playing') this.reloadBattery();
    else if (e.code === 'KeyE') {
      if (this.phase === 'note') this.closeNote();
      else if (this.phase === 'playing') this.tryInteract();
    } else if ((e.code === 'KeyC' || e.code === 'ControlLeft') && this.phase === 'playing' && !this.isHiding) {
      this.isCrouching = !this.isCrouching;
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitSnapshot();
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
    if (this.pointerLocked) this.applyLookDelta(e.movementX, e.movementY);
    else if (this.isDragging) {
      this.applyLookDelta((e.clientX - this.lastDragX) * 1.4, (e.clientY - this.lastDragY) * 1.4);
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
    }
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    if (this.isTouchDevice) return;
    this.isDragging = true;
    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;
    if (!this.pointerLocked && this.renderer.domElement.requestPointerLock) {
      try {
        this.renderer.domElement.requestPointerLock();
      } catch {
        // drag fallback active
      }
    }
  };

  private handleMouseUp = (): void => {
    this.isDragging = false;
  };

  private handleTouchStart = (e: TouchEvent): void => {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    if (this.activeLookTouchId === null && e.changedTouches.length > 0) {
      const t = e.changedTouches[0];
      this.activeLookTouchId = t.identifier;
      this.lastDragX = t.clientX;
      this.lastDragY = t.clientY;
    }
    e.preventDefault();
  };

  private handleTouchMove = (e: TouchEvent): void => {
    if (this.phase !== 'playing' || this.activeLookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.activeLookTouchId) {
        this.applyLookDelta((t.clientX - this.lastDragX) * 2.1, (t.clientY - this.lastDragY) * 1.9);
        this.lastDragX = t.clientX;
        this.lastDragY = t.clientY;
        e.preventDefault();
        break;
      }
    }
  };

  private handleTouchEnd = (e: TouchEvent): void => {
    if (this.activeLookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.activeLookTouchId) {
        this.activeLookTouchId = null;
        break;
      }
    }
  };

  private applyLookDelta(dx: number, dy: number): void {
    const sens = 0.0022 * this.sensitivity;
    this.playerYaw -= dx * sens;
    this.playerPitch = Math.max(-1.18, Math.min(1.18, this.playerPitch - dy * sens));
    this.swayX = THREE.MathUtils.clamp(this.swayX - dx * 0.0005, -0.045, 0.045);
    this.swayY = THREE.MathUtils.clamp(this.swayY + dy * 0.0005, -0.04, 0.04);
    if (this.isHiding) {
      const centerYaw = Math.PI / 2;
      this.playerYaw = Math.max(centerYaw - 0.5, Math.min(centerYaw + 0.5, this.playerYaw));
      this.playerPitch = Math.max(-0.36, Math.min(0.36, this.playerPitch));
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    const dom = this.renderer.domElement;
    dom.addEventListener('mousemove', this.handleMouseMove);
    dom.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    dom.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    dom.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    window.addEventListener('touchend', this.handleTouchEnd);
    window.addEventListener('touchcancel', this.handleTouchEnd);
  }

  // --- CHECKPOINT SAVE / LOAD ---
  private saveCheckpoint(): void {
    const cp: SavedCheckpoint = {
      stage: this.stage,
      chapterNumber: this.getChapterMeta().number,
      elapsedSeconds: Math.floor(this.gameElapsed),
      hasBasementKey: this.hasBasementKey,
      hasMasterKey: this.hasMasterKey,
      hasSilverSeal: this.hasSilverSeal,
      livingLightOn: this.livingLightOn,
      radioOff: this.radioOff,
      phoneChecked: this.phoneChecked,
      stoveOff: this.stoveOff,
      clockChecked: this.clockChecked,
      photosCollected: this.photosCollected,
      junctionsReset: this.junctionsReset,
      basementPowerOn: this.basementPowerOn,
      fusesCollected: this.fusesCollected,
      tapesCollected: this.tapesCollected,
      valvesClosed: this.valvesClosed,
      cylindersCollected: this.cylindersCollected,
      sealPlaced: this.sealPlaced,
      notesFound: this.notesFound,
    };
    this.savedCheckpoint = cp;
    try {
      localStorage.setItem(CHECKPOINT_KEY, JSON.stringify(cp));
    } catch {
      // ignore
    }
  }

  public startNewGame(): void {
    this.audio.unlock();
    this.resetWorld();
    this.phase = 'playing';
    this.audio.setPartyMusicActive(true);
    this.showStatus('از دستشویی خارج شو و ببین چرا صدای مهمونی اینجوریه...', 4.2);
    this.emitSnapshot();
    if (!this.isTouchDevice) {
      try {
        this.renderer.domElement.requestPointerLock?.();
      } catch {
        // safe
      }
    }
  }

  public continueFromCheckpoint(): void {
    if (!this.savedCheckpoint) {
      this.startNewGame();
      return;
    }
    this.audio.unlock();
    this.resetWorld();
    const cp = this.savedCheckpoint;
    this.stage = cp.stage;
    this.gameElapsed = cp.elapsedSeconds;
    this.partyCutDone = true;
    this.hasBasementKey = cp.hasBasementKey;
    this.hasMasterKey = cp.hasMasterKey;
    this.hasSilverSeal = cp.hasSilverSeal;
    this.livingLightOn = cp.livingLightOn;
    this.radioOff = cp.radioOff;
    this.phoneChecked = cp.phoneChecked;
    this.stoveOff = cp.stoveOff;
    this.clockChecked = cp.clockChecked ?? false;
    this.photosCollected = cp.photosCollected ?? 0;
    this.junctionsReset = cp.junctionsReset ?? 0;
    this.basementPowerOn = cp.basementPowerOn;
    this.fusesCollected = cp.fusesCollected;
    this.tapesCollected = cp.tapesCollected;
    this.valvesClosed = cp.valvesClosed;
    this.cylindersCollected = cp.cylindersCollected ?? 0;
    this.sealPlaced = cp.sealPlaced ?? false;
    this.notesFound = cp.notesFound;

    this.level.livingSwitchLed.emissive.setHex(this.livingLightOn ? 0x3bff88 : 0xffaa2b);
    this.level.livingSwitchRocker.rotation.x = this.livingLightOn ? -0.28 : 0.28;
    if (this.radioOff) {
      this.level.radioLed.emissive.setHex(0x2d8a55);
      this.level.radioLight.intensity = 0;
    }
    if (this.stoveOff) {
      this.level.stoveLed.emissive.setHex(0x2d8a55);
      this.level.stoveLight.intensity = 0;
    }
    if (this.clockChecked) this.level.clockLed.emissive.setHex(0x3bff88);
    if (this.hasBasementKey) {
      const bDoor = this.level.doors.find((d) => d.id === 'basement');
      if (bDoor) bDoor.locked = false;
    }
    if (this.junctionsReset >= 2) {
      this.junctionStates = [true, true];
      this.level.junctionLeds.forEach((m) => m.emissive.setHex(0x3bff88));
      this.level.junctionLevers.forEach((lv) => (lv.rotation.x = 0.6));
    }
    if (this.basementPowerOn) {
      this.level.basementBreakerLever.rotation.x = 0.65;
      this.level.basementBreakerLed.emissive.setHex(0x3bff88);
    }
    if (this.valvesClosed >= 3) {
      this.valveStates = [true, true, true];
      this.level.valveLeds.forEach((m) => m.emissive.setHex(0x3bff88));
      this.level.valvePivots.forEach((vp) => (vp.rotation.z = Math.PI * 0.85));
    }
    if (this.hasSilverSeal) {
      this.level.safeDoorPivot.rotation.y = -1.65;
      this.level.safeLed.emissive.setHex(0x3bff88);
    }
    if (this.sealPlaced) {
      this.level.sealOrbMesh.visible = true;
      this.level.sealLed.emissive.setHex(0x3bff88);
    }
    if (this.stage === 'ch14_escape_house') {
      this.frontDoorUnlocked = true;
      this.level.frontDoorLed.emissive.setHex(0x3bff88);
      this.taskTimer = 130;
    }

    this.audio.setPartyMusicActive(false);
    this.playerPos.set(0.8, 3.2, -1.6);
    this.playerYaw = Math.PI * 0.28;
    this.phase = 'playing';
    this.syncMissionItemVisibility();
    this.showStatus(`بازگشت به چک‌پوینت: فصل ${cp.chapterNumber} از ${TOTAL_CHAPTERS}`, 3.5);
    if (this.stage === 'ch14_escape_house') this.monster.spawnChase(2.8, -3.0, 2.0, 2.95, true);
    else if (cp.chapterNumber >= 6) this.monster.spawnPatrol(0.5, 0, -2.5);
    this.emitSnapshot();
  }

  public pauseGame(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.clearTouchInputs();
      this.keys.clear();
      if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock?.();
      this.emitSnapshot();
    }
  }

  public resumeGame(): void {
    if (this.phase === 'paused') {
      this.phase = 'playing';
      this.audio.unlock();
      this.emitSnapshot();
    }
  }

  public closeNote(): void {
    this.activeNote = null;
    this.phase = 'playing';
    this.emitSnapshot();
  }

  public returnToTitle(): void {
    this.resetWorld();
    this.phase = 'title';
    this.cartoon.setMode('ep2', 'بیا بازی کنیم...');
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock?.();
    this.emitSnapshot();
  }

  private clearTouchInputs(): void {
    this.joyX = 0;
    this.joyY = 0;
    this.mobileSprint = false;
    this.activeLookTouchId = null;
    this.isDragging = false;
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.getMuted());
    this.emitSnapshot();
  }

  public setVolume(v: number): void {
    this.audio.unlock();
    this.audio.setVolume(v);
    this.emitSnapshot();
  }

  public setSensitivity(s: number): void {
    this.sensitivity = Math.max(0.4, Math.min(2.2, s));
    this.emitSnapshot();
  }

  public toggleFlashlight(): void {
    if (this.isHiding) return;
    if (this.battery <= 0 && !this.flashlightOn) return;
    this.flashlightOn = !this.flashlightOn;
    this.audio.playFlashlightClick();
    this.emitSnapshot();
  }

  public reloadBattery(): void {
    if (this.batteriesReserve <= 0 || this.battery >= 95) return;
    this.batteriesReserve -= 1;
    this.battery = 100;
    this.flashlightOn = true;
    this.audio.playPickup();
    this.showStatus('باتری چراغ‌قوه تعویض شد.', 2.0);
    this.emitSnapshot();
  }

  public setMobileMove(code: string, down: boolean): void {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  public setJoystick(x: number, y: number): void {
    const mag = Math.hypot(x, y);
    if (mag < 0.08) {
      this.joyX = 0;
      this.joyY = 0;
      return;
    }
    const clamped = Math.min(1, mag);
    this.joyX = (x / mag) * clamped;
    this.joyY = (y / mag) * clamped;
  }

  public toggleCrouch(): void {
    if (this.phase !== 'playing' || this.isHiding) return;
    this.isCrouching = !this.isCrouching;
    if (this.isCrouching) this.mobileSprint = false;
    this.emitSnapshot();
  }

  public setMobileSprint(active: boolean): void {
    if (this.isHiding) {
      this.mobileSprint = false;
      return;
    }
    this.mobileSprint = active;
    if (active) this.isCrouching = false;
  }

  public triggerInteract(): void {
    if (this.phase === 'playing') this.tryInteract();
  }

  private toggleClosetHide(): void {
    if (!this.isHiding) {
      this.isHiding = true;
      this.isCrouching = false;
      this.isSprinting = false;
      this.mobileSprint = false;
      this.joyX = 0;
      this.joyY = 0;
      this.flashlightOn = false;
      this.playerPos.copy(this.level.closetInsidePos);
      this.playerYaw = Math.PI / 2;
      this.playerPitch = 0.0;
      this.closetDoorTimer = 0.5;
      this.audio.playDoorCreak(false);
      this.showStatus('داخل کمد هال قایم شدی — برای خروج E بزن.', 3.4);
    } else {
      this.isHiding = false;
      this.playerPos.copy(this.level.closetExitPos);
      this.playerYaw = Math.PI / 2;
      this.playerPitch = 0.0;
      this.closetDoorTimer = 0.55;
      this.audio.playDoorCreak(true);
    }
  }

  private resetWorld(): void {
    this.stage = 'bathroom_intro';
    this.playerPos.set(-3.8, 3.2, 4.7);
    this.playerYaw = -Math.PI * 0.5;
    this.playerPitch = -0.02;
    this.camHeight = 1.64;
    this.battery = 100;
    this.batteriesReserve = 4;
    this.flashlightOn = true;
    this.stamina = 100;
    this.isCrouching = false;
    this.isHiding = false;
    this.closetDoorTimer = 0;
    this.closetDoorAngle = 0;
    this.isSprinting = false;
    this.ambushDone = false;
    this.ch4AmbushDone = false;
    this.ambushActive = false;
    this.ambushKind = 'ch2';
    this.ambushHideTimer = 0;
    this.ambushGraceTimer = 0;
    this.fearLevel = 0;
    this.cameraShake = 0;
    this.gameElapsed = 0;
    this.partyCutDone = false;
    this.livingLightOn = false;
    this.radioOff = false;
    this.phoneChecked = false;
    this.stoveOff = false;
    this.hasBasementKey = false;
    this.clockChecked = false;
    this.photosCollected = 0;
    this.fusesCollected = 0;
    this.junctionStates = [false, false];
    this.junctionsReset = 0;
    this.tapesCollected = 0;
    this.basementPowerOn = false;
    this.valveStates = [false, false, false];
    this.valvesClosed = 0;
    this.hasSilverSeal = false;
    this.sealPlaced = false;
    this.cylindersCollected = 0;
    this.hasMasterKey = false;
    this.frontDoorUnlocked = false;
    this.notesFound = 0;
    this.activeNote = null;
    this.taskTimer = null;
    this.cartoonLine = null;
    this.cartoonMood = null;
    this.deathReason = null;
    this.blackoutActive = false;
    this.blackoutTimer = 0;
    this.blackoutCooldown = 26;
    this.blackoutSpawnedMonster = false;
    this.pendingBlackoutSpawnTimer = 0;
    this.pendingAmbushSpawnTimer = 0;
    this.flashlightCutTimer = 0;
    this.scareFlash = 0;
    this.ambientScareTimer = 15;
    this.clearTouchInputs();
    this.keys.clear();

    this.cartoon.setMode('static', '...بیا کارتون ببینیم');
    this.hemiLight.intensity = 0.26;
    this.fog.density = 0.086;
    this.level.houseLights.forEach(({ light, baseIntensity }) => (light.intensity = baseIntensity));
    this.level.lampBulbMats.forEach((m) => (m.emissiveIntensity = 1.65));
    this.level.livingLampMats.forEach((m) => (m.emissiveIntensity = 0));
    this.level.basementBulbMat.emissiveIntensity = 2.2;
    this.level.livingRoomLights.forEach((l) => (l.intensity = 0));
    this.level.livingSwitchLed.emissive.setHex(0xffaa2b);
    this.level.livingSwitchRocker.rotation.x = 0.28;
    this.level.radioLed.emissive.setHex(0xff422b);
    this.level.radioLight.intensity = 1.4;
    this.level.stoveLed.emissive.setHex(0xff6b24);
    this.level.stoveLight.intensity = 1.5;
    this.level.clockLed.emissive.setHex(0xffaa2b);
    this.level.junctionLeds.forEach((m) => m.emissive.setHex(0xff3b24));
    this.level.junctionLevers.forEach((lv) => (lv.rotation.x = -0.55));
    this.level.kitchenKeyMesh.visible = false;
    this.level.masterKeyMesh.visible = false;
    this.level.safeDoorPivot.rotation.y = 0;
    this.level.safeLed.emissive.setHex(0xffaa2b);
    this.level.sealOrbMesh.visible = false;
    this.level.sealLed.emissive.setHex(0xffaa2b);
    this.level.valveLeds.forEach((m) => m.emissive.setHex(0xff552b));
    this.level.valvePivots.forEach((vp) => (vp.rotation.z = 0));
    this.level.basementBreakerLever.rotation.x = -0.6;
    this.level.basementBreakerLed.emissive.setHex(0xff3624);
    this.level.frontDoorLed.emissive.setHex(0xff2e1f);
    this.level.frontDoorPivot.rotation.y = 0;
    this.level.frontDoorCollider.minX = -0.95;
    this.level.frontDoorCollider.maxX = 0.95;
    this.level.closetLeftDoor.rotation.y = 0;
    this.level.closetRightDoor.rotation.y = 0;
    this.level.collectibles.forEach((c) => {
      c.collected = false;
    });
    this.syncMissionItemVisibility();
    this.level.doors.forEach((d) => {
      d.isOpen = false;
      d.locked = d.id === 'basement';
      d.targetAngle = 0;
      d.currentAngle = 0;
      d.pivot.rotation.y = 0;
      d.collider.minX = d.origBox.minX;
      d.collider.maxX = d.origBox.maxX;
    });
    this.monster.hide();
    this.audio.setPartyMusicActive(true);
  }

  private getChapterMeta(): { number: number; title: string; obj: string; hint: string; tasks: SubTaskItem[] } {
    switch (this.stage) {
      case 'bathroom_intro':
        return { number: 1, title: 'مهمانی ساکت', obj: 'از دستشویی خارج شو', hint: 'موزیک مهمانی از طبقه پایین میاد...', tasks: [] };
      case 'explore_to_tv':
        return { number: 1, title: 'مهمانی ساکت', obj: 'به اتاق تلویزیون در طبقه بالا برو', hint: 'روی تلویزیون قدیمی E بزن تا کارتون پخش شود', tasks: [] };
      case 'ch2_living_light':
        return {
          number: 2,
          title: 'چراغ‌های خاموش',
          obj: 'برو حال و کلید چراغ روی دیوار را بزن',
          hint: 'روی دیوار کنار راه‌پله همکف نصب شده',
          tasks: [{ label: 'روشن کردن چراغ حال', done: this.livingLightOn }],
        };
      case 'return_for_ep2':
        if (this.ambushActive) {
          return {
            number: 2,
            title: 'مخفی شو!',
            obj: this.isHiding ? 'نفس نکش — صبر کن تا مرد کلاه‌کج بره!' : 'بدو قایم شو داخل کمد هال!',
            hint: 'کمد چوبی کرکره‌ای کنار دیوار شرقی هال (نور کهربایی)',
            tasks: [{ label: 'مخفی شدن داخل کمد هال', done: this.isHiding }],
          };
        }
        return { number: 2, title: 'بازگشت به تلویزیون', obj: 'برگرد پیش تلویزیون طبقه بالا', hint: 'قسمت بعدی شروع شده...', tasks: [] };
      case 'ch3_radio_phone':
        return {
          number: 3,
          title: 'مهمانی نیمه‌تمام',
          obj: 'رادیو را خاموش کن و پیام گوشی را بخوان',
          hint: 'روی میز پذیرایی طبقه همکف',
          tasks: [
            { label: 'خاموش کردن رادیو حال', done: this.radioOff },
            { label: 'خواندن گوشی رهاشده', done: this.phoneChecked },
          ],
        };
      case 'return_for_ep3':
        return { number: 3, title: 'بازگشت به تلویزیون', obj: 'برگرد پیش تلویزیون طبقه بالا', hint: 'کارتون منتظرت است...', tasks: [] };
      case 'ch4_kitchen_stove_key':
        return {
          number: 4,
          title: 'رازِ آشپزخانه',
          obj: 'گاز را ببند و کلید زیرزمین را بردار',
          hint: 'روی کانتر آشپزخانه در طبقه همکف',
          tasks: [
            { label: 'بستن شیر گاز آشپزخانه', done: this.stoveOff },
            { label: 'برداشتن کلید زیرزمین', done: this.hasBasementKey },
          ],
        };
      case 'return_for_ep4':
        return { number: 4, title: 'بازگشت به تلویزیون', obj: 'برگرد پیش تلویزیون طبقه بالا', hint: 'صدای خنده‌اش عوض شده...', tasks: [] };
      case 'ch5_clock_and_photos':
        return {
          number: 5,
          title: 'ساعت متوقف‌شده',
          obj: 'ساعت دیواری (۲۳:۴۸) را ببین و ۲ عکس را پیدا کن',
          hint: 'ساعت روی دیوار شمالی حال؛ عکس‌ها در راهروی بالا و میز آشپزخانه',
          tasks: [
            { label: 'بررسی ساعت دیواری حال', done: this.clockChecked },
            { label: `پیدا کردن عکس‌ها (${this.photosCollected} / 2)`, done: this.photosCollected >= 2 },
          ],
        };
      case 'return_for_ep5':
        return { number: 5, title: 'بازگشت به تلویزیون', obj: 'برگرد پیش تلویزیون طبقه بالا', hint: 'مواظب سایه پشت سرت باش!', tasks: [] };
      case 'ch6_collect_fuses':
        return {
          number: 6,
          title: 'سه فیوز گمشده',
          obj: 'هر ۳ فیوز برق را پیدا کن',
          hint: 'راهروی بالا، حال و آشپزخانه — بی‌صدا حرکت کن!',
          tasks: [{ label: `جمع‌آوری فیوزها (${this.fusesCollected} / 3)`, done: this.fusesCollected >= 3 }],
        };
      case 'return_for_ep6':
        return { number: 6, title: 'بازگشت به تلویزیون', obj: 'برگرد پیش تلویزیون طبقه بالا', hint: 'فیوزها آماده‌اند...', tasks: [] };
      case 'ch7_junction_boxes':
        return {
          number: 7,
          title: 'جعبه‌فیوزهای فرعی',
          obj: '۲ جعبه‌فیوز دیواری را ریست کن',
          hint: 'یکی روی دیوار راهروی بالا و یکی روی دیوار آشپزخانه',
          tasks: [{ label: `جعبه‌فیوزهای دیواری (${this.junctionsReset} / 2)`, done: this.junctionsReset >= 2 }],
        };
      case 'return_for_ep7':
        return { number: 7, title: 'بازگشت به تلویزیون', obj: 'برگرد پیش تلویزیون طبقه بالا', hint: 'صدای نفس کشیدن از نزدیک میاد...', tasks: [] };
      case 'ch8_find_tapes':
        return {
          number: 8,
          title: 'نوارهای فراموش‌شده',
          obj: 'هر ۴ نوار VHS را پیدا کن',
          hint: 'حمام، راهروی بالا، آشپزخانه و قفسه پذیرایی',
          tasks: [{ label: `نوارهای ویدیویی (${this.tapesCollected} / 4)`, done: this.tapesCollected >= 4 }],
        };
      case 'return_for_ep8':
        return { number: 8, title: 'بازگشت به تلویزیون', obj: 'برگرد پیش تلویزیون طبقه بالا', hint: 'حقیقت معلوم شد...', tasks: [] };
      case 'ch9_basement_breaker':
        return {
          number: 9,
          title: 'فرود به زیرزمین',
          obj: 'در زیرزمین را باز کن و برق اصلی را بزن',
          hint: 'تابلوی برق روی دیوار شمالی زیرزمین است',
          tasks: [{ label: 'وصل کردن تابلوی برق زیرزمین', done: this.basementPowerOn }],
        };
      case 'return_for_ep9':
        return { number: 9, title: 'بازگشت به تلویزیون', obj: 'برگرد پیش تلویزیون طبقه بالا', hint: 'فشار کوره بالا رفته...', tasks: [] };
      case 'ch10_steam_valves':
        return {
          number: 10,
          title: 'لوله‌های بخار',
          obj: 'هر ۳ شیر بخار زیرزمین را ببند',
          hint: 'دو شیر روی کوره و یکی روی لوله دیوار غربی',
          tasks: [{ label: `بستن شیرهای بخار (${this.valvesClosed} / 3)`, done: this.valvesClosed >= 3 }],
        };
      case 'return_for_ep10':
        return { number: 10, title: 'بازگشت به تلویزیون', obj: 'برگرد پیش تلویزیون طبقه بالا', hint: 'حالا نوبت گاوصندوق است...', tasks: [] };
      case 'ch11_bedroom_safe':
        return {
          number: 11,
          title: 'گاوصندوق اتاق خواب',
          obj: 'گاوصندوق اتاق تلویزیون را باز کن (رمز ۴۷۲)',
          hint: 'مهر نقره‌ای داخل گاوصندوق است',
          tasks: [{ label: 'باز کردن گاوصندوق', done: this.hasSilverSeal }],
        };
      case 'return_for_ep11':
        return { number: 11, title: 'بازگشت به تلویزیون', obj: 'برای دستور بعدی به تلویزیون نگاه کن', hint: 'در خانه را بشکن...', tasks: [] };
      case 'ch12_seal_and_cylinders':
        return {
          number: 12,
          title: 'آیین مهر نقره‌ای',
          obj: 'مهر را کنار در ورودی بگذار و ۲ سیلندر برنجی را بردار',
          hint: 'پایه مهر سمت چپ در ورودی؛ سیلندرها در حمام و آشپزخانه',
          tasks: [
            { label: 'قرار دادن مهر کنار در ورودی', done: this.sealPlaced },
            { label: `سیلندرهای برنجی (${this.cylindersCollected} / 2)`, done: this.cylindersCollected >= 2 },
          ],
        };
      case 'return_for_ep12':
        return { number: 12, title: 'بازگشت به تلویزیون', obj: 'برای آخرین دستور به تلویزیون نگاه کن', hint: 'نفس آخر...', tasks: [] };
      case 'ch13_master_key':
        return {
          number: 13,
          title: 'کلید اصلی',
          obj: 'کلید اصلی خانه را از پشت کوره زیرزمین بردار',
          hint: 'مواظب مرد کلاه‌کج باش!',
          tasks: [{ label: 'برداشتن کلید اصلی زیرزمین', done: this.hasMasterKey }],
        };
      case 'ch14_escape_house':
        return {
          number: 14,
          title: 'فرار نهایی',
          obj: 'بدو سمت درب ورودی شمالی و فرار کن!',
          hint: 'آژیر فعال شد — اصلاً نایست!',
          tasks: [{ label: 'خروج از خانه', done: false }],
        };
    }
  }

  private isChapterAtLeast(minChapter: number): boolean {
    return this.getChapterMeta().number >= minChapter;
  }

  private syncMissionItemVisibility(): void {
    const ch = this.getChapterMeta().number;
    this.level.kitchenKeyMesh.visible = this.stage === 'ch4_kitchen_stove_key' && !this.hasBasementKey;
    this.level.masterKeyMesh.visible = this.stage === 'ch13_master_key' && !this.hasMasterKey;

    this.level.collectibles.forEach((c) => {
      if (c.collected) {
        c.group.visible = false;
        return;
      }
      if (c.kind === 'battery') {
        c.group.visible = true;
      } else if (c.id === 'note-party') {
        c.group.visible = this.stage === 'ch3_radio_phone' && !this.phoneChecked;
      } else if (c.kind === 'photo') {
        c.group.visible = this.stage === 'ch5_clock_and_photos';
      } else if (c.kind === 'fuse') {
        c.group.visible = this.stage === 'ch6_collect_fuses';
      } else if (c.kind === 'tape') {
        c.group.visible = this.stage === 'ch8_find_tapes';
      } else if (c.id === 'note-basement') {
        c.group.visible = ch >= 9;
      } else if (c.kind === 'cylinder') {
        c.group.visible = this.stage === 'ch12_seal_and_cylinders';
      } else {
        c.group.visible = false;
      }
    });
  }

  private triggerBlackout(duration = 10.5, spawnVillain = true): void {
    if (this.blackoutActive) return;
    this.blackoutActive = true;
    this.blackoutTimer = duration;
    this.flashlightCutTimer = 1.1;
    this.scareFlash = 0.65;
    this.cameraShake = Math.max(this.cameraShake, 0.28);
    this.audio.playBlackoutTrip();
    this.audio.playCreepyWhisper();

    if (spawnVillain) {
      this.pendingBlackoutSpawnFloorY = this.getTargetFloorY(this.playerPos.x, this.playerPos.z, this.playerPos.y);
      this.pendingBlackoutSpawnTimer = 3.0;
      this.showStatus('صدای نویز و قطع برق! ۳ ثانیه فرصت داری قایم بشی یا چراغ‌قوه رو خاموش کنی!', 3.6);
    } else {
      this.pendingBlackoutSpawnTimer = 0;
      this.showStatus('برق قطع شد... قایم شو یا چراغ‌قوه رو خاموش کن!', 3.8);
    }
    this.blackoutCooldown = 52 + Math.random() * 25;
    this.emitSnapshot();
  }

  private endBlackout(): void {
    this.blackoutActive = false;
    this.blackoutTimer = 0;
    this.pendingBlackoutSpawnTimer = 0;
    this.audio.playPowerRestore();
    const permanent = this.getChapterMeta().number >= 6;
    if ((this.blackoutSpawnedMonster && !permanent) || (this.ambushDone && !this.ambushActive && !permanent)) {
      this.monster.hide();
      this.showStatus('برق برگشت... ولی حس می‌کنی هنوز نگاهت می‌کنه.', 3.2);
    } else if (!permanent) {
      this.monster.hide();
      this.showStatus('برق دوباره وصل شد.', 2.6);
    }
    this.blackoutSpawnedMonster = false;
    this.emitSnapshot();
  }

  private triggerPunishment(reason: string): void {
    this.deathReason = reason;
    this.cartoon.setMode('angry', 'دیر کردی... نوبت منه!');
    this.audio.playCartoonJingle(true);
    this.showCartoonSpeech('دستور کارتون رو به موقع انجام ندادی! داره میاد سراغت...', 'angry', 5.0);
    this.triggerBlackout(16, false);
    const bx = Math.max(-5.2, Math.min(5.2, this.playerPos.x + Math.sin(this.playerYaw) * 5.2));
    const bz = Math.max(-5.2, Math.min(5.2, this.playerPos.z + Math.cos(this.playerYaw) * 5.2));
    this.monster.spawnChase(bx, this.playerPos.y, bz, 3.85, true);
    this.cameraShake = 0.34;
  }

  private showStatus(msg: string, sec = 3.0): void {
    this.statusMessage = msg;
    this.statusTimer = sec;
  }

  private showCartoonSpeech(line: string, mood: NonNullable<HudSnapshot['cartoonMood']>, sec = 6.5): void {
    this.cartoonLine = line;
    this.cartoonMood = mood;
    this.cartoonLineTimer = sec;
  }

  private tryInteract(): void {
    if (!this.currentTarget) return;
    const t = this.currentTarget;

    if (t.type === 'door' && t.id) {
      const door = this.level.doors.find((d) => d.id === t.id);
      if (door) this.toggleDoor(door);
    } else if (t.type === 'tv') {
      this.interactTV();
    } else if (t.type === 'lightSwitch') {
      this.interactLightSwitch();
    } else if (t.type === 'radio') {
      if (this.stage !== 'ch3_radio_phone' || this.radioOff) return;
      this.radioOff = true;
      this.level.radioLed.emissive.setHex(0x2d8a55);
      this.level.radioLight.intensity = 0;
      this.audio.playSwitchClick();
      this.showStatus('رادیو خاموش شد...', 2.4);
      this.triggerBlackout(9.5, true);
      this.checkCh3Complete();
    } else if (t.type === 'stove') {
      if (this.stage !== 'ch4_kitchen_stove_key' || this.stoveOff) return;
      this.stoveOff = true;
      this.level.stoveLed.emissive.setHex(0x2d8a55);
      this.level.stoveLight.intensity = 0;
      this.audio.playSwitchClick();
      this.showStatus('شیر گاز آشپزخانه بسته شد.', 2.6);
      this.checkCh4Complete();
    } else if (t.type === 'basementKey') {
      if (this.stage !== 'ch4_kitchen_stove_key' || this.hasBasementKey) return;
      this.hasBasementKey = true;
      this.level.kitchenKeyMesh.visible = false;
      this.audio.playPickup();
      this.showStatus('کلید زیرزمین برداشته شد!', 2.8);
      this.triggerBlackout(10.5, true);
      this.checkCh4Complete();
    } else if (t.type === 'wallClock') {
      if (this.stage !== 'ch5_clock_and_photos' || this.clockChecked) return;
      this.clockChecked = true;
      this.level.clockLed.emissive.setHex(0x3bff88);
      this.audio.playDistantBang();
      this.audio.playCreepyWhisper();
      this.showStatus('ساعت دقیقاً روی ۲۳:۴۸ قفل شده — لحظه قطع شدن موزیک...', 3.6);
      this.triggerBlackout(8.5, true);
      this.checkCh5Complete();
    } else if (t.type === 'junction' && t.junctionIndex !== undefined) {
      if (this.stage !== 'ch7_junction_boxes' || this.junctionStates[t.junctionIndex]) return;
      this.junctionStates[t.junctionIndex] = true;
      this.junctionsReset += 1;
      this.level.junctionLeds[t.junctionIndex].emissive.setHex(0x3bff88);
      this.level.junctionLevers[t.junctionIndex].rotation.x = 0.6;
      this.audio.playBreakerClunk();
      this.showStatus(`جعبه‌فیوز دیواری ریست شد (${this.junctionsReset} از 2)`, 2.8);
      if (this.junctionsReset === 2) {
        this.stage = 'return_for_ep7';
        this.taskTimer = null;
        this.triggerBlackout(10.0, true);
        this.saveCheckpoint();
        this.showStatus('هر دو جعبه‌فیوز ریست شد! برگرد پیش تلویزیون.', 4.0);
      }
    } else if (t.type === 'basementBreaker') {
      if (this.stage !== 'ch9_basement_breaker' || this.basementPowerOn) return;
      this.basementPowerOn = true;
      this.level.basementBreakerLever.rotation.x = 0.65;
      this.level.basementBreakerLed.emissive.setHex(0x3bff88);
      this.audio.playBreakerClunk();
      this.cameraShake = 0.3;
      this.stage = 'return_for_ep9';
      this.taskTimer = null;
      this.syncMissionItemVisibility();
      this.saveCheckpoint();
      this.triggerBlackout(11.0, true);
      this.showStatus('برق اصلی پرید! بدو بالا پیش تلویزیون!', 4.2);
    } else if (t.type === 'valve' && t.valveIndex !== undefined) {
      if (this.stage !== 'ch10_steam_valves' || this.valveStates[t.valveIndex]) return;
      this.valveStates[t.valveIndex] = true;
      this.valvesClosed += 1;
      this.level.valveLeds[t.valveIndex].emissive.setHex(0x3bff88);
      this.level.valvePivots[t.valveIndex].rotation.z = Math.PI * 0.85;
      this.audio.playBreakerClunk();
      this.showStatus(`شیر بخار بسته شد (${this.valvesClosed} از 3)`, 2.8);
      if (this.valvesClosed === 2) this.triggerBlackout(9.5, true);
      if (this.valvesClosed >= 3) {
        this.stage = 'return_for_ep10';
        this.taskTimer = null;
        this.saveCheckpoint();
        this.showStatus('فشار بخار کنترل شد! برگرد بالا پیش تلویزیون.', 4.0);
      }
    } else if (t.type === 'safeBox') {
      if (this.stage !== 'ch11_bedroom_safe' || this.hasSilverSeal) return;
      this.hasSilverSeal = true;
      this.level.safeDoorPivot.rotation.y = -1.65;
      this.level.safeLed.emissive.setHex(0x3bff88);
      this.audio.playPickup();
      this.triggerBlackout(9.0, true);
      this.stage = 'return_for_ep11';
      this.taskTimer = null;
      this.saveCheckpoint();
      this.showStatus('گاوصندوق با رمز ۴۷۲ باز شد — مهر نقره‌ای را برداشتی!', 4.0);
    } else if (t.type === 'sealPedestal') {
      if (this.stage !== 'ch12_seal_and_cylinders' || this.sealPlaced || !this.hasSilverSeal) return;
      this.sealPlaced = true;
      this.level.sealOrbMesh.visible = true;
      this.level.sealLed.emissive.setHex(0x3bff88);
      this.audio.playBreakerClunk();
      this.showStatus('مهر نقره‌ای در جای خود قرار گرفت!', 2.8);
      this.checkCh12Complete();
    } else if (t.type === 'masterKey') {
      if (this.stage !== 'ch13_master_key' || this.hasMasterKey) return;
      this.hasMasterKey = true;
      this.frontDoorUnlocked = true;
      this.level.masterKeyMesh.visible = false;
      this.level.frontDoorLed.emissive.setHex(0x3bff88);
      this.audio.playPickup();
      this.audio.playSpottedSting();
      this.stage = 'ch14_escape_house';
      this.taskTimer = 130;
      this.cartoon.setMode('angry', 'فرار کن! دیگه راهی نداری!');
      this.showCartoonSpeech('وقت بازی تموم شد! بدو سمت درب ورودی شمالی قبل از اینکه بگیرمت!', 'angry', 5.5);
      this.triggerBlackout(12, false);
      this.monster.spawnChase(3.2, -3.0, 2.0, 2.95, true);
      this.syncMissionItemVisibility();
      this.saveCheckpoint();
    } else if (t.type === 'frontDoor') {
      if (!this.frontDoorUnlocked) {
        this.audio.playSwitchClick();
        this.showStatus('درب ورودی قفل است! هنوز مهر و کلید اصلی کامل نشده.', 3.2);
      } else {
        this.level.frontDoorCollider.minX = 999;
        this.level.frontDoorCollider.maxX = 999;
        this.level.frontDoorPivot.rotation.y = 1.6;
        this.audio.playDoorCreak(true);
        this.triggerVictory();
      }
    } else if (t.type === 'hidingCloset') {
      this.toggleClosetHide();
    } else if (t.type === 'collectible' && t.id) {
      const c = this.level.collectibles.find((x) => x.id === t.id);
      if (c && !c.collected && c.group.visible) this.pickupCollectible(c);
    }

    this.emitSnapshot();
  }

  private pickupCollectible(c: CampaignCollectible): void {
    if (c.kind === 'photo' && this.stage !== 'ch5_clock_and_photos') return;
    if (c.kind === 'fuse' && this.stage !== 'ch6_collect_fuses') return;
    if (c.kind === 'tape' && this.stage !== 'ch8_find_tapes') return;
    if (c.kind === 'cylinder' && this.stage !== 'ch12_seal_and_cylinders') return;
    if (c.id === 'note-party' && this.stage !== 'ch3_radio_phone') return;
    if (c.id === 'note-basement' && !this.isChapterAtLeast(9)) return;

    c.collected = true;
    c.group.visible = false;
    this.audio.playPickup();

    if (c.kind === 'battery') {
      this.batteriesReserve += 1;
      this.showStatus('باتری یدک برداشته شد (R برای تعویض).', 2.2);
      return;
    }

    if (c.kind === 'photo') {
      this.photosCollected += 1;
      if (c.note) {
        this.notesFound += 1;
        this.activeNote = c.note;
        this.phase = 'note';
        if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock?.();
      }
      this.checkCh5Complete();
      return;
    }

    if (c.kind === 'fuse') {
      this.fusesCollected += 1;
      this.showStatus(`فیوز برق پیدا شد (${this.fusesCollected} از 3)`, 2.8);
      if (this.fusesCollected === 2) this.triggerBlackout(10.0, true);
      if (this.stage === 'ch6_collect_fuses' && this.fusesCollected >= 3) {
        this.stage = 'return_for_ep6';
        this.taskTimer = null;
        this.syncMissionItemVisibility();
        this.saveCheckpoint();
        this.showStatus('هر ۳ فیوز پیدا شد! برگرد پیش تلویزیون طبقه بالا.', 3.8);
      }
      return;
    }

    if (c.kind === 'tape') {
      this.tapesCollected += 1;
      if (c.note) {
        this.notesFound += 1;
        this.activeNote = c.note;
        this.phase = 'note';
        if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock?.();
      }
      if (this.stage === 'ch8_find_tapes' && this.tapesCollected >= 4) {
        this.stage = 'return_for_ep8';
        this.taskTimer = null;
        this.syncMissionItemVisibility();
        this.saveCheckpoint();
      }
      return;
    }

    if (c.kind === 'cylinder') {
      this.cylindersCollected += 1;
      this.showStatus(`سیلندر برنجی پیدا شد (${this.cylindersCollected} از 2)`, 2.8);
      this.checkCh12Complete();
      return;
    }

    if (c.kind === 'note' && c.note) {
      this.notesFound += 1;
      if (c.id === 'note-party') {
        this.phoneChecked = true;
        this.checkCh3Complete();
      }
      this.activeNote = c.note;
      this.phase = 'note';
      if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock?.();
    }
  }

  private interactLightSwitch(): void {
    if (!this.isChapterAtLeast(2)) {
      this.audio.playSwitchClick();
      this.showStatus('اول برو طبقه بالا ببین صدای تلویزیون چیه.', 2.8);
      return;
    }
    this.livingLightOn = !this.livingLightOn;
    this.level.livingSwitchRocker.rotation.x = this.livingLightOn ? -0.28 : 0.28;
    this.level.livingRoomLights.forEach((l) => (l.intensity = this.blackoutActive ? 0 : this.livingLightOn ? 9.5 : 0));
    this.level.livingLampMats.forEach((m) => (m.emissiveIntensity = this.blackoutActive ? 0 : this.livingLightOn ? 2.1 : 0));
    this.level.livingSwitchLed.emissive.setHex(this.livingLightOn ? 0x3bff88 : 0xffaa2b);
    this.audio.playSwitchClick();
    if (this.stage === 'ch2_living_light' && this.livingLightOn) {
      this.audio.playPickup();
      this.stage = 'return_for_ep2';
      this.taskTimer = null;
      this.cartoon.setMode('static', '...برگرد بالا');
      this.saveCheckpoint();
      this.audio.playDistantBang();
      this.showStatus('آفرین! چراغ حال روشن شد... صبر کن، این صدای چی بود؟ برگرد بالا!', 4.2);
    } else {
      this.showStatus(this.livingLightOn ? 'چراغ حال روشن شد.' : 'چراغ حال خاموش شد.', 2.2);
    }
  }

  private checkCh3Complete(): void {
    if (this.stage === 'ch3_radio_phone' && this.radioOff && this.phoneChecked) {
      this.stage = 'return_for_ep3';
      this.taskTimer = null;
      this.saveCheckpoint();
      this.cartoon.setMode('static', '...قسمت بعدی آماده است');
      this.showStatus('عالی! حالا برگرد پیش تلویزیون طبقه بالا.', 3.8);
    }
  }

  private checkCh4Complete(): void {
    if (this.stage === 'ch4_kitchen_stove_key' && this.stoveOff && this.hasBasementKey) {
      this.stage = 'return_for_ep4';
      this.taskTimer = null;
      this.saveCheckpoint();
      this.cartoon.setMode('ep2', 'برگرد بالا...');
      this.showStatus('کار در آشپزخانه تمام شد! برگرد پیش تلویزیون طبقه بالا.', 3.8);
    }
  }

  private checkCh5Complete(): void {
    if (this.stage === 'ch5_clock_and_photos' && this.clockChecked && this.photosCollected >= 2) {
      this.stage = 'return_for_ep5';
      this.taskTimer = null;
      this.syncMissionItemVisibility();
      this.saveCheckpoint();
      this.showStatus('راز ساعت و عکس‌ها مشخص شد! برگرد پیش تلویزیون.', 4.0);
    }
  }

  private checkCh12Complete(): void {
    if (this.stage === 'ch12_seal_and_cylinders' && this.sealPlaced && this.cylindersCollected >= 2) {
      this.stage = 'return_for_ep12';
      this.taskTimer = null;
      this.syncMissionItemVisibility();
      this.saveCheckpoint();
      this.showStatus('قفل بیرونی ضعیف شد! برای آخرین دستور برگرد پیش تلویزیون.', 4.0);
    }
  }

  private toggleDoor(door: DoorEntity): void {
    if (door.locked) {
      if (door.id === 'basement' && this.hasBasementKey) {
        door.locked = false;
        this.audio.playPickup();
        this.showStatus('قفل در زیرزمین باز شد!', 2.6);
      } else {
        this.audio.playSwitchClick();
        this.showStatus('در زیرزمین قفل است! کلیدش در آشپزخانه است.', 2.6);
        return;
      }
    }
    door.isOpen = !door.isOpen;
    door.targetAngle = door.isOpen ? door.openSign * 1.58 : 0;
    this.audio.playDoorCreak(door.isOpen);
    if (door.isOpen) {
      door.collider.minX = 999;
      door.collider.maxX = 999;
    } else {
      door.collider.minX = door.origBox.minX;
      door.collider.maxX = door.origBox.maxX;
    }

    if (door.id === 'bathroom' && door.isOpen && !this.partyCutDone) {
      this.partyCutDone = true;
      this.audio.setPartyMusicActive(false);
      this.audio.playDoorSlam();
      this.stage = 'explore_to_tv';
      this.showStatus('موسیقی قطع شد... هیچکس نیست! صدای تلویزیون از اتاق خواب میاد.', 4.6);
    }
  }

  private interactTV(): void {
    switch (this.stage) {
      case 'bathroom_intro':
      case 'explore_to_tv':
        this.stage = 'ch2_living_light';
        this.taskTimer = 120;
        this.cartoon.setMode('ep1', 'کلید چراغ حال رو بزن!');
        this.audio.playCartoonJingle(false);
        this.showCartoonSpeech('سلام دوست خوبم! چرا مهمونی انقدر تاریکه؟ زود باش برو پایین و کلید چراغ روی دیوار کنار پله رو روشن کن!', 'friendly', 7);
        this.saveCheckpoint();
        break;
      case 'return_for_ep2':
        this.stage = 'ch3_radio_phone';
        this.taskTimer = 140;
        this.cartoon.setMode('ep2', 'رادیو رو خاموش کن!');
        this.audio.playCartoonJingle(false);
        this.showCartoonSpeech('آفرین! حالا اون رادیوی مزاحم توی حال رو خاموش کن و پیام گوشی روی میز رو بخون...', 'friendly', 7);
        break;
      case 'return_for_ep3':
        this.stage = 'ch4_kitchen_stove_key';
        this.taskTimer = 160;
        this.cartoon.setMode('ep2', 'گاز رو ببند و کلید رو بردار');
        this.audio.playCartoonJingle(false);
        this.showCartoonSpeech('بوی گاز میاد! بدو آشپزخانه شیر گاز رو ببند و کلید زیرزمین رو بردار...', 'uneasy', 7.5);
        break;
      case 'return_for_ep4':
        this.stage = 'ch5_clock_and_photos';
        this.taskTimer = 200;
        this.cartoon.setMode('ep3', 'ساعت دیواری و ۲ عکس!');
        this.audio.playCartoonJingle(true);
        this.showCartoonSpeech('چرا ساعت حال متوقف شده؟ نگاش کن و دوتا عکس یادگاری رو هم از راهروی بالا و آشپزخانه جمع کن...', 'uneasy', 8);
        break;
      case 'return_for_ep5':
        this.stage = 'ch6_collect_fuses';
        this.taskTimer = 240;
        this.cartoon.setMode('ep3', '۳ فیوز گمشده رو پیدا کن');
        this.audio.playCartoonJingle(true);
        this.showCartoonSpeech('خب... حالا وقت قایم‌موشکه! ۳ فیوز برق تو خونه قایم شده. اون بیرونه، بی‌صدا حرکت کن!', 'uneasy', 8);
        this.monster.spawnPatrol(0.5, 0.0, -2.5);
        break;
      case 'return_for_ep6':
        this.stage = 'ch7_junction_boxes';
        this.taskTimer = 220;
        this.cartoon.setMode('ep4', '۲ جعبه‌فیوز دیواری رو ریست کن');
        this.audio.playCartoonJingle(true);
        this.showCartoonSpeech('حالا برو دوتا جعبه‌فیوز روی دیوار راهروی بالا و دیوار آشپزخانه رو بزن تا برق بره پایین...', 'twisted', 8);
        break;
      case 'return_for_ep7':
        this.stage = 'ch8_find_tapes';
        this.taskTimer = 260;
        this.cartoon.setMode('ep4', '۴ نوار VHS رو جمع کن!');
        this.audio.playCartoonJingle(true);
        this.showCartoonSpeech('هنوز زنده‌ای؟ ۴ نوار VHS دوستای قبلیت رو پیدا کن تا بفهمی چه بلایی سرشون اومده...', 'twisted', 8);
        break;
      case 'return_for_ep8':
        this.stage = 'ch9_basement_breaker';
        this.taskTimer = 210;
        this.cartoon.setMode('ep4', 'برو زیرزمین و برق رو بزن!');
        this.audio.playCartoonJingle(true);
        this.showCartoonSpeech('در زیرزمین رو باز کن و کلید برق اصلی روی دیوار شمالی رو بزن!', 'twisted', 7.5);
        break;
      case 'return_for_ep9':
        this.stage = 'ch10_steam_valves';
        this.taskTimer = 240;
        this.cartoon.setMode('ep5', '۳ شیر بخار زیرزمین!');
        this.audio.playCartoonJingle(true);
        this.showCartoonSpeech('فشار کوره داره می‌ترکه! هر ۳ شیر بخار توی زیرزمین رو سریع ببند!', 'twisted', 8);
        break;
      case 'return_for_ep10':
        this.stage = 'ch11_bedroom_safe';
        this.taskTimer = 170;
        this.cartoon.setMode('ep5', 'گاوصندوق همین اتاق!');
        this.audio.playCartoonJingle(true);
        this.showCartoonSpeech('رمز رو پیدا کردی؟ گاوصندوق همین اتاق خواب رو با رمز ۴۷۲ باز کن و مهر نقره‌ای رو بردار!', 'twisted', 8);
        break;
      case 'return_for_ep11':
        this.stage = 'ch12_seal_and_cylinders';
        this.taskTimer = 240;
        this.cartoon.setMode('angry', 'مهر و ۲ سیلندر برنجی!');
        this.audio.playCartoonJingle(true);
        this.showCartoonSpeech('مهر نقره‌ای رو بذار کنار درب ورودی و دو سیلندر برنجی رو از حمام و آشپزخانه جمع کن...', 'angry', 8);
        break;
      case 'return_for_ep12':
        this.stage = 'ch13_master_key';
        this.taskTimer = 220;
        this.cartoon.setMode('angry', 'کلید اصلی پشت کوره‌ست!');
        this.audio.playCartoonJingle(true);
        this.showCartoonSpeech('دورِ آخر! کلید اصلی درب خونه پشت دیگ بخار زیرزمینه... بگیرش اگه جرأت داری!', 'angry', 8);
        this.monster.spawnPatrol(1.2, -3.0, 0.5);
        break;
      default:
        this.showCartoonSpeech('چرا معطل کردی؟ زود باش ماموریتت رو انجام بده!', 'uneasy', 3.2);
    }
    this.syncMissionItemVisibility();
  }

  private getTargetFloorY(x: number, z: number, curY: number): number {
    for (const st of this.level.stairs) {
      if (x >= st.minX && x <= st.maxX && z >= st.minZ && z <= st.maxZ) {
        const t = THREE.MathUtils.clamp((z - st.startZ) / (st.endZ - st.startZ), 0, 1);
        const stairY = st.startY + (st.endY - st.startY) * t;
        if (Math.abs(curY - stairY) < 0.85) return stairY;
      }
    }
    const floors = [-3.0, 0.0, 3.2];
    let best = floors[1];
    let minD = Infinity;
    for (const f of floors) {
      const d = Math.abs(f - curY);
      if (d < minD) {
        minD = d;
        best = f;
      }
    }
    return best;
  }

  private resolveCollision(nx: number, nz: number, y: number): { x: number; z: number } {
    const r = 0.32;
    let x = nx;
    let z = nz;
    const pBot = y + 0.28;
    const pTop = y + 1.55;

    for (let i = 0; i < this.level.colliders.length; i++) {
      const b = this.level.colliders[i];
      if (b.minX > 900) continue;
      if (pBot >= b.maxY || pTop <= b.minY) continue;
      const cx = Math.max(b.minX, Math.min(x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
      const dx = x - cx;
      const dz = z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < r * r) {
        const d = Math.sqrt(dSq);
        if (d > 0.0001) {
          x += (dx / d) * (r - d);
          z += (dz / d) * (r - d);
        }
      }
    }
    return { x, z };
  }

  private updateInteractRaycast(): void {
    if (this.phase !== 'playing') {
      this.currentTarget = null;
      return;
    }
    if (this.isHiding) {
      this.currentTarget = { type: 'hidingCloset', key: 'E', label: 'خروج از کمد' };
      return;
    }
    this.raycaster.setFromCamera(this.centerNDC, this.camera);
    this.raycaster.far = 3.0;
    const hits = this.raycaster.intersectObjects(this.level.interactables, false);
    if (hits.length === 0) {
      this.currentTarget = null;
      return;
    }
    const ud = hits[0].object.userData as {
      interactType?: string;
      doorId?: string;
      collectibleId?: string;
      valveIndex?: number;
      junctionIndex?: number;
    };
    switch (ud.interactType) {
      case 'door': {
        const d = this.level.doors.find((x) => x.id === ud.doorId);
        const label = d?.locked
          ? this.hasBasementKey
            ? 'باز کردن قفل زیرزمین'
            : 'در قفل است (کلید در آشپزخانه)'
          : d?.isOpen
            ? 'بستن در'
            : 'باز کردن در';
        this.currentTarget = { type: 'door', id: ud.doorId, key: 'E', label };
        break;
      }
      case 'tv':
        this.currentTarget = { type: 'tv', key: 'E', label: 'نگاه کردن به کارتون' };
        break;
      case 'lightSwitch':
        this.currentTarget = this.isChapterAtLeast(2)
          ? { type: 'lightSwitch', key: 'E', label: this.livingLightOn ? 'خاموش کردن چراغ حال' : 'روشن کردن چراغ حال' }
          : { type: 'lightSwitch', key: 'E', label: 'کلید چراغ حال (اول تلویزیون بالا را ببین)' };
        break;
      case 'radio':
        this.currentTarget =
          this.stage === 'ch3_radio_phone' && !this.radioOff ? { type: 'radio', key: 'E', label: 'خاموش کردن رادیو' } : null;
        break;
      case 'stove':
        this.currentTarget =
          this.stage === 'ch4_kitchen_stove_key' && !this.stoveOff ? { type: 'stove', key: 'E', label: 'بستن شیر گاز آشپزخانه' } : null;
        break;
      case 'basementKey':
        this.currentTarget =
          this.stage === 'ch4_kitchen_stove_key' && !this.hasBasementKey ? { type: 'basementKey', key: 'E', label: 'برداشتن کلید زیرزمین' } : null;
        break;
      case 'wallClock':
        this.currentTarget =
          this.stage === 'ch5_clock_and_photos' && !this.clockChecked ? { type: 'wallClock', key: 'E', label: 'بررسی ساعت متوقف‌شده' } : null;
        break;
      case 'junction':
        this.currentTarget =
          this.stage === 'ch7_junction_boxes' && ud.junctionIndex !== undefined && !this.junctionStates[ud.junctionIndex]
            ? { type: 'junction', junctionIndex: ud.junctionIndex, key: 'E', label: 'ریست کردن جعبه‌فیوز دیواری' }
            : null;
        break;
      case 'basementBreaker':
        this.currentTarget =
          this.stage === 'ch9_basement_breaker' && !this.basementPowerOn ? { type: 'basementBreaker', key: 'E', label: 'وصل کردن برق زیرزمین' } : null;
        break;
      case 'valve':
        this.currentTarget =
          this.stage === 'ch10_steam_valves' && ud.valveIndex !== undefined && !this.valveStates[ud.valveIndex]
            ? { type: 'valve', valveIndex: ud.valveIndex, key: 'E', label: 'بستن شیر بخار' }
            : null;
        break;
      case 'safeBox':
        this.currentTarget =
          this.stage === 'ch11_bedroom_safe' && !this.hasSilverSeal ? { type: 'safeBox', key: 'E', label: 'باز کردن گاوصندوق (۴۷۲)' } : null;
        break;
      case 'sealPedestal':
        this.currentTarget =
          this.stage === 'ch12_seal_and_cylinders' && this.hasSilverSeal && !this.sealPlaced
            ? { type: 'sealPedestal', key: 'E', label: 'قرار دادن مهر نقره‌ای' }
            : null;
        break;
      case 'masterKey':
        this.currentTarget =
          this.stage === 'ch13_master_key' && this.level.masterKeyMesh.visible && !this.hasMasterKey
            ? { type: 'masterKey', key: 'E', label: 'برداشتن کلید اصلی خانه' }
            : null;
        break;
      case 'frontDoor':
        this.currentTarget = { type: 'frontDoor', key: 'E', label: this.frontDoorUnlocked ? 'خروج و فرار از خانه' : 'درب ورودی قفل است' };
        break;
      case 'hidingCloset':
        this.currentTarget = { type: 'hidingCloset', key: 'E', label: this.isHiding ? 'خروج از کمد' : 'مخفی شدن داخل کمد' };
        break;
      case 'collectible': {
        const c = this.level.collectibles.find((x) => x.id === ud.collectibleId);
        if (c && !c.collected && c.group.visible) {
          const allowed =
            c.kind === 'battery' ||
            (c.kind === 'photo' && this.stage === 'ch5_clock_and_photos') ||
            (c.kind === 'fuse' && this.stage === 'ch6_collect_fuses') ||
            (c.kind === 'tape' && this.stage === 'ch8_find_tapes') ||
            (c.kind === 'cylinder' && this.stage === 'ch12_seal_and_cylinders') ||
            (c.id === 'note-party' && this.stage === 'ch3_radio_phone') ||
            (c.id === 'note-basement' && this.isChapterAtLeast(9));
          if (!allowed) {
            this.currentTarget = null;
            break;
          }
          const label =
            c.kind === 'fuse'
              ? 'برداشتن فیوز برق'
              : c.kind === 'tape'
                ? 'پخش و برداشتن نوار VHS'
                : c.kind === 'photo'
                  ? 'بررسی عکس قدیمی'
                  : c.kind === 'cylinder'
                    ? 'برداشتن سیلندر برنجی'
                    : c.kind === 'battery'
                      ? 'برداشتن باتری یدک'
                      : 'خواندن یادداشت / پیام';
          this.currentTarget = { type: 'collectible', id: c.id, key: 'E', label };
        } else this.currentTarget = null;
        break;
      }
      default:
        this.currentTarget = null;
    }
  }

  private getCurrentRoomInfo(): { roomName: string; floorLabel: string } {
    for (const z of this.level.floorZones) {
      if (
        Math.abs(this.playerPos.y - z.y) < 1.35 &&
        this.playerPos.x >= z.minX &&
        this.playerPos.x <= z.maxX &&
        this.playerPos.z >= z.minZ &&
        this.playerPos.z <= z.maxZ
      ) {
        return { roomName: z.name, floorLabel: z.floorLabel };
      }
    }
    return { roomName: 'راه‌پله', floorLabel: 'داخل خانه' };
  }

  private triggerJumpscare(reason?: string): void {
    if (reason) this.deathReason = reason;
    this.phase = 'jumpscare';
    this.jumpscareTimer = 1.7;
    this.cameraShake = 0.85;
    this.fearLevel = 1;
    this.glitchLevel = 1.0;
    this.audio.playJumpscare();
    this.clearTouchInputs();
    this.keys.clear();
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock?.();
    this.monster.positionForJumpscare(this.camera);
    this.emitSnapshot();
  }

  private triggerVictory(): void {
    this.phase = 'victory';
    this.monster.hide();
    this.audio.playVictoryChord();
    if (this.bestTimeSeconds === null || this.gameElapsed < this.bestTimeSeconds) {
      this.bestTimeSeconds = this.gameElapsed;
      try {
        localStorage.setItem(BEST_TIME_KEY, String(Math.round(this.bestTimeSeconds)));
      } catch {
        // ignore
      }
    }
    try {
      localStorage.removeItem(CHECKPOINT_KEY);
      this.savedCheckpoint = null;
    } catch {
      // ignore
    }
    this.clearTouchInputs();
    this.keys.clear();
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock?.();
    this.emitSnapshot();
  }

  private updateFrame(dt: number): void {
    this.elapsed += dt;
    this.cartoon.update(dt, this.elapsed);

    // GPU-driven dust drift (zero CPU loop, zero GPU buffer upload)
    if (this.dustShaderMat) {
      this.dustShaderMat.uniforms.uTime.value = this.elapsed;
    }

    for (let i = 0; i < this.level.balloons.length; i++) {
      const b = this.level.balloons[i];
      b.position.y += Math.sin(this.elapsed * 0.9 + i) * dt * 0.04;
      b.rotation.z = Math.sin(this.elapsed * 0.65 + i * 1.4) * 0.08;
    }
    for (let i = 0; i < this.level.collectibles.length; i++) {
      const c = this.level.collectibles[i];
      if (!c.collected && (c.kind === 'fuse' || c.kind === 'tape' || c.kind === 'cylinder')) {
        c.group.position.y = c.baseY + Math.sin(this.elapsed * 2.2 + i) * 0.04;
        c.group.rotation.y = this.elapsed * 0.85;
      }
    }

    // Dynamic blackout & physical lamp bulb synchronization (indexed loops, zero closure alloc)
    const bFlicker = Math.sin(this.elapsed * 14) * Math.sin(this.elapsed * 5.7) > 0.72 ? 0.16 : 1.0;
    const houseDarkness = this.blackoutActive ? 0.032 : 1.0;
    const restoreSputter = this.blackoutActive && this.blackoutTimer < 1.2 && Math.sin(this.elapsed * 38) > 0.3 ? 0.52 : 1.0;
    const lightMult = this.blackoutActive ? houseDarkness * restoreSputter : 1.0;
    for (let i = 0; i < this.level.houseLights.length; i++) {
      const h = this.level.houseLights[i];
      h.light.intensity = h.baseIntensity * lightMult;
    }
    for (let i = 0; i < this.level.lampBulbMats.length; i++) {
      this.level.lampBulbMats[i].emissiveIntensity = this.blackoutActive ? 0.04 * restoreSputter : 1.65;
    }
    const livingOnNow = !this.blackoutActive && this.livingLightOn;
    for (let i = 0; i < this.level.livingRoomLights.length; i++) {
      this.level.livingRoomLights[i].intensity = livingOnNow ? 9.5 : 0;
    }
    for (let i = 0; i < this.level.livingLampMats.length; i++) {
      this.level.livingLampMats[i].emissiveIntensity = livingOnNow ? 2.1 : 0;
    }
    // Pulsing warm guide beacon on the living room light switch so it's unmistakable during Chapter 2
    if (this.stage === 'ch2_living_light' && !this.livingLightOn) {
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 5.2);
      this.level.livingSwitchLed.emissive.setHex(0xffb338);
      this.level.livingSwitchLed.emissiveIntensity = 2.6 + pulse * 2.2;
      this.level.livingSwitchLight.color.setHex(0xffb444);
      this.level.livingSwitchLight.intensity = this.blackoutActive ? 0.8 : 2.8 + pulse * 1.9;
    } else {
      this.level.livingSwitchLed.emissive.setHex(this.livingLightOn ? 0x3bff88 : 0xffaa2b);
      this.level.livingSwitchLed.emissiveIntensity = 1.9;
      this.level.livingSwitchLight.color.setHex(this.livingLightOn ? 0x6effab : 0xffb444);
      this.level.livingSwitchLight.intensity = this.blackoutActive
        ? 0.2
        : this.level.livingSwitchBaseLight * (this.livingLightOn ? 0.6 : 0.85);
    }
    this.level.basementBulb.intensity = this.blackoutActive ? 0.1 : (this.basementPowerOn ? 5.2 : 3.6) * bFlicker;
    this.level.basementBulbMat.emissiveIntensity = this.blackoutActive ? 0.04 : 2.4 * bFlicker;

    // Periodic dramatic storm lightning flash illuminating the rain-streaked windows
    this.lightningTimer -= dt;
    if (this.lightningTimer <= 0) {
      this.lightningTimer = 17 + Math.random() * 18;
      this.lightningFlash = 1.0;
      this.audio.playSubBoom();
      this.scareFlash = Math.max(this.scareFlash, 0.22);
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.8);
    const bolt = this.lightningFlash > 0.65 || (this.lightningFlash > 0.18 && this.lightningFlash < 0.34) ? this.lightningFlash : 0;
    const winInt = (this.blackoutActive ? 0.45 : 2.3) + bolt * 10.5;
    for (let i = 0; i < this.level.windowLights.length; i++) {
      this.level.windowLights[i].intensity = winInt;
    }

    this.hemiLight.intensity = THREE.MathUtils.damp(
      this.hemiLight.intensity,
      (this.blackoutActive ? 0.032 : 0.28) + bolt * 0.48,
      6.5,
      dt
    );
    this.fog.density = THREE.MathUtils.damp(this.fog.density, this.blackoutActive ? 0.148 : 0.082, 4.5, dt);

    const chNow = this.getChapterMeta().number;
    const tvHex = this.blackoutActive || chNow >= 13 ? 0xc92b20 : 0x82b2cc;
    if (tvHex !== this.lastTvColorHex) {
      this.lastTvColorHex = tvHex;
      this.level.tvGlowLight.color.setHex(tvHex);
    }
    this.level.tvGlowLight.intensity = (this.blackoutActive ? 2.6 : 4.4) + Math.sin(this.elapsed * 12) * 0.65;

    let anyDoorMoving = false;
    for (let i = 0; i < this.level.doors.length; i++) {
      const d = this.level.doors[i];
      if (Math.abs(d.currentAngle - d.targetAngle) > 0.002) {
        d.currentAngle = THREE.MathUtils.damp(d.currentAngle, d.targetAngle, 7.2, dt);
        d.pivot.rotation.y = d.currentAngle;
        anyDoorMoving = true;
      }
    }
    if (this.closetDoorTimer > 0) this.closetDoorTimer = Math.max(0, this.closetDoorTimer - dt);
    const targetClosetAngle = this.closetDoorTimer > 0 ? 1.18 : 0;
    if (Math.abs(this.closetDoorAngle - targetClosetAngle) > 0.002) {
      this.closetDoorAngle = THREE.MathUtils.damp(this.closetDoorAngle, targetClosetAngle, 8.5, dt);
      this.level.closetLeftDoor.rotation.y = -this.closetDoorAngle;
      this.level.closetRightDoor.rotation.y = this.closetDoorAngle;
      anyDoorMoving = true;
    }

    if (this.phase === 'title') {
      if (this.elapsed < 0.08) this.cartoon.setMode('ep2', 'بیا بازی کنیم...');
      this.monster.poseAt(-0.4, 3.2, -3.55, -0.55, this.elapsed);
      this.camera.position.set(Math.sin(this.elapsed * 0.22) * 0.45 + 0.6, 4.65, -0.35);
      this.camera.lookAt(-2.1, 4.46, -4.45);
      this.flashlightGroup.visible = false;
      this.audio.update(dt, 0.14, false, false, false, false, false, 0, false, false);
      return;
    }

    this.flashlightGroup.visible = !this.isHiding;
    // Smart shadow map update: only re-render shadows when camera, flashlight, door, or monster actually moved
    if (this.renderer.shadowMap.enabled && this.flashlightOn && !this.isHiding) {
      const mPos = this.monster.group.position;
      const moved =
        Math.abs(this.camera.position.x - this.lastShadowCamX) > 0.008 ||
        Math.abs(this.camera.position.y - this.lastShadowCamY) > 0.008 ||
        Math.abs(this.camera.position.z - this.lastShadowCamZ) > 0.008 ||
        Math.abs(this.playerYaw - this.lastShadowYaw) > 0.006 ||
        Math.abs(this.playerPitch - this.lastShadowPitch) > 0.006 ||
        (this.monster.state !== 'hidden' &&
          (Math.abs(mPos.x - this.lastShadowMonsterX) > 0.02 || Math.abs(mPos.z - this.lastShadowMonsterZ) > 0.02)) ||
        anyDoorMoving;
      this.shadowUpdateToggle = !this.shadowUpdateToggle;
      if (moved) {
        this.renderer.shadowMap.needsUpdate = true;
        this.lastShadowCamX = this.camera.position.x;
        this.lastShadowCamY = this.camera.position.y;
        this.lastShadowCamZ = this.camera.position.z;
        this.lastShadowYaw = this.playerYaw;
        this.lastShadowPitch = this.playerPitch;
        this.lastShadowMonsterX = mPos.x;
        this.lastShadowMonsterZ = mPos.z;
      }
    }

    if (this.phase === 'jumpscare') {
      this.jumpscareTimer -= dt;
      this.glitchLevel = Math.max(0.55, this.glitchLevel - dt * 0.25);
      if (this.horrorPass) {
        this.horrorPass.uniforms.uTime.value = this.elapsed;
        this.horrorPass.uniforms.uFear.value = 1;
        this.horrorPass.uniforms.uGlitch.value = this.glitchLevel;
      }
      this.monster.positionForJumpscare(this.camera);
      _euler.set(this.playerPitch + (Math.random() - 0.5) * 0.22, this.playerYaw + (Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.14, 'YXZ');
      this.camera.quaternion.setFromEuler(_euler);
      if (this.jumpscareTimer <= 0) {
        this.phase = 'gameover';
        this.emitSnapshot();
      }
      return;
    }

    if (this.phase !== 'playing') {
      this.audio.update(dt, 0, false, false, false, false, false, 0, false, false);
      return;
    }

    this.gameElapsed += dt;
    if (this.statusTimer > 0) {
      this.statusTimer -= dt;
      if (this.statusTimer <= 0) this.statusMessage = null;
    }
    if (this.cartoonLineTimer > 0) {
      this.cartoonLineTimer -= dt;
      if (this.cartoonLineTimer <= 0) this.cartoonLine = null;
    }

    if (this.taskTimer !== null) {
      this.taskTimer = Math.max(0, this.taskTimer - dt);
      if (this.taskTimer <= 0) {
        this.taskTimer = null;
        this.triggerPunishment('دستور کارتون را به موقع انجام ندادی و مرد کلاه‌کج تو را پیدا کرد.');
      }
    }

    if (this.keys.has('ArrowLeft')) this.playerYaw += 2.0 * dt;
    if (this.keys.has('ArrowRight')) this.playerYaw -= 2.0 * dt;

    const keyF =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const keyR = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const fIn = THREE.MathUtils.clamp(keyF - this.joyY, -1, 1);
    const rIn = THREE.MathUtils.clamp(keyR + this.joyX, -1, 1);

    _forward.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    _right.crossVectors(_forward, _up).normalize();
    _moveDir.set(0, 0, 0).addScaledVector(_forward, fIn).addScaledVector(_right, rIn);

    const moveMag = this.isHiding ? 0 : Math.min(1, _moveDir.length());
    const isMoving = !this.isHiding && moveMag > 0.08;
    const wantSprint = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.mobileSprint) && !this.isCrouching && !this.isHiding;
    const isSprintingNow = !this.isHiding && moveMag > 0.08 && wantSprint && this.stamina > 6 && moveMag > 0.5;
    this.isSprinting = isSprintingNow;
    if (this.isSprinting) this.stamina = Math.max(0, this.stamina - dt * 14);
    else this.stamina = Math.min(100, this.stamina + dt * (isMoving ? 18 : 28));

    const speed = this.isSprinting ? 5.0 : this.isCrouching ? 1.8 : 3.25;
    if (isMoving) {
      _moveDir.normalize();
      const res = this.resolveCollision(this.playerPos.x + _moveDir.x * speed * dt, this.playerPos.z + _moveDir.z * speed * dt, this.playerPos.y);
      this.playerPos.x = res.x;
      this.playerPos.z = res.z;
      this.headBobPhase += dt * (this.isSprinting ? 13 : this.isCrouching ? 6 : 9);
    }

    const noise = isMoving ? (this.isSprinting ? 0.95 : this.isCrouching ? 0.08 : 0.42) : 0;

    if (!this.isHiding) {
      const targetFloorY = this.getTargetFloorY(this.playerPos.x, this.playerPos.z, this.playerPos.y);
      this.playerPos.y = THREE.MathUtils.damp(this.playerPos.y, targetFloorY, 12, dt);
    }

    const targetEye = this.isHiding ? 1.58 : this.isCrouching ? 1.05 : 1.64;
    this.camHeight = THREE.MathUtils.damp(this.camHeight, targetEye, 9, dt);
    const bobY = isMoving ? Math.sin(this.headBobPhase) * (this.isSprinting ? 0.06 : 0.03) : 0;

    this.cameraShake = THREE.MathUtils.damp(this.cameraShake, this.fearLevel > 0.65 ? 0.018 : 0, 5, dt);
    this.camera.position.set(
      this.playerPos.x + (Math.random() - 0.5) * this.cameraShake,
      this.playerPos.y + this.camHeight + bobY + (Math.random() - 0.5) * this.cameraShake,
      this.playerPos.z
    );
    if (this.isHiding) {
      const centerYaw = Math.PI / 2;
      this.playerYaw = Math.max(centerYaw - 0.5, Math.min(centerYaw + 0.5, this.playerYaw));
      this.playerPitch = Math.max(-0.36, Math.min(0.36, this.playerPitch));
    }
    const targetRoll = this.fearLevel > 0.3 ? Math.sin(this.elapsed * 1.9) * (this.fearLevel - 0.3) * 0.055 : 0;
    this.cameraRoll = THREE.MathUtils.damp(this.cameraRoll, targetRoll, 4.5, dt);
    _euler.set(this.playerPitch, this.playerYaw, this.cameraRoll, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);

    // Dynamic claustrophobic FOV breathing (widen on sprint, tighten when terrified / blackout)
    const targetFov = this.isSprinting ? 72.5 : this.blackoutActive ? 63.5 : 68 - this.fearLevel * 4.2;
    const nextFov = THREE.MathUtils.damp(this.currentFov, targetFov, 5.2, dt);
    if (Math.abs(nextFov - this.currentFov) > 0.02) {
      this.currentFov = nextFov;
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    this.scareFlash = Math.max(0, this.scareFlash - dt * 1.4);
    if (this.flashlightCutTimer > 0) this.flashlightCutTimer = Math.max(0, this.flashlightCutTimer - dt);

    // Scripted Stage 1 / Chapter 2 Stair Ambush: noise warning first, monster spawns 3s later so player can hide!
    if (
      !this.ambushDone &&
      !this.ambushActive &&
      this.stage === 'return_for_ep2' &&
      this.playerPos.y < 0.75 &&
      this.playerPos.x > 0.4 &&
      this.playerPos.z < -2.35
    ) {
      this.ambushActive = true;
      this.ambushKind = 'ch2';
      this.ambushHideTimer = 5.4;
      this.ambushGraceTimer = 2.0;
      this.pendingAmbushSpawnTimer = 3.0;
      this.blackoutActive = true;
      this.blackoutTimer = 48;
      this.scareFlash = 0.85;
      this.cameraShake = 0.34;
      this.audio.playDoorSlam();
      this.audio.playCreepyWhisper();
      this.showStatus('صدای نویز اومد... ۳ ثانیه دیگه پیداش میشه! بدو داخل کمد چوبی هال قایم شو!', 4.2);
    }

    // Scripted Chapter 4 Stair Ambush: monster suddenly appears ahead inside the main stairs while returning!
    if (
      !this.ch4AmbushDone &&
      !this.ambushActive &&
      this.stage === 'return_for_ep4' &&
      this.playerPos.x >= 3.35 &&
      this.playerPos.x <= 5.95 &&
      this.playerPos.z >= -3.1 &&
      this.playerPos.z <= 1.6 &&
      this.playerPos.y >= 0.05 &&
      this.playerPos.y <= 2.35
    ) {
      this.ambushActive = true;
      this.ambushKind = 'ch4';
      this.ambushHideTimer = 6.6;
      this.ambushGraceTimer = 2.4;
      this.pendingAmbushSpawnTimer = 0;
      this.blackoutActive = true;
      this.blackoutTimer = 50;
      this.scareFlash = 0.92;
      this.cameraShake = 0.42;
      this.audio.playDoorSlam();
      this.audio.playSpottedSting();
      const spawnZ = THREE.MathUtils.clamp(this.playerPos.z + 2.8, 0.55, 2.35);
      const stairT = THREE.MathUtils.clamp((spawnZ - -3.2) / (2.8 - -3.2), 0, 1);
      const spawnY = stairT * 3.2;
      this.monster.spawnChase(4.7, spawnY, spawnZ, 1.85, true);
      this.showStatus('یهو وسط پله‌ها ظاهر شد! برگرد پایین و سریع برو داخل کمد چوبی هال!', 5.0);
    }

    // Delayed 3-second monster spawn for blackout noise warnings
    if (this.pendingBlackoutSpawnTimer > 0 && !this.ambushActive) {
      this.pendingBlackoutSpawnTimer -= dt;
      if (this.pendingBlackoutSpawnTimer <= 0) {
        this.pendingBlackoutSpawnTimer = 0;
        const floorY = this.pendingBlackoutSpawnFloorY;
        const backAngle = this.playerYaw + (Math.random() > 0.5 ? 0.25 : -0.25);
        const dist = 4.8 + Math.random() * 1.4;
        const sx = THREE.MathUtils.clamp(this.playerPos.x + Math.sin(backAngle) * dist, -5.2, 5.2);
        const sz = THREE.MathUtils.clamp(this.playerPos.z + Math.cos(backAngle) * dist, -5.2, 5.2);
        const wasHidden = this.monster.state === 'hidden';
        if (wasHidden || Math.abs(this.monster.group.position.y - floorY) > 1.8) {
          this.blackoutSpawnedMonster = wasHidden;
          this.monster.spawnChase(sx, floorY, sz, 2.55, false);
          this.audio.playSpottedSting();
        }
      }
    }

    // Pulse the hiding closet warm keyhole beacon brightly while ambush is active
    if (this.ambushActive) {
      const cp = 0.5 + 0.5 * Math.sin(this.elapsed * 6.5);
      this.level.closetGlowMat.emissiveIntensity = 2.6 + cp * 2.2;
      this.level.closetBeaconLight.intensity = 2.4 + cp * 1.8;
      if (this.pendingAmbushSpawnTimer > 0) {
        this.pendingAmbushSpawnTimer -= dt;
        if (this.pendingAmbushSpawnTimer <= 0) {
          this.pendingAmbushSpawnTimer = 0;
          const sx = THREE.MathUtils.clamp(this.playerPos.x - Math.sin(this.playerYaw) * 3.8, -2.4, 2.7);
          const sz = THREE.MathUtils.clamp(this.playerPos.z - Math.cos(this.playerYaw) * 3.8, -5.3, -3.5);
          this.monster.spawnChase(sx, 0.0, sz, 1.95, true);
          this.audio.playSpottedSting();
          this.cameraShake = Math.max(this.cameraShake, 0.25);
        }
      } else {
        if (this.ambushGraceTimer > 0) this.ambushGraceTimer = Math.max(0, this.ambushGraceTimer - dt);
        if (this.isHiding) {
          this.ambushHideTimer -= dt;
          // Guide monster smoothly past the louvered closet doors (descending stairs cleanly in Chapter 4!)
          if (this.ambushKind === 'ch4') {
            if (this.ambushHideTimer > 4.6) this.ambushPassTarget.set(4.55, 0.0, -3.7);
            else if (this.ambushHideTimer > 2.2) this.ambushPassTarget.set(1.15, 0.0, 1.38);
            else this.ambushPassTarget.set(-0.6, 0.0, -3.2);
          } else {
            const passX = this.ambushHideTimer > 2.7 ? 1.15 : -0.6;
            const passZ = this.ambushHideTimer > 2.7 ? 1.38 : -3.2;
            this.ambushPassTarget.set(passX, 0.0, passZ);
          }
          if (this.ambushHideTimer <= 0) {
            this.ambushActive = false;
            if (this.ambushKind === 'ch4') this.ch4AmbushDone = true;
            else this.ambushDone = true;
            this.blackoutActive = false;
            this.blackoutTimer = 0;
            this.monster.hide();
            this.audio.playPowerRestore();
            this.showStatus('رفت! حالا از کمد بیا بیرون و برگرد بالا پیش تلویزیون.', 4.6);
          }
        }
      }
    } else {
      this.level.closetGlowMat.emissiveIntensity = 0.95;
      this.level.closetBeaconLight.intensity = this.blackoutActive ? 0.55 : 0.7;
    }

    if (
      this.partyCutDone &&
      !this.ambushActive &&
      this.stage !== 'bathroom_intro' &&
      this.stage !== 'explore_to_tv' &&
      this.stage !== 'ch2_living_light'
    ) {
      if (this.blackoutActive) {
        this.blackoutTimer -= dt;
        if (this.blackoutTimer <= 0) this.endBlackout();
      } else {
        this.blackoutCooldown -= dt;
        if (this.blackoutCooldown <= 0) this.triggerBlackout(10.5 + Math.random() * 2.5, true);
      }

      this.ambientScareTimer -= dt;
      if (this.ambientScareTimer <= 0) {
        this.ambientScareTimer = 15 + Math.random() * 14;
        const roll = Math.random();
        if (roll < 0.28) {
          this.audio.playSubBoom();
          this.cameraShake = Math.max(this.cameraShake, 0.14);
          this.glitchLevel = Math.max(this.glitchLevel, 0.62);
          this.scareFlash = Math.max(this.scareFlash, 0.28);
        } else if (roll < 0.56) {
          this.audio.playMetallicScrape();
          this.glitchLevel = Math.max(this.glitchLevel, 0.4);
        } else if (roll < 0.78) {
          this.audio.playDistantBang();
          this.cameraShake = Math.max(this.cameraShake, 0.1);
        } else {
          this.audio.playCreepyWhisper();
        }
      }
    }

    if (this.flashlightOn) {
      this.battery = Math.max(0, this.battery - dt * 0.30);
      if (this.battery <= 0) {
        this.flashlightOn = false;
        this.audio.playFlashlightClick();
      }
    }
    // Smooth spring inertia sway on handheld flashlight
    this.swayX = THREE.MathUtils.damp(this.swayX, 0, 7.5, dt);
    this.swayY = THREE.MathUtils.damp(this.swayY, 0, 7.5, dt);
    const walkSwayX = isMoving ? Math.cos(this.headBobPhase * 0.5) * 0.01 : 0;
    const walkSwayY = isMoving ? Math.abs(Math.sin(this.headBobPhase)) * -0.008 : 0;
    this.flashlightGroup.position.set(0.24 + this.swayX + walkSwayX, -0.21 + this.swayY + walkSwayY, -0.34);

    // Monster proximity causes eerie flashlight sputter even outside blackouts!
    const proximityFlicker =
      this.monster.state !== 'hidden' &&
      this.monsterDistance < 6.4 &&
      Math.sin(this.elapsed * 33) * Math.sin(this.elapsed * 11.7) > 0.68
        ? 0.28
        : 1.0;
    const blackCut = this.flashlightCutTimer > 0 && Math.sin(this.elapsed * 42) > -0.25 ? 0.0 : 1;
    const lowFlick = this.flashlightOn && this.battery < 20 && Math.sin(this.elapsed * 30) > 0.55 ? 0.25 : 1;
    const fFactor = blackCut * lowFlick * proximityFlicker;
    this.flashlightSpot.intensity = this.flashlightOn ? 26 * fFactor : 0;
    this.flashlightFill.intensity = this.flashlightOn ? 1.35 * fFactor : 0;
    this.beamConeMat.opacity = this.flashlightOn ? 0.04 * fFactor : 0;
    this.beamOuterMat.opacity = this.flashlightOn ? 0.017 * fFactor : 0;

    const mRes = this.monster.update({
      dt,
      elapsed: this.elapsed,
      playerPos: this.playerPos,
      playerCrouching: this.isCrouching,
      playerHiddenInCloset: this.isHiding,
      flashlightOn: this.flashlightOn && blackCut > 0.5,
      playerNoise: noise,
      wallBoxes: this.level.wallBoxes,
      patrolSpeed: 1.42,
      chaseSpeed: this.ambushActive ? 1.95 : this.stage === 'ch14_escape_house' ? 2.45 : 2.35,
      forceTarget: this.ambushActive && this.isHiding ? this.ambushPassTarget : null,
      onStep: (p) => this.audio.playMonsterStep(p),
      onSpotted: () => {
        this.audio.playSpottedSting();
        this.scareFlash = Math.max(this.scareFlash, 0.45);
      },
      onCatch: () => {
        if (this.ambushActive && this.ambushGraceTimer > 0) return;
        this.triggerJumpscare('مرد کلاه‌کج تو را گرفت.');
      },
    });
    this.monsterDistance = mRes.distance;
    const timerUrgent = this.taskTimer !== null && this.taskTimer < 15;
    const blackoutFear = this.blackoutActive ? 0.48 : 0;
    this.fearLevel = THREE.MathUtils.damp(this.fearLevel, Math.max(mRes.fear, blackoutFear, timerUrgent ? 0.55 : 0), 3.0, dt);

    const tvProx = this.stage.startsWith('return_') || this.stage === 'explore_to_tv'
      ? Math.max(0, 1 - this.playerPos.distanceTo(this.level.tvPosition) / 9)
      : 0;

    this.audio.update(
      dt,
      this.fearLevel,
      this.monster.state === 'chase',
      isMoving,
      this.isSprinting,
      this.isCrouching,
      true,
      tvProx,
      timerUrgent,
      this.stage === 'ch14_escape_house'
    );

    this.updateInteractRaycast();

    this.glitchLevel = Math.max(0, this.glitchLevel - dt * 1.45);
    if (this.horrorPass) {
      this.horrorPass.uniforms.uTime.value = this.elapsed;
      this.horrorPass.uniforms.uFear.value = this.fearLevel;
      const proxGlitch = this.blackoutActive ? 0.14 : this.monster.state === 'chase' ? 0.18 : 0;
      this.horrorPass.uniforms.uGlitch.value = Math.min(1, Math.max(this.glitchLevel, proxGlitch));
    }

    this.hudAccum += dt;
    if (this.hudAccum >= 0.065) {
      this.hudAccum = 0;
      this.emitSnapshot();
    }
  }

  private renderScene(): void {
    if (this.composer && !this.isSoftwareGl) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 5);
      else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const elapsedMs = now - this.lastTime;
    // Unlocked native high refresh rate (60 / 90 / 120 / 144Hz+) — no artificial 30 FPS cap!
    const dt = Math.min(0.05, Math.max(0.001, elapsedMs / 1000));
    this.lastTime = now;
    this.fpsAccumTime += elapsedMs;
    this.fpsFrameCount += 1;
    if (this.fpsAccumTime >= 500) {
      this.fps = Math.round((this.fpsFrameCount * 1000) / this.fpsAccumTime);
      this.fpsAccumTime = 0;
      this.fpsFrameCount = 0;
    }
    this.updateFrame(dt);
    this.renderScene();
    this.scheduleNextFrame();
  };

  private emitSnapshot(): void {
    const ch = this.getChapterMeta();
    const loc = this.getCurrentRoomInfo();
    this.onSnapshot({
      phase: this.phase,
      stage: this.stage,
      chapterNumber: ch.number,
      totalChapters: TOTAL_CHAPTERS,
      chapterTitle: ch.title,
      objectiveTitle: ch.obj,
      objectiveHint: ch.hint,
      subTasks: ch.tasks,
      cartoonLine: this.cartoonLine,
      cartoonMood: this.cartoonMood,
      timerSeconds: this.taskTimer !== null ? Math.ceil(this.taskTimer) : null,
      timerUrgent: this.taskTimer !== null && this.taskTimer < 15,
      hasBasementKey: this.hasBasementKey,
      hasMasterKey: this.hasMasterKey,
      hasSilverSeal: this.hasSilverSeal,
      fusesCollected: this.fusesCollected,
      tapesCollected: this.tapesCollected,
      valvesClosed: this.valvesClosed,
      notesFound: this.notesFound,
      totalNotes: 8,
      battery: Math.round(this.battery),
      batteriesReserve: this.batteriesReserve,
      flashlightOn: this.flashlightOn,
      stamina: Math.round(this.stamina),
      isCrouching: this.isCrouching,
      isHiding: this.isHiding,
      isSprinting: this.isSprinting,
      fearLevel: this.fearLevel,
      isBlackout: this.blackoutActive,
      scareFlash: this.scareFlash,
      monsterState: this.monster.state,
      monsterDistance: this.monsterDistance,
      promptText: this.currentTarget?.label ?? null,
      promptKey: this.currentTarget?.key ?? null,
      statusMessage: this.statusMessage,
      deathReason: this.deathReason,
      activeNote: this.activeNote,
      elapsedSeconds: Math.floor(this.gameElapsed),
      bestTimeSeconds: this.bestTimeSeconds,
      hasSavedCheckpoint: this.savedCheckpoint !== null,
      savedChapterNumber: this.savedCheckpoint?.chapterNumber ?? null,
      muted: this.audio.getMuted(),
      volume: this.audio.getVolume(),
      sensitivity: this.sensitivity,
      pointerLocked: this.pointerLocked,
      roomName: loc.roomName,
      floorLabel: loc.floorLabel,
      webglError: this.webglError,
      fps: this.fps,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('touchend', this.handleTouchEnd);
    window.removeEventListener('touchcancel', this.handleTouchEnd);
    const dom = this.renderer?.domElement;
    if (dom) {
      dom.removeEventListener('mousemove', this.handleMouseMove);
      dom.removeEventListener('mousedown', this.handleMouseDown);
      dom.removeEventListener('touchstart', this.handleTouchStart);
      dom.removeEventListener('touchmove', this.handleTouchMove);
      dom.removeEventListener('webglcontextlost', this.handleContextLost);
      dom.removeEventListener('webglcontextrestored', this.handleContextRestored);
      dom.parentNode?.removeChild(dom);
    }
    this.audio.dispose();
    this.cartoon?.dispose();
    this.level?.dispose();
    this.monster?.dispose();
    this.textures?.dispose();
    this.envRT?.dispose();
    this.composer?.dispose();
    this.dustPoints?.geometry.dispose();
    this.dustShaderMat?.dispose();
    (this.dustPoints?.material as THREE.Material | undefined)?.dispose();
    this.renderer?.dispose();
  }
}
