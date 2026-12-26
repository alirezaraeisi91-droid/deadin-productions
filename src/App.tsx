import { useEffect, useRef, useState } from 'react';
import {
  Battery,
  BatteryCharging,
  BatteryLow,
  Check,
  EyeOff,
  Flashlight,
  Hand,
  KeyRound,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { HorrorEngine } from './game/HorrorEngine';
import type { HudSnapshot } from './game/types';

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  stage: 'bathroom_intro',
  chapterNumber: 1,
  totalChapters: 14,
  chapterTitle: 'مهمانی ساکت',
  objectiveTitle: 'از دستشویی خارج شو',
  objectiveHint: 'موزیک مهمانی از طبقه پایین میاد...',
  subTasks: [],
  cartoonLine: null,
  cartoonMood: null,
  timerSeconds: null,
  timerUrgent: false,
  hasBasementKey: false,
  hasMasterKey: false,
  hasSilverSeal: false,
  fusesCollected: 0,
  tapesCollected: 0,
  valvesClosed: 0,
  notesFound: 0,
  totalNotes: 8,
  battery: 100,
  batteriesReserve: 2,
  flashlightOn: true,
  stamina: 100,
  isCrouching: false,
  isHiding: false,
  isSprinting: false,
  fearLevel: 0,
  isBlackout: false,
  scareFlash: 0,
  monsterState: 'hidden',
  monsterDistance: 26,
  promptText: null,
  promptKey: null,
  statusMessage: null,
  deathReason: null,
  activeNote: null,
  elapsedSeconds: 0,
  bestTimeSeconds: null,
  hasSavedCheckpoint: false,
  savedChapterNumber: null,
  muted: false,
  volume: 0.8,
  sensitivity: 1.0,
  pointerLocked: false,
  roomName: 'حمام و دستشویی',
  floorLabel: 'طبقه بالا',
  webglError: null,
  fps: 60,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HorrorEngine | null>(null);
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPuckRef = useRef<HTMLDivElement | null>(null);
  const joyTouchIdRef = useRef<number | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [sprintHeld, setSprintHeld] = useState(false);
  const [touchEnabled, setTouchEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0
    );
  });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new HorrorEngine(el, (snap) => setHud(snap));
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (hud.phase !== 'playing' || !touchEnabled) {
      joyTouchIdRef.current = null;
      if (joyPuckRef.current) joyPuckRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
      engineRef.current?.setJoystick(0, 0);
      engineRef.current?.setMobileSprint(false);
      setSprintHeld(false);
      return;
    }

    const baseEl = joyBaseRef.current;
    if (!baseEl) return;
    const MAX_RADIUS = 42;

    const updateStick = (clientX: number, clientY: number) => {
      const rect = baseEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > MAX_RADIUS) {
        dx = (dx / dist) * MAX_RADIUS;
        dy = (dy / dist) * MAX_RADIUS;
      }
      if (joyPuckRef.current) {
        joyPuckRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0px)`;
      }
      engineRef.current?.setJoystick(dx / MAX_RADIUS, dy / MAX_RADIUS);
    };

    const resetStick = () => {
      joyTouchIdRef.current = null;
      if (joyPuckRef.current) {
        joyPuckRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
      }
      engineRef.current?.setJoystick(0, 0);
    };

    const onTouchStart = (e: TouchEvent) => {
      e.stopPropagation();
      e.preventDefault();
      if (joyTouchIdRef.current !== null || e.changedTouches.length === 0) return;
      const t = e.changedTouches[0];
      joyTouchIdRef.current = t.identifier;
      updateStick(t.clientX, t.clientY);
    };

    const onTouchMove = (e: TouchEvent) => {
      e.stopPropagation();
      e.preventDefault();
      if (joyTouchIdRef.current === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === joyTouchIdRef.current) {
          updateStick(t.clientX, t.clientY);
          break;
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      e.stopPropagation();
      if (joyTouchIdRef.current === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === joyTouchIdRef.current) {
          resetStick();
          break;
        }
      }
    };

    baseEl.addEventListener('touchstart', onTouchStart, { passive: false });
    baseEl.addEventListener('touchmove', onTouchMove, { passive: false });
    baseEl.addEventListener('touchend', onTouchEnd, { passive: false });
    baseEl.addEventListener('touchcancel', onTouchEnd, { passive: false });
    return () => {
      baseEl.removeEventListener('touchstart', onTouchStart);
      baseEl.removeEventListener('touchmove', onTouchMove);
      baseEl.removeEventListener('touchend', onTouchEnd);
      baseEl.removeEventListener('touchcancel', onTouchEnd);
      resetStick();
    };
  }, [hud.phase, touchEnabled]);

  const fearOpacity = Math.min(0.68, hud.fearLevel * 0.58);
  const cartoonBorder =
    hud.cartoonMood === 'angry'
      ? '#9e261c'
      : hud.cartoonMood === 'twisted'
        ? '#7d3020'
        : hud.cartoonMood === 'uneasy'
          ? '#8a6b32'
          : '#586970';

  return (
    <div dir="rtl" className="relative h-screen w-screen overflow-hidden bg-[#050708] text-[#e6e9ec]">
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {hud.webglError && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#06090a] p-6">
          <div className="max-w-md border border-[#2a3235] bg-[#0e1315] p-8 text-center">
            <h1 className="font-horror-title text-2xl font-bold text-[#e8ecee]">خطای گرافیک سه‌بعدی</h1>
            <p className="mt-3 text-sm leading-7 text-[#9aa5aa]">{hud.webglError}</p>
            <button onClick={() => window.location.reload()} className="mt-6 bg-[#b8372c] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#cf4034]">
              تلاش دوباره
            </button>
          </div>
        </div>
      )}

      {(hud.phase === 'playing' || hud.phase === 'jumpscare') && (
        <>
          <div
            className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-200"
            style={{
              opacity: Math.min(0.82, fearOpacity + (hud.isBlackout ? 0.24 : 0)),
              background: hud.isBlackout
                ? 'radial-gradient(circle at center, rgba(4,4,6,0.18) 28%, rgba(6,2,2,0.92) 100%)'
                : 'radial-gradient(circle at center, transparent 38%, rgba(98, 12, 10, 0.78) 100%)',
            }}
          />
          {hud.isHiding && (
            <div
              className="pointer-events-none absolute inset-0 z-10"
              style={{
                background: 'linear-gradient(to right, rgba(6,4,3,0.92) 0%, transparent 18%, transparent 82%, rgba(6,4,3,0.92) 100%)',
              }}
            />
          )}
          {hud.scareFlash > 0.02 && (
            <div
              className="pointer-events-none absolute inset-0 z-10"
              style={{
                opacity: hud.scareFlash * 0.42,
                background: 'radial-gradient(circle at center, rgba(165, 22, 18, 0.48) 0%, rgba(20, 4, 4, 0.9) 100%)',
              }}
            />
          )}
        </>
      )}

      {/* TITLE SCREEN */}
      {hud.phase === 'title' && (
        <div
          className="safe-pad absolute inset-0 z-30 flex flex-col justify-between p-5 md:p-12"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(4,7,8,0.08) 0%, rgba(4,7,8,0.62) 64%, rgba(4,7,8,0.92) 100%), linear-gradient(to top, rgba(4,7,8,0.92) 0%, rgba(4,7,8,0.18) 45%, rgba(4,7,8,0.58) 100%)',
          }}
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs tracking-wide text-[#aab6ba]">
              <span>۱۴ فصل</span>
              <span className="text-[#526066]" aria-hidden="true">·</span>
              <span>سه طبقه پرجزئیات</span>
              <span className="hidden text-[#526066] sm:inline" aria-hidden="true">·</span>
              <span className="hidden sm:inline">ذخیره خودکار</span>
            </div>
            <button
              onClick={() => engineRef.current?.toggleMute()}
              aria-label={hud.muted ? 'فعال کردن صدا' : 'قطع صدا'}
              className="flex h-10 w-10 items-center justify-center border border-[#2f3a3e] bg-[rgba(8,12,14,0.72)] text-[#d4dce0] hover:border-[#6a7a80]"
            >
              {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>

          <div className="flex flex-col gap-6 pb-2 md:flex-row md:items-end md:justify-between md:gap-10 md:pb-4">
            {/* RIGHT SIDE (RTL — Persian Title & Controls) */}
            <div dir="rtl" className="max-w-lg text-right">
              <div className="mb-2 flex items-center gap-2.5 text-[11px] font-medium tracking-wider text-[#d48b7e]">
                <span className="h-px w-6 bg-[#b8372c]" aria-hidden="true" />
                <span>تجربه ترسناک اول‌شخص</span>
              </div>

              <h1 className="font-horror-title title-shadow-horror text-balance text-6xl leading-none text-[#f4f1ea] sm:text-7xl md:text-8xl">
                مهمونی
              </h1>

              <p className="mt-4 max-w-md text-sm leading-7 text-[#b4c0c4] md:text-[15px]">
                داستان ۱۴ فصلی در یک خانه سه‌طبقه تاریک و پرجزئیات. از دستشویی بیرون بیا، به دستورهای کارتون تلویزیون گوش بده، عکس‌ها و نوارهای VHS را پیدا کن و هنگام قطع برق و صدای نویز، داخل کمد هال قایم شو.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3.5">
                {hud.hasSavedCheckpoint && (
                  <button
                    onClick={() => engineRef.current?.continueFromCheckpoint()}
                    className="flex shrink-0 items-center gap-2.5 whitespace-nowrap bg-[#b8372c] px-7 py-3.5 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-[#cf4034]"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>ادامه بازی (فصل {hud.savedChapterNumber})</span>
                  </button>
                )}

                <button
                  onClick={() => engineRef.current?.startNewGame()}
                  className={
                    hud.hasSavedCheckpoint
                      ? 'shrink-0 whitespace-nowrap border border-[#4a5559] bg-[rgba(12,16,18,0.78)] px-6 py-3.5 text-sm text-[#e1e6e8] transition-colors hover:border-[#7d8d94]'
                      : 'flex shrink-0 items-center gap-2.5 whitespace-nowrap bg-[#b8372c] px-8 py-3.5 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-[#cf4034]'
                  }
                >
                  {!hud.hasSavedCheckpoint && <Play className="h-4 w-4 fill-current" />}
                  <span>{hud.hasSavedCheckpoint ? 'شروع از فصل ۱' : 'شروع بازی'}</span>
                </button>

                {hud.bestTimeSeconds !== null && (
                  <div className="text-xs text-[#9aa8ad]">
                    <span>بهترین زمان فرار: </span>
                    <span className="font-tabular text-[#dfe5e7]">{formatTime(hud.bestTimeSeconds)}</span>
                  </div>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] text-[#839297]">
                {touchEnabled ? (
                  <>
                    <span>جوستیک چپ: حرکت</span>
                    <span aria-hidden="true">·</span>
                    <span>کشیدن صفحه: نگاه</span>
                    <span aria-hidden="true">·</span>
                    <span>دکمه‌های راست: تعامل و مخفی‌کاری</span>
                  </>
                ) : (
                  <>
                    <span>حرکت: WASD</span>
                    <span aria-hidden="true">·</span>
                    <span>دویدن: Shift</span>
                    <span aria-hidden="true">·</span>
                    <span>نشستن: C</span>
                    <span aria-hidden="true">·</span>
                    <span>چراغ‌قوه: F</span>
                    <span aria-hidden="true">·</span>
                    <span>تعامل: E</span>
                  </>
                )}
              </div>
            </div>

            {/* LEFT SIDE (LTR — English Title & Description) */}
            <div
              dir="ltr"
              className="max-w-sm border-t border-[#2d3436] pt-4 text-left md:border-l md:border-t-0 md:border-[#b8372c]/45 md:pl-6 md:pt-0"
            >
              <div className="mb-2 flex items-center gap-2 text-[10px] font-medium tracking-[0.26em] text-[#cf8b7e]">
                <span className="h-px w-5 bg-[#b8372c]" aria-hidden="true" />
                <span>PSYCHOLOGICAL HORROR</span>
              </div>

              <h2 className="font-en-horror-title title-shadow-horror text-3xl font-black leading-tight text-[#f0ede6] sm:text-4xl md:text-5xl">
                THE PARTY
              </h2>

              <p className="mt-3 text-xs leading-6 text-[#9fadb2] md:text-[13px]">
                The music stopped at 23:48 and every guest vanished. Explore a dark three-story house, follow the eerie cartoon TV, uncover VHS tapes and lost fuses, hide inside the living room closet when static hits, and survive all 14 chapters before the Hollow Host catches you.
              </p>

              <div className="mt-3.5 hidden items-center gap-2.5 text-[10px] tracking-[0.16em] text-[#748388] sm:flex">
                <span>14 CHAPTERS</span>
                <span aria-hidden="true">·</span>
                <span>3 FLOORS</span>
                <span aria-hidden="true">·</span>
                <span>3D AUDIO</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE HUD */}
      {hud.phase === 'playing' && (
        <div className="safe-pad pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-4 md:p-7">
          <div className="flex items-start justify-between gap-4">
            <div className="max-w-xs space-y-1">
              <div className="text-[11px] text-[#c4b189]">
                فصل {hud.chapterNumber} از {hud.totalChapters} — {hud.chapterTitle}
              </div>
              <div className="text-sm font-medium text-[#ecf1f2]">{hud.objectiveTitle}</div>
              <div className="text-xs text-[#96a4a9]">{hud.objectiveHint}</div>

              {hud.subTasks.length > 0 && (
                <div className="space-y-1 pt-1.5">
                  {hud.subTasks.map((st) => (
                    <div key={st.label} className={`flex items-center gap-1.5 text-[11px] ${st.done ? 'text-[#7fd4a6] line-through' : 'text-[#c8d0d4]'}`}>
                      <span className={`flex h-3.5 w-3.5 items-center justify-center border ${st.done ? 'border-[#54a87d] bg-[#1e4d35]' : 'border-[#4a555a]'}`}>
                        {st.done && <Check className="h-2.5 w-2.5" />}
                      </span>
                      <span>{st.label}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-[11px] text-[#7c8a8f]">
                <span>{hud.floorLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{hud.roomName}</span>
                {hud.hasBasementKey && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-[#e6c278]">
                      <KeyRound className="h-3 w-3" />
                      <span>کلید زیرزمین</span>
                    </span>
                  </>
                )}
                {hud.hasMasterKey && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-[#7fe0aa]">
                      <KeyRound className="h-3 w-3" />
                      <span>کلید اصلی</span>
                    </span>
                  </>
                )}
              </div>
            </div>

            {hud.timerSeconds !== null && (
              <div
                className={`border px-4 py-1.5 text-center transition-colors ${
                  hud.timerUrgent
                    ? 'border-[#b8372c] bg-[rgba(52,10,8,0.88)] text-[#ff8f85]'
                    : 'border-[#4a4332] bg-[rgba(10,12,14,0.82)] text-[#f0dca8]'
                }`}
              >
                <div className="text-[10px] tracking-wide opacity-80">مهلت باقی‌مانده</div>
                <div className="font-tabular text-2xl font-semibold leading-tight">{formatTime(hud.timerSeconds)}</div>
              </div>
            )}

            <div className="pointer-events-auto flex items-center gap-2">
              <span
                className="font-tabular border border-[#243034] bg-[rgba(7,10,12,0.68)] px-1.5 py-0.5 text-[10px] tracking-wider text-[#8ec8a8]"
                title="نرخ فریم فعلی"
              >
                {hud.fps ?? 60} FPS
              </span>
              <span className="font-tabular pl-2 text-xs text-[#9faab0]">{formatTime(hud.elapsedSeconds)}</span>
              <button
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={hud.muted ? 'فعال کردن صدا' : 'قطع صدا'}
                className="flex h-9 w-9 items-center justify-center border border-[#2a3337] bg-[rgba(8,11,13,0.68)] text-[#cbd4d8] hover:border-[#5b6a70]"
              >
                {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                onClick={() => engineRef.current?.pauseGame()}
                aria-label="توقف بازی"
                className="flex h-9 w-9 items-center justify-center border border-[#2a3337] bg-[rgba(8,11,13,0.68)] text-[#cbd4d8] hover:border-[#5b6a70]"
              >
                <Pause className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center gap-3">
            <div
              className={`h-1.5 w-1.5 rounded-full transition-transform duration-150 ${
                hud.promptText ? 'scale-150 bg-[#e6b368]' : 'bg-[rgba(230,236,238,0.58)]'
              }`}
            />
            {hud.promptText && (
              <button
                type="button"
                onClick={() => engineRef.current?.triggerInteract()}
                className="pointer-events-auto border border-[#6e5630] bg-[rgba(14,12,8,0.88)] px-4 py-2 text-xs text-[#eef2f3] whitespace-nowrap active:scale-95"
              >
                {!touchEnabled && <span className="ml-2 font-tabular text-[#e6b368]">[{hud.promptKey}]</span>}
                <span>{hud.promptText}</span>
              </button>
            )}
            {hud.statusMessage && !hud.promptText && !hud.cartoonLine && (
              <div className="bg-[rgba(8,12,14,0.78)] px-4 py-1.5 text-xs text-[#d6dde0]">{hud.statusMessage}</div>
            )}
          </div>

          <div className="space-y-4">
            {hud.cartoonLine && (
              <div className="mx-auto max-w-xl border bg-[rgba(9,10,12,0.88)] px-5 py-3 text-center" style={{ borderColor: cartoonBorder }}>
                <div className="text-[11px] text-[#c4b79b]">
                  {hud.cartoonMood === 'angry' ? 'آقای کلاه‌کج (عصبانی)' : 'صدای تلویزیون'}
                </div>
                <p className="mt-1 text-sm leading-7 text-[#f2eee4]">{hud.cartoonLine}</p>
              </div>
            )}

            {touchEnabled ? (
              <div className="flex flex-col gap-2">
                <div className="mx-auto flex w-full max-w-xs items-center gap-3 px-2">
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-[#98a6ab]">
                      <span>{hud.isHiding ? 'مخفی داخل کمد' : hud.isCrouching ? 'مخفی (نشسته)' : hud.isSprinting ? 'دویدن' : 'نفس'}</span>
                      <span className="font-tabular">{hud.stamina}%</span>
                    </div>
                    <div className="h-[3px] w-full bg-[rgba(255,255,255,0.14)]">
                      <div
                        className="h-full transition-all duration-150"
                        style={{ width: `${hud.stamina}%`, backgroundColor: hud.stamina < 25 ? '#c74238' : '#b8c4c8' }}
                      />
                    </div>
                  </div>
                  <div className="text-[10px] text-[#d6cba8] font-tabular">
                    باتری {hud.battery}% · یدک {hud.batteriesReserve}
                  </div>
                </div>

                <div dir="ltr" className="flex items-end justify-between gap-4 pb-1">
                  {/* Left Virtual Analog Joystick */}
                  <div
                    ref={joyBaseRef}
                    className="pointer-events-auto relative flex h-28 w-28 touch-none items-center justify-center rounded-full border border-[#4a575c] bg-[rgba(8,12,14,0.52)]"
                    aria-label="جوستیک حرکت"
                  >
                    <div className="pointer-events-none absolute top-2 h-1.5 w-1.5 rounded-full bg-[rgba(210,222,226,0.28)]" />
                    <div className="pointer-events-none absolute bottom-2 h-1.5 w-1.5 rounded-full bg-[rgba(210,222,226,0.28)]" />
                    <div className="pointer-events-none absolute left-2 h-1.5 w-1.5 rounded-full bg-[rgba(210,222,226,0.28)]" />
                    <div className="pointer-events-none absolute right-2 h-1.5 w-1.5 rounded-full bg-[rgba(210,222,226,0.28)]" />
                    <div
                      ref={joyPuckRef}
                      className="pointer-events-none h-11 w-11 rounded-full border border-[#8a9ca3] bg-[rgba(210,220,224,0.34)] shadow-lg"
                    />
                  </div>

                  {/* Right Touch Action Buttons */}
                  <div className="pointer-events-auto flex flex-col items-end gap-2.5">
                    <div className="flex items-center gap-2">
                      {hud.batteriesReserve > 0 && hud.battery < 90 && (
                        <button
                          type="button"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            engineRef.current?.reloadBattery();
                          }}
                          aria-label="تعویض باتری"
                          className="flex h-11 w-11 touch-none items-center justify-center rounded-full border border-[#6e5d38] bg-[rgba(24,19,10,0.78)] text-[#f0d08a] active:scale-95"
                        >
                          <BatteryCharging className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          engineRef.current?.toggleFlashlight();
                        }}
                        aria-label="چراغ‌قوه"
                        className={`flex h-11 w-11 touch-none items-center justify-center rounded-full border active:scale-95 ${
                          hud.flashlightOn
                            ? 'border-[#8f7b4c] bg-[rgba(34,28,14,0.82)] text-[#f6d99a]'
                            : 'border-[#3d474b] bg-[rgba(10,14,16,0.72)] text-[#8c9aa0]'
                        }`}
                      >
                        <Flashlight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          engineRef.current?.toggleCrouch();
                        }}
                        aria-label="مخفی شدن یا نشستن"
                        className={`flex h-11 w-11 touch-none items-center justify-center rounded-full border active:scale-95 ${
                          hud.isCrouching
                            ? 'border-[#4d8f72] bg-[rgba(14,34,26,0.86)] text-[#8ee3b8]'
                            : 'border-[#3d474b] bg-[rgba(10,14,16,0.72)] text-[#cbd4d8]'
                        }`}
                      >
                        <EyeOff className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSprintHeld(true);
                          engineRef.current?.setMobileSprint(true);
                        }}
                        onPointerUp={(e) => {
                          e.stopPropagation();
                          setSprintHeld(false);
                          engineRef.current?.setMobileSprint(false);
                        }}
                        onPointerCancel={(e) => {
                          e.stopPropagation();
                          setSprintHeld(false);
                          engineRef.current?.setMobileSprint(false);
                        }}
                        onPointerLeave={() => {
                          setSprintHeld(false);
                          engineRef.current?.setMobileSprint(false);
                        }}
                        aria-label="دویدن"
                        className={`flex h-12 w-12 touch-none items-center justify-center rounded-full border transition-transform ${
                          sprintHeld || hud.isSprinting
                            ? 'scale-95 border-[#c74238] bg-[rgba(58,18,14,0.86)] text-[#ff9f96]'
                            : 'border-[#445054] bg-[rgba(10,14,16,0.76)] text-[#d4dce0]'
                        }`}
                      >
                        <Zap className="h-5 w-5" />
                      </button>

                      <button
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          engineRef.current?.triggerInteract();
                        }}
                        aria-label="تعامل"
                        className={`flex h-16 w-16 touch-none items-center justify-center rounded-full border-2 transition-transform active:scale-95 ${
                          hud.promptText
                            ? 'border-[#e6b368] bg-[rgba(62,42,14,0.9)] text-[#ffdfa6]'
                            : 'border-[#4a575c] bg-[rgba(12,16,18,0.74)] text-[#c6d0d4]'
                        }`}
                      >
                        <Hand className="h-6 w-6" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-end justify-between gap-4">
                <div className="w-36 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[#98a6ab]">
                    <span>{hud.isHiding ? 'مخفی داخل کمد' : hud.isCrouching ? 'مخفی (نشسته)' : hud.isSprinting ? 'دویدن' : 'نفس'}</span>
                    <span className="font-tabular">{hud.stamina}%</span>
                  </div>
                  <div className="h-[3px] w-full bg-[rgba(255,255,255,0.12)]">
                    <div className="h-full transition-all duration-150" style={{ width: `${hud.stamina}%`, backgroundColor: hud.stamina < 25 ? '#c74238' : '#b8c4c8' }} />
                  </div>
                </div>

                <div className="pointer-events-auto flex items-center gap-3">
                  <button
                    onClick={() => engineRef.current?.toggleFlashlight()}
                    className={`flex items-center gap-2 border px-3 py-1.5 text-xs ${
                      hud.flashlightOn ? 'border-[#635840] bg-[rgba(20,18,12,0.78)] text-[#f0d5a3]' : 'border-[#2d363a] bg-[rgba(8,11,13,0.72)] text-[#879499]'
                    }`}
                  >
                    <Flashlight className="h-3.5 w-3.5" />
                    <span className="font-tabular">{hud.battery}%</span>
                    {hud.battery < 25 ? <BatteryLow className="h-3.5 w-3.5 text-[#d14a3e]" /> : <Battery className="h-3.5 w-3.5" />}
                    <span className="text-[#7e8b90]">·</span>
                    <span className="text-[11px] text-[#a7b2b6]">یدک: {hud.batteriesReserve}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* NOTE / VHS TAPE / PHONE READER */}
      {hud.phase === 'note' && hud.activeNote && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[rgba(4,6,7,0.84)] p-6">
          <div className="w-full max-w-lg border border-[#5d533f] bg-[#191611] p-8 shadow-2xl">
            <div className="text-xs text-[#9c8d72]">
              {hud.activeNote.kind === 'tape' ? 'متن نوار VHS' : hud.activeNote.kind === 'phone' ? 'پیام گوشی' : 'یادداشت'} · {hud.activeNote.date}
            </div>
            <h2 className="font-horror-title mt-1 text-2xl font-bold text-[#ebe0c8]">{hud.activeNote.title}</h2>
            <div className="my-5 h-px w-full bg-[#383124]" />
            <p className="text-sm leading-8 text-[#d4c8ae]">{hud.activeNote.body}</p>
            <div className="mt-7 flex justify-end">
              <button onClick={() => engineRef.current?.closeNote()} className="bg-[#3b3326] px-6 py-2 text-sm text-[#f2e6cc] hover:bg-[#4d4231]">
                ادامه (E)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MENU */}
      {hud.phase === 'paused' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[rgba(4,7,8,0.82)] p-6">
          <div className="w-full max-w-md border border-[#2c3538] bg-[#0b1012] p-8">
            <h2 className="font-horror-title text-3xl font-bold text-[#edf1f2]">توقف بازی</h2>
            <div className="mt-6 space-y-5 border-y border-[#1e2629] py-5 text-sm">
              <label className="block space-y-2">
                <div className="flex justify-between text-xs text-[#9ca9ae]">
                  <span>حساسیت ماوس</span>
                  <span className="font-tabular">{hud.sensitivity.toFixed(1)}</span>
                </div>
                <input type="range" min={0.4} max={2.2} step={0.1} value={hud.sensitivity} onChange={(e) => engineRef.current?.setSensitivity(Number(e.target.value))} className="w-full accent-[#b8372c]" />
              </label>
              <label className="block space-y-2">
                <div className="flex justify-between text-xs text-[#9ca9ae]">
                  <span>شدت صدا</span>
                  <span className="font-tabular">{Math.round(hud.volume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={hud.muted ? 0 : hud.volume}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    engineRef.current?.setVolume(val);
                    if (val > 0 && hud.muted) engineRef.current?.toggleMute();
                  }}
                  className="w-full accent-[#b8372c]"
                />
              </label>
              <button
                type="button"
                onClick={() => setTouchEnabled((prev) => !prev)}
                className="flex w-full items-center justify-between border border-[#2c3538] bg-[#101618] px-3.5 py-2.5 text-xs text-[#d6dde0] hover:border-[#4c5b61]"
              >
                <span>کنترل لمسی موبایل</span>
                <span className={touchEnabled ? 'text-[#7fd4a6]' : 'text-[#8c9aa0]'}>
                  {touchEnabled ? 'روشن' : 'خاموش'}
                </span>
              </button>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-1 text-xs text-[#8f9da2]">
                <span>WASD: حرکت</span>
                <span>Shift: دویدن سریع</span>
                <span>C / Ctrl: مخفی شدن آرام</span>
                <span>F: چراغ‌قوه</span>
                <span>R: تعویض باتری</span>
                <span>E: تعامل / باز کردن</span>
              </div>
            </div>
            <div className="mt-6 flex flex-col gap-2.5">
              <button onClick={() => engineRef.current?.resumeGame()} className="w-full bg-[#b8372c] py-3 text-sm font-semibold text-white hover:bg-[#cf4034]">
                ادامه بازی
              </button>
              <button onClick={() => engineRef.current?.continueFromCheckpoint()} className="w-full border border-[#303a3e] py-2.5 text-sm text-[#d1d9dc] hover:bg-[#141c1f]">
                بازگشت به آخرین چک‌پوینت
              </button>
              <button onClick={() => engineRef.current?.returnToTitle()} className="w-full py-2 text-xs text-[#85949a] hover:text-[#cfd7da]">
                بازگشت به صفحه اصلی
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER */}
      {hud.phase === 'gameover' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[rgba(12,3,3,0.88)] p-6">
          <div className="w-full max-w-md border border-[#4a1c19] bg-[#120707] p-8 text-center">
            <h2 className="font-horror-title text-4xl font-bold text-[#e65345]">گرفتار شدید</h2>
            <p className="mt-3 text-sm leading-7 text-[#bfa6a4]">{hud.deathReason || 'مرد کلاه‌کج تو را در تاریکی پیدا کرد.'}</p>
            <div className="mt-5 text-xs text-[#9c8280]">
              فصل {hud.chapterNumber} از {hud.totalChapters} · زمان: <span className="font-tabular text-[#e3d2d0]">{formatTime(hud.elapsedSeconds)}</span>
            </div>
            <div className="mt-7 flex flex-col gap-2.5">
              <button onClick={() => engineRef.current?.continueFromCheckpoint()} className="flex w-full items-center justify-center gap-2 bg-[#b8372c] py-3 text-sm font-semibold text-white hover:bg-[#cf4034]">
                <RotateCcw className="h-4 w-4" />
                <span>ادامه از آخرین چک‌پوینت</span>
              </button>
              <button onClick={() => engineRef.current?.returnToTitle()} className="w-full py-2 text-xs text-[#997e7c] hover:text-[#d9c4c2]">
                بازگشت به صفحه اصلی
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY */}
      {hud.phase === 'victory' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[rgba(4,10,8,0.88)] p-6">
          <div className="w-full max-w-md border border-[#244a3a] bg-[#0a1410] p-8 text-center">
            <h2 className="font-horror-title text-4xl font-bold text-[#7ad9a8]">فرار موفق</h2>
            <p className="mt-3 text-sm leading-7 text-[#a8c4b6]">هر ۱۴ فصل را پشت سر گذاشتی و بالاخره از دست مرد کلاه‌کج و کارتون نفرین‌شده فرار کردی!</p>
            <div className="mt-5 flex flex-wrap justify-center gap-4 text-xs text-[#88a898]">
              <span>زمان کل: <span className="font-tabular text-[#dcf2e6]">{formatTime(hud.elapsedSeconds)}</span></span>
              <span aria-hidden="true">·</span>
              <span>یادداشت/نوار: <span className="font-tabular text-[#dcf2e6]">{hud.notesFound} / {hud.totalNotes}</span></span>
            </div>
            <div className="mt-7 flex flex-col gap-2.5">
              <button onClick={() => engineRef.current?.startNewGame()} className="flex w-full items-center justify-center gap-2 bg-[#2b7a58] py-3 text-sm font-semibold text-white hover:bg-[#349169]">
                <RotateCcw className="h-4 w-4" />
                <span>بازی دوباره</span>
              </button>
              <button onClick={() => engineRef.current?.returnToTitle()} className="w-full py-2 text-xs text-[#7d9c8e] hover:text-[#cce0d7]">
                بازگشت به صفحه اصلی
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
