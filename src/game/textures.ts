import * as THREE from 'three';

export interface ProceduralTextureSet {
  hardwoodMap: THREE.CanvasTexture;
  hardwoodBump: THREE.CanvasTexture;
  hardwoodRoughness: THREE.CanvasTexture;
  wallpaperMap: THREE.CanvasTexture;
  wallpaperBump: THREE.CanvasTexture;
  bathTileMap: THREE.CanvasTexture;
  bathTileBump: THREE.CanvasTexture;
  bathTileRoughness: THREE.CanvasTexture;
  kitchenFloorMap: THREE.CanvasTexture;
  kitchenFloorBump: THREE.CanvasTexture;
  kitchenFloorRoughness: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  concreteRoughness: THREE.CanvasTexture;
  ceilingMap: THREE.CanvasTexture;
  woodDoorMap: THREE.CanvasTexture;
  woodDoorBump: THREE.CanvasTexture;
  rustMetalMap: THREE.CanvasTexture;
  rustMetalBump: THREE.CanvasTexture;
  rustMetalRoughness: THREE.CanvasTexture;
  mattressMap: THREE.CanvasTexture;
  fabricSofaMap: THREE.CanvasTexture;
  rugRedMap: THREE.CanvasTexture;
  rugBlueMap: THREE.CanvasTexture;
  bloodDecalMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  rainWindowMap: THREE.CanvasTexture;
  breakerPanelMap: THREE.CanvasTexture;
  dustSpriteMap: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  clamp = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  if (clamp) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  } else {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function createCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function addNoise(ctx: CanvasRenderingContext2D, size: number, rand: () => number, count: number, alpha: number): void {
  for (let i = 0; i < count; i++) {
    const dark = rand() > 0.3;
    ctx.fillStyle = dark ? `rgba(10, 8, 6, ${rand() * alpha})` : `rgba(220, 212, 198, ${rand() * alpha * 0.45})`;
    ctx.fillRect(rand() * size, rand() * size, 1.5 + rand() * 4, 1.5 + rand() * 4);
  }
}

function drawPersianRug(
  ctx: CanvasRenderingContext2D,
  size: number,
  base: string,
  border: string,
  accent: string,
  gold: string,
  seed: number
): void {
  const r = seededRand(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Outer dark guard stripe & ornate border bands
  ctx.strokeStyle = '#140c0a';
  ctx.lineWidth = 18;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  ctx.strokeStyle = border;
  ctx.lineWidth = 34;
  ctx.strokeRect(36, 36, size - 72, size - 72);

  ctx.strokeStyle = gold;
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, size - 40, size - 40);
  ctx.strokeRect(54, 54, size - 108, size - 108);
  ctx.strokeRect(72, 72, size - 144, size - 144);

  // Repeating border motifs
  ctx.fillStyle = gold;
  for (let i = 44; i <= size - 44; i += 28) {
    [36, size - 36].forEach((pos) => {
      ctx.beginPath();
      ctx.moveTo(i, pos - 9);
      ctx.lineTo(i + 9, pos);
      ctx.lineTo(i, pos + 9);
      ctx.lineTo(i - 9, pos);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(pos, i - 9);
      ctx.lineTo(pos + 9, i);
      ctx.lineTo(pos, i + 9);
      ctx.lineTo(pos - 9, i);
      ctx.closePath();
      ctx.fill();
    });
  }

  // Central diamond medallion
  const c = size / 2;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(c, c - 135);
  ctx.lineTo(c + 108, c);
  ctx.lineTo(c, c + 135);
  ctx.lineTo(c - 108, c);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = gold;
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = border;
  ctx.beginPath();
  ctx.moveTo(c, c - 86);
  ctx.lineTo(c + 68, c);
  ctx.lineTo(c, c + 86);
  ctx.lineTo(c - 68, c);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = gold;
  ctx.beginPath();
  ctx.moveTo(c, c - 36);
  ctx.lineTo(c + 32, c);
  ctx.lineTo(c, c + 36);
  ctx.lineTo(c - 32, c);
  ctx.closePath();
  ctx.fill();

  // Corner floral triangles
  ctx.fillStyle = accent;
  const corners = [
    [74, 74, 1, 1],
    [size - 74, 74, -1, 1],
    [74, size - 74, 1, -1],
    [size - 74, size - 74, -1, -1],
  ];
  corners.forEach(([x, y, sx, sy]) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + sx * 68, y);
    ctx.lineTo(x, y + sy * 68);
    ctx.closePath();
    ctx.fill();
  });

  // Woven fiber horizontal striations & subtle vintage wear
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,240,210,0.03)';
    ctx.fillRect(0, y, size, 1.5);
  }
  for (let i = 0; i < 6; i++) {
    const px = r() * size;
    const py = r() * size;
    const g = ctx.createRadialGradient(px, py, 8, px, py, 48 + r() * 75);
    g.addColorStop(0, 'rgba(12, 8, 6, 0.28)');
    g.addColorStop(1, 'rgba(12, 8, 6, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));
  const all: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // 1. Rich varnished hardwood plank flooring + bump + roughness
  const [hwCol, hwCtx] = createCanvas(512);
  const [hwBump, hwbCtx] = createCanvas(512);
  const [hwRough, hwrCtx] = createCanvas(512);
  const rHw = seededRand(101);
  hwCtx.fillStyle = '#4a3322';
  hwCtx.fillRect(0, 0, 512, 512);
  hwbCtx.fillStyle = '#b4b4b4';
  hwbCtx.fillRect(0, 0, 512, 512);
  hwrCtx.fillStyle = '#787878';
  hwrCtx.fillRect(0, 0, 512, 512);
  const planks = 8;
  const ph = 512 / planks;
  for (let p = 0; p < planks; p++) {
    const shade = 62 + Math.floor(rHw() * 28);
    const warmShift = Math.floor((rHw() - 0.5) * 14);
    hwCtx.fillStyle = `rgb(${shade + 22 + warmShift}, ${shade + 2}, ${shade - 22})`;
    hwCtx.fillRect(0, p * ph + 2, 512, ph - 4);
    const roughVal = 96 + Math.floor(rHw() * 34); // glossy-satin wood variation (0.37..0.51)
    hwrCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
    hwrCtx.fillRect(0, p * ph + 2, 512, ph - 4);

    // Organic wavy wood grain streaks
    for (let g = 0; g < 22; g++) {
      const gy = p * ph + 4 + rHw() * (ph - 8);
      hwCtx.strokeStyle = `rgba(34, 18, 9, ${0.14 + rHw() * 0.22})`;
      hwCtx.lineWidth = 1 + rHw() * 1.8;
      hwCtx.beginPath();
      hwCtx.moveTo(0, gy);
      hwCtx.bezierCurveTo(170, gy + (rHw() - 0.5) * 8, 340, gy + (rHw() - 0.5) * 8, 512, gy);
      hwCtx.stroke();
      hwrCtx.strokeStyle = 'rgba(155,155,155,0.22)';
      hwrCtx.lineWidth = 1;
      hwrCtx.stroke();
    }
    // Wood knot on some planks
    if (rHw() > 0.45) {
      const kx = 40 + rHw() * 432;
      const ky = p * ph + 16 + rHw() * (ph - 32);
      const kg = hwCtx.createRadialGradient(kx, ky, 2, kx, ky, 14);
      kg.addColorStop(0, 'rgba(26, 13, 6, 0.72)');
      kg.addColorStop(1, 'rgba(26, 13, 6, 0)');
      hwCtx.fillStyle = kg;
      hwCtx.beginPath();
      hwCtx.ellipse(kx, ky, 16, 7, 0, 0, Math.PI * 2);
      hwCtx.fill();
    }
    // Subtle bevel highlight edge
    hwCtx.fillStyle = 'rgba(210, 175, 130, 0.08)';
    hwCtx.fillRect(0, p * ph + 3, 512, 2);
    // Plank horizontal seam
    hwCtx.fillStyle = '#180f08';
    hwCtx.fillRect(0, p * ph, 512, 3);
    hwbCtx.fillStyle = '#1e1e1e';
    hwbCtx.fillRect(0, p * ph, 512, 3);
    hwrCtx.fillStyle = '#ececec'; // matte dark dust in seams
    hwrCtx.fillRect(0, p * ph, 512, 4);
    // Vertical butt joint staggered per row
    const jx = ((p * 173 + 90) % 440) + 32;
    hwCtx.fillStyle = '#180f08';
    hwCtx.fillRect(jx, p * ph, 3, ph);
    hwbCtx.fillStyle = '#202020';
    hwbCtx.fillRect(jx, p * ph, 3, ph);
    hwrCtx.fillStyle = '#e8e8e8';
    hwrCtx.fillRect(jx, p * ph, 3, ph);
  }
  addNoise(hwCtx, 512, rHw, 1400, 0.09);

  // 2. Vintage aged damask striped wallpaper
  const [wpCol, wpCtx] = createCanvas(512);
  const [wpBump, wpbCtx] = createCanvas(512);
  const rWp = seededRand(202);
  wpCtx.fillStyle = '#6b6759';
  wpCtx.fillRect(0, 0, 512, 512);
  wpbCtx.fillStyle = '#9c9c9c';
  wpbCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 32) {
    wpCtx.fillStyle = 'rgba(48, 52, 44, 0.42)';
    wpCtx.fillRect(x, 0, 12, 512);
    wpCtx.fillStyle = 'rgba(130, 124, 102, 0.16)';
    wpCtx.fillRect(x + 15, 0, 2, 512);
    wpbCtx.fillStyle = '#cfcfcf';
    wpbCtx.fillRect(x, 0, 12, 512);
    // Subtle repeating diamond damask pip inside wider stripe
    for (let y = 16; y < 512; y += 48) {
      wpCtx.fillStyle = 'rgba(38, 40, 32, 0.25)';
      wpCtx.beginPath();
      wpCtx.moveTo(x + 22, y - 8);
      wpCtx.lineTo(x + 28, y);
      wpCtx.lineTo(x + 22, y + 8);
      wpCtx.lineTo(x + 16, y);
      ctxFill(wpCtx);
      wpbCtx.fillStyle = '#dcdcdc';
      wpbCtx.beginPath();
      wpbCtx.moveTo(x + 22, y - 7);
      wpbCtx.lineTo(x + 27, y);
      wpbCtx.lineTo(x + 22, y + 7);
      wpbCtx.lineTo(x + 17, y);
      wpbCtx.closePath();
      wpbCtx.fill();
    }
  }
  // Damp ceiling & baseboard vertical aging gradient
  const dripTop = wpCtx.createLinearGradient(0, 0, 0, 150);
  dripTop.addColorStop(0, 'rgba(22, 19, 14, 0.48)');
  dripTop.addColorStop(1, 'rgba(22, 19, 14, 0)');
  wpCtx.fillStyle = dripTop;
  wpCtx.fillRect(0, 0, 512, 150);
  const dripBot = wpCtx.createLinearGradient(0, 512, 0, 390);
  dripBot.addColorStop(0, 'rgba(18, 15, 11, 0.42)');
  dripBot.addColorStop(1, 'rgba(18, 15, 11, 0)');
  wpCtx.fillStyle = dripBot;
  wpCtx.fillRect(0, 390, 512, 122);
  // Subtle damp water blotches
  for (let i = 0; i < 8; i++) {
    const px = rWp() * 512;
    const py = rWp() * 200;
    const g = wpCtx.createRadialGradient(px, py, 6, px, py, 36 + rWp() * 55);
    g.addColorStop(0, 'rgba(30, 26, 20, 0.25)');
    g.addColorStop(1, 'rgba(30, 26, 20, 0)');
    wpCtx.fillStyle = g;
    wpCtx.fillRect(0, 0, 512, 512);
  }
  addNoise(wpCtx, 512, rWp, 1800, 0.085);

  // 3. Glossy aged bathroom ceramic tile + bump + roughness
  const [btCol, btCtx] = createCanvas(512);
  const [btBump, btbCtx] = createCanvas(512);
  const [btRough, btrCtx] = createCanvas(512);
  const rBt = seededRand(303);
  btCtx.fillStyle = '#9db0ad';
  btCtx.fillRect(0, 0, 512, 512);
  btbCtx.fillStyle = '#d8d8d8';
  btbCtx.fillRect(0, 0, 512, 512);
  btrCtx.fillStyle = '#363636'; // glossy porcelain tile face
  btrCtx.fillRect(0, 0, 512, 512);
  const ts = 64;
  for (let ty = 0; ty < 8; ty++) {
    for (let tx = 0; tx < 8; tx++) {
      const v = 148 + Math.floor(rBt() * 24);
      btCtx.fillStyle = `rgb(${v - 10}, ${v + 5}, ${v + 3})`;
      btCtx.fillRect(tx * ts + 2, ty * ts + 2, ts - 4, ts - 4);
      // Tile bevel sheen
      btCtx.fillStyle = 'rgba(255,255,255,0.08)';
      btCtx.fillRect(tx * ts + 3, ty * ts + 3, ts - 6, 3);
      // Occasional hairline crack
      if (rBt() > 0.88) {
        btCtx.strokeStyle = 'rgba(30, 38, 36, 0.55)';
        btCtx.lineWidth = 1.2;
        btCtx.beginPath();
        btCtx.moveTo(tx * ts + 10, ty * ts + 12);
        btCtx.lineTo(tx * ts + 34, ty * ts + 38);
        btCtx.lineTo(tx * ts + 52, ty * ts + 48);
        btCtx.stroke();
      }
      // Grout lines
      btbCtx.strokeStyle = '#2c2c2c';
      btbCtx.lineWidth = 4;
      btbCtx.strokeRect(tx * ts + 1, ty * ts + 1, ts - 2, ts - 2);
      btrCtx.strokeStyle = '#f0f0f0'; // matte grout!
      btrCtx.lineWidth = 5;
      btrCtx.strokeRect(tx * ts + 1, ty * ts + 1, ts - 2, ts - 2);
      btCtx.strokeStyle = '#3f4c49';
      btCtx.lineWidth = 3;
      btCtx.strokeRect(tx * ts + 1, ty * ts + 1, ts - 2, ts - 2);
    }
  }
  addNoise(btCtx, 512, rBt, 950, 0.08);

  // 4. Kitchen retro checkerboard vinyl floor + bump + roughness
  const [kfCol, kfCtx] = createCanvas(512);
  const [kfBump, kfbCtx] = createCanvas(512);
  const [kfRough, kfrCtx] = createCanvas(512);
  const rKf = seededRand(404);
  kfbCtx.fillStyle = '#c8c8c8';
  kfbCtx.fillRect(0, 0, 512, 512);
  kfrCtx.fillStyle = '#686868';
  kfrCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const isLight = (x + y) % 2 === 0;
      const jit = Math.floor((rKf() - 0.5) * 14);
      kfCtx.fillStyle = isLight ? `rgb(${164 + jit},${156 + jit},${138 + jit})` : `rgb(${36 + jit},${41 + jit},${43 + jit})`;
      kfCtx.fillRect(x * 64 + 1, y * 64 + 1, 62, 62);
      kfbCtx.strokeStyle = '#404040';
      kfbCtx.lineWidth = 2;
      kfbCtx.strokeRect(x * 64, y * 64, 64, 64);
      kfrCtx.strokeStyle = '#e0e0e0';
      kfrCtx.lineWidth = 3;
      kfrCtx.strokeRect(x * 64, y * 64, 64, 64);
    }
  }
  // Scuff marks
  for (let i = 0; i < 40; i++) {
    kfrCtx.fillStyle = `rgba(180,180,180,${0.15 + rKf() * 0.25})`;
    kfrCtx.fillRect(rKf() * 512, rKf() * 512, 14 + rKf() * 26, 2 + rKf() * 5);
  }
  addNoise(kfCtx, 512, rKf, 1400, 0.14);

  // 5. Damp basement concrete with cracks & wet glossy puddles
  const [cnCol, cnCtx] = createCanvas(512);
  const [cnBump, cnbCtx] = createCanvas(512);
  const [cnRough, cnrCtx] = createCanvas(512);
  const rCn = seededRand(505);
  cnCtx.fillStyle = '#383c39';
  cnCtx.fillRect(0, 0, 512, 512);
  cnbCtx.fillStyle = '#a0a0a0';
  cnbCtx.fillRect(0, 0, 512, 512);
  cnrCtx.fillStyle = '#dcdcdc'; // dry concrete mostly matte
  cnrCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 38; i++) {
    const px = rCn() * 512;
    const py = rCn() * 512;
    const pr = 20 + rCn() * 72;
    const g = cnCtx.createRadialGradient(px, py, 2, px, py, pr);
    g.addColorStop(0, `rgba(16, 18, 16, ${0.42 + rCn() * 0.32})`);
    g.addColorStop(1, 'rgba(16, 18, 16, 0)');
    cnCtx.fillStyle = g;
    cnCtx.beginPath();
    cnCtx.arc(px, py, pr, 0, Math.PI * 2);
    cnCtx.fill();
    // Occasional glossy damp patch in roughness map
    if (rCn() > 0.62) {
      const rg = cnrCtx.createRadialGradient(px, py, 4, px, py, pr * 0.72);
      rg.addColorStop(0, 'rgba(28,28,28,0.85)');
      rg.addColorStop(1, 'rgba(28,28,28,0)');
      cnrCtx.fillStyle = rg;
      cnrCtx.beginPath();
      cnrCtx.arc(px, py, pr * 0.72, 0, Math.PI * 2);
      cnrCtx.fill();
    }
  }
  // Branching hairline concrete cracks
  for (let i = 0; i < 9; i++) {
    let cx = rCn() * 512;
    let cy = rCn() * 512;
    cnCtx.strokeStyle = 'rgba(12, 13, 11, 0.75)';
    cnbCtx.strokeStyle = '#181818';
    cnCtx.lineWidth = 1.6;
    cnbCtx.lineWidth = 2.6;
    cnCtx.beginPath();
    cnbCtx.beginPath();
    cnCtx.moveTo(cx, cy);
    cnbCtx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (rCn() - 0.5) * 44;
      cy += (rCn() - 0.5) * 44;
      cnCtx.lineTo(cx, cy);
      cnbCtx.lineTo(cx, cy);
    }
    cnCtx.stroke();
    cnbCtx.stroke();
  }
  addNoise(cnCtx, 512, rCn, 2600, 0.16);
  addNoise(cnbCtx, 512, rCn, 2200, 0.25);

  // 6. Ceiling plaster with subtle stipple & faint water stains
  const [ceCol, ceCtx] = createCanvas(512);
  const rCe = seededRand(606);
  ceCtx.fillStyle = '#8b877d';
  ceCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5; i++) {
    const px = rCe() * 512;
    const py = rCe() * 512;
    const g = ceCtx.createRadialGradient(px, py, 10, px, py, 40 + rCe() * 70);
    g.addColorStop(0, 'rgba(62, 54, 42, 0.28)');
    g.addColorStop(0.75, 'rgba(62, 54, 42, 0.1)');
    g.addColorStop(1, 'rgba(62, 54, 42, 0)');
    ceCtx.fillStyle = g;
    ceCtx.fillRect(0, 0, 512, 512);
  }
  addNoise(ceCtx, 512, rCe, 1800, 0.09);

  // 7. Interior painted wood door with beveled raised panels & vertical grain
  const [dCol, dCtx] = createCanvas(512);
  const [dBump, dbCtx] = createCanvas(512);
  const rD = seededRand(707);
  dCtx.fillStyle = '#523826';
  dCtx.fillRect(0, 0, 512, 512);
  dbCtx.fillStyle = '#b4b4b4';
  dbCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 4) {
    dCtx.fillStyle = `rgba(28, 16, 8, ${0.06 + rD() * 0.12})`;
    dCtx.fillRect(x, 0, 2, 512);
  }
  [
    [56, 40, 400, 178],
    [56, 260, 400, 200],
  ].forEach(([px, py, pw, ph2]) => {
    dCtx.strokeStyle = '#21140b';
    dCtx.lineWidth = 10;
    dCtx.strokeRect(px, py, pw, ph2);
    dCtx.strokeStyle = 'rgba(220, 182, 138, 0.16)';
    dCtx.lineWidth = 3;
    dCtx.strokeRect(px + 8, py + 8, pw - 16, ph2 - 16);
    dbCtx.strokeStyle = '#303030';
    dbCtx.lineWidth = 12;
    dbCtx.strokeRect(px, py, pw, ph2);
  });
  addNoise(dCtx, 512, rD, 900, 0.09);

  // 8. Rusted aged steel
  const [mCol, mCtx] = createCanvas(512);
  const [mBump, mbCtx] = createCanvas(512);
  const [mRough, mrCtx] = createCanvas(512);
  const rMet = seededRand(808);
  mCtx.fillStyle = '#384144';
  mCtx.fillRect(0, 0, 512, 512);
  mbCtx.fillStyle = '#a8a8a8';
  mbCtx.fillRect(0, 0, 512, 512);
  mrCtx.fillStyle = '#5c5c5c';
  mrCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 48; i++) {
    const rx = rMet() * 512;
    const ry = rMet() * 512;
    const rr = 12 + rMet() * 48;
    const g = mCtx.createRadialGradient(rx, ry, 2, rx, ry, rr);
    g.addColorStop(0, `rgba(98, 44, 20, ${0.44 + rMet() * 0.36})`);
    g.addColorStop(1, 'rgba(98, 44, 20, 0)');
    mCtx.fillStyle = g;
    mCtx.beginPath();
    mCtx.arc(rx, ry, rr, 0, Math.PI * 2);
    mCtx.fill();
    mrCtx.fillStyle = 'rgba(225,225,225,0.5)';
    mrCtx.beginPath();
    mrCtx.arc(rx, ry, rr * 0.72, 0, Math.PI * 2);
    mrCtx.fill();
    mbCtx.fillStyle = 'rgba(80,80,80,0.35)';
    mbCtx.beginPath();
    mbCtx.arc(rx, ry, rr * 0.55, 0, Math.PI * 2);
    mbCtx.fill();
  }
  addNoise(mCtx, 512, rMet, 1400, 0.14);

  // 9. Quilted mattress & woven sofa fabric
  const [mtCol, mtCtx] = createCanvas(256);
  mtCtx.fillStyle = '#8b8378';
  mtCtx.fillRect(0, 0, 256, 256);
  mtCtx.strokeStyle = 'rgba(42, 36, 30, 0.28)';
  mtCtx.lineWidth = 2;
  for (let i = -256; i < 512; i += 32) {
    mtCtx.beginPath();
    mtCtx.moveTo(i, 0);
    mtCtx.lineTo(i + 256, 256);
    mtCtx.stroke();
    mtCtx.beginPath();
    mtCtx.moveTo(i + 256, 0);
    mtCtx.lineTo(i, 256);
    mtCtx.stroke();
  }
  addNoise(mtCtx, 256, seededRand(909), 900, 0.12);

  const [sfCol, sfCtx] = createCanvas(256);
  sfCtx.fillStyle = '#47362b';
  sfCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    sfCtx.fillStyle = y % 8 === 0 ? 'rgba(20, 14, 10, 0.22)' : 'rgba(130, 100, 78, 0.08)';
    sfCtx.fillRect(0, y, 256, 2);
  }
  for (let x = 0; x < 256; x += 4) {
    sfCtx.fillStyle = x % 8 === 0 ? 'rgba(20, 14, 10, 0.16)' : 'rgba(130, 100, 78, 0.06)';
    sfCtx.fillRect(x, 0, 2, 256);
  }
  addNoise(sfCtx, 256, seededRand(919), 900, 0.14);

  // 10. Ornate woven Persian rugs (living room red & bedroom navy)
  const [rrCol, rrCtx] = createCanvas(512);
  drawPersianRug(rrCtx, 512, '#4d1917', '#261414', '#6e2820', '#b89452', 1301);
  const [rbCol, rbCtx] = createCanvas(512);
  drawPersianRug(rbCtx, 512, '#182838', '#111a26', '#284056', '#9eaab2', 1302);

  // 11. Blood decal
  const [blCol, blCtx] = createCanvas(256);
  const rBl = seededRand(1111);
  for (let i = 0; i < 26; i++) {
    const a = rBl() * Math.PI * 2;
    const dist = rBl() * 64;
    const bx = 128 + Math.cos(a) * dist;
    const by = 128 + Math.sin(a) * dist;
    const br = 4 + rBl() * (dist < 28 ? 34 : 12);
    const g = blCtx.createRadialGradient(bx, by, 1, bx, by, br);
    g.addColorStop(0, `rgba(76, 8, 8, ${0.88 - dist / 140})`);
    g.addColorStop(1, 'rgba(38, 4, 4, 0)');
    blCtx.fillStyle = g;
    blCtx.beginPath();
    blCtx.arc(bx, by, br, 0, Math.PI * 2);
    blCtx.fill();
  }

  // 12. Soft grounded contact shadow
  const [csCol, csCtx] = createCanvas(128);
  const csg = csCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  csg.addColorStop(0, 'rgba(0,0,0,0.72)');
  csg.addColorStop(0.55, 'rgba(0,0,0,0.38)');
  csg.addColorStop(1, 'rgba(0,0,0,0)');
  csCtx.fillStyle = csg;
  csCtx.fillRect(0, 0, 128, 128);

  // 13. Stormy moonlit night window with bare tree branches & rain streaks
  const [rwCol, rwCtx] = createCanvas(512);
  const rRw = seededRand(1404);
  const wGrad = rwCtx.createLinearGradient(0, 0, 0, 512);
  wGrad.addColorStop(0, '#3e6a8d');
  wGrad.addColorStop(0.45, '#1e3850');
  wGrad.addColorStop(1, '#09111a');
  rwCtx.fillStyle = wGrad;
  rwCtx.fillRect(0, 0, 512, 512);
  // Soft full moon glow behind clouds
  const mg = rwCtx.createRadialGradient(340, 130, 8, 340, 130, 110);
  mg.addColorStop(0, 'rgba(220, 238, 255, 0.85)');
  mg.addColorStop(0.35, 'rgba(120, 168, 210, 0.36)');
  mg.addColorStop(1, 'rgba(120, 168, 210, 0)');
  rwCtx.fillStyle = mg;
  rwCtx.fillRect(0, 0, 512, 512);
  // Silhouette crooked tree branches outside
  rwCtx.strokeStyle = '#070b10';
  rwCtx.lineCap = 'round';
  rwCtx.lineWidth = 14;
  rwCtx.beginPath();
  rwCtx.moveTo(80, 512);
  rwCtx.lineTo(130, 310);
  rwCtx.lineTo(220, 175);
  rwCtx.stroke();
  rwCtx.lineWidth = 7;
  rwCtx.beginPath();
  rwCtx.moveTo(130, 310);
  rwCtx.lineTo(260, 250);
  rwCtx.moveTo(175, 240);
  rwCtx.lineTo(95, 130);
  rwCtx.moveTo(220, 175);
  rwCtx.lineTo(310, 85);
  rwCtx.stroke();
  // Diagonal rain streaks on glass
  for (let i = 0; i < 120; i++) {
    const rx = rRw() * 512;
    const ry = rRw() * 512;
    const rl = 14 + rRw() * 34;
    rwCtx.strokeStyle = `rgba(185, 220, 250, ${0.12 + rRw() * 0.24})`;
    rwCtx.lineWidth = 1 + rRw() * 1.4;
    rwCtx.beginPath();
    rwCtx.moveTo(rx, ry);
    rwCtx.lineTo(rx - rl * 0.2, ry + rl);
    rwCtx.stroke();
  }
  // Condensation haze at corners
  const vig = rwCtx.createRadialGradient(256, 256, 120, 256, 256, 360);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(6, 12, 18, 0.58)');
  rwCtx.fillStyle = vig;
  rwCtx.fillRect(0, 0, 512, 512);

  // 14. Detailed industrial breaker panel
  const [bpCol, bpCtx] = createCanvas(256);
  bpCtx.fillStyle = '#242b2e';
  bpCtx.fillRect(0, 0, 256, 256);
  bpCtx.fillStyle = '#d49a24';
  bpCtx.fillRect(20, 20, 216, 28);
  bpCtx.fillStyle = '#141719';
  for (let x = 20; x < 236; x += 28) bpCtx.fillRect(x, 20, 14, 28);
  bpCtx.fillStyle = '#121518';
  bpCtx.fillRect(32, 68, 192, 158);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 2; col++) {
      bpCtx.fillStyle = '#2f383d';
      bpCtx.fillRect(52 + col * 84, 86 + row * 32, 64, 20);
      bpCtx.fillStyle = row === 1 && col === 0 ? '#b83228' : '#0b0d0f';
      bpCtx.fillRect(72 + col * 84, 90 + row * 32, 24, 12);
    }
  }
  bpCtx.strokeStyle = '#6e4e18';
  bpCtx.lineWidth = 4;
  bpCtx.strokeRect(8, 8, 240, 240);

  // 15. Soft glowing circular dust mote sprite (bokeh specks instead of harsh squares!)
  const [dsCol, dsCtx] = createCanvas(64);
  const dsg = dsCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  dsg.addColorStop(0, 'rgba(255, 248, 230, 0.95)');
  dsg.addColorStop(0.35, 'rgba(225, 228, 222, 0.48)');
  dsg.addColorStop(1, 'rgba(225, 228, 222, 0)');
  dsCtx.fillStyle = dsg;
  dsCtx.fillRect(0, 0, 64, 64);

  return {
    hardwoodMap: track(configureTexture(hwCol, true, aniso, 4, 4)),
    hardwoodBump: track(configureTexture(hwBump, false, aniso, 4, 4)),
    hardwoodRoughness: track(configureTexture(hwRough, false, aniso, 4, 4)),
    wallpaperMap: track(configureTexture(wpCol, true, aniso, 2, 1)),
    wallpaperBump: track(configureTexture(wpBump, false, aniso, 2, 1)),
    bathTileMap: track(configureTexture(btCol, true, aniso, 3, 2)),
    bathTileBump: track(configureTexture(btBump, false, aniso, 3, 2)),
    bathTileRoughness: track(configureTexture(btRough, false, aniso, 3, 2)),
    kitchenFloorMap: track(configureTexture(kfCol, true, aniso, 3, 3)),
    kitchenFloorBump: track(configureTexture(kfBump, false, aniso, 3, 3)),
    kitchenFloorRoughness: track(configureTexture(kfRough, false, aniso, 3, 3)),
    concreteMap: track(configureTexture(cnCol, true, aniso, 4, 4)),
    concreteBump: track(configureTexture(cnBump, false, aniso, 4, 4)),
    concreteRoughness: track(configureTexture(cnRough, false, aniso, 4, 4)),
    ceilingMap: track(configureTexture(ceCol, true, aniso, 4, 4)),
    woodDoorMap: track(configureTexture(dCol, true, aniso, 1, 1, true)),
    woodDoorBump: track(configureTexture(dBump, false, aniso, 1, 1, true)),
    rustMetalMap: track(configureTexture(mCol, true, aniso, 1, 1)),
    rustMetalBump: track(configureTexture(mBump, false, aniso, 1, 1)),
    rustMetalRoughness: track(configureTexture(mRough, false, aniso, 1, 1)),
    mattressMap: track(configureTexture(mtCol, true, aniso, 1, 1, true)),
    fabricSofaMap: track(configureTexture(sfCol, true, aniso, 2, 2)),
    rugRedMap: track(configureTexture(rrCol, true, aniso, 1, 1, true)),
    rugBlueMap: track(configureTexture(rbCol, true, aniso, 1, 1, true)),
    bloodDecalMap: track(configureTexture(blCol, true, aniso, 1, 1, true)),
    contactShadowMap: track(configureTexture(csCol, true, aniso, 1, 1, true)),
    rainWindowMap: track(configureTexture(rwCol, true, aniso, 1, 1, true)),
    breakerPanelMap: track(configureTexture(bpCol, true, aniso, 1, 1, true)),
    dustSpriteMap: track(configureTexture(dsCol, true, aniso, 1, 1, true)),
    dispose: () => all.forEach((t) => t.dispose()),
  };
}

function ctxFill(ctx: CanvasRenderingContext2D): void {
  ctx.closePath();
  ctx.fill();
}
