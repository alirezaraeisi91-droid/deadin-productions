export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private partyGain: GainNode | null = null;
  private chaseGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private chaseOsc: OscillatorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private staticSrc: AudioBufferSourceNode | null = null;
  private staticGain: GainNode | null = null;
  private initialized = false;
  private muted = false;
  private volume = 0.8;
  private heartbeatTimer = 0;
  private partyBeatTimer = 0;
  private stepTimer = 0;
  private dripTimer = 4.2;
  private alarmTimer = 0;
  private partyPlaying = true;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      const length = this.ctx.sampleRate * 2.5;
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

      // Low house dread ambience
      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = 0.16;
      this.ambienceGain.connect(this.masterGain);

      const lpf = this.ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 120;
      lpf.connect(this.ambienceGain);

      this.droneOsc1 = this.ctx.createOscillator();
      this.droneOsc1.type = 'sawtooth';
      this.droneOsc1.frequency.value = 38;
      const g1 = this.ctx.createGain();
      g1.gain.value = 0.22;
      this.droneOsc1.connect(g1).connect(lpf);
      this.droneOsc1.start();

      this.droneOsc2 = this.ctx.createOscillator();
      this.droneOsc2.type = 'triangle';
      this.droneOsc2.frequency.value = 40.3;
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.24;
      this.droneOsc2.connect(g2).connect(lpf);
      this.droneOsc2.start();

      // Muffled party music bus (plays during bathroom intro, cuts off suddenly!)
      this.partyGain = this.ctx.createGain();
      this.partyGain.gain.value = 0.34;
      const partyFilter = this.ctx.createBiquadFilter();
      partyFilter.type = 'lowpass';
      partyFilter.frequency.value = 185;
      this.partyGain.connect(partyFilter).connect(this.masterGain);

      // Chase tension bus
      this.chaseGain = this.ctx.createGain();
      this.chaseGain.gain.value = 0;
      const chaseFilter = this.ctx.createBiquadFilter();
      chaseFilter.type = 'bandpass';
      chaseFilter.frequency.value = 540;
      chaseFilter.Q.value = 1.6;
      this.chaseGain.connect(chaseFilter).connect(this.masterGain);

      this.chaseOsc = this.ctx.createOscillator();
      this.chaseOsc.type = 'sawtooth';
      this.chaseOsc.frequency.value = 82;
      this.chaseOsc.connect(this.chaseGain);
      this.chaseOsc.start();

      // Persistent zero-allocation TV static bus (avoids per-burst node creation & GC/FPS drops)
      this.staticGain = this.ctx.createGain();
      this.staticGain.gain.value = 0;
      const staticFilter = this.ctx.createBiquadFilter();
      staticFilter.type = 'bandpass';
      staticFilter.frequency.value = 1950;
      staticFilter.Q.value = 0.85;
      this.staticSrc = this.ctx.createBufferSource();
      this.staticSrc.buffer = this.noiseBuffer;
      this.staticSrc.loop = true;
      this.staticSrc.connect(staticFilter).connect(this.staticGain).connect(this.masterGain);
      this.staticSrc.start();

      this.initialized = true;
    } catch {
      // Ignore sandbox audio restrictions
    }
  }

  public setPartyMusicActive(active: boolean): void {
    if (this.partyPlaying && !active) {
      this.playVinylStop();
    }
    this.partyPlaying = active;
    if (this.partyGain && this.ctx) {
      this.partyGain.gain.setTargetAtTime(active ? 0.34 : 0, this.ctx.currentTime, 0.04);
    }
    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(active ? 0.05 : 0.24, this.ctx.currentTime, 0.4);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  public getMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
  }

  public update(
    dt: number,
    fearLevel: number,
    isChasing: boolean,
    isMoving: boolean,
    isSprinting: boolean,
    isCrouching: boolean,
    isActiveGame: boolean,
    tvStaticProximity: number,
    timerUrgent: boolean,
    escapeAlarm: boolean
  ): void {
    if (!this.initialized || !this.ctx || !this.chaseGain || !this.chaseOsc) return;
    const now = this.ctx.currentTime;

    const targetChase = isActiveGame ? (isChasing ? 0.24 : fearLevel * 0.12) : 0;
    this.chaseGain.gain.setTargetAtTime(targetChase, now, 0.2);
    this.chaseOsc.frequency.setTargetAtTime(
      isChasing ? 120 + fearLevel * 48 : 74 + fearLevel * 22,
      now,
      0.22
    );

    if (!isActiveGame) return;

    // Muffled house party beat while inside bathroom before everyone vanishes
    if (this.partyPlaying) {
      this.partyBeatTimer -= dt;
      if (this.partyBeatTimer <= 0) {
        this.partyBeatTimer = 0.48; // ~125 BPM muffled kick pulse
        this.playMuffledPartyBeat();
      }
    }

    // Smooth persistent TV static buzz (zero per-frame node allocations)
    if (this.staticGain && this.ctx) {
      const targetStatic = tvStaticProximity > 0.08 ? tvStaticProximity * 0.085 : 0;
      this.staticGain.gain.setTargetAtTime(targetStatic, this.ctx.currentTime, 0.08);
    }

    // Heartbeat on fear or urgent countdown
    const effectiveFear = Math.max(fearLevel, timerUrgent ? 0.65 : 0);
    if (effectiveFear > 0.16 || isChasing) {
      const interval = Math.max(0.34, 1.06 - effectiveFear * 0.68);
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = interval;
        this.playHeartbeat(0.14 + effectiveFear * 0.42);
      }
    }

    // Water drip ambience
    this.dripTimer -= dt;
    if (this.dripTimer <= 0) {
      this.dripTimer = 3.8 + Math.random() * 5.2;
      this.playWaterDrip();
    }

    // Footsteps
    if (isMoving) {
      const period = isSprinting ? 0.3 : isCrouching ? 0.62 : 0.45;
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = period;
        this.playFootstep(isSprinting ? 0.25 : isCrouching ? 0.08 : 0.15, isSprinting);
      }
    } else {
      this.stepTimer = Math.min(this.stepTimer, 0.1);
    }

    if (escapeAlarm) {
      this.alarmTimer -= dt;
      if (this.alarmTimer <= 0) {
        this.alarmTimer = 1.05;
        this.playAlarmTick();
      }
    }
  }

  private playMuffledPartyBeat(): void {
    if (!this.ctx || !this.partyGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.55, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g).connect(this.partyGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  private playVinylStop(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(35, now + 0.45);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(g).connect(this.masterGain);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.52);
  }

  public playCartoonJingle(twisted = false): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = twisted ? [392, 370, 311, 233, 220] : [523, 659, 587, 784, 659];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = twisted ? 'sawtooth' : 'square';
      const detune = twisted ? (Math.random() - 0.5) * 45 : 0;
      osc.frequency.setValueAtTime(f, now + idx * 0.14);
      osc.detune.value = detune;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = twisted ? 680 : 1200;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.14);
      g.gain.linearRampToValueAtTime(0.095, now + idx * 0.14 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.26);
      osc.connect(filter).connect(g).connect(this.masterGain);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.28);
    });
  }

  public playSwitchClick(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 1600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    src.connect(f).connect(g).connect(this.masterGain);
    src.start(now, 0.3, 0.05);
  }

  public playFlashlightClick(): void {
    this.playSwitchClick();
  }

  public playDoorCreak(opening: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(opening ? 180 : 250, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 310 : 118, now + 0.42);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(filter).connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  public playDoorSlam(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.28);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  public playPickup(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [420, 560, 740].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.06);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.06);
      g.gain.linearRampToValueAtTime(0.15, now + idx * 0.06 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.22);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.24);
    });
  }

  public playFootstep(volume = 0.15, heavy = false): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = heavy ? 460 + Math.random() * 140 : 300 + Math.random() * 130;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(filter).connect(g).connect(this.masterGain);
    src.start(now, Math.random() * 1.4, 0.13);
  }

  public playMonsterStep(proximity: number): void {
    if (!this.ctx || !this.masterGain || proximity < 0.05) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(88, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(Math.min(0.45, proximity * 0.5), now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playSpottedSting(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [155, 233, 587, 622].forEach((f) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.85, now + 0.95);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 920;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
      osc.connect(filter).connect(g).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.1);
    });
  }

  public playJumpscare(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    [82, 124, 195, 311, 698, 740].forEach((f) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 1.45);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.17, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
      osc.connect(g).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.55);
    });
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1500, now);
    filter.frequency.exponentialRampToValueAtTime(380, now + 1.2);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.42, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    src.connect(filter).connect(ng).connect(this.masterGain);
    src.start(now, 0, 1.3);
  }

  public playBreakerClunk(): void {
    this.playDoorSlam();
  }

  public playBlackoutTrip(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    // Heavy electrical power-down pitch drop
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 0.85);
    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(900, now);
    lpf.frequency.exponentialRampToValueAtTime(110, now + 0.85);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
    osc.connect(lpf).connect(g).connect(this.masterGain);
    osc.onended = () => {
      osc.disconnect();
      lpf.disconnect();
      g.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.95);

    // Sharp breaker arc snap
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, now);
    bp.Q.value = 1.4;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.38, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(bp).connect(ng).connect(this.masterGain);
    src.onended = () => {
      src.disconnect();
      bp.disconnect();
      ng.disconnect();
    };
    src.start(now, 0.2, 0.16);
  }

  public playPowerRestore(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(55, now);
    osc.frequency.linearRampToValueAtTime(118, now + 0.35);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(g).connect(this.masterGain);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.5);
    this.playSwitchClick();
  }

  public playDistantBang(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.42);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(g).connect(this.masterGain);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.5);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 340;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.16, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(lpf).connect(ng).connect(this.masterGain);
    src.onended = () => {
      src.disconnect();
      lpf.disconnect();
      ng.disconnect();
    };
    src.start(now, Math.random() * 1.2, 0.3);
  }

  public playCreepyWhisper(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(680, now);
    bp.frequency.linearRampToValueAtTime(1450, now + 0.55);
    bp.frequency.linearRampToValueAtTime(520, now + 1.25);
    bp.Q.value = 4.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.32);
    src.connect(bp).connect(g).connect(this.masterGain);
    src.onended = () => {
      src.disconnect();
      bp.disconnect();
      g.disconnect();
    };
    src.start(now, Math.random() * 0.9, 1.35);
  }

  public playSubBoom(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 1.45);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.38, now + 0.035);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
    osc.connect(g).connect(this.masterGain);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
    osc.start(now);
    osc.stop(now + 1.6);
  }

  public playMetallicScrape(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const startF = 1650 + Math.random() * 650;
    bp.frequency.setValueAtTime(startF, now);
    bp.frequency.exponentialRampToValueAtTime(startF * 0.42, now + 0.85);
    bp.Q.value = 14.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
    src.connect(bp).connect(g).connect(this.masterGain);
    src.onended = () => {
      src.disconnect();
      bp.disconnect();
      g.disconnect();
    };
    src.start(now, Math.random() * 0.8, 0.95);
  }

  public playVictoryChord(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [220, 277.18, 329.63, 440].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.08);
      g.gain.linearRampToValueAtTime(0.14, now + idx * 0.08 + 0.35);
      g.gain.exponentialRampToValueAtTime(0.001, now + 2.8);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + idx * 0.08);
      osc.stop(now + 2.9);
    });
  }

  private playHeartbeat(vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const beat = (offset: number, freq: number, amp: number) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(30, now + offset + 0.14);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.exponentialRampToValueAtTime(amp, now + offset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.17);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.19);
    };
    beat(0, 62, vol);
    beat(0.19, 54, vol * 0.7);
  }

  private playWaterDrip(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const base = 760 + Math.random() * 500;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.65, now + 0.06);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  private playAlarmTick(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.linearRampToValueAtTime(700, now + 0.25);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.07, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public dispose(): void {
    try {
      this.droneOsc1?.stop();
      this.droneOsc2?.stop();
      this.chaseOsc?.stop();
      this.staticSrc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.initialized = false;
  }
}
