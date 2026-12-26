import * as THREE from 'three';

export type CartoonMode = 'off' | 'static' | 'ep1' | 'ep2' | 'ep3' | 'ep4' | 'ep5' | 'angry';

export class CreepyCartoonTV {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private mode: CartoonMode = 'static';
  private caption = '';
  private updateAccum = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 384;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.draw(0);
  }

  public setMode(mode: CartoonMode, caption = ''): void {
    this.mode = mode;
    this.caption = caption;
    this.draw(performance.now() * 0.001);
  }

  public update(dt: number, elapsed: number): void {
    this.updateAccum += dt;
    if (this.updateAccum < 0.065) return;
    this.updateAccum = 0;
    this.draw(elapsed);
  }

  private draw(t: number): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    if (this.mode === 'off') {
      ctx.fillStyle = '#07090b';
      ctx.fillRect(0, 0, w, h);
      this.texture.needsUpdate = true;
      return;
    }

    if (this.mode === 'static') {
      ctx.fillStyle = '#14181a';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) {
        const v = Math.floor(Math.random() * 210);
        ctx.fillStyle = `rgb(${v},${v + 8},${v + 12})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 14 + Math.random() * 34, 3);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.font = 'bold 28px Vazirmatn, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(this.caption || '...بیا کارتون ببینیم', w * 0.5, h * 0.52);
      this.drawScanlines(ctx, w, h, t, 0.28);
      this.texture.needsUpdate = true;
      return;
    }

    const level =
      this.mode === 'angry'
        ? 5
        : this.mode === 'ep5'
          ? 4
          : this.mode === 'ep4'
            ? 3
            : this.mode === 'ep3'
              ? 2
              : this.mode === 'ep2'
                ? 1
                : 0;

    // Sky shifts from cheerful pastel to ominous sunset to blood storm
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    if (level >= 5) {
      sky.addColorStop(0, '#2a0202');
      sky.addColorStop(1, '#990e0e');
    } else if (level === 4) {
      sky.addColorStop(0, '#1f0406');
      sky.addColorStop(1, '#6e1612');
    } else if (level === 3) {
      sky.addColorStop(0, '#210b16');
      sky.addColorStop(1, '#5e2324');
    } else if (level === 2) {
      sky.addColorStop(0, '#28182e');
      sky.addColorStop(1, '#854228');
    } else if (level === 1) {
      sky.addColorStop(0, '#3a627d');
      sky.addColorStop(1, '#8ba89c');
    } else {
      sky.addColorStop(0, '#4f88a8');
      sky.addColorStop(1, '#b4d6bd');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Sun turns into an eerie watching iris in later chapters
    ctx.fillStyle = level >= 3 ? '#d93222' : level === 2 ? '#e68c3e' : '#f7e58c';
    ctx.beginPath();
    ctx.arc(82, 74, 34, 0, Math.PI * 2);
    ctx.fill();
    if (level >= 3) {
      ctx.fillStyle = '#090202';
      ctx.beginPath();
      ctx.ellipse(82, 74, 8, 22, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hills
    ctx.fillStyle = level >= 4 ? '#140505' : level >= 2 ? '#292e1e' : '#4a8540';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.quadraticCurveTo(w * 0.5, h * 0.54, w, h * 0.76);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Character vibration grows with rage
    const jx = level >= 5 ? (Math.random() - 0.5) * 20 : level >= 3 ? Math.sin(t * 26) * (level * 1.4) : 0;
    const jy = level >= 5 ? (Math.random() - 0.5) * 14 : Math.sin(t * (3.2 + level)) * 6;
    const cx = w * 0.5 + jx;
    const cy = h * 0.53 + jy;

    // Vintage dark tailcoat (matches the real monster!)
    ctx.fillStyle = level >= 4 ? '#0f0303' : '#1d2836';
    ctx.fillRect(cx - 50, cy + 52, 100, 128);

    // Waving/beckoning arms
    const wave = Math.sin(t * (4.5 + level * 2.5)) * (0.3 + level * 0.08);
    ctx.save();
    ctx.translate(cx + 52, cy + 68);
    ctx.rotate(-0.6 + wave);
    ctx.strokeStyle = level >= 4 ? '#d4c3ba' : '#f2e6cb';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(54, -32);
    ctx.stroke();
    ctx.fillStyle = level >= 4 ? '#d4c3ba' : '#f2e6cb';
    ctx.beginPath();
    ctx.arc(60, -36, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(cx - 52, cy + 68);
    ctx.rotate(0.5 - wave * 0.45);
    ctx.strokeStyle = level >= 4 ? '#d4c3ba' : '#f2e6cb';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-48, 28);
    ctx.stroke();
    ctx.restore();

    // Sculpted round head + crooked top hat (matching the real stalking entity!)
    ctx.fillStyle = level >= 4 ? '#e0cfc6' : '#f4e6c8';
    ctx.strokeStyle = '#121010';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, level >= 5 ? 78 : 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crooked Top Hat
    ctx.save();
    ctx.translate(cx, cy - 60);
    ctx.rotate(-0.14 - level * 0.03);
    ctx.fillStyle = level >= 3 ? '#140606' : '#261d19';
    ctx.fillRect(-30, -48, 60, 48);
    ctx.fillStyle = '#9e261c';
    ctx.fillRect(-30, -14, 60, 8);
    ctx.beginPath();
    ctx.ellipse(0, 0, 56, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Porcelain crack lines on face from Ep 3 onward
    if (level >= 2) {
      ctx.strokeStyle = 'rgba(28, 12, 10, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 26, cy - 42);
      ctx.lineTo(cx - 18, cy - 16);
      ctx.lineTo(cx - 24, cy + 12);
      ctx.moveTo(cx + 34, cy - 28);
      ctx.lineTo(cx + 22, cy - 6);
      ctx.stroke();
    }

    // Eyes
    const blinking = level < 2 && Math.sin(t * 2.1) > 0.94;
    [-25, 25].forEach((ex) => {
      if (blinking) {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cx + ex - 12, cy - 12);
        ctx.lineTo(cx + ex + 12, cy - 12);
        ctx.stroke();
      } else if (level >= 3) {
        ctx.fillStyle = '#090202';
        ctx.beginPath();
        ctx.ellipse(cx + ex, cy - 14, 15, level >= 5 ? 26 : 21, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff3624';
        ctx.beginPath();
        ctx.arc(cx + ex + (Math.random() - 0.5) * 3, cy - 14 + (Math.random() - 0.5) * 3, level >= 5 ? 5 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.ellipse(cx + ex, cy - 14, 13, 15 + level * 2.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#141212';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.arc(cx + ex + Math.sin(t * 1.4) * 3, cy - 13, 6.2 - level * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Unhinging grin
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 4;
    if (level >= 3) {
      ctx.fillStyle = '#0b0101';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 28, 38 + level * 2.4, level >= 5 ? 34 : 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2e8dc';
      for (let tx = -30; tx <= 30; tx += 15) {
        ctx.fillRect(cx + tx - 4, cy + (level >= 5 ? 2 : 12), 8, 9);
      }
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy + 8, 28 + level * 5, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.stroke();
    }

    if (this.caption) {
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(14, h - 62, w - 28, 46);
      ctx.fillStyle = level >= 3 ? '#ff8b7d' : '#fff4cf';
      ctx.font = 'bold 22px Vazirmatn, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.caption, w * 0.5, h - 38);
    }

    // Screen cracks in ep4/ep5/angry
    if (level >= 4) {
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.18, 0);
      ctx.lineTo(w * 0.42, h * 0.36);
      ctx.lineTo(w * 0.34, h * 0.72);
      ctx.moveTo(w * 0.42, h * 0.36);
      ctx.lineTo(w * 0.78, h * 0.25);
      ctx.stroke();
    }

    this.drawScanlines(ctx, w, h, t, level >= 5 ? 0.55 : level >= 3 ? 0.28 : 0.14);
    this.texture.needsUpdate = true;
  }

  private drawScanlines(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, glitch: number): void {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1.5);
    const barY = (t * 98) % (h + 40) - 20;
    ctx.fillStyle = `rgba(255,255,255,${0.06 + glitch * 0.1})`;
    ctx.fillRect(0, barY, w, 14);
    if (glitch > 0.24 && Math.random() < glitch) {
      ctx.fillStyle = `rgba(255,24,24,${glitch * 0.26})`;
      ctx.fillRect(0, Math.random() * h, w, 18 + Math.random() * 28);
    }
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
