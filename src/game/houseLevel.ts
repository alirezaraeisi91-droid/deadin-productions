import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import type { AABB, FloorZone, LoreNote, StairZone } from './types';

export interface DoorEntity {
  id: string;
  pivot: THREE.Group;
  collider: AABB;
  origBox: { minX: number; maxX: number; minZ: number; maxZ: number };
  isOpen: boolean;
  locked: boolean;
  targetAngle: number;
  currentAngle: number;
  openSign: number;
  hitMesh: THREE.Object3D;
}

export interface CampaignCollectible {
  id: string;
  kind: 'fuse' | 'tape' | 'note' | 'battery' | 'photo' | 'cylinder';
  group: THREE.Group;
  hit: THREE.Object3D;
  collected: boolean;
  baseY: number;
  note?: LoreNote;
}

export interface HouseLevelResult {
  group: THREE.Group;
  colliders: AABB[];
  wallBoxes: AABB[];
  doors: DoorEntity[];
  stairs: StairZone[];
  floorZones: FloorZone[];
  interactables: THREE.Object3D[];
  tvPosition: THREE.Vector3;
  tvScreenMat: THREE.MeshBasicMaterial;
  tvGlowLight: THREE.PointLight;
  livingRoomLights: THREE.PointLight[];
  livingLampMats: THREE.MeshStandardMaterial[];
  livingSwitchLed: THREE.MeshStandardMaterial;
  livingSwitchRocker: THREE.Group;
  livingSwitchLight: THREE.PointLight;
  livingSwitchBaseLight: number;
  houseLights: { light: THREE.PointLight; baseIntensity: number }[];
  lampBulbMats: THREE.MeshStandardMaterial[];
  basementBulbMat: THREE.MeshStandardMaterial;
  radioLight: THREE.PointLight;
  radioLed: THREE.MeshStandardMaterial;
  stoveLight: THREE.PointLight;
  stoveLed: THREE.MeshStandardMaterial;
  clockLed: THREE.MeshStandardMaterial;
  junctionLevers: THREE.Group[];
  junctionLeds: THREE.MeshStandardMaterial[];
  kitchenKeyMesh: THREE.Group;
  masterKeyMesh: THREE.Group;
  safeDoorPivot: THREE.Group;
  safeLed: THREE.MeshStandardMaterial;
  sealLed: THREE.MeshStandardMaterial;
  sealOrbMesh: THREE.Mesh;
  valvePivots: THREE.Group[];
  valveLeds: THREE.MeshStandardMaterial[];
  basementBreakerLever: THREE.Group;
  basementBreakerLed: THREE.MeshStandardMaterial;
  basementBulb: THREE.PointLight;
  frontDoorLed: THREE.MeshStandardMaterial;
  frontDoorPivot: THREE.Group;
  frontDoorCollider: AABB;
  collectibles: CampaignCollectible[];
  balloons: THREE.Group[];
  closetLeftDoor: THREE.Group;
  closetRightDoor: THREE.Group;
  closetInsidePos: THREE.Vector3;
  closetExitPos: THREE.Vector3;
  closetGlowMat: THREE.MeshStandardMaterial;
  closetBeaconLight: THREE.PointLight;
  windowLights: THREE.PointLight[];
  dispose: () => void;
}

const WALL_T = 0.24;

export const CAMPAIGN_NOTES: LoreNote[] = [
  {
    id: 'note-party',
    title: 'پیام روی گوشی رهاشده',
    date: '۲۳:۴۸ — طبقه همکف',
    kind: 'phone',
    body: 'پیام‌های گروهی همگی قطع شده‌اند. آخرین پیام از «امیر» نوشته: «بچه‌ها ما داریم می‌ریم زیر... نه صبر کن، چرا تلویزیون طبقه بالا خودش روشن شد؟ صدای خنده میاد!» ساعت دقیقاً همان لحظه‌ای متوقف شده که تو رفتی دستشویی.',
  },
  {
    id: 'photo-hall',
    title: 'عکس پاره راهروی بالا',
    date: '۲۳:۳۲ — راهروی بالا',
    kind: 'note',
    body: 'پشت این عکس قدیمی با ماژیک قرمز نوشته شده: «ساعت ۲۳:۴۸، مهمانی شروع نشد... اون اومد! وقتی چراغ‌ها می‌پرن، یا نفس نکش یا بشین پشت مبلمان.»',
  },
  {
    id: 'photo-kit',
    title: 'عکس روی کانتر آشپزخانه',
    date: '۲۳:۴۰ — آشپزخانه',
    kind: 'note',
    body: 'توی این عکس همه دوستات پشت به دوربین به تلویزیون خیره شدن... و یک سایه خیلی دراز با کلاه کج وسط پذیرایی ایستاده که هیچکس متوجهش نشده.',
  },
  {
    id: 'tape-1',
    title: 'نوار شماره ۱ — حمام',
    date: '۱۳۹۴ / ۰۸ / ۱۲',
    kind: 'tape',
    body: 'روی برچسب نوار با خط لرزان نوشته شده: «اگر آقای کلاه‌کج بهت دستور داد چراغ رو روشن کنی یا شیر گاز رو ببندی، سریع انجامش بده! جعبه‌فیوزهای فرعی برق زیرزمین رو کنترل می‌کنن.»',
  },
  {
    id: 'tape-2',
    title: 'نوار شماره ۲ — راهروی بالا',
    date: '۱۳۹۶ / ۱۱ / ۰۴',
    kind: 'tape',
    body: '«وقتی صدای قدم‌های سنگینش روی پله‌ها میاد، بشین (کلید C) و چراغ‌قوه (کلید F) رو خاموش کن! اون با وجود چشم‌های قرمزش تو تاریکی خوب نمی‌بینه، ولی صدای دویدن رو از دو طبقه اون‌ورتر می‌شنوه.»',
  },
  {
    id: 'tape-3',
    title: 'نوار شماره ۳ — آشپزخانه',
    date: '۱۳۹۹ / ۰۲ / ۲۹',
    kind: 'tape',
    body: '«ما رمز گاوصندوق اتاق خواب رو پشت دیگ بخار زیرزمین پیدا کردیم... سه عدد هست: ۴۷۲! تا مهر نقره‌ای داخل گاوصندوق رو نگیری، قفل درب ورودی باز نمی‌شه.»',
  },
  {
    id: 'tape-4',
    title: 'نوار شماره ۴ — قفسه پذیرایی',
    date: '۱۴۰۱ / ۰۷ / ۱۹',
    kind: 'tape',
    body: '«اگر هر ۴ نوار رو دیدی یعنی هنوز پیدات نکرده. درب خونه فقط وقتی باز می‌شه که هم مهر نقره‌ای و هم دو سیلندر برنجی قفل رو روی پایه کنار در بذاری و بعد کلید اصلی رو از زیرزمین برداری.»',
  },
  {
    id: 'note-basement',
    title: 'کاغذ خیس زیرزمین',
    date: 'ناشناخته',
    kind: 'note',
    body: 'رمز گاوصندوق اتاق تلویزیون: ۴ - ۷ - ۲. هر ۳ شیر بخار کوره رو ببند تا فشار بیاد پایین، بعد برو بالا گاوصندوق رو باز کن. قفل اصلی پشت کوره منتظرته...',
  },
];

export function buildPartyHouseLevel(
  textures: ProceduralTextureSet,
  tvTexture: THREE.CanvasTexture,
  isSoftwareGl: boolean
): HouseLevelResult {
  const group = new THREE.Group();
  const colliders: AABB[] = [];
  const wallBoxes: AABB[] = [];
  const doors: DoorEntity[] = [];
  const interactables: THREE.Object3D[] = [];
  const collectibles: CampaignCollectible[] = [];
  const balloons: THREE.Group[] = [];
  const houseLights: { light: THREE.PointLight; baseIntensity: number }[] = [];
  const windowLights: THREE.PointLight[] = [];
  const lampBulbMats: THREE.MeshStandardMaterial[] = [];
  const livingLampMats: THREE.MeshStandardMaterial[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const registerLight = (light: THREE.PointLight, baseIntensity: number) => {
    light.intensity = baseIntensity;
    houseLights.push({ light, baseIntensity });
    return light;
  };
  const tGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const tMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // --- PBR MATERIALS ---
  const hardwoodMat = tMat(
    new THREE.MeshStandardMaterial({
      map: textures.hardwoodMap,
      bumpMap: textures.hardwoodBump,
      bumpScale: 0.042,
      roughnessMap: textures.hardwoodRoughness,
      roughness: 1.0,
      metalness: 0.08,
    })
  );
  const wallpaperMat = tMat(
    new THREE.MeshStandardMaterial({
      map: textures.wallpaperMap,
      bumpMap: textures.wallpaperBump,
      bumpScale: 0.032,
      roughness: 0.9,
      metalness: 0.02,
    })
  );
  const bathTileMat = tMat(
    new THREE.MeshStandardMaterial({
      map: textures.bathTileMap,
      bumpMap: textures.bathTileBump,
      bumpScale: 0.036,
      roughnessMap: textures.bathTileRoughness,
      roughness: 1.0,
      metalness: 0.08,
    })
  );
  const kitchenFloorMat = tMat(
    new THREE.MeshStandardMaterial({
      map: textures.kitchenFloorMap,
      bumpMap: textures.kitchenFloorBump,
      bumpScale: 0.024,
      roughnessMap: textures.kitchenFloorRoughness,
      roughness: 1.0,
      metalness: 0.08,
    })
  );
  const concreteMat = tMat(
    new THREE.MeshStandardMaterial({
      map: textures.concreteMap,
      bumpMap: textures.concreteBump,
      bumpScale: 0.055,
      roughnessMap: textures.concreteRoughness,
      roughness: 1.0,
      metalness: 0.06,
    })
  );
  const ceilingMat = tMat(new THREE.MeshStandardMaterial({ map: textures.ceilingMap, roughness: 0.95 }));
  const woodDoorMat = tMat(
    new THREE.MeshStandardMaterial({
      map: textures.woodDoorMap,
      bumpMap: textures.woodDoorBump,
      bumpScale: 0.042,
      roughness: 0.52,
      metalness: 0.06,
    })
  );
  const darkWoodMat = tMat(new THREE.MeshStandardMaterial({ color: 0x221913, roughness: 0.48, metalness: 0.1 }));
  const trimMat = tMat(new THREE.MeshStandardMaterial({ color: 0x1e1610, roughness: 0.6, metalness: 0.1 }));
  const rustMetalMat = tMat(
    new THREE.MeshStandardMaterial({
      map: textures.rustMetalMap,
      bumpMap: textures.rustMetalBump,
      bumpScale: 0.045,
      roughnessMap: textures.rustMetalRoughness,
      roughness: 1.0,
      metalness: 0.84,
    })
  );
  const darkSteelMat = tMat(new THREE.MeshStandardMaterial({ color: 0x20272c, roughness: 0.3, metalness: 0.9 }));
  const chromeMat = tMat(new THREE.MeshStandardMaterial({ color: 0xb6c0c7, roughness: 0.14, metalness: 0.97 }));
  const brassMat = tMat(new THREE.MeshStandardMaterial({ color: 0xcfa54e, roughness: 0.24, metalness: 0.94 }));
  const agedBrassMat = tMat(new THREE.MeshStandardMaterial({ color: 0x826532, roughness: 0.4, metalness: 0.88 }));
  const sofaMat = tMat(new THREE.MeshStandardMaterial({ map: textures.fabricSofaMap, roughness: 0.9 }));
  const pillowAccentMat = tMat(new THREE.MeshStandardMaterial({ color: 0x6e2822, roughness: 0.92 }));
  const mattressMat = tMat(new THREE.MeshStandardMaterial({ map: textures.mattressMap, roughness: 0.95 }));
  const ceramicWhiteMat = tMat(
    new THREE.MeshPhysicalMaterial({ color: 0xdce2e0, roughness: 0.2, metalness: 0.05, clearcoat: 0.92, clearcoatRoughness: 0.14 })
  );
  const rugRedMat = tMat(new THREE.MeshStandardMaterial({ map: textures.rugRedMap, roughness: 0.96, metalness: 0.02 }));
  const rugBlueMat = tMat(new THREE.MeshStandardMaterial({ map: textures.rugBlueMap, roughness: 0.96, metalness: 0.02 }));
  const blanketMat = tMat(new THREE.MeshStandardMaterial({ color: 0x1e2e3d, roughness: 0.95, metalness: 0.02 }));
  const curtainMat = tMat(new THREE.MeshStandardMaterial({ color: 0x9aa6a8, roughness: 0.85, side: THREE.DoubleSide }));
  const contactShadowMat = tMat(
    new THREE.MeshBasicMaterial({ map: textures.contactShadowMap, transparent: true, opacity: 0.72, depthWrite: false })
  );
  const bloodMat = tMat(
    new THREE.MeshStandardMaterial({
      map: textures.bloodDecalMap,
      transparent: true,
      depthWrite: false,
      roughness: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const addContactShadow = (x: number, y: number, z: number, sx: number, sz: number) => {
    const sh = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(sx, sz)), contactShadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(x, y + 0.008, z);
    group.add(sh);
  };

  // Canvas art generator for framed portraits / stopped wall clock / sticky notes
  const makePaintingTex = (kind: 'hat' | 'eye' | 'clock' | 'house') => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    if (kind === 'clock') {
      ctx.fillStyle = '#d7cdb6';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#2d231b';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(128, 128, 108, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(128 + Math.cos(a) * 84, 128 + Math.sin(a) * 84);
        ctx.lineTo(128 + Math.cos(a) * 98, 128 + Math.sin(a) * 98);
        ctx.lineWidth = i % 3 === 0 ? 7 : 3;
        ctx.stroke();
      }
      // Hands frozen at 23:48
      ctx.strokeStyle = '#1b1410';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(128, 128);
      ctx.lineTo(106, 62);
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(128, 128);
      ctx.lineTo(74, 166);
      ctx.stroke();
      ctx.strokeStyle = '#a1231b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(128, 128);
      ctx.lineTo(188, 150);
      ctx.stroke();
    } else if (kind === 'hat') {
      const g = ctx.createRadialGradient(128, 110, 12, 128, 128, 150);
      g.addColorStop(0, '#3a3028');
      g.addColorStop(1, '#0d0a09');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.ellipse(128, 225, 62, 70, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cfc7b8';
      ctx.beginPath();
      ctx.ellipse(128, 126, 28, 36, 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0c0c0d';
      ctx.fillRect(114, 115, 8, 10);
      ctx.fillRect(134, 115, 8, 10);
      ctx.fillStyle = '#8e1b16';
      ctx.fillRect(120, 144, 16, 4);
      // Crooked top hat
      ctx.save();
      ctx.translate(132, 92);
      ctx.rotate(-0.18);
      ctx.fillStyle = '#070709';
      ctx.fillRect(-38, -6, 76, 10);
      ctx.fillRect(-24, -48, 48, 44);
      ctx.fillStyle = '#6e1915';
      ctx.fillRect(-24, -14, 48, 7);
      ctx.restore();
    } else if (kind === 'eye') {
      ctx.fillStyle = '#1d1b18';
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#a89b84';
      ctx.beginPath();
      ctx.ellipse(128, 128, 86, 44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5c1814';
      ctx.beginPath();
      ctx.arc(128, 128, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#050507';
      ctx.beginPath();
      ctx.arc(128, 128, 14, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#1a2430';
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#101215';
      ctx.fillRect(58, 120, 140, 120);
      ctx.beginPath();
      ctx.moveTo(42, 120);
      ctx.lineTo(128, 52);
      ctx.lineTo(214, 120);
      ctx.fill();
      ctx.fillStyle = '#c48f42';
      ctx.fillRect(86, 152, 26, 26);
      ctx.fillRect(144, 152, 26, 26);
      ctx.fillStyle = '#8b1f18';
      ctx.fillRect(114, 198, 28, 42);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const texHat = makePaintingTex('hat');
  const texEye = makePaintingTex('eye');
  const texHouse = makePaintingTex('house');
  const texClock = makePaintingTex('clock');
  const extraTex = [texHat, texEye, texHouse, texClock];

  const addBox = (
    x1: number,
    x2: number,
    y1: number,
    y2: number,
    z1: number,
    z2: number,
    mat: THREE.Material,
    collide = true,
    isWall = false,
    castShadow = false
  ) => {
    const sx = x2 - x1;
    const sy = y2 - y1;
    const sz = z2 - z1;
    if (sx <= 0.005 || sy <= 0.005 || sz <= 0.005) return;
    const mesh = new THREE.Mesh(tGeo(new THREE.BoxGeometry(sx, sy, sz)), mat);
    mesh.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
    mesh.receiveShadow = true;
    mesh.castShadow = castShadow && !isSoftwareGl;
    group.add(mesh);
    if (collide) {
      const box: AABB = { minX: x1, maxX: x2, minY: y1, maxY: y2, minZ: z1, maxZ: z2 };
      colliders.push(box);
      if (isWall) wallBoxes.push(box);
    }
  };

  const addWall = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    yBottom: number,
    yTop: number,
    mat: THREE.Material
  ) => {
    if (Math.abs(x2 - x1) >= Math.abs(z2 - z1)) {
      addBox(Math.min(x1, x2), Math.max(x1, x2), yBottom, yTop, z1 - WALL_T * 0.5, z1 + WALL_T * 0.5, mat, true, true, true);
    } else {
      addBox(x1 - WALL_T * 0.5, x1 + WALL_T * 0.5, yBottom, yTop, Math.min(z1, z2), Math.max(z1, z2), mat, true, true, true);
    }
  };

  const addFloorSlab = (x1: number, x2: number, z1: number, z2: number, yTop: number, mat: THREE.Material) => {
    addBox(x1, x2, yTop - 0.16, yTop, z1, z2, mat, false, false, false);
  };

  // --- PHYSICAL FLUSH CEILING & WALL LAMP BUILDERS ---
  const addCeilingLamp = (
    x: number,
    ceilingY: number,
    z: number,
    color: number,
    baseIntensity: number,
    distance: number,
    isLivingRoom = false
  ): THREE.PointLight => {
    const fg = new THREE.Group();
    fg.position.set(x, ceilingY, z);
    // Brass/dark-steel canopy flush against ceiling
    const canopy = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.18, 0.21, 0.055, 16)), darkSteelMat);
    canopy.position.y = -0.028;
    const collar = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.04, 14)), agedBrassMat);
    collar.position.y = -0.072;
    const bulbMat = tMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff0d4,
        emissive: color,
        emissiveIntensity: isLivingRoom ? 0 : 1.75,
        roughness: 0.28,
      })
    );
    const dome = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.125, 14, 10, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65)), bulbMat);
    dome.position.y = -0.08;
    fg.add(canopy, collar, dome);
    group.add(fg);

    const pt = new THREE.PointLight(color, isLivingRoom ? 0 : baseIntensity, distance, 1.65);
    pt.position.set(x, ceilingY - 0.22, z);
    group.add(pt);
    if (isLivingRoom) {
      livingLampMats.push(bulbMat);
    } else {
      lampBulbMats.push(bulbMat);
      houseLights.push({ light: pt, baseIntensity });
    }
    return pt;
  };

  // Flush wall sconce mounted directly on a wall inner face
  const addWallSconce = (
    x: number,
    y: number,
    z: number,
    normalX: number,
    normalZ: number,
    color: number,
    baseIntensity: number,
    distance = 6.5
  ) => {
    const sg = new THREE.Group();
    sg.position.set(x, y, z);
    sg.rotation.y = Math.atan2(normalX, normalZ);

    const plate = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.16, 0.26, 0.036)), agedBrassMat);
    plate.position.z = 0.018;
    const arm = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 8)), darkSteelMat);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(0, 0.04, 0.09);
    const cup = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.055, 0.035, 0.04, 10)), agedBrassMat);
    cup.position.set(0, 0.075, 0.15);
    const sMat = tMat(
      new THREE.MeshStandardMaterial({
        color: 0xffeacc,
        emissive: color,
        emissiveIntensity: 1.65,
        roughness: 0.3,
      })
    );
    const shade = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.075, 12, 10)), sMat);
    shade.scale.set(1, 1.18, 1);
    shade.position.set(0, 0.145, 0.15);
    sg.add(plate, arm, cup, shade);
    group.add(sg);

    lampBulbMats.push(sMat);
    if (baseIntensity > 1.8) {
      const pt = registerLight(new THREE.PointLight(color, baseIntensity, distance, 1.75), baseIntensity);
      pt.position.set(x + normalX * 0.28, y + 0.15, z + normalZ * 0.28);
      group.add(pt);
    }
  };

  // Molded framed artwork mounted flush on wall
  const addPainting = (
    x: number,
    y: number,
    z: number,
    rotY: number,
    w: number,
    h: number,
    tex: THREE.CanvasTexture,
    tiltZ = 0
  ) => {
    const pg = new THREE.Group();
    pg.position.set(x, y, z);
    pg.rotation.set(0, rotY, tiltZ);
    const frame = new THREE.Mesh(tGeo(new THREE.BoxGeometry(w + 0.09, h + 0.09, 0.04)), darkWoodMat);
    frame.position.z = 0.02;
    const art = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(w, h)), tMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72 })));
    art.position.z = 0.044;
    pg.add(frame, art);
    group.add(pg);
  };

  // Molded door architrave trim around door openings
  const addDoorFrame = (x: number, y: number, z: number, width: number, height: number, orientation: 'alongX' | 'alongZ') => {
    const fg = new THREE.Group();
    fg.position.set(x, y, z);
    if (orientation === 'alongZ') fg.rotation.y = Math.PI / 2;
    const leftPost = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.11, height + 0.08, 0.3)), trimMat);
    leftPost.position.set(-0.04, height * 0.5 + 0.02, 0);
    const rightPost = leftPost.clone();
    rightPost.position.x = width + 0.04;
    const topLintel = new THREE.Mesh(tGeo(new THREE.BoxGeometry(width + 0.24, 0.12, 0.32)), trimMat);
    topLintel.position.set(width * 0.5, height + 0.06, 0);
    fg.add(leftPost, rightPost, topLintel);
    group.add(fg);
  };

  // --- 3 FLOOR SLABS WITH EXACT STAIRWELL CUTOUTS ---
  addFloorSlab(-6.5, 6.5, -6.5, 6.5, -3.0, concreteMat); // Basement

  // Ground floor cutout for Basement Stairs: x ∈ [-5.8, -3.6], z ∈ [-2.2, 3.4]
  addFloorSlab(-3.6, 6.5, -6.5, 6.5, 0.0, hardwoodMat);
  addFloorSlab(-6.5, -5.8, -6.5, 6.5, 0.0, concreteMat);
  addFloorSlab(-5.8, -3.6, -6.5, -2.2, 0.0, hardwoodMat);
  addFloorSlab(-5.8, -3.6, 3.4, 6.5, 0.0, hardwoodMat);
  const kitchenInlay = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(6.1, 4.1)), kitchenFloorMat);
  kitchenInlay.rotation.x = -Math.PI / 2;
  kitchenInlay.position.set(-0.3, 0.015, 4.35);
  kitchenInlay.receiveShadow = true;
  group.add(kitchenInlay);

  // Upstairs cutout for Main Stairs: x ∈ [3.6, 5.8], z ∈ [-3.2, 2.8]
  addFloorSlab(-6.5, 3.6, -6.5, 6.5, 3.2, hardwoodMat);
  addFloorSlab(5.8, 6.5, -6.5, 6.5, 3.2, hardwoodMat);
  addFloorSlab(3.6, 5.8, -6.5, -3.2, 3.2, hardwoodMat);
  addFloorSlab(3.6, 5.8, 2.8, 6.5, 3.2, hardwoodMat);
  const bathInlay = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(5.7, 3.7)), bathTileMat);
  bathInlay.rotation.x = -Math.PI / 2;
  bathInlay.position.set(-3.65, 3.218, 4.65);
  bathInlay.receiveShadow = true;
  group.add(bathInlay);

  addFloorSlab(-6.5, 6.5, -6.5, 6.5, 6.2, ceilingMat);

  // --- OUTER PERIMETER ---
  addWall(-6.5, -6.5, 6.5, -6.5, -3.0, 0.0, concreteMat);
  addWall(-6.5, -6.5, -0.9, -6.5, 0.0, 3.2, wallpaperMat);
  addWall(0.9, -6.5, 6.5, -6.5, 0.0, 3.2, wallpaperMat);
  addWall(-0.9, -6.5, 0.9, -6.5, 2.4, 3.2, wallpaperMat);
  addWall(-6.5, -6.5, 6.5, -6.5, 3.2, 6.2, wallpaperMat);

  addWall(-6.5, 6.5, 6.5, 6.5, -3.0, 0.0, concreteMat);
  addWall(-6.5, 6.5, 6.5, 6.5, 0.0, 3.2, wallpaperMat);
  addWall(-6.5, 6.5, 6.5, 6.5, 3.2, 6.2, wallpaperMat);

  addWall(-6.5, -6.5, -6.5, 6.5, -3.0, 0.0, concreteMat);
  addWall(-6.5, -6.5, -6.5, 6.5, 0.0, 3.2, wallpaperMat);
  addWall(-6.5, -6.5, -6.5, 6.5, 3.2, 6.2, wallpaperMat);

  addWall(6.5, -6.5, 6.5, 6.5, -3.0, 0.0, concreteMat);
  addWall(6.5, -6.5, 6.5, 6.5, 0.0, 3.2, wallpaperMat);
  addWall(6.5, -6.5, 6.5, 6.5, 3.2, 6.2, wallpaperMat);

  // Dark wood baseboards & ceiling crown molding along ground & upstairs outer walls
  [0.0, 3.2].forEach((fy) => {
    const cy = fy === 0.0 ? 2.94 : 5.94;
    addBox(-6.38, 6.38, fy, fy + 0.14, 6.33, 6.38, trimMat, false);
    addBox(-6.38, -6.33, fy, fy + 0.14, -6.38, 6.38, trimMat, false);
    addBox(6.33, 6.38, fy, fy + 0.14, -6.38, 6.38, trimMat, false);
    // Ceiling crown molding
    addBox(-6.38, 6.38, cy, cy + 0.1, 6.3, 6.38, trimMat, false);
    addBox(-6.38, -6.3, cy, cy + 0.1, -6.38, 6.38, trimMat, false);
    addBox(6.3, 6.38, cy, cy + 0.1, -6.38, 6.38, trimMat, false);
    addBox(-6.38, 6.38, cy, cy + 0.1, -6.38, -6.3, trimMat, false);
  });
  addBox(-6.38, 6.38, 3.2, 3.34, -6.38, -6.33, trimMat, false);
  addBox(-6.38, -0.95, 0.0, 0.14, -6.38, -6.33, trimMat, false);
  addBox(0.95, 6.38, 0.0, 0.14, -6.38, -6.33, trimMat, false);

  // --- STAIRCASES + SOLID UNDER-STAIR WALL + BALUSTERS ---
  const stairs: StairZone[] = [
    { minX: 3.55, maxX: 5.85, minZ: -3.2, maxZ: 2.8, startZ: -3.2, endZ: 2.8, startY: 0.0, endY: 3.2 },
    { minX: -5.85, maxX: -3.55, minZ: -2.2, maxZ: 3.4, startZ: -2.2, endZ: 3.4, startY: 0.0, endY: -3.0 },
  ];

  for (let i = 0; i < 16; i++) {
    const t0 = i / 16;
    const t1 = (i + 1) / 16;
    addBox(3.6, 5.8, t1 * 3.2 - 0.22, t1 * 3.2, -3.2 + t0 * 6.0, -3.2 + t1 * 6.0, woodDoorMat, false);
  }
  // Solid ground-floor side wall beneath the main stairs!
  // This hides the under-stair cavity AND gives the Living Room light switch a real solid wall to mount flush onto!
  addWall(3.55, -2.9, 3.55, 2.8, 0.0, 3.2, wallpaperMat);
  addBox(3.38, 3.43, 0.0, 0.14, -2.9, 2.8, trimMat, false);

  // Upstairs stair railing with carved vertical balusters
  addBox(3.49, 3.61, 4.08, 4.18, -3.2, 2.8, darkWoodMat, true);
  addBox(3.55, 5.85, 4.08, 4.18, -3.26, -3.14, darkWoodMat, true);
  for (let bz = -3.0; bz <= 2.7; bz += 0.48) {
    addBox(3.52, 3.58, 3.2, 4.08, bz - 0.03, bz + 0.03, trimMat, false);
  }
  for (let bx = 3.7; bx <= 5.7; bx += 0.48) {
    addBox(bx - 0.03, bx + 0.03, 3.2, 4.08, -3.23, -3.17, trimMat, false);
  }

  for (let i = 0; i < 15; i++) {
    const t0 = i / 15;
    const t1 = (i + 1) / 15;
    addBox(-5.8, -3.6, -t1 * 3.0 - 0.22, -t1 * 3.0, -2.2 + t0 * 5.6, -2.2 + t1 * 5.6, concreteMat, false);
  }
  addWall(-3.55, -2.2, -3.55, 3.4, 0.0, 3.2, wallpaperMat);
  addWall(-5.85, -2.2, -5.85, 3.4, 0.0, 3.2, wallpaperMat);
  addWall(-5.85, 3.4, -3.55, 3.4, 0.0, 3.2, wallpaperMat); // Safety guard wall above basement stairs
  addBox(-5.85, -3.55, 2.38, 3.2, -2.3, -2.1, wallpaperMat, false);

  // --- UPSTAIRS INTERIOR WALLS ---
  addWall(-0.8, 2.8, -0.8, 3.7, 3.2, 6.2, bathTileMat);
  addWall(-0.8, 5.3, -0.8, 6.5, 3.2, 6.2, bathTileMat);
  addWall(-0.8, 3.7, -0.8, 5.3, 5.55, 6.2, bathTileMat);

  addWall(-6.5, 2.8, 0.8, 2.8, 3.2, 6.2, wallpaperMat);
  addWall(2.4, 2.8, 3.6, 2.8, 3.2, 6.2, wallpaperMat);
  addWall(0.8, 2.8, 2.4, 2.8, 5.55, 6.2, wallpaperMat);

  // --- DOORS + MOLDED FRAMES ---
  const addDoor = (
    id: string,
    hx: number,
    hy: number,
    hz: number,
    width: number,
    height: number,
    orientation: 'alongX' | 'alongZ',
    openSign: number,
    locked = false
  ) => {
    addDoorFrame(hx, hy, hz, width, height, orientation);
    const pivot = new THREE.Group();
    pivot.position.set(hx, hy, hz);
    const leaf = new THREE.Mesh(
      tGeo(new THREE.BoxGeometry(orientation === 'alongX' ? width : 0.08, height, orientation === 'alongX' ? 0.08 : width)),
      woodDoorMat
    );
    leaf.position.set(orientation === 'alongX' ? width * 0.5 : 0, height * 0.5, orientation === 'alongX' ? 0 : width * 0.5);
    leaf.userData = { interactType: 'door', doorId: id };
    const knob = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.055, 10, 10)), brassMat);
    knob.position.set(orientation === 'alongX' ? width - 0.16 : 0.08, 1.02, orientation === 'alongX' ? 0.08 : width - 0.16);
    const knob2 = knob.clone();
    if (orientation === 'alongX') knob2.position.z = -0.08;
    else knob2.position.x = -0.08;
    pivot.add(leaf, knob, knob2);

    const origBox =
      orientation === 'alongX'
        ? { minX: hx, maxX: hx + width, minZ: hz - 0.12, maxZ: hz + 0.12 }
        : { minX: hx - 0.12, maxX: hx + 0.12, minZ: hz, maxZ: hz + width };
    const col: AABB = { ...origBox, minY: hy, maxY: hy + height, tag: `door:${id}` };
    colliders.push(col);

    doors.push({ id, pivot, collider: col, origBox, isOpen: false, locked, openSign, targetAngle: 0, currentAngle: 0, hitMesh: leaf });
    interactables.push(leaf);
    group.add(pivot);
  };

  addDoor('bathroom', -0.8, 3.2, 3.7, 1.58, 2.34, 'alongZ', -1, false);
  addDoor('tvroom', 0.8, 3.2, 2.8, 1.58, 2.34, 'alongX', 1, false);
  addDoor('basement', -5.45, 0.0, -2.2, 1.82, 2.36, 'alongX', -1, true);

  // Front Exit Door + Seal Pedestal (Chapter 12!)
  addDoorFrame(-0.9, 0.0, -6.48, 1.8, 2.4, 'alongX');
  const frontDoorPivot = new THREE.Group();
  frontDoorPivot.position.set(-0.9, 0, -6.48);
  const fLeaf = new THREE.Mesh(tGeo(new THREE.BoxGeometry(1.8, 2.4, 0.12)), darkSteelMat);
  fLeaf.position.set(0.9, 1.2, 0);
  fLeaf.userData = { interactType: 'frontDoor' };
  const fKnob = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.18, 0.06, 0.16)), brassMat);
  fKnob.position.set(1.55, 1.04, 0.12);
  frontDoorPivot.add(fLeaf, fKnob);
  group.add(frontDoorPivot);
  interactables.push(fLeaf);
  const frontDoorCollider: AABB = { minX: -0.95, maxX: 0.95, minY: 0, maxY: 2.5, minZ: -6.65, maxZ: -6.32 };
  colliders.push(frontDoorCollider);

  // Flush wall keypad/lock box beside front door
  const frontDoorLed = tMat(new THREE.MeshStandardMaterial({ color: 0x3b0907, emissive: 0xff2e1f, emissiveIntensity: 2.2 }));
  const lockBox = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.24, 0.36, 0.08)), darkSteelMat);
  lockBox.position.set(1.22, 1.48, -6.34);
  const lockLed = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.052, 10, 10)), frontDoorLed);
  lockLed.position.set(1.22, 1.54, -6.28);
  group.add(lockBox, lockLed);

  // Ritual Seal Mount flush on wall left of front door (Chapter 12!)
  const sealBox = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.42, 0.56, 0.12)), darkSteelMat);
  sealBox.position.set(-1.38, 1.32, -6.32);
  sealBox.userData = { interactType: 'sealPedestal' };
  const sealLed = tMat(new THREE.MeshStandardMaterial({ color: 0x3b2408, emissive: 0xffaa2b, emissiveIntensity: 1.8 }));
  const sealOrbMesh = new THREE.Mesh(tGeo(new THREE.OctahedronGeometry(0.11, 0)), chromeMat);
  sealOrbMesh.position.set(-1.38, 1.32, -6.22);
  sealOrbMesh.visible = false;
  const sPedDot = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.04, 8, 8)), sealLed);
  sPedDot.position.set(-1.38, 1.54, -6.25);
  group.add(sealBox, sealOrbMesh, sPedDot);
  interactables.push(sealBox);

  // --- STORM WINDOWS ---
  const addWindow = (x: number, y: number, z: number, rotY: number, w = 2.0, h = 1.4) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    const pane = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(w, h)), tMat(new THREE.MeshBasicMaterial({ map: textures.rainWindowMap, color: 0x8bb6d8 })));
    const frame = new THREE.Mesh(tGeo(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.1)), trimMat);
    frame.position.z = -0.05;
    const mullionV = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.06, h, 0.06)), trimMat);
    mullionV.position.z = 0.01;
    const mullionH = new THREE.Mesh(tGeo(new THREE.BoxGeometry(w, 0.06, 0.06)), trimMat);
    mullionH.position.z = 0.01;
    const sill = new THREE.Mesh(tGeo(new THREE.BoxGeometry(w + 0.28, 0.06, 0.22)), darkWoodMat);
    sill.position.set(0, -h * 0.5 - 0.05, 0.05);
    const ml = registerLight(new THREE.PointLight(0x5d8fc0, 2.5, 9.8, 1.65), 2.5);
    ml.position.set(0, 0, 0.9);
    windowLights.push(ml);
    wg.add(pane, frame, mullionV, mullionH, sill, ml);
    group.add(wg);
  };
  addWindow(-6.34, 4.9, -2.0, Math.PI / 2);
  addWindow(6.34, 1.75, -1.8, -Math.PI / 2, 2.6, 1.6);
  addWindow(0.0, 4.85, 6.34, Math.PI, 1.8, 1.2);

  // --- UPSTAIRS BATHROOM (RICH PROPS & FLUSH LIGHTS) ---
  addBox(-6.3, -5.5, 3.2, 4.02, 4.2, 5.2, woodDoorMat, true);
  const sinkBasin = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.55, 0.14, 0.68)), ceramicWhiteMat);
  sinkBasin.position.set(-5.88, 4.08, 4.7);
  const faucet = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8)), chromeMat);
  faucet.position.set(-6.12, 4.2, 4.7);
  const mirrorFrame = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.04, 1.05, 0.85)), darkWoodMat);
  mirrorFrame.position.set(-6.36, 4.95, 4.7);
  const mirror = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(0.75, 0.95)), chromeMat);
  mirror.rotation.y = Math.PI / 2;
  mirror.position.set(-6.33, 4.95, 4.7);
  const towelBar = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.65, 8)), chromeMat);
  towelBar.rotation.x = Math.PI / 2;
  towelBar.position.set(-0.98, 4.5, 5.85);
  const towel = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.04, 0.56, 0.42)), tMat(new THREE.MeshStandardMaterial({ color: 0x627378, roughness: 0.96 })));
  towel.position.set(-1.01, 4.24, 5.85);
  const soapBottle = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.04, 0.045, 0.18, 8)), tMat(new THREE.MeshStandardMaterial({ color: 0x3b6e6c, roughness: 0.3 })));
  soapBottle.position.set(-5.78, 4.11, 5.05);
  const toiletBase = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.22, 0.18, 0.42, 12)), ceramicWhiteMat);
  toiletBase.position.set(-3.2, 3.41, 6.0);
  const toiletTank = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.42, 0.48, 0.24)), ceramicWhiteMat);
  toiletTank.position.set(-3.2, 3.74, 6.24);
  addBox(-6.3, -4.4, 3.2, 3.82, 2.95, 3.85, ceramicWhiteMat, true);
  // Shower curtain rod & hanging curtain flush along walls
  const rod = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.016, 0.016, 2.0, 8)), chromeMat);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(-5.35, 5.35, 3.88);
  const curtain = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(0.82, 1.5)), curtainMat);
  curtain.position.set(-5.9, 4.58, 3.88);
  group.add(sinkBasin, faucet, mirrorFrame, mirror, towelBar, towel, soapBottle, toiletBase, toiletTank, rod, curtain);

  // Flush bathroom ceiling dome + mirror sconce
  addCeilingLamp(-3.5, 6.04, 4.6, 0xffe1ad, 5.6, 11.0, false);
  addWallSconce(-6.38, 5.56, 4.7, 1, 0, 0xffe6bd, 2.8, 6.5);

  // Upstairs hallway flush ceiling lamp, wall sconce, portrait & console
  addCeilingLamp(1.8, 6.04, 4.6, 0xbcd0dc, 3.6, 11.0, false);
  addWallSconce(6.38, 4.95, 4.4, -1, 0, 0xffd5a0, 2.6, 6.8);
  addPainting(1.6, 4.95, 6.36, Math.PI, 0.88, 1.08, texHat, -0.05);
  addBox(1.8, 3.1, 3.2, 4.02, 5.8, 6.3, darkWoodMat, true);

  // Junction Box #1 flush on upstairs hallway wall (Chapter 7!)
  const junctionLevers: THREE.Group[] = [];
  const junctionLeds: THREE.MeshStandardMaterial[] = [];
  const addJunctionBox = (x: number, y: number, z: number, rotY: number, idx: number) => {
    const jg = new THREE.Group();
    jg.position.set(x, y, z);
    jg.rotation.y = rotY;
    const jBody = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.46, 0.56, 0.14)), darkSteelMat);
    jBody.position.z = 0.07;
    jBody.userData = { interactType: 'junction', junctionIndex: idx };
    const jConduit = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 8)), rustMetalMat);
    jConduit.position.set(0, 0.8, 0.04);
    const jLed = tMat(new THREE.MeshStandardMaterial({ color: 0x3b0907, emissive: 0xff3b24, emissiveIntensity: 2.2 }));
    const dot = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.036, 8, 8)), jLed);
    dot.position.set(0, 0.15, 0.15);
    const jLever = new THREE.Group();
    jLever.position.set(0.12, -0.04, 0.14);
    const lBar = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.04, 0.22, 0.04)), chromeMat);
    lBar.position.y = 0.08;
    jLever.add(lBar);
    jLever.rotation.x = -0.55;
    jg.add(jBody, jConduit, dot, jLever);
    group.add(jg);
    junctionLevers.push(jLever);
    junctionLeds.push(jLed);
    interactables.push(jBody);
  };
  addJunctionBox(6.38, 4.55, 3.6, -Math.PI / 2, 0);

  // --- UPSTAIRS TV BEDROOM ---
  addBox(-5.9, -4.1, 3.2, 3.75, -0.8, 1.5, woodDoorMat, true);
  addBox(-5.8, -4.2, 3.75, 3.96, -0.7, 1.4, mattressMat, false);
  // Pillow & dark folded blanket on bed
  addBox(-5.7, -5.05, 3.96, 4.12, -0.55, 1.25, ceramicWhiteMat, false);
  addBox(-4.85, -4.15, 3.96, 4.04, -0.72, 1.42, blanketMat, false);
  addContactShadow(-5.0, 3.2, 0.35, 2.3, 2.8);
  addContactShadow(-5.85, 3.2, 2.02, 1.0, 1.0);
  // Tall wooden wardrobe flush against west wall
  addBox(-6.35, -5.55, 3.2, 5.45, -5.9, -4.4, darkWoodMat, true);
  // Bedside nightstand & rug
  addBox(-6.2, -5.5, 3.2, 3.85, 1.7, 2.35, darkWoodMat, true);
  const bedRug = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(3.4, 2.4)), rugBlueMat);
  bedRug.rotation.x = -Math.PI / 2;
  bedRug.position.set(-2.6, 3.22, -2.5);
  group.add(bedRug);
  // Framed crooked paintings on bedroom walls
  addPainting(-1.6, 4.9, -6.36, 0, 1.0, 0.78, texHouse, 0.06);
  addPainting(0.6, 4.85, 2.66, Math.PI, 0.72, 0.92, texEye, -0.07);
  // Flush bedroom ceiling dome
  addCeilingLamp(0.8, 6.04, -1.6, 0x7b95aa, 2.5, 10.5, false);

  // TV stand + Vintage CRT TV + wall cord
  addBox(-4.2, -2.1, 3.2, 4.02, -5.2, -4.3, darkWoodMat, true);
  const tvGroup = new THREE.Group();
  const tvPosition = new THREE.Vector3(-3.15, 4.46, -4.75);
  tvGroup.position.copy(tvPosition);
  tvGroup.rotation.y = 0.48;
  const tvCabinet = new THREE.Mesh(tGeo(new THREE.BoxGeometry(1.18, 0.88, 0.72)), woodDoorMat);
  const tvBezel = new THREE.Mesh(tGeo(new THREE.BoxGeometry(1.06, 0.76, 0.08)), darkSteelMat);
  tvBezel.position.z = 0.35;
  const tvScreenMat = tMat(new THREE.MeshBasicMaterial({ map: tvTexture }));
  const tvScreen = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(0.92, 0.66)), tvScreenMat);
  tvScreen.position.z = 0.4;
  tvScreen.userData = { interactType: 'tv' };
  [-0.18, 0.18].forEach((ax, i) => {
    const ant = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.62, 6)), chromeMat);
    ant.position.set(ax, 0.68, -0.05);
    ant.rotation.z = i === 0 ? 0.45 : -0.45;
    tvGroup.add(ant);
  });
  tvGroup.add(tvCabinet, tvBezel, tvScreen);
  group.add(tvGroup);
  interactables.push(tvScreen);

  // Wall outlet behind TV
  const tvOutlet = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.16, 0.22, 0.04)), ceramicWhiteMat);
  tvOutlet.position.set(-3.1, 3.65, -6.36);
  group.add(tvOutlet);

  const tvGlowLight = new THREE.PointLight(0x88b4cc, 4.2, 11.0, 1.55);
  tvGlowLight.position.set(-2.6, 4.5, -3.5);
  group.add(tvGlowLight);

  // Bedroom Safe Box flush on floor & wall (Chapter 11 puzzle — code 472!)
  const safeGroup = new THREE.Group();
  safeGroup.position.set(2.2, 3.58, -5.98);
  const safeBody = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.76, 0.76, 0.68)), darkSteelMat);
  const safeDoorPivot = new THREE.Group();
  safeDoorPivot.position.set(-0.36, 0, 0.35);
  const safeDoor = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.72, 0.72, 0.06)), rustMetalMat);
  safeDoor.position.set(0.36, 0, 0);
  safeDoor.userData = { interactType: 'safeBox' };
  const safeLed = tMat(new THREE.MeshStandardMaterial({ color: 0x3b0907, emissive: 0xffaa2b, emissiveIntensity: 2.0 }));
  const sLed = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.036, 8, 8)), safeLed);
  sLed.position.set(0.56, 0.2, 0.05);
  safeDoorPivot.add(safeDoor, sLed);
  safeGroup.add(safeBody, safeDoorPivot);
  group.add(safeGroup);
  colliders.push({ minX: 1.8, maxX: 2.6, minY: 3.2, maxY: 4.0, minZ: -6.36, maxZ: -5.58 });
  interactables.push(safeDoor);

  // --- GROUND FLOOR: LIVING ROOM PARTY (RICH DETAIL!) ---
  const livRug = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(4.4, 3.6)), rugRedMat);
  livRug.rotation.x = -Math.PI / 2;
  livRug.position.set(0.5, 0.018, -0.85);
  group.add(livRug);

  addBox(-0.8, 1.9, 0.0, 0.46, -0.3, 0.72, sofaMat, true);
  addBox(-0.8, 1.9, 0.46, 0.96, 0.5, 0.72, sofaMat, true);
  // Sculpted sofa armrests & throw pillows
  addBox(-0.92, -0.72, 0.0, 0.68, -0.28, 0.72, sofaMat, true);
  addBox(1.82, 2.02, 0.0, 0.68, -0.28, 0.72, sofaMat, true);
  addBox(-0.56, -0.18, 0.46, 0.74, 0.24, 0.5, pillowAccentMat, false);
  addBox(1.28, 1.66, 0.46, 0.74, 0.24, 0.5, pillowAccentMat, false);
  addBox(-0.5, 1.6, 0.0, 0.44, -2.1, -1.2, darkWoodMat, true);
  addContactShadow(0.55, 0.0, 0.2, 3.4, 1.4);
  addContactShadow(0.55, 0.0, -1.65, 2.5, 1.3);
  addContactShadow(-3.1, 0.0, -1.05, 1.0, 2.3);
  addContactShadow(2.48, 0.0, 0.1, 0.8, 0.8);
  addContactShadow(2.96, 0.0, 1.38, 1.2, 1.65);
  addContactShadow(2.15, 0.0, 3.8, 1.75, 1.35);
  addContactShadow(-1.2, -3.0, -5.2, 2.1, 1.7);

  // Tall wooden bookshelf flush against west wall (holds Tape #4!)
  addBox(-3.36, -2.85, 0.0, 1.95, -2.0, -0.1, darkWoodMat, true);
  addBox(-3.36, -2.82, 0.88, 0.93, -2.0, -0.1, trimMat, false);
  addBox(-3.36, -2.82, 1.38, 1.43, -2.0, -0.1, trimMat, false);

  // Speaker tower beside sofa
  addBox(2.25, 2.7, 0.0, 1.25, -0.15, 0.35, darkSteelMat, true);

  // --- LIVING ROOM HIDING WARDROBE (FLUSH AGAINST EAST WALL x = 3.43, z ∈ [0.74, 2.02]) ---
  const closetInsidePos = new THREE.Vector3(3.04, 0.0, 1.38);
  const closetExitPos = new THREE.Vector3(2.12, 0.0, 1.38);
  const closetBackMat = tMat(new THREE.MeshStandardMaterial({ color: 0x100b08, roughness: 0.92 }));
  const closetWoodMat = tMat(new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.62, metalness: 0.06 }));
  const closetTrimMat = tMat(new THREE.MeshStandardMaterial({ color: 0x261911, roughness: 0.56, metalness: 0.1 }));

  // Hollow shell (flush back, side walls, floor plinth, crown top)
  addBox(3.38, 3.43, 0.0, 2.28, 0.74, 2.02, closetBackMat, false);
  addBox(2.68, 3.43, 0.0, 2.28, 0.74, 0.8, closetWoodMat, false, false, true);
  addBox(2.68, 3.43, 0.0, 2.28, 1.96, 2.02, closetWoodMat, false, false, true);
  addBox(2.66, 3.43, 0.0, 0.09, 0.74, 2.02, closetTrimMat, false);
  addBox(2.62, 3.43, 2.22, 2.34, 0.68, 2.08, closetTrimMat, false);
  // Subtle interior clothes rod + hanging dark coat silhouette inside side corner
  const rodCloset = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.016, 0.016, 1.12, 8)), chromeMat);
  rodCloset.rotation.x = Math.PI / 2;
  rodCloset.position.set(3.12, 1.98, 1.38);
  group.add(rodCloset);

  // Subtle brass keyhole indicator so the closet reads clearly in dim/blackout lighting
  const closetGlowMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9a84e,
      emissive: 0xc9882c,
      emissiveIntensity: 0.95,
      roughness: 0.3,
      metalness: 0.7,
    })
  );
  const closetBeaconLight = new THREE.PointLight(0xffb84d, 0.7, 5.2, 1.8);
  closetBeaconLight.position.set(2.38, 1.25, 1.38);
  group.add(closetBeaconLight);

  // Helper to build a louvered wooden closet door with eye-level viewing slits
  const buildClosetDoor = (side: 'left' | 'right'): THREE.Group => {
    const dir = side === 'left' ? 1 : -1;
    const pivot = new THREE.Group();
    pivot.position.set(2.67, 0.0, side === 'left' ? 0.8 : 1.96);
    const doorW = 0.575;
    const cx = 0;
    const czCenter = dir * (doorW * 0.5);

    // Outer vertical stiles & horizontal rails
    const innerStile = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.042, 2.13, 0.07)), closetWoodMat);
    innerStile.position.set(cx, 1.155, dir * 0.035);
    const outerStile = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.042, 2.13, 0.07)), closetWoodMat);
    outerStile.position.set(cx, 1.155, dir * (doorW - 0.035));
    const lowerPanel = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.034, 1.12, doorW - 0.08)), closetWoodMat);
    lowerPanel.position.set(cx, 0.65, czCenter);
    const topRail = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.042, 0.24, doorW - 0.08)), closetWoodMat);
    topRail.position.set(cx, 2.1, czCenter);
    const midRail = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.044, 0.07, doorW - 0.08)), closetTrimMat);
    midRail.position.set(cx, 1.21, czCenter);
    pivot.add(innerStile, outerStile, lowerPanel, topRail, midRail);

    // Horizontal angled louver slats leaving crisp viewing slits at eye level (y = 1.28..1.94)
    for (let i = 0; i < 6; i++) {
      const sy = 1.31 + i * 0.112;
      const slat = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.028, 0.056, doorW - 0.12)), closetTrimMat);
      slat.position.set(cx, sy, czCenter);
      slat.rotation.z = 0.22;
      pivot.add(slat);
    }

    // Brass knob + glowing keyhole dot on exterior west face
    const knobZ = dir * (doorW - 0.075);
    const knob = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.034, 10, 10)), brassMat);
    knob.position.set(-0.048, 1.06, knobZ);
    const keyDot = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.014, 0.065, 0.022)), closetGlowMat);
    keyDot.position.set(-0.024, 0.96, knobZ);
    pivot.add(knob, keyDot);

    group.add(pivot);
    return pivot;
  };

  const closetLeftDoor = buildClosetDoor('left');
  const closetRightDoor = buildClosetDoor('right');

  // Invisible raycast target covering the front of the hiding closet
  const closetHit = new THREE.Mesh(
    tGeo(new THREE.BoxGeometry(0.28, 2.22, 1.26)),
    tMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  closetHit.position.set(2.68, 1.12, 1.38);
  closetHit.userData = { interactType: 'hidingCloset' };
  group.add(closetHit);
  interactables.push(closetHit);

  // Solid wardrobe box collider for both player & monster LOS
  const closetCol: AABB = { minX: 2.66, maxX: 3.43, minY: 0.0, maxY: 2.28, minZ: 0.74, maxZ: 2.02, tag: 'closet:living' };
  colliders.push(closetCol);
  wallBoxes.push(closetCol);

  // Standing floor lamp corner (flush on floor, dark during blackout)
  const fLampBase = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.19, 0.22, 0.04, 14)), darkSteelMat);
  fLampBase.position.set(-2.9, 0.02, -5.85);
  const fLampPole = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.022, 0.028, 1.62, 8)), darkSteelMat);
  fLampPole.position.set(-2.9, 0.83, -5.85);
  const fShadeMat = tMat(new THREE.MeshStandardMaterial({ color: 0xe6d3ae, emissive: 0xffd088, emissiveIntensity: 0, roughness: 0.7, side: THREE.DoubleSide }));
  const fShade = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.16, 0.24, 0.3, 14, 1, true)), fShadeMat);
  fShade.position.set(-2.9, 1.68, -5.85);
  livingLampMats.push(fShadeMat);
  group.add(fLampBase, fLampPole, fShade);

  // Stopped Wall Clock (23:48) flush on north wall (Chapter 5!)
  const clockFrame = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 22)), darkWoodMat);
  clockFrame.rotation.x = Math.PI / 2;
  clockFrame.position.set(-2.6, 1.92, -6.34);
  const clockFace = new THREE.Mesh(tGeo(new THREE.CircleGeometry(0.28, 22)), tMat(new THREE.MeshStandardMaterial({ map: texClock, roughness: 0.7 })));
  clockFace.position.set(-2.6, 1.92, -6.29);
  clockFace.userData = { interactType: 'wallClock' };
  const clockLed = tMat(new THREE.MeshStandardMaterial({ color: 0x3b2408, emissive: 0xffaa2b, emissiveIntensity: 1.8 }));
  const clDot = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.028, 8, 8)), clockLed);
  clDot.position.set(-2.6, 1.56, -6.33);
  group.add(clockFrame, clockFace, clDot);
  interactables.push(clockFace);

  // Framed paintings on living room walls
  addPainting(2.2, 1.72, -6.36, 0, 0.9, 1.1, texHat, 0.04);
  addPainting(-3.41, 1.72, 1.1, Math.PI / 2, 0.82, 0.68, texEye, -0.05);

  // Party bunting banner string & triangular flags
  const flagCols = [0xb8372c, 0xd4a238, 0x3a6f8f, 0x4b8762];
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const fx = -2.8 + t * 5.6;
    const fy = 2.68 - Math.sin(t * Math.PI) * 0.32;
    const fz = -3.4 + t * 1.4;
    const flag = new THREE.Mesh(tGeo(new THREE.ConeGeometry(0.14, 0.24, 3)), tMat(new THREE.MeshStandardMaterial({ color: flagCols[i % flagCols.length], roughness: 0.75 })));
    flag.rotation.x = Math.PI;
    flag.position.set(fx, fy, fz);
    group.add(flag);
  }

  const cupMat = tMat(new THREE.MeshStandardMaterial({ color: 0xc92a2a, roughness: 0.45 }));
  const pizzaBox = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.46, 0.06, 0.46)), tMat(new THREE.MeshStandardMaterial({ color: 0xb89668, roughness: 0.85 })));
  pizzaBox.position.set(0.3, 0.47, -1.65);
  pizzaBox.rotation.y = 0.28;
  group.add(pizzaBox);

  [
    [-0.25, 0.51, -1.45],
    [0.05, 0.51, -1.85],
    [0.85, 0.51, -1.5],
    [1.4, 0.07, 1.6],
    [-1.2, 0.07, -3.2],
  ].forEach(([cx, cy, cz]) => {
    const cup = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.052, 0.036, 0.14, 10)), cupMat);
    cup.position.set(cx, cy, cz);
    group.add(cup);
  });

  // Floating Balloons
  [0xb8372c, 0x3a6f8f, 0xd4a238, 0x4b8762].forEach((c, idx) => {
    const bg = new THREE.Group();
    const pos = [[-1.8, 2.35, -3.4], [2.4, 2.5, -2.2], [1.2, 2.2, 1.8], [-2.4, 2.4, 0.4]][idx];
    bg.position.set(pos[0], pos[1], pos[2]);
    const orb = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.24, 14, 12)), tMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.32 })));
    orb.scale.set(1, 1.18, 1);
    const str = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.004, 0.004, 1.1, 4)), chromeMat);
    str.position.y = -0.68;
    bg.add(orb, str);
    balloons.push(bg);
    group.add(bg);
  });

  // Living room main FLUSH ceiling lamps
  const l1 = addCeilingLamp(0.6, 3.04, -1.6, 0xffdfb0, 9.5, 15, true);
  const l2 = addCeilingLamp(-1.5, 3.04, -4.6, 0xffd296, 9.5, 12.0, true);
  const livingRoomLights = [l1, l2];

  // Living room flush wall sconce on basement stair wall + stair bottom landing sconce
  addWallSconce(-3.43, 1.92, -0.4, 1, 0, 0xffc688, 2.8, 7.5);
  addWallSconce(6.38, 1.88, -3.7, -1, 0, 0xffcfa0, 2.4, 7.2);

  // --- LIVING ROOM LIGHT SWITCH: 100% FLUSH ON THE REAL STAIR SIDE WALL (x = 3.43)! ---
  const switchMount = new THREE.Group();
  switchMount.position.set(3.43, 1.38, -2.25); // Exact west face of the solid wall at x=3.55!
  switchMount.rotation.y = -Math.PI / 2; // Face straight west into the living room
  const swBorder = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.32, 0.44, 0.022)), trimMat);
  swBorder.position.z = 0.011;
  const swPlate = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.26, 0.38, 0.036)), ceramicWhiteMat);
  swPlate.position.z = 0.018;
  swPlate.userData = { interactType: 'lightSwitch' };
  const swConduit = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.016, 0.016, 1.55, 8)), darkSteelMat);
  swConduit.position.set(0, 0.96, 0.016);
  const livingSwitchRocker = new THREE.Group();
  livingSwitchRocker.position.set(0, 0, 0.036);
  const rockerTab = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.11, 0.17, 0.042)), ceramicWhiteMat);
  rockerTab.userData = { interactType: 'lightSwitch' };
  livingSwitchRocker.add(rockerTab);
  livingSwitchRocker.rotation.x = 0.28;
  const livingSwitchLed = tMat(
    new THREE.MeshStandardMaterial({ color: 0x3b1a08, emissive: 0xffaa2b, emissiveIntensity: 3.0 })
  );
  const swLed = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.18, 0.036, 0.02)), livingSwitchLed);
  swLed.position.set(0, 0.145, 0.042);
  const swLedBottom = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.18, 0.024, 0.02)), livingSwitchLed);
  swLedBottom.position.set(0, -0.145, 0.042);
  [-0.105, 0.105].forEach((sx) => {
    const screw = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 6)), chromeMat);
    screw.rotation.x = Math.PI / 2;
    screw.position.set(sx, 0, 0.038);
    switchMount.add(screw);
  });
  const livingSwitchBaseLight = 2.1;
  const livingSwitchLight = new THREE.PointLight(0xffb444, livingSwitchBaseLight, 6.8, 1.6);
  livingSwitchLight.position.set(0, 0.08, 0.42);
  // Generous invisible hitbox so desktop & mobile players can flip the switch effortlessly
  const swHit = new THREE.Mesh(
    tGeo(new THREE.BoxGeometry(0.68, 0.78, 0.36)),
    tMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  swHit.position.set(0, 0, 0.16);
  swHit.userData = { interactType: 'lightSwitch' };
  switchMount.add(swBorder, swPlate, swConduit, livingSwitchRocker, swLed, swLedBottom, livingSwitchLight, swHit);
  group.add(switchMount);
  interactables.push(swPlate, rockerTab, swHit);

  // Vintage Party Radio (Chapter 3 task!)
  const radioGroup = new THREE.Group();
  radioGroup.position.set(1.2, 0.56, -1.35);
  const rBody = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.46, 0.24, 0.22)), darkSteelMat);
  rBody.userData = { interactType: 'radio' };
  const radioLed = tMat(new THREE.MeshStandardMaterial({ color: 0x420a0a, emissive: 0xff422b, emissiveIntensity: 2.2 }));
  const rLedMesh = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.03, 8, 8)), radioLed);
  rLedMesh.position.set(0.14, 0.04, 0.12);
  const radioLight = new THREE.PointLight(0xff5238, 1.4, 3.8, 2);
  radioLight.position.set(0, 0.15, 0.2);
  radioGroup.add(rBody, rLedMesh, radioLight);
  group.add(radioGroup);
  interactables.push(rBody);

  // --- KITCHEN (UPPER CABINETS, BACKSPLASH, HOOD, TABLE, FLUSH LIGHTS) ---
  addBox(-2.2, 1.6, 0.0, 0.92, 5.4, 6.36, darkWoodMat, true);
  // Tiled backsplash flush on south wall
  addBox(-2.2, 1.6, 0.92, 1.7, 6.32, 6.38, bathTileMat, false);
  // Upper cabinets flush on south wall
  addBox(-2.2, -1.15, 1.72, 2.55, 5.95, 6.38, woodDoorMat, false);
  addBox(0.15, 1.6, 1.72, 2.55, 5.95, 6.38, woodDoorMat, false);
  // Range hood over stove
  addBox(-1.15, 0.15, 1.78, 2.18, 5.6, 6.38, chromeMat, false);
  // Fridge flush against counter edge (shifted west so counter stays clear)
  addBox(-3.3, -2.35, 0.0, 2.12, 5.3, 6.25, chromeMat, true);
  // Dining table & chairs
  addBox(1.5, 2.8, 0.72, 0.79, 3.3, 4.3, woodDoorMat, true);
  [
    [1.6, 3.4],
    [2.7, 3.4],
    [1.6, 4.2],
    [2.7, 4.2],
  ].forEach(([lx, lz]) => addBox(lx - 0.04, lx + 0.04, 0.0, 0.72, lz - 0.04, lz + 0.04, darkWoodMat, false));
  // Flush kitchen ceiling lamp
  addCeilingLamp(0.1, 3.04, 4.6, 0xd9e8d2, 3.9, 10.5, false);

  // Junction Box #2 flush on kitchen south wall (Chapter 7!)
  addJunctionBox(2.55, 1.48, 6.38, Math.PI, 1);

  // Kitchen Stove Knob (Chapter 4 task!)
  const stoveGroup = new THREE.Group();
  stoveGroup.position.set(-0.5, 1.02, 5.65);
  const stPanel = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.68, 0.24, 0.22)), darkSteelMat);
  stPanel.userData = { interactType: 'stove' };
  const stoveLed = tMat(new THREE.MeshStandardMaterial({ color: 0x3b1208, emissive: 0xff6b24, emissiveIntensity: 2.2 }));
  const stLed = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.038, 8, 8)), stoveLed);
  stLed.position.set(0, 0.06, -0.14);
  const stoveLight = new THREE.PointLight(0xff7733, 1.5, 3.8, 2);
  stoveLight.position.set(0, 0.25, -0.35);
  stoveGroup.add(stPanel, stLed, stoveLight);
  group.add(stoveGroup);
  interactables.push(stPanel);

  // Basement Key (kitchen counter — hidden until Chapter 4!)
  const kitchenKeyMesh = new THREE.Group();
  kitchenKeyMesh.position.set(0.75, 1.06, 5.75);
  const kRing = new THREE.Mesh(tGeo(new THREE.TorusGeometry(0.09, 0.022, 8, 14)), brassMat);
  const kShaft = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.24, 0.03, 0.03)), brassMat);
  kShaft.position.x = 0.16;
  const kGlow = new THREE.PointLight(0xffc95e, 1.9, 4.5, 1.8);
  const kHit = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.38, 8, 8)), tMat(new THREE.MeshBasicMaterial({ visible: false })));
  kHit.userData = { interactType: 'basementKey' };
  kitchenKeyMesh.add(kRing, kShaft, kGlow, kHit);
  kitchenKeyMesh.visible = false;
  group.add(kitchenKeyMesh);
  interactables.push(kHit);

  // --- BASEMENT (PIPES, BEAMS, SHELVES, FLUSH BULKHEADS, 3 VALVES!) ---
  addBox(3.8, 5.8, -3.0, -1.0, 2.8, 3.8, rustMetalMat, true);
  // Storage shelves & paint cans along east wall
  addBox(5.55, 6.32, -3.0, -0.65, -3.2, -0.6, darkWoodMat, true);
  addBox(5.55, 6.32, -2.0, -1.94, -3.2, -0.6, trimMat, false);
  // Furnace & iron flue chimney rising straight to ceiling
  addBox(-2.0, -0.4, -3.0, -0.9, -5.8, -4.6, darkSteelMat, true);
  const flue = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.18, 0.22, 1.0, 12)), rustMetalMat);
  flue.position.set(-1.2, -0.45, -5.2);
  group.add(flue);
  // Vertical rusted water pipes flush on west concrete wall
  [-5.1, -4.6, -4.1].forEach((pz) => {
    const pipe = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.055, 0.055, 2.84, 10)), rustMetalMat);
    pipe.position.set(-6.28, -1.58, pz);
    group.add(pipe);
  });
  // Ceiling timber support beams
  [-3.2, 0.0, 3.2].forEach((bz) => {
    addBox(-6.38, 6.38, -0.34, -0.16, bz - 0.14, bz + 0.14, darkWoodMat, false);
  });

  const bloodPlane = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(2.8, 2.8)), bloodMat);
  bloodPlane.rotation.x = -Math.PI / 2;
  bloodPlane.position.set(1.8, -2.98, -2.4);
  group.add(bloodPlane);

  const bCord = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.85, 6)), darkSteelMat);
  bCord.position.set(0.6, -0.58, -1.5);
  const basementBulbMat = tMat(new THREE.MeshStandardMaterial({ color: 0xffd29b, emissive: 0xff9f45, emissiveIntensity: 2.2 }));
  const bOrb = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.08, 10, 10)), basementBulbMat);
  bOrb.position.set(0.6, -1.0, -1.5);
  const basementBulb = new THREE.PointLight(0xffb86c, 3.2, 13.0, 1.6);
  basementBulb.position.set(0.6, -1.12, -1.5);
  group.add(bCord, bOrb, basementBulb);

  // Flush bulkhead wall sconce in basement
  addWallSconce(-6.38, -1.25, -2.6, 1, 0, 0xffaa62, 1.6, 6.2);
  addWallSconce(6.38, -1.25, 0.8, -1, 0, 0xffaa62, 1.4, 5.8);

  // Main Basement Breaker Box flush on north concrete wall (Chapter 9!)
  const brkGroup = new THREE.Group();
  brkGroup.position.set(3.4, -1.58, -6.26);
  const brkBox = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.84, 1.05, 0.24)), tMat(new THREE.MeshStandardMaterial({ map: textures.breakerPanelMap, roughness: 0.52, metalness: 0.72 })));
  brkBox.userData = { interactType: 'basementBreaker' };
  const brkPipe1 = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.032, 0.032, 1.2, 8)), rustMetalMat);
  brkPipe1.position.set(-0.22, 1.05, -0.02);
  const brkPipe2 = brkPipe1.clone();
  brkPipe2.position.x = 0.22;
  const basementBreakerLed = tMat(new THREE.MeshStandardMaterial({ color: 0x3b0907, emissive: 0xff3624, emissiveIntensity: 2.4 }));
  const brkLed = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.06, 10, 10)), basementBreakerLed);
  brkLed.position.set(0, 0.24, 0.14);
  const basementBreakerLever = new THREE.Group();
  basementBreakerLever.position.set(0.46, 0, 0.06);
  const lvArm = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.36, 8)), chromeMat);
  lvArm.position.y = 0.16;
  basementBreakerLever.add(lvArm);
  basementBreakerLever.rotation.x = -0.6;
  const brkGlow = new THREE.PointLight(0xff422e, 2.1, 6.0, 1.6);
  brkGlow.position.set(0, 0.1, 0.65);
  brkGroup.add(brkBox, brkPipe1, brkPipe2, brkLed, basementBreakerLever, brkGlow);
  group.add(brkGroup);
  interactables.push(brkBox);

  // 3 Furnace Steam Valves (Chapter 10!)
  const valvePivots: THREE.Group[] = [];
  const valveLeds: THREE.MeshStandardMaterial[] = [];
  [
    { x: -1.85, y: -1.5, z: -4.45, idx: 0, rotY: 0 },
    { x: -0.55, y: -1.5, z: -4.45, idx: 1, rotY: 0 },
    { x: -6.18, y: -1.55, z: -4.6, idx: 2, rotY: Math.PI / 2 }, // 3rd valve on west pipe!
  ].forEach(({ x, y, z, idx, rotY }) => {
    const vp = new THREE.Group();
    vp.position.set(x, y, z);
    vp.rotation.y = rotY;
    const wheel = new THREE.Mesh(tGeo(new THREE.TorusGeometry(0.22, 0.032, 8, 16)), rustMetalMat);
    const spoke = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.42, 0.04, 0.04)), darkSteelMat);
    const vLed = tMat(new THREE.MeshStandardMaterial({ color: 0x3b0907, emissive: 0xff552b, emissiveIntensity: 2.2 }));
    const dot = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.04, 8, 8)), vLed);
    const hit = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.36, 8, 8)), tMat(new THREE.MeshBasicMaterial({ visible: false })));
    hit.userData = { interactType: 'valve', valveIndex: idx };
    vp.add(wheel, spoke, dot, hit);
    valvePivots.push(vp);
    valveLeds.push(vLed);
    group.add(vp);
    interactables.push(hit);
  });

  // Master Front Door Key (behind furnace in basement — Chapter 13!)
  const masterKeyMesh = new THREE.Group();
  masterKeyMesh.position.set(-4.6, -1.9, -5.6);
  const mkRing = new THREE.Mesh(tGeo(new THREE.TorusGeometry(0.11, 0.026, 8, 14)), brassMat);
  const mkShaft = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.28, 0.035, 0.035)), brassMat);
  mkShaft.position.x = 0.19;
  const mkGlow = new THREE.PointLight(0xff422e, 2.2, 5.2, 1.6);
  const mkHit = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.42, 8, 8)), tMat(new THREE.MeshBasicMaterial({ visible: false })));
  mkHit.userData = { interactType: 'masterKey' };
  masterKeyMesh.add(mkRing, mkShaft, mkGlow, mkHit);
  masterKeyMesh.visible = false;
  group.add(masterKeyMesh);
  interactables.push(mkHit);

  // --- COLLECTIBLES (2 Photos, 3 Fuses, 4 VHS Tapes, 2 Lore Notes, 2 Brass Cylinders, 6 Batteries) ---
  const addCollectible = (
    id: string,
    kind: CampaignCollectible['kind'],
    x: number,
    y: number,
    z: number,
    note?: LoreNote
  ) => {
    const cg = new THREE.Group();
    cg.position.set(x, y, z);
    if (kind === 'fuse') {
      const body = new THREE.Mesh(
        tGeo(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 10)),
        tMat(new THREE.MeshStandardMaterial({ color: 0xffd088, emissive: 0xff9422, emissiveIntensity: 2.0 }))
      );
      body.rotation.z = Math.PI / 2;
      cg.add(body);
    } else if (kind === 'tape') {
      const box = new THREE.Mesh(
        tGeo(new THREE.BoxGeometry(0.28, 0.06, 0.18)),
        tMat(new THREE.MeshStandardMaterial({ color: 0x242838, emissive: 0x5278e0, emissiveIntensity: 1.55 }))
      );
      cg.add(box);
    } else if (kind === 'photo' || kind === 'note') {
      const sheet = new THREE.Mesh(
        tGeo(new THREE.BoxGeometry(0.26, 0.015, 0.34)),
        tMat(
          new THREE.MeshStandardMaterial({
            color: kind === 'photo' ? 0xebe4d1 : 0xd4c7aa,
            emissive: kind === 'photo' ? 0x6b5630 : 0x594a2d,
            emissiveIntensity: 0.95,
          })
        )
      );
      cg.add(sheet);
    } else if (kind === 'cylinder') {
      const cyl = new THREE.Mesh(
        tGeo(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 10)),
        tMat(new THREE.MeshStandardMaterial({ color: 0xefc76a, emissive: 0xd99b2a, emissiveIntensity: 1.85 }))
      );
      cg.add(cyl);
    } else {
      const bat = new THREE.Mesh(
        tGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.18, 10)),
        tMat(new THREE.MeshStandardMaterial({ color: 0x339e7c, emissive: 0x26b084, emissiveIntensity: 0.95 }))
      );
      cg.add(bat);
    }
    const hit = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.36, 8, 8)), tMat(new THREE.MeshBasicMaterial({ visible: false })));
    hit.userData = { interactType: 'collectible', collectibleId: id };
    cg.add(hit);
    group.add(cg);
    interactables.push(hit);
    collectibles.push({ id, kind, group: cg, hit, collected: false, baseY: y, note });
  };

  // Chapter 3 Phone Message
  addCollectible('note-party', 'note', -0.2, 0.49, -1.75, CAMPAIGN_NOTES[0]);
  // Chapter 5 Photos
  addCollectible('photo-hall', 'photo', 2.4, 4.06, 6.02, CAMPAIGN_NOTES[1]);
  addCollectible('photo-kit', 'photo', 2.15, 0.84, 3.82, CAMPAIGN_NOTES[2]);
  // Chapter 6 Fuses
  addCollectible('fuse-up', 'fuse', 2.4, 3.45, 5.45);
  addCollectible('fuse-liv', 'fuse', -2.4, 0.3, -4.8);
  addCollectible('fuse-kit', 'fuse', 1.2, 1.1, 5.7);
  // Chapter 8 VHS Tapes (4 total!)
  addCollectible('tape-1', 'tape', -5.8, 4.18, 4.35, CAMPAIGN_NOTES[3]);
  addCollectible('tape-2', 'tape', 0.4, 3.4, 5.8, CAMPAIGN_NOTES[4]);
  addCollectible('tape-3', 'tape', -1.8, 1.08, 5.75, CAMPAIGN_NOTES[5]);
  addCollectible('tape-4', 'tape', -3.05, 1.02, -1.1, CAMPAIGN_NOTES[6]);
  // Chapter 9+ Basement Safe PIN Note
  addCollectible('note-basement', 'note', 4.4, -2.0, 2.9, CAMPAIGN_NOTES[7]);
  // Chapter 12 Brass Lock Cylinders
  addCollectible('cyl-bath', 'cylinder', -5.85, 4.18, 5.02);
  addCollectible('cyl-kit', 'cylinder', -1.85, 1.06, 5.95);
  // 6 Spare Batteries
  addCollectible('bat-1', 'battery', -4.2, 3.35, 3.4);
  addCollectible('bat-2', 'battery', 1.8, 3.35, 5.1);
  addCollectible('bat-3', 'battery', -1.8, 0.16, -4.2);
  addCollectible('bat-4', 'battery', 0.2, 0.16, 4.0);
  addCollectible('bat-5', 'battery', 4.4, -1.88, 3.5);
  addCollectible('bat-6', 'battery', -2.4, -2.84, -1.2);

  const floorZones: FloorZone[] = [
    { name: 'حمام و دستشویی', floorLabel: 'طبقه بالا', minX: -6.5, maxX: -0.8, minZ: 2.8, maxZ: 6.5, y: 3.2 },
    { name: 'اتاق تلویزیون', floorLabel: 'طبقه بالا', minX: -6.5, maxX: 3.6, minZ: -6.5, maxZ: 2.8, y: 3.2 },
    { name: 'راهروی بالا', floorLabel: 'طبقه بالا', minX: -0.8, maxX: 6.5, minZ: 2.8, maxZ: 6.5, y: 3.2 },
    { name: 'آشپزخانه', floorLabel: 'طبقه همکف', minX: -3.5, maxX: 2.8, minZ: 2.2, maxZ: 6.5, y: 0.0 },
    { name: 'حال و پذیرایی', floorLabel: 'طبقه همکف', minX: -6.5, maxX: 6.5, minZ: -6.5, maxZ: 6.5, y: 0.0 },
    { name: 'زیرزمین', floorLabel: 'زیرزمین', minX: -6.5, maxX: 6.5, minZ: -6.5, maxZ: 6.5, y: -3.0 },
  ];

  return {
    group,
    colliders,
    wallBoxes,
    doors,
    stairs,
    floorZones,
    interactables,
    tvPosition,
    tvScreenMat,
    tvGlowLight,
    livingRoomLights,
    livingLampMats,
    livingSwitchLed,
    livingSwitchRocker,
    livingSwitchLight,
    livingSwitchBaseLight,
    houseLights,
    lampBulbMats,
    basementBulbMat,
    radioLight,
    radioLed,
    stoveLight,
    stoveLed,
    clockLed,
    junctionLevers,
    junctionLeds,
    kitchenKeyMesh,
    masterKeyMesh,
    safeDoorPivot,
    safeLed,
    sealLed,
    sealOrbMesh,
    valvePivots,
    valveLeds,
    basementBreakerLever,
    basementBreakerLed,
    basementBulb,
    frontDoorLed,
    frontDoorPivot,
    frontDoorCollider,
    collectibles,
    balloons,
    closetLeftDoor,
    closetRightDoor,
    closetInsidePos,
    closetExitPos,
    closetGlowMat,
    closetBeaconLight,
    windowLights,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      extraTex.forEach((tx) => tx.dispose());
    },
  };
}
