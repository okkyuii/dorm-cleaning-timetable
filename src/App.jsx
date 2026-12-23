import { useEffect, useMemo, useRef, useState } from 'react';
import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  deleteDoc,
  addDoc,
  query,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  getDocs,
} from 'firebase/firestore';

/* =========================================================================
   1. FIREBASE CONFIGURATION & SAFE INITIALIZATION
   Preserves the exact existing project config, collections, and auth rules.
   Wrapped in try/catch so preview sandboxes or offline mode degrade cleanly.
   ========================================================================= */
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDpJ66sWXq86x5wo2teGPE8r7e61IY8Uo8",
  authDomain: "dorm-cleaning-timetable.firebaseapp.com",
  projectId: "dorm-cleaning-timetable",
  storageBucket: "dorm-cleaning-timetable.firebasestorage.app",
  messagingSenderId: "819640603226",
  appId: "1:819640603226:web:c175e41a6ad7710d66fe63",
};

const isFirebaseConfigured = Boolean(
  FIREBASE_CONFIG.apiKey &&
    !FIREBASE_CONFIG.apiKey.startsWith('YOUR_') &&
    FIREBASE_CONFIG.projectId &&
    !FIREBASE_CONFIG.projectId.startsWith('YOUR_')
);

let auth = null;
let db = null;
let googleProvider = null;

if (isFirebaseConfigured) {
  try {
    const firebaseApp =
      getApps().length > 0 ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
    auth = getAuth(firebaseApp);
    db = getFirestore(firebaseApp);
    googleProvider = new GoogleAuthProvider();
  } catch (err) {
    console.warn('Firebase initialization skipped:', err);
  }
}

/* =========================================================================
   2. DOMAIN DATA: FIXED WEEKLY SCHEDULE & TASK METADATA
   Separates task hue families from the pistachio-mint "Completed" indicator
   so cuci singki is never confused with a completed state.
   ========================================================================= */
const DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const FIXED_SCHEDULE = [
  {
    housemate: 'danee',
    tasks: {
      Monday: 'buang sampah',
      Friday: 'sapu lantai',
      Sunday: 'kemas meja',
    },
  },
  {
    housemate: 'ash',
    tasks: {
      Monday: 'cuci singki',
      Tuesday: 'buang sampah',
      Saturday: 'sapu lantai',
    },
  },
  {
    housemate: 'raziqggers',
    tasks: {
      Monday: 'kemas meja',
      Tuesday: 'cuci singki',
      Wednesday: 'buang sampah',
      Sunday: 'sapu lantai',
    },
  },
  {
    housemate: 'imranopdatabase19est2007',
    tasks: {
      Tuesday: 'kemas meja',
      Wednesday: 'cuci singki',
      Thursday: 'buang sampah',
    },
  },
  {
    housemate: 'kaki empat',
    tasks: {
      Monday: 'sapu lantai',
      Wednesday: 'kemas meja',
      Thursday: 'cuci singki',
      Friday: 'buang sampah',
    },
  },
  {
    housemate: 'sawit',
    tasks: {
      Tuesday: 'sapu lantai',
      Thursday: 'kemas meja',
      Friday: 'cuci singki',
      Saturday: 'buang sampah',
    },
  },
  {
    housemate: 'pocketpeh',
    tasks: {
      Wednesday: 'sapu lantai',
      Friday: 'kemas meja',
      Saturday: 'cuci singki',
      Sunday: 'buang sampah',
    },
  },
  {
    housemate: 'zamil hafzan',
    tasks: {
      Thursday: 'sapu lantai',
      Saturday: 'kemas meja',
      Sunday: 'cuci singki',
    },
  },
];

const TASK_KEYS = ['buang sampah', 'cuci singki', 'kemas meja', 'sapu lantai'];

const TASK_META = {
  'buang sampah': {
    label: 'Buang Sampah',
    shortLabel: 'Sampah',
    description: 'Empty & reline bins',
    accentHex: '#E07A74',
    accentDarkText: '#F4A6A1',
    accentLightText: '#9E322C',
    glowDark:
      'radial-gradient(125% 115% at 12% 108%, rgba(224, 122, 116, 0.34) 0%, rgba(168, 72, 66, 0.12) 45%, transparent 78%)',
    glowLight:
      'radial-gradient(125% 115% at 12% 108%, rgba(224, 122, 116, 0.24) 0%, rgba(224, 122, 116, 0.06) 48%, transparent 80%)',
    chipBgDark: 'rgba(224, 122, 116, 0.14)',
    chipBorderDark: 'rgba(224, 122, 116, 0.30)',
    chipBgLight: 'rgba(224, 122, 116, 0.14)',
    chipBorderLight: 'rgba(182, 72, 66, 0.28)',
  },
  'cuci singki': {
    label: 'Cuci Singki',
    shortLabel: 'Singki',
    description: 'Scrub basin & drain',
    accentHex: '#59B4C7',
    accentDarkText: '#8AD4E3',
    accentLightText: '#1D6B7C',
    glowDark:
      'radial-gradient(125% 115% at 12% 108%, rgba(89, 180, 199, 0.32) 0%, rgba(44, 120, 138, 0.12) 45%, transparent 78%)',
    glowLight:
      'radial-gradient(125% 115% at 12% 108%, rgba(89, 180, 199, 0.24) 0%, rgba(89, 180, 199, 0.06) 48%, transparent 80%)',
    chipBgDark: 'rgba(89, 180, 199, 0.14)',
    chipBorderDark: 'rgba(89, 180, 199, 0.30)',
    chipBgLight: 'rgba(89, 180, 199, 0.14)',
    chipBorderLight: 'rgba(29, 107, 124, 0.28)',
  },
  'kemas meja': {
    label: 'Kemas Meja',
    shortLabel: 'Meja',
    description: 'Clear & wipe tables',
    accentHex: '#8E9CE6',
    accentDarkText: '#BAC4F5',
    accentLightText: '#3A499B',
    glowDark:
      'radial-gradient(125% 115% at 12% 108%, rgba(142, 156, 230, 0.32) 0%, rgba(72, 86, 168, 0.12) 45%, transparent 78%)',
    glowLight:
      'radial-gradient(125% 115% at 12% 108%, rgba(142, 156, 230, 0.24) 0%, rgba(142, 156, 230, 0.06) 48%, transparent 80%)',
    chipBgDark: 'rgba(142, 156, 230, 0.15)',
    chipBorderDark: 'rgba(142, 156, 230, 0.30)',
    chipBgLight: 'rgba(142, 156, 230, 0.14)',
    chipBorderLight: 'rgba(58, 73, 155, 0.26)',
  },
  'sapu lantai': {
    label: 'Sapu Lantai',
    shortLabel: 'Lantai',
    description: 'Sweep common floor',
    accentHex: '#DBAF5E',
    accentDarkText: '#F0CFA0',
    accentLightText: '#855A16',
    glowDark:
      'radial-gradient(125% 115% at 12% 108%, rgba(219, 175, 94, 0.32) 0%, rgba(148, 108, 40, 0.12) 45%, transparent 78%)',
    glowLight:
      'radial-gradient(125% 115% at 12% 108%, rgba(219, 175, 94, 0.24) 0%, rgba(219, 175, 94, 0.06) 48%, transparent 80%)',
    chipBgDark: 'rgba(219, 175, 94, 0.14)',
    chipBorderDark: 'rgba(219, 175, 94, 0.30)',
    chipBgLight: 'rgba(219, 175, 94, 0.16)',
    chipBorderLight: 'rgba(133, 90, 22, 0.26)',
  },
};

const TOTAL_WEEKLY_TASKS = FIXED_SCHEDULE.reduce(
  (sum, row) => sum + Object.values(row.tasks).filter(Boolean).length,
  0
);

const QUICK_CHAT_CHIPS = [
  'Already done my part today',
  'Anyone free to swap chores?',
  'Reminder: clear before midnight',
];

function getTodayDayName() {
  const jsDay = new Date().getDay();
  return jsDay === 0 ? 'Sunday' : DAYS[jsDay - 1];
}

function makeTaskKey(housemate, day) {
  return `${housemate}__${day}`;
}

function safeStorageGet(key, fallback = null) {
  try {
    const val = window.localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
}

function safeStorageSet(key, val) {
  try {
    window.localStorage.setItem(key, val);
  } catch {
    // ignore storage errors in restricted environments
  }
}

const LIKE_STORAGE_KEY = 'dorm_msg_likes';
const CHEER_STORAGE_KEY = 'dorm_day_cheers';

const AVATAR_SWATCHES = [
  '#C6E8BC',
  '#8AD4E3',
  '#BAC4F5',
  '#F0CFA0',
  '#F4A6A1',
  '#A8D8B9',
  '#D2B8E8',
  '#B8D4C2',
];

function getInitials(name = '') {
  const clean = name.trim();
  if (!clean) return '?';
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function getSafeStorageJson(key, fallback) {
  try {
    const raw = safeStorageGet(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function playNotifySound(kind = 'msg') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (kind === 'check') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.09);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (kind === 'uncheck') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(392, now);
      osc.frequency.exponentialRampToValueAtTime(293.66, now + 0.08);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.17);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(659.25, now);
      osc.frequency.setValueAtTime(880, now + 0.075);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.26);
    }
  } catch {
    // ignore autoplay / unsupported audio errors
  }
}

/* =========================================================================
   3. SELF-CONTAINED DESIGN SYSTEM CSS
   Encodes Addifico dark obsidian/sage-mint + Onion Studio warm sage-stone
   tokens, typography (Plus Jakarta Sans + JetBrains Mono), animations,
   atmospheric glows, custom scrollbars, and clean print layout.
   ========================================================================= */
const DESIGN_SYSTEM_CSS = `
@import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');

.dorm-shell {
  --font-sans: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;

  /* LIGHT MODE — Onion Studio Warm Sage-Stone Palette */
  --bg-canvas: #D7DDD4;
  --bg-canvas-glow-1: rgba(176, 214, 166, 0.42);
  --bg-canvas-glow-2: rgba(255, 255, 255, 0.35);
  --bg-surface: #E7EBE4;
  --bg-surface-strong: #F2F5F0;
  --bg-surface-dark-inset: #191C19;
  --bg-surface-hover: #DDE3DA;
  --bg-input: #DDE3DA;
  --bg-dock: rgba(238, 241, 236, 0.80);
  --bg-ribbon: #181B18;
  --ink-ribbon: #DCECD6;

  --ink-primary: #171B16;
  --ink-secondary: #434C41;
  --ink-muted: #626C5F;
  --ink-inverted: #F2F5F0;

  --border-hairline: rgba(23, 27, 22, 0.11);
  --border-strong: rgba(23, 27, 22, 0.22);

  /* Signature Pistachio Mint CTA & Completed State */
  --mint: #BCE3B0;
  --mint-hover: #AAD99D;
  --mint-soft: rgba(145, 206, 130, 0.26);
  --mint-ink: #121711;
  --mint-ring: rgba(68, 128, 56, 0.42);

  --danger-soft: rgba(204, 72, 65, 0.14);
  --danger-ink: #8E2520;
  --danger-border: rgba(204, 72, 65, 0.32);

  --warn-soft: rgba(202, 138, 30, 0.16);
  --warn-ink: #724B0A;
  --warn-border: rgba(180, 120, 20, 0.30);

  --shadow-card: 0 1px 0 rgba(255, 255, 255, 0.5) inset, 0 14px 36px -22px rgba(20, 28, 18, 0.18);
  --shadow-float: 0 18px 46px -14px rgba(15, 22, 14, 0.24);
}

.dorm-shell.is-dark {
  /* DARK MODE — Addifico Matte Obsidian + Atmospheric Sage Spotlight */
  --bg-canvas: #0E100E;
  --bg-canvas-glow-1: rgba(122, 178, 114, 0.14);
  --bg-canvas-glow-2: rgba(176, 224, 166, 0.08);
  --bg-surface: #181B18;
  --bg-surface-strong: #202420;
  --bg-surface-dark-inset: #131613;
  --bg-surface-hover: #252A25;
  --bg-input: #232723;
  --bg-dock: rgba(24, 27, 24, 0.78);
  --bg-ribbon: #C7E8BD;
  --ink-ribbon: #121611;

  --ink-primary: #EEF2EB;
  --ink-secondary: #A6B0A3;
  --ink-muted: #768073;
  --ink-inverted: #111510;

  --border-hairline: rgba(232, 240, 228, 0.08);
  --border-strong: rgba(232, 240, 228, 0.16);

  /* Signature Pistachio Mint CTA & Completed State */
  --mint: #C6E8BC;
  --mint-hover: #D4F0CC;
  --mint-soft: rgba(198, 232, 188, 0.15);
  --mint-ink: #10140F;
  --mint-ring: rgba(198, 232, 188, 0.48);

  --danger-soft: rgba(224, 102, 95, 0.14);
  --danger-ink: #F5ABA7;
  --danger-border: rgba(224, 102, 95, 0.30);

  --warn-soft: rgba(219, 175, 94, 0.13);
  --warn-ink: #F0CFA0;
  --warn-border: rgba(219, 175, 94, 0.28);

  --shadow-card: 0 1px 0 rgba(255, 255, 255, 0.04) inset, 0 22px 48px -28px rgba(0, 0, 0, 0.65);
  --shadow-float: 0 24px 60px -16px rgba(0, 0, 0, 0.72);
}

.dorm-shell {
  font-family: var(--font-sans);
  background-color: var(--bg-canvas);
  color: var(--ink-primary);
  min-height: 100dvh;
  position: relative;
  overflow-x: clip;
  transition: background-color 0.32s cubic-bezier(0.22, 1, 0.36, 1),
    color 0.32s cubic-bezier(0.22, 1, 0.36, 1);
}

.font-mono-meta {
  font-family: var(--font-mono);
  letter-spacing: 0.07em;
}

.bento-card {
  background-color: var(--bg-surface);
  border: 1px solid var(--border-hairline);
  box-shadow: var(--shadow-card);
  transition: border-color 0.22s ease, background-color 0.28s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

.bento-card-strong {
  background-color: var(--bg-surface-strong);
  border: 1px solid var(--border-hairline);
  box-shadow: var(--shadow-card);
}

.atmospheric-bg {
  background-image:
    radial-gradient(60% 48% at 14% 12%, var(--bg-canvas-glow-1) 0%, transparent 65%),
    radial-gradient(50% 44% at 88% 82%, var(--bg-canvas-glow-2) 0%, transparent 65%);
}

.mint-pill-btn {
  background-color: var(--mint);
  color: var(--mint-ink);
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1),
    background-color 0.18s ease,
    box-shadow 0.2s ease;
}

.mint-pill-btn:hover:not(:disabled) {
  background-color: var(--mint-hover);
  transform: translateY(-1px);
}

.mint-pill-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.dock-glass {
  background-color: var(--bg-dock);
  backdrop-filter: blur(18px) saturate(140%);
  -webkit-backdrop-filter: blur(18px) saturate(140%);
  border: 1px solid var(--border-strong);
  box-shadow: var(--shadow-float);
}

.subtle-scroll::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.subtle-scroll::-webkit-scrollbar-track {
  background: transparent;
}

.subtle-scroll::-webkit-scrollbar-thumb {
  background-color: var(--border-strong);
  border-radius: 999px;
}

@keyframes riseIn {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes popCheck {
  0% {
    transform: scale(0.7);
  }
  65% {
    transform: scale(1.16);
  }
  100% {
    transform: scale(1);
  }
}

@keyframes dropdownReveal {
  from {
    opacity: 0;
    transform: translateY(-6px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes sheetSlideUp {
  from {
    opacity: 0;
    transform: translateY(28px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes gentleShake {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-5px); }
  40% { transform: translateX(5px); }
  60% { transform: translateX(-3px); }
  80% { transform: translateX(3px); }
}

@keyframes pulseLive {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.86); }
}

.anim-rise {
  animation: riseIn 0.46s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.anim-check {
  animation: popCheck 0.24s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.anim-dropdown {
  animation: dropdownReveal 0.18s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.anim-sheet {
  animation: sheetSlideUp 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.anim-shake {
  animation: gentleShake 0.35s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
}

.anim-live-dot {
  animation: pulseLive 2.2s ease-in-out infinite;
}

::view-transition-old(root),
::view-transition-new(root) {
  animation-duration: 0.32s;
  animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
}

@media (prefers-reduced-motion: reduce) {
  .anim-rise, .anim-check, .anim-dropdown, .anim-sheet, .anim-shake, .anim-live-dot {
    animation: none !important;
    opacity: 1 !important;
  }
}

.print-only-header {
  display: none;
}

/* =========================================================================
   3B. 20-POINT MOTION & MICRO-INTERACTION LIBRARY
   (Tilt, Number Pop, Text Swap, Confetti, Gooey FAB, Icon Swap, Success
   Check, Avatar Stack, Card Stack, Error Shake, Input Dissolve, Skeleton,
   Text Reveal, Shimmer Text, Organic Shimmer, Dropdown Morph, Toast Motion,
   Like Burst, Learn-More Hover, Checkbox Check + Strike Wipe)
   ========================================================================= */

/* #1: 3D Tilt Spotlight Sheen */
.tilt-card {
  position: relative;
  transform-style: preserve-3d;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1),
    border-color 0.22s ease,
    box-shadow 0.28s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}

.tilt-card::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  opacity: var(--glare-opacity, 0);
  background: radial-gradient(
    260px circle at var(--mx, 50%) var(--my, 50%),
    rgba(255, 255, 255, 0.16),
    transparent 65%
  );
  transition: opacity 0.28s ease;
  z-index: 2;
}

.tilt-inner {
  transform: translateZ(18px);
}

/* #2: Number Pop-In */
@keyframes numPopIn {
  0% {
    opacity: 0;
    transform: translateY(55%) scale(0.84);
    filter: blur(2px);
  }
  65% {
    opacity: 1;
    transform: translateY(-6%) scale(1.06);
    filter: blur(0);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
    filter: blur(0);
  }
}

.anim-num-pop {
  display: inline-block;
  animation: numPopIn 0.34s cubic-bezier(0.22, 1, 0.36, 1) both;
}

/* #3: Text State Swaps */
@keyframes textStateSwap {
  0% {
    opacity: 0;
    transform: translateY(7px);
    filter: blur(2px);
  }
  100% {
    opacity: 1;
    transform: translateY(0);
    filter: blur(0);
  }
}

.anim-text-swap {
  display: inline-block;
  animation: textStateSwap 0.24s cubic-bezier(0.22, 1, 0.36, 1) both;
}

/* #4: Confetti Burst */
@keyframes confettiFly {
  0% {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1) rotate(0deg);
  }
  65% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate3d(var(--dx), var(--dy), 0) scale(0.5) rotate(var(--rot));
  }
}

.confetti-piece {
  position: fixed;
  pointer-events: none;
  z-index: 80;
  border-radius: 3px;
  animation: confettiFly var(--dur, 820ms) cubic-bezier(0.16, 1, 0.3, 1) var(--delay, 0ms) forwards;
  will-change: transform, opacity;
}

/* #5: Gooey Plus Reveal */
.gooey-stage {
  filter: url(#gooey-fab-filter);
}

.gooey-orb {
  transition: transform 0.42s cubic-bezier(0.34, 1.56, 0.64, 1),
    opacity 0.28s ease;
  will-change: transform, opacity;
}

.gooey-label {
  transition: opacity 0.22s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

/* #6: Icon Swap */
.icon-swap-slot {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.icon-swap-item {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.34s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.24s ease;
}

.icon-swap-item.is-active {
  opacity: 1;
  transform: rotate(0deg) scale(1);
}

.icon-swap-item.is-hidden-cw {
  opacity: 0;
  transform: rotate(85deg) scale(0.45);
}

.icon-swap-item.is-hidden-ccw {
  opacity: 0;
  transform: rotate(-85deg) scale(0.45);
}

/* #7 & #20: Success Check + Checkbox Check + Expanding Ripple + Strike Wipe */
@keyframes drawCheckPath {
  0% {
    stroke-dashoffset: 24;
  }
  100% {
    stroke-dashoffset: 0;
  }
}

@keyframes checkboxRingRipple {
  0% {
    transform: scale(0.75);
    opacity: 0.72;
  }
  100% {
    transform: scale(2.15);
    opacity: 0;
  }
}

@keyframes checkboxBounce {
  0% { transform: scale(1); }
  28% { transform: scale(0.8); }
  66% { transform: scale(1.16); }
  100% { transform: scale(1); }
}

.anim-check-box {
  position: relative;
  transition: background-color 0.2s ease, border-color 0.2s ease, transform 0.16s ease;
}

.anim-check-box.just-checked {
  animation: checkboxBounce 0.38s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.anim-check-box.just-checked::after {
  content: '';
  position: absolute;
  inset: -2px;
  border-radius: 999px;
  border: 2px solid var(--mint);
  pointer-events: none;
  animation: checkboxRingRipple 0.56s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

.check-draw-path {
  stroke-dasharray: 24;
  stroke-dashoffset: 24;
  transition: stroke-dashoffset 0.28s cubic-bezier(0.22, 1, 0.36, 1) 0.04s;
}

.check-draw-path.is-checked {
  stroke-dashoffset: 0;
  animation: drawCheckPath 0.32s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

.strike-wipe {
  position: relative;
  display: inline-block;
  max-width: 100%;
}

.strike-wipe::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 52%;
  height: 1.5px;
  background-color: currentColor;
  opacity: 0.65;
  transform: scaleX(0);
  transform-origin: left center;
  transition: transform 0.34s cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}

.strike-wipe.is-done::after {
  transform: scaleX(1);
}

/* #8: Avatar Group Hover */
.avatar-group {
  display: flex;
  align-items: center;
}

.avatar-group-item {
  position: relative;
  margin-left: -9px;
  transition: margin-left 0.32s cubic-bezier(0.22, 1, 0.36, 1),
    transform 0.26s cubic-bezier(0.34, 1.56, 0.64, 1),
    z-index 0.1s;
}

.avatar-group-item:first-child {
  margin-left: 0;
}

.avatar-group:hover .avatar-group-item {
  margin-left: 4px;
}

.avatar-group:hover .avatar-group-item:first-child {
  margin-left: 0;
}

.avatar-group-item:hover {
  transform: translateY(-6px) scale(1.16);
  z-index: 25;
}

.avatar-group-tip {
  position: absolute;
  bottom: calc(100% + 9px);
  left: 50%;
  transform: translateX(-50%) translateY(6px) scale(0.92);
  opacity: 0;
  pointer-events: none;
  white-space: nowrap;
  transition: opacity 0.2s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.avatar-group-item:hover .avatar-group-tip {
  opacity: 1;
  transform: translateX(-50%) translateY(0) scale(1);
}

/* #9: Card Stack Hover */
.stack-deck {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 76px;
}

.stack-card {
  transition: transform 0.38s cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 0.32s ease,
    border-color 0.22s ease;
  will-change: transform;
}

.stack-card[data-idx='0'] {
  transform: translateX(0px) rotate(-3deg);
  z-index: 3;
}
.stack-card[data-idx='1'] {
  transform: translateX(-44px) translateY(3px) rotate(2deg) scale(0.96);
  z-index: 2;
}
.stack-card[data-idx='2'] {
  transform: translateX(-88px) translateY(6px) rotate(6deg) scale(0.92);
  z-index: 1;
}

.stack-deck:hover .stack-card[data-idx='0'],
.stack-deck:focus-within .stack-card[data-idx='0'] {
  transform: translateX(0px) rotate(0deg) scale(1);
}
.stack-deck:hover .stack-card[data-idx='1'],
.stack-deck:focus-within .stack-card[data-idx='1'] {
  transform: translateX(10px) translateY(0px) rotate(0deg) scale(1);
}
.stack-deck:hover .stack-card[data-idx='2'],
.stack-deck:focus-within .stack-card[data-idx='2'] {
  transform: translateX(20px) translateY(0px) rotate(0deg) scale(1);
}

.stack-deck:hover .stack-card:hover {
  transform: translateY(-6px) scale(1.04) !important;
  z-index: 10 !important;
}

@media (max-width: 639px) {
  .stack-card[data-idx='0'],
  .stack-card[data-idx='1'],
  .stack-card[data-idx='2'] {
    transform: none !important;
  }
}

/* #10: Enhanced Error State Shake */
@keyframes errorPulseShake {
  0%, 100% { transform: translateX(0); box-shadow: 0 0 0 0 rgba(224, 122, 116, 0); }
  18% { transform: translateX(-6px); box-shadow: 0 0 0 3px rgba(224, 122, 116, 0.32); }
  36% { transform: translateX(6px); }
  54% { transform: translateX(-4px); }
  72% { transform: translateX(4px); }
  88% { transform: translateX(-1px); }
}

.anim-shake {
  animation: errorPulseShake 0.42s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
}

/* #11: Input Clear with Dissolve */
@keyframes textDissolveOut {
  0% {
    opacity: 0.9;
    filter: blur(0px);
    transform: translateY(0) scale(1);
  }
  100% {
    opacity: 0;
    filter: blur(7px);
    transform: translateY(-7px) scale(0.97);
  }
}

.input-dissolve-ghost {
  animation: textDissolveOut 0.42s cubic-bezier(0.22, 1, 0.36, 1) forwards;
  pointer-events: none;
}

/* #12 & #15: Skeleton Loader + Organic Shimmer */
@keyframes organicShimmerWave {
  0% {
    background-position: -180% 50%;
  }
  100% {
    background-position: 180% 50%;
  }
}

.organic-shimmer {
  background-image: linear-gradient(
    112deg,
    transparent 20%,
    rgba(255, 255, 255, 0.07) 36%,
    rgba(198, 232, 188, 0.14) 48%,
    rgba(255, 255, 255, 0.06) 60%,
    transparent 76%
  );
  background-size: 240% 100%;
  animation: organicShimmerWave 5.4s ease-in-out infinite;
}

.dorm-shell:not(.is-dark) .organic-shimmer {
  background-image: linear-gradient(
    112deg,
    transparent 20%,
    rgba(255, 255, 255, 0.42) 38%,
    rgba(145, 206, 130, 0.22) 50%,
    rgba(255, 255, 255, 0.36) 62%,
    transparent 78%
  );
}

.skeleton-block {
  border-radius: 14px;
  background-color: var(--bg-input);
  background-image: linear-gradient(
    105deg,
    transparent 25%,
    rgba(255, 255, 255, 0.08) 48%,
    transparent 72%
  );
  background-size: 220% 100%;
  animation: organicShimmerWave 1.65s ease-in-out infinite;
}

.dorm-shell:not(.is-dark) .skeleton-block {
  background-image: linear-gradient(
    105deg,
    transparent 25%,
    rgba(255, 255, 255, 0.55) 48%,
    transparent 72%
  );
}

/* #13: Masked Text Reveal */
@keyframes maskedTextReveal {
  0% {
    opacity: 0;
    clip-path: inset(0 0 100% 0);
    transform: translateY(14px);
  }
  100% {
    opacity: 1;
    clip-path: inset(0 0 0% 0);
    transform: translateY(0);
  }
}

.anim-text-reveal {
  animation: maskedTextReveal 0.56s cubic-bezier(0.22, 1, 0.36, 1) both;
}

/* #14: Shimmer Text */
@keyframes textShimmerSweep {
  0% {
    background-position: -120% center;
  }
  100% {
    background-position: 220% center;
  }
}

.shimmer-text {
  background: linear-gradient(
    90deg,
    currentColor 0%,
    currentColor 38%,
    #FFFFFF 50%,
    currentColor 62%,
    currentColor 100%
  );
  background-size: 220% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: textShimmerSweep 4.8s ease-in-out infinite;
}

.dorm-shell:not(.is-dark) .shimmer-text-ribbon {
  background: linear-gradient(
    90deg,
    #DCECD6 0%,
    #DCECD6 36%,
    #FFFFFF 50%,
    #DCECD6 64%,
    #DCECD6 100%
  );
  background-size: 220% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: textShimmerSweep 4.8s ease-in-out infinite;
}

.dorm-shell.is-dark .shimmer-text-ribbon {
  background: linear-gradient(
    90deg,
    #121611 0%,
    #121611 36%,
    #4E7D44 50%,
    #121611 64%,
    #121611 100%
  );
  background-size: 220% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: textShimmerSweep 4.8s ease-in-out infinite;
}

/* #16: Dropdown Menu Morph (Open & Close) */
@keyframes dropdownMorphIn {
  0% {
    opacity: 0;
    transform: translateY(-10px) scale(0.86);
    clip-path: inset(0 0 85% 60% round 24px);
    filter: blur(4px);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
    clip-path: inset(0 0 0% 0% round 20px);
    filter: blur(0px);
  }
}

@keyframes dropdownMorphOut {
  0% {
    opacity: 1;
    transform: translateY(0) scale(1);
    clip-path: inset(0 0 0% 0% round 20px);
    filter: blur(0px);
  }
  100% {
    opacity: 0;
    transform: translateY(-8px) scale(0.88);
    clip-path: inset(0 0 85% 60% round 24px);
    filter: blur(3px);
  }
}

.anim-dropdown-in {
  transform-origin: top right;
  animation: dropdownMorphIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.anim-dropdown-out {
  transform-origin: top right;
  animation: dropdownMorphOut 0.19s cubic-bezier(0.4, 0, 1, 1) forwards;
  pointer-events: none;
}

/* #17: Toast Open / Close + Countdown Drain */
@keyframes toastEnter {
  0% {
    opacity: 0;
    transform: translateY(-18px) scale(0.92);
    filter: blur(4px);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
    filter: blur(0);
  }
}

@keyframes toastExit {
  0% {
    opacity: 1;
    transform: translateY(0) scale(1);
    filter: blur(0);
  }
  100% {
    opacity: 0;
    transform: translateY(-14px) scale(0.92);
    filter: blur(4px);
  }
}

@keyframes toastDrain {
  from { transform: scaleX(1); }
  to { transform: scaleX(0); }
}

.anim-toast-in {
  animation: toastEnter 0.32s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.anim-toast-out {
  animation: toastExit 0.24s cubic-bezier(0.4, 0, 1, 1) forwards;
  pointer-events: none;
}

.toast-timer-bar {
  transform-origin: left center;
  animation: toastDrain 4.6s linear forwards;
}

/* #18: Like Button Pop + Ring + Micro Burst */
@keyframes heartPop {
  0% { transform: scale(1); }
  25% { transform: scale(0.72); }
  62% { transform: scale(1.36); }
  100% { transform: scale(1); }
}

@keyframes likeRingBurst {
  0% {
    transform: scale(0.5);
    opacity: 0.9;
  }
  100% {
    transform: scale(2.1);
    opacity: 0;
  }
}

@keyframes likeDotFly {
  0% {
    opacity: 1;
    transform: translate(-50%, -50%) translate(0, 0) scale(1);
  }
  100% {
    opacity: 0;
    transform: translate(-50%, -50%) translate(var(--lx), var(--ly)) scale(0.2);
  }
}

.anim-heart-pop {
  animation: heartPop 0.42s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.like-ring {
  position: absolute;
  inset: -1px;
  border-radius: 999px;
  border: 1.5px solid #E07A74;
  pointer-events: none;
  animation: likeRingBurst 0.48s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

.like-dot {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 4px;
  height: 4px;
  border-radius: 999px;
  pointer-events: none;
  animation: likeDotFly 0.48s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

/* #19: Learn More Hover (Underline Wipe + Arrow Pass-Through) */
.learn-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.learn-link::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -2px;
  height: 1.5px;
  background-color: currentColor;
  transform: scaleX(0);
  transform-origin: left center;
  transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.learn-link:hover::after {
  transform: scaleX(1);
}

.learn-arrow-box {
  position: relative;
  display: inline-flex;
  width: 16px;
  height: 16px;
  overflow: hidden;
  align-items: center;
  justify-content: center;
}

.learn-arrow-primary,
.learn-arrow-secondary {
  position: absolute;
  transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
}

.learn-arrow-primary {
  transform: translateX(0);
}

.learn-arrow-secondary {
  transform: translateX(-18px);
}

.learn-link:hover .learn-arrow-primary {
  transform: translateX(18px);
}

.learn-link:hover .learn-arrow-secondary {
  transform: translateX(0);
}

/* #21: Instagram / iOS 26 Liquid Glass Collapsing Navigation Tab Bar */
.liquid-dock-rail {
  position: relative;
  width: 100%;
  height: 62px;
  pointer-events: none;
}

.liquid-dock-pill {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 62px;
  border-radius: 999px;
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px;
  background: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.72) 0%,
    rgba(232, 237, 229, 0.54) 100%
  );
  backdrop-filter: blur(28px) saturate(190%);
  -webkit-backdrop-filter: blur(28px) saturate(190%);
  border: 1px solid rgba(255, 255, 255, 0.72);
  box-shadow:
    inset 0 1.5px 1px rgba(255, 255, 255, 0.92),
    inset 0 -1px 1px rgba(23, 27, 22, 0.08),
    inset 0 0 0 0.5px rgba(23, 27, 22, 0.08),
    0 20px 44px -14px rgba(18, 26, 17, 0.28),
    0 4px 14px -4px rgba(18, 26, 17, 0.14);
  transition:
    width 0.52s cubic-bezier(0.32, 0.72, 0, 1),
    height 0.52s cubic-bezier(0.32, 0.72, 0, 1),
    left 0.52s cubic-bezier(0.32, 0.72, 0, 1),
    padding 0.44s cubic-bezier(0.32, 0.72, 0, 1),
    transform 0.26s cubic-bezier(0.34, 1.56, 0.64, 1),
    box-shadow 0.32s ease;
  will-change: width, height, left, transform;
}

.dorm-shell.is-dark .liquid-dock-pill {
  background: linear-gradient(
    180deg,
    rgba(42, 46, 42, 0.62) 0%,
    rgba(16, 18, 16, 0.54) 100%
  );
  border: 1px solid rgba(255, 255, 255, 0.22);
  box-shadow:
    inset 0 1.5px 1px rgba(255, 255, 255, 0.28),
    inset 0 -1.5px 2px rgba(255, 255, 255, 0.08),
    inset 0 0 18px rgba(255, 255, 255, 0.05),
    0 24px 52px -14px rgba(0, 0, 0, 0.78),
    0 6px 18px -4px rgba(0, 0, 0, 0.45);
}

/* Specular rim refraction mimicking liquid glass */
.liquid-dock-pill::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background:
    radial-gradient(120% 80% at 15% -15%, rgba(255, 255, 255, 0.42) 0%, transparent 55%),
    radial-gradient(90% 70% at 88% 118%, rgba(198, 232, 188, 0.24) 0%, transparent 60%);
  opacity: 0.72;
}

@media (min-width: 452px) {
  .liquid-dock-pill {
    left: calc(50% - 204px);
    width: 408px;
  }
}

.liquid-dock-pill.is-collapsed {
  left: 0 !important;
  width: 60px !important;
  height: 60px !important;
  padding: 0;
  justify-content: center;
  cursor: pointer;
}

.liquid-dock-pill.is-collapsed:hover {
  transform: scale(1.07);
}

.liquid-dock-pill.is-collapsed:active {
  transform: scale(0.94);
}

.liquid-dock-item {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1 1 0%;
  min-width: 0;
  height: 48px;
  border-radius: 999px;
  border: none;
  background: transparent;
  cursor: pointer;
  color: var(--ink-primary);
  transition:
    flex-grow 0.46s cubic-bezier(0.32, 0.72, 0, 1),
    flex-basis 0.46s cubic-bezier(0.32, 0.72, 0, 1),
    opacity 0.22s ease,
    transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1),
    filter 0.22s ease;
  -webkit-tap-highlight-color: transparent;
}

.liquid-dock-item:hover {
  transform: scale(1.08);
}

.liquid-dock-item:active {
  transform: scale(0.9);
}

.liquid-dock-pill.is-collapsed .liquid-dock-item:not(.is-active) {
  flex: 0 0 0px;
  width: 0;
  height: 0;
  padding: 0;
  margin: 0;
  opacity: 0;
  filter: blur(5px);
  transform: scale(0.42);
  pointer-events: none;
  overflow: hidden;
}

.liquid-dock-pill.is-collapsed .liquid-dock-item.is-active {
  flex: 1 0 60px;
  width: 60px;
  height: 60px;
}

/* Soft translucent pill halo behind the active icon (matches expanded IG bar) */
.liquid-active-bubble {
  position: absolute;
  inset: 0;
  border-radius: 999px;
  pointer-events: none;
  background: rgba(23, 27, 22, 0.11);
  border: 1px solid rgba(255, 255, 255, 0.55);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.68);
  opacity: 1;
  transform: scale(1);
  transition: opacity 0.24s ease, transform 0.34s cubic-bezier(0.22, 1, 0.36, 1);
}

.dorm-shell.is-dark .liquid-active-bubble {
  background: rgba(255, 255, 255, 0.15);
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22);
}

.liquid-dock-pill.is-collapsed .liquid-active-bubble {
  opacity: 0;
  transform: scale(0.76);
}

/* Circular progress arc wrapped around the collapsed floating orb */
.liquid-orb-ring {
  position: absolute;
  inset: -1px;
  width: calc(100% + 2px);
  height: calc(100% + 2px);
  pointer-events: none;
  opacity: 0;
  transform: rotate(-90deg) scale(0.86);
  transition: opacity 0.34s ease 0.14s, transform 0.44s cubic-bezier(0.22, 1, 0.36, 1) 0.1s;
}

.liquid-dock-pill.is-collapsed .liquid-orb-ring {
  opacity: 1;
  transform: rotate(-90deg) scale(1);
}

.liquid-dock-tip {
  position: absolute;
  bottom: calc(100% + 12px);
  left: 50%;
  transform: translateX(-50%) translateY(6px) scale(0.92);
  opacity: 0;
  pointer-events: none;
  white-space: nowrap;
  transition: opacity 0.18s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

.liquid-dock-pill.is-collapsed .liquid-dock-tip {
  left: 0;
  transform: translateX(0) translateY(6px) scale(0.92);
}

@media (hover: hover) and (pointer: fine) {
  .liquid-dock-item:hover .liquid-dock-tip {
    opacity: 1;
    transform: translateX(-50%) translateY(0) scale(1);
  }
  .liquid-dock-pill.is-collapsed:hover .liquid-dock-item.is-active .liquid-dock-tip {
    opacity: 1;
    transform: translateX(0) translateY(0) scale(1);
  }
}

.gooey-fab-wrap {
  transition: transform 0.5s cubic-bezier(0.32, 0.72, 0, 1);
}

@media (max-width: 639px) {
  .gooey-fab-wrap.is-dock-collapsed {
    transform: translateY(70px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .anim-rise, .anim-check, .anim-dropdown, .anim-dropdown-in, .anim-dropdown-out,
  .anim-toast-in, .anim-toast-out, .anim-sheet, .anim-shake, .anim-live-dot,
  .anim-num-pop, .anim-text-swap, .anim-text-reveal, .organic-shimmer,
  .skeleton-block, .shimmer-text, .shimmer-text-ribbon, .confetti-piece,
  .anim-heart-pop, .like-ring, .like-dot, .toast-timer-bar,
  .liquid-dock-pill, .liquid-dock-item, .liquid-active-bubble,
  .liquid-orb-ring, .gooey-fab-wrap {
    animation: none !important;
    transition: none !important;
    opacity: 1 !important;
  }
}

@media print {
  .no-print {
    display: none !important;
  }
  .print-only-header {
    display: block !important;
    margin-bottom: 18px;
    border-bottom: 2px solid #111;
    padding-bottom: 10px;
  }
  .dorm-shell {
    background: #FFFFFF !important;
    color: #111111 !important;
    --bg-surface: #FFFFFF;
    --bg-surface-strong: #F7F7F7;
    --ink-primary: #111111;
    --ink-secondary: #333333;
    --ink-muted: #555555;
    --border-hairline: #CCCCCC;
    --border-strong: #999999;
    --shadow-card: none;
    padding-bottom: 0 !important;
  }
  * {
    animation: none !important;
    transition: none !important;
    box-shadow: none !important;
  }
}
`;

/* =========================================================================
   4. INLINE SVG ICONS (Zero external icon dependencies)
   ========================================================================= */
function BrandMark() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="8" height="8" rx="2.2" fill="currentColor" opacity="0.92" />
      <rect x="13" y="3" width="8" height="8" rx="2.2" fill="currentColor" opacity="0.45" />
      <rect x="3" y="13" width="8" height="8" rx="2.2" fill="currentColor" opacity="0.45" />
      <path d="M14 19.5L17 16.5M17 16.5V19.5M17 16.5H14" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function TaskIcon({ task, size = 18 }) {
  if (task === 'buang sampah') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 6h18" />
        <path d="M8 6V4.5A1.5 1.5 0 0 1 9.5 3h5A1.5 1.5 0 0 1 16 4.5V6" />
        <path d="M19 6l-1 13.5a2 2 0 0 1-2 1.85H8a2 2 0 0 1-2-1.85L5 6" />
        <path d="M10 11v5M14 11v5" />
      </svg>
    );
  }
  if (task === 'cuci singki') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2.5C12 2.5 6 9.2 6 13.8A6 6 0 0 0 18 13.8C18 9.2 12 2.5 12 2.5Z" />
        <path d="M9.5 14.2a2.5 2.5 0 0 0 2.5 2.3" />
      </svg>
    );
  }
  if (task === 'kemas meja') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="5" width="18" height="4" rx="1.2" />
        <path d="M5 9v10M19 9v10M5 13h14" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 3l-8 8" />
      <path d="M5.5 14.5l4 4L14 14l-4-4-4.5 4.5z" />
      <path d="M3.5 20.5l3.5-3.5M7 21l2.5-2.5" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" />
    </svg>
  );
}

function ChevronDownIcon({ open }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{
        transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
        transition: 'transform 0.18s ease',
      }}
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function ArrowUpRightIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 17L17 7M9 7h8v8" />
    </svg>
  );
}

function ArrowUpIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 19V5M5 12l7-7 7 7" />
    </svg>
  );
}

function CheckIcon({ size = 12 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

function ChatBubbleIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function PrinterIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9V2h12v7" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="8" rx="1" />
    </svg>
  );
}

function CloseIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  );
}

function ArrowRightIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function HeartIcon({ filled, size = 13 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.2l7.8-7.7 1-1.1a5.5 5.5 0 0 0 0-7.8z" />
    </svg>
  );
}

function PlusIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function CalendarDotIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="3" />
      <path d="M16 2v4M8 2v4M3 10h18" />
      <circle cx="12" cy="16" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

/* Stroke-drawn SVG checkmark (#7 Success Check & #20 Checkbox Check) */
function AnimatedCheckSvg({ checked, size = 12 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 12.8L9.6 17.4L19 7.5"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`check-draw-path ${checked ? 'is-checked' : ''}`}
      />
    </svg>
  );
}

/* Liquid Glass Navigation Bar Icons (mirrors Instagram's filled/outline weight) */
function NavHomeIcon({ filled, size = 22 }) {
  if (filled) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12.7 2.8a1.1 1.1 0 0 0-1.4 0l-8 7A1.2 1.2 0 0 0 2.9 10.7v8.8A2.5 2.5 0 0 0 5.4 22h3.4a1.1 1.1 0 0 0 1.1-1.1v-5.2a2.1 2.1 0 0 1 4.2 0v5.2a1.1 1.1 0 0 0 1.1 1.1h3.4a2.5 2.5 0 0 0 2.5-2.5v-8.8a1.2 1.2 0 0 0-.4-.9l-8-7Z" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 10.6L12 3l9 7.6V19.5a1.5 1.5 0 0 1-1.5 1.5H15v-5.2a3 3 0 0 0-6 0V21H4.5A1.5 1.5 0 0 1 3 19.5v-8.9Z" />
    </svg>
  );
}

function NavAgendaIcon({ filled, size = 21 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={filled ? '2.25' : '2'} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect
        x="3.5"
        y="3.5"
        width="17"
        height="17"
        rx="5"
        fill={filled ? 'currentColor' : 'none'}
        fillOpacity={filled ? '0.16' : '0'}
      />
      <path d="M8 9h8M8 13h8M8 17h5" />
    </svg>
  );
}

function NavSendIcon({ filled, size = 21 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21.5 3.5L2.8 10.6c-.9.3-.8 1.6.1 1.9l7.1 2.2 2.2 7.1c.3.9 1.6 1 1.9.1L21.5 3.5Z" />
      {!filled && <path d="M10 14.7L21.2 3.8" />}
    </svg>
  );
}

function NavSearchIcon({ size = 21 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.15" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M20.5 20.5l-4.2-4.2" />
    </svg>
  );
}

/* #2: Number pop-in counter */
function AnimatedNumber({ value, className = '', suffix = '' }) {
  return (
    <span key={String(value)} className={`anim-num-pop tabular-nums ${className}`}>
      {value}
      {suffix}
    </span>
  );
}

/* #3: Text state cross-fade swap */
function TextSwap({ text, className = '' }) {
  return (
    <span key={text} className={`anim-text-swap ${className}`}>
      {text}
    </span>
  );
}

/* #4: Viewport-anchored confetti particle layer */
function ConfettiBurst({ pieces }) {
  if (!pieces.length) return null;
  return (
    <div aria-hidden="true" className="no-print pointer-events-none fixed inset-0 z-[80] overflow-hidden">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece"
          style={{
            left: `${p.x}px`,
            top: `${p.y}px`,
            width: `${p.w}px`,
            height: `${p.h}px`,
            backgroundColor: p.color,
            borderRadius: p.round ? '999px' : '2px',
            '--dx': `${p.dx}px`,
            '--dy': `${p.dy}px`,
            '--rot': `${p.rot}deg`,
            '--dur': `${p.dur}ms`,
            '--delay': `${p.delay}ms`,
          }}
        />
      ))}
    </div>
  );
}

/* #1: Pointer-tracked 3D Tilt Card with radial glare sheen */
function TiltBentoCard({ children, onClick, style, className = '' }) {
  const ref = useRef(null);

  function handleMove(e) {
    if (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches) {
      return;
    }
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rotY = (px - 0.5) * 14;
    const rotX = (0.5 - py) * 14;
    el.style.transform = `perspective(820px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-3px) scale(1.015)`;
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    el.style.setProperty('--glare-opacity', '1');
  }

  function handleLeave() {
    const el = ref.current;
    if (!el) return;
    el.style.transform = 'perspective(820px) rotateX(0deg) rotateY(0deg) translateY(0) scale(1)';
    el.style.setProperty('--glare-opacity', '0');
  }

  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`tilt-card ${className}`}
      style={style}
    >
      {children}
    </button>
  );
}

/* #8: Avatar Group Hover — overlapping housemate initials that fan on hover */
function AvatarGroup({
  rows,
  todayName,
  completedTasks,
  pinnedIdentity,
  onSelectMate,
  darkMode,
}) {
  return (
    <div className="avatar-group" aria-label="Housemate quick pins">
      {rows.map((row, idx) => {
        const chore = row.tasks[todayName] || '';
        const isDoneToday = chore
          ? Boolean(completedTasks[makeTaskKey(row.housemate, todayName)])
          : false;
        const isPinned = pinnedIdentity === row.housemate;
        const bg = AVATAR_SWATCHES[idx % AVATAR_SWATCHES.length];

        return (
          <button
            key={row.housemate}
            type="button"
            onClick={() => onSelectMate(row.housemate)}
            className="avatar-group-item flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-bold cursor-pointer"
            style={{
              backgroundColor: bg,
              color: '#141813',
              border: `2px solid ${
                isPinned || isDoneToday
                  ? darkMode
                    ? '#C6E8BC'
                    : '#181B18'
                  : darkMode
                  ? '#181B18'
                  : '#E7EBE4'
              }`,
              boxShadow: isPinned ? '0 0 0 2px var(--mint)' : 'none',
            }}
            aria-label={`Pin ${row.housemate}`}
          >
            <span>{getInitials(row.housemate)}</span>
            {chore && (
              <span
                className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full"
                style={{
                  backgroundColor: isDoneToday ? '#56C348' : '#E07A74',
                  border: `1.5px solid ${darkMode ? '#181B18' : '#E7EBE4'}`,
                }}
              />
            )}
            <span
              className="avatar-group-tip z-40 rounded-lg px-2 py-1 text-[10px] font-semibold"
              style={{
                backgroundColor: darkMode ? '#101310' : '#181B18',
                color: '#EEF2EB',
                border: '1px solid rgba(255,255,255,0.12)',
                boxShadow: 'var(--shadow-float)',
              }}
            >
              {row.housemate}
              {chore ? ` · ${isDoneToday ? 'Done' : chore}` : ' · Day off'}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* #9: Card Stack Hover — upcoming 3-day mini deck that fans open on hover */
function DayCardStack({ selectedDay, todayName, completedTasks, onSelectDay, darkMode }) {
  const startIdx = DAYS.indexOf(selectedDay);
  const nextDays = [1, 2, 3].map((offset) => DAYS[(startIdx + offset) % DAYS.length]);

  return (
    <div className="flex flex-col gap-1.5 sm:items-end">
      <span
        className="font-mono-meta text-[9px] uppercase"
        style={{ color: 'var(--ink-muted)' }}
      >
        Up Next (Hover Stack)
      </span>
      <div className="stack-deck gap-2 sm:gap-0">
        {nextDays.map((day, idx) => {
          const total = FIXED_SCHEDULE.filter((r) => Boolean(r.tasks[day])).length;
          const done = FIXED_SCHEDULE.filter(
            (r) => r.tasks[day] && completedTasks[makeTaskKey(r.housemate, day)]
          ).length;
          const pct = total ? Math.round((done / total) * 100) : 0;
          const isToday = day === todayName;
          return (
            <button
              key={day}
              type="button"
              data-idx={idx}
              onClick={() => onSelectDay(day)}
              className="stack-card flex w-[84px] flex-col items-start rounded-2xl px-2.5 py-2 text-left cursor-pointer"
              style={{
                backgroundColor: darkMode ? '#222722' : '#F2F5F0',
                border: `1px solid ${isToday ? 'var(--mint)' : 'var(--border-strong)'}`,
                boxShadow: 'var(--shadow-card)',
              }}
            >
              <span
                className="font-mono-meta text-[9px] font-semibold uppercase"
                style={{ color: isToday ? (darkMode ? 'var(--mint)' : '#2B6222') : 'var(--ink-secondary)' }}
              >
                {day.slice(0, 3)}
              </span>
              <span
                className="mt-0.5 text-sm font-bold tabular-nums leading-none"
                style={{ color: 'var(--ink-primary)' }}
              >
                {done}/{total}
              </span>
              <div
                className="mt-1.5 h-1 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--border-hairline)' }}
              >
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: pct === 100 ? '#76D367' : 'var(--mint)',
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* #18: Like Button with Heart Pop, Ring Burst & Micro Particle Dots */
function LikeButton({ liked, count, onToggle, label = 'Like', subtle = false }) {
  const [burstTick, setBurstTick] = useState(0);

  function handleClick(e) {
    e.stopPropagation();
    if (!liked) {
      setBurstTick((t) => t + 1);
    }
    onToggle();
  }

  const dots = [
    { lx: '-14px', ly: '-12px', color: '#E07A74' },
    { lx: '14px', ly: '-11px', color: '#C6E8BC' },
    { lx: '17px', ly: '3px', color: '#F0CFA0' },
    { lx: '-16px', ly: '4px', color: '#8AD4E3' },
    { lx: '0px', ly: '-17px', color: '#E07A74' },
  ];

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={`${liked ? 'Unlike' : 'Like'} ${label}`}
      aria-pressed={liked}
      className="relative inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer"
      style={{
        backgroundColor: liked
          ? 'rgba(224, 122, 116, 0.16)'
          : subtle
          ? 'rgba(255, 255, 255, 0.05)'
          : 'var(--bg-input)',
        color: liked ? '#E07A74' : subtle ? '#9BA698' : 'var(--ink-secondary)',
        border: `1px solid ${
          liked ? 'rgba(224, 122, 116, 0.35)' : subtle ? 'rgba(255,255,255,0.08)' : 'var(--border-hairline)'
        }`,
      }}
    >
      <span className="relative inline-flex items-center justify-center">
        {burstTick > 0 && liked && (
          <span
            key={burstTick}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
          >
            <span className="like-ring" />
            {dots.map((d, i) => (
              <span
                key={i}
                className="like-dot"
                style={{
                  backgroundColor: d.color,
                  '--lx': d.lx,
                  '--ly': d.ly,
                }}
              />
            ))}
          </span>
        )}
        <span key={liked ? `on-${burstTick}` : 'off'} className={liked && burstTick > 0 ? 'anim-heart-pop' : ''}>
          <HeartIcon filled={liked} size={12} />
        </span>
      </span>
      <AnimatedNumber value={count} className="font-mono-meta text-[10px]" />
    </button>
  );
}

/* #5: Gooey Plus Reveal Floating Quick-Action Menu */
function GooeyQuickMenu({
  open,
  onToggle,
  onJumpToday,
  onOpenSwap,
  onPrint,
  darkMode,
  navCollapsed,
}) {
  const actions = [
    {
      label: 'Jump Today',
      dy: -60,
      onClick: onJumpToday,
      icon: <CalendarDotIcon size={16} />,
      delay: '0ms',
    },
    {
      label: 'Swap Chat',
      dy: -116,
      onClick: onOpenSwap,
      icon: <ChatBubbleIcon size={16} />,
      delay: '45ms',
    },
    {
      label: 'Print Roster',
      dy: -172,
      onClick: onPrint,
      icon: <PrinterIcon size={15} />,
      delay: '90ms',
    },
  ];

  return (
    <div
      className={`no-print gooey-fab-wrap fixed bottom-[86px] right-4 z-40 sm:bottom-5 sm:right-6 ${
        navCollapsed ? 'is-dock-collapsed' : ''
      }`}
    >
      <div className="relative h-12 w-12">
        {/* Gooey metaball layer */}
        <div className="gooey-stage relative h-12 w-12">
          {actions.map((act) => (
            <button
              key={act.label}
              type="button"
              tabIndex={open ? 0 : -1}
              aria-label={act.label}
              onClick={() => {
                onToggle(false);
                act.onClick();
              }}
              className="gooey-orb absolute inset-0 m-auto flex h-11 w-11 items-center justify-center rounded-full cursor-pointer"
              style={{
                backgroundColor: darkMode ? '#C6E8BC' : '#181B18',
                color: darkMode ? '#121611' : '#DCECD6',
                transform: open ? `translateY(${act.dy}px) scale(1)` : 'translateY(0px) scale(0.4)',
                opacity: open ? 1 : 0,
                pointerEvents: open ? 'auto' : 'none',
                transitionDelay: act.delay,
              }}
            >
              {act.icon}
            </button>
          ))}

          {/* Main + Trigger Orb */}
          <button
            type="button"
            onClick={() => onToggle(!open)}
            aria-label={open ? 'Close quick actions' : 'Open quick actions'}
            aria-expanded={open}
            className="absolute inset-0 flex h-12 w-12 items-center justify-center rounded-full shadow-lg cursor-pointer"
            style={{
              backgroundColor: 'var(--mint)',
              color: 'var(--mint-ink)',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                transform: open ? 'rotate(135deg)' : 'rotate(0deg)',
                transition: 'transform 0.32s cubic-bezier(0.34, 1.56, 0.64, 1)',
              }}
            >
              <PlusIcon size={21} />
            </span>
          </button>
        </div>

        {/* Crisp tooltip labels outside the SVG filter so text remains razor sharp */}
        {actions.map((act) => (
          <span
            key={`${act.label}-lbl`}
            className="gooey-label font-mono-meta pointer-events-none absolute right-14 top-1/2 whitespace-nowrap rounded-full px-2.5 py-1 text-[9px] font-semibold uppercase"
            style={{
              backgroundColor: darkMode ? '#1B1F1B' : '#181B18',
              color: '#EEF2EB',
              border: '1px solid rgba(255,255,255,0.12)',
              opacity: open ? 1 : 0,
              transform: open
                ? `translateY(calc(-50% + ${act.dy}px)) translateX(0)`
                : `translateY(calc(-50% + ${act.dy + 12}px)) translateX(8px)`,
              transitionDelay: act.delay,
            }}
          >
            {act.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/* #12: Smooth Organic-Shimmer Skeleton Card Placeholder */
function ScheduleSkeleton() {
  return (
    <div className="p-5 space-y-3" aria-busy="true" aria-label="Loading schedule">
      <div className="flex items-center justify-between">
        <div className="skeleton-block h-5 w-36" />
        <div className="skeleton-block h-5 w-16 rounded-full" />
      </div>
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="grid grid-cols-5 gap-2.5">
          <div className="skeleton-block h-10 col-span-2" />
          <div className="skeleton-block h-10" />
          <div className="skeleton-block h-10" />
          <div className="skeleton-block h-10" />
        </div>
      ))}
    </div>
  );
}

/* =========================================================================
   5. REUSABLE CHAT PANEL COMPONENT
   Shared cleanly between the docked desktop sidebar & mobile slide-up sheet.
   ========================================================================= */
function ChatPanel({
  darkMode,
  messages,
  chatLoading,
  user,
  authLoading,
  isChatLocked,
  draft,
  setDraft,
  sending,
  sendSuccess,
  composerShake,
  chatError,
  likesMap,
  onToggleLike,
  handleSendMessage,
  handleLockedComposerClick,
  handleGoogleLogin,
  handleLogout,
  chatEndRef,
  composerInputRef,
  onCloseMobile,
}) {
  return (
    <div className="bento-card flex h-full flex-col rounded-[24px] p-5 sm:p-6">
      {/* Header */}
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="font-mono-meta text-[10px] uppercase"
              style={{ color: 'var(--ink-muted)' }}
            >
              (HOUSEMATE CHAT)
            </span>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono-meta text-[9px] uppercase"
              style={{
                backgroundColor: isChatLocked
                  ? 'var(--warn-soft)'
                  : 'var(--mint-soft)',
                color: isChatLocked
                  ? 'var(--warn-ink)'
                  : darkMode
                  ? 'var(--mint)'
                  : '#2E6225',
                border: `1px solid ${
                  isChatLocked ? 'var(--warn-border)' : 'var(--mint-ring)'
                }`,
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full anim-live-dot"
                style={{
                  backgroundColor: isChatLocked ? '#DBAF5E' : '#63B855',
                }}
              />
              <TextSwap text={isChatLocked ? 'Read-Only' : 'Live Sync'} />
            </span>
          </div>
          <h2
            className="mt-1.5 text-xl font-bold tracking-tight anim-text-reveal"
            style={{ color: 'var(--ink-primary)' }}
          >
            Coordinate swaps
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {isFirebaseConfigured && !authLoading && user && (
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-full px-3 py-1.5 text-[11px] font-semibold transition-opacity hover:opacity-80 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-input)',
                color: 'var(--ink-secondary)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              Sign out
            </button>
          )}
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close chat drawer"
              className="flex h-9 w-9 items-center justify-center rounded-full cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-input)',
                color: 'var(--ink-primary)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <CloseIcon />
            </button>
          )}
        </div>
      </div>

      {/* Signed-in identity row */}
      {isFirebaseConfigured && !authLoading && user && (
        <div
          className="mb-3 flex items-center gap-2 rounded-xl px-3 py-2 text-xs anim-rise"
          style={{
            backgroundColor: 'var(--bg-surface-strong)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: '#66BE58' }}
          />
          <span
            className="truncate font-semibold"
            style={{ color: 'var(--ink-primary)' }}
          >
            {user.displayName || user.email}
          </span>
          <span
            className="ml-auto font-mono-meta text-[9px] uppercase"
            style={{ color: 'var(--ink-muted)' }}
          >
            Google
          </span>
        </div>
      )}

      {/* Error banner (scoped only to chat) */}
      {chatError && (
        <div
          className="mb-3 rounded-xl px-3.5 py-2.5 text-xs font-medium anim-shake"
          style={{
            backgroundColor: 'var(--danger-soft)',
            color: 'var(--danger-ink)',
            border: '1px solid var(--danger-border)',
          }}
        >
          {chatError}
        </div>
      )}

      {/* Message stream */}
      <div
        className="subtle-scroll mb-4 flex min-h-[240px] flex-1 flex-col gap-2.5 overflow-y-auto rounded-[18px] p-3.5 lg:max-h-[410px]"
        style={{
          backgroundColor: 'var(--bg-surface-dark-inset)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        {chatLoading ? (
          <div className="space-y-3 py-2">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="skeleton-block h-16 w-full"
                style={{ opacity: 0.7 - i * 0.14 }}
              />
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
            <span
              className="mb-2 flex h-10 w-10 items-center justify-center rounded-full"
              style={{
                backgroundColor: 'rgba(255,255,255,0.06)',
                color: '#9BA698',
              }}
            >
              <ChatBubbleIcon size={18} />
            </span>
            <p className="text-sm font-medium text-[#E8EDE5]">Thread is quiet</p>
            <p className="mt-1 text-xs text-[#7D877A]">
              Drop a message about chore swaps or supplies.
            </p>
          </div>
        ) : (
          messages.map((m, idx) => {
            const isOwn =
              user &&
              ((m.senderEmail && user.email && m.senderEmail === user.email) ||
                m.senderName === user.displayName);
            const likeState = likesMap[m.id] || { liked: false, count: 0 };

            return (
              <div
                key={m.id}
                style={{
                  animationDelay: `${Math.min(idx * 25, 160)}ms`,
                  backgroundColor: isOwn
                    ? 'rgba(198, 232, 188, 0.14)'
                    : 'rgba(255, 255, 255, 0.05)',
                  border: `1px solid ${
                    isOwn
                      ? 'rgba(198, 232, 188, 0.28)'
                      : 'rgba(255, 255, 255, 0.07)'
                  }`,
                }}
                className="anim-rise rounded-2xl px-3.5 py-2.5 transition-colors hover:border-[#C6E8BC]/30"
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span
                    className="truncate text-[11px] font-semibold"
                    style={{
                      color: isOwn ? '#C6E8BC' : '#DCE3D8',
                    }}
                  >
                    {m.senderName}
                  </span>
                  <span className="font-mono-meta shrink-0 text-[9px] tabular-nums text-[#7C8679]">
                    {m.createdAtLabel}
                  </span>
                </div>
                <p className="break-words text-[13px] leading-relaxed text-[#E7ECE4]">
                  {m.text}
                </p>
                <div className="mt-2 flex justify-end">
                  <LikeButton
                    subtle
                    liked={likeState.liked}
                    count={likeState.count}
                    label={`message from ${m.senderName}`}
                    onToggle={() => onToggleLike(m.id)}
                  />
                </div>
              </div>
            );
          })
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Quick reply suggestions (only when signed in & unlocked) */}
      {!isChatLocked && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {QUICK_CHAT_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setDraft(chip)}
              className="rounded-full px-2.5 py-1 text-[11px] font-medium transition-all hover:-translate-y-0.5 hover:opacity-95 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-input)',
                color: 'var(--ink-secondary)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              {chip}
            </button>
          ))}
        </div>
      )}

      {/* Composer styled like Addifico contact box */}
      <form
        onSubmit={handleSendMessage}
        onClick={isChatLocked ? handleLockedComposerClick : undefined}
        className={`flex flex-col gap-2.5 rounded-2xl ${composerShake ? 'anim-shake' : ''}`}
      >
        <textarea
          ref={composerInputRef}
          rows={2}
          disabled={isChatLocked}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSendMessage(e);
            }
          }}
          placeholder={
            isChatLocked
              ? 'Sign in with Google to send messages...'
              : 'Write a message... (Enter to send)'
          }
          className="w-full resize-none rounded-2xl px-4 py-3 text-sm focus:outline-none disabled:cursor-not-allowed transition-shadow focus:ring-2 focus:ring-[#C6E8BC]/35"
          style={{
            backgroundColor: 'var(--bg-input)',
            color: 'var(--ink-primary)',
            border: '1px solid var(--border-hairline)',
          }}
        />

        {isChatLocked ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleGoogleLogin();
            }}
            className="mint-pill-btn flex min-h-11 w-full items-center justify-center gap-2.5 rounded-full px-5 py-2.5 text-sm font-semibold cursor-pointer"
          >
            <span>Sign in with Google to post</span>
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: 'var(--mint-ink)' }}
            />
          </button>
        ) : (
          <button
            type="submit"
            disabled={sending}
            className="mint-pill-btn flex min-h-11 w-full items-center justify-center gap-2.5 rounded-full px-5 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
          >
            <TextSwap
              text={
                sending
                  ? 'Sending...'
                  : sendSuccess
                  ? 'Message Sent'
                  : 'Send Message'
              }
            />
            <span className="icon-swap-slot h-4 w-4">
              <span
                className={`icon-swap-item ${
                  sendSuccess ? 'is-hidden-cw' : 'is-active'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: 'var(--mint-ink)' }}
                />
              </span>
              <span
                className={`icon-swap-item ${
                  sendSuccess ? 'is-active' : 'is-hidden-ccw'
                }`}
              >
                <AnimatedCheckSvg checked={sendSuccess} size={14} />
              </span>
            </span>
          </button>
        )}
      </form>
    </div>
  );
}

/* =========================================================================
   6. MAIN APPLICATION
   ========================================================================= */
export default function App() {
  const todayName = getTodayDayName();

  // Default to Dark Mode matching Addifico reference; persisted safely
  const [darkMode, setDarkMode] = useState(() => {
    const saved = safeStorageGet('dorm_dark_mode');
    return saved === null ? true : saved === 'true';
  });

  // Pinned identity ("Who am I?") so users immediately see their duties
  const [pinnedIdentity, setPinnedIdentity] = useState(() =>
    safeStorageGet('dorm_pinned_identity', '')
  );

  // Unified filters & navigation state
  const [selectedDay, setSelectedDay] = useState(todayName);
  const [activeTaskFilter, setActiveTaskFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dissolvingQuery, setDissolvingQuery] = useState('');
  const [identityDropdownOpen, setIdentityDropdownOpen] = useState(false);
  const [identityClosing, setIdentityClosing] = useState(false);

  // Smooth motion states (skeleton boot, confetti, ripple check, gooey FAB, likes)
  const [booting, setBooting] = useState(true);
  const [gooeyOpen, setGooeyOpen] = useState(false);
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [confettiPieces, setConfettiPieces] = useState([]);
  const [justCheckedKey, setJustCheckedKey] = useState('');
  const [sendSuccess, setSendSuccess] = useState(false);
  const [likesMap, setLikesMap] = useState(() =>
    getSafeStorageJson(LIKE_STORAGE_KEY, {
      'welcome-1': { liked: false, count: 3 },
    })
  );
  const [dayCheers, setDayCheers] = useState(() =>
    getSafeStorageJson(CHEER_STORAGE_KEY, {})
  );

  // Adaptive default view: Agenda on mobile, Matrix on desktop
  const [viewMode, setViewMode] = useState(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 860) {
      return 'agenda';
    }
    return 'matrix';
  });

  // Mobile chat sheet drawer toggle
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [unreadMobileCount, setUnreadMobileCount] = useState(0);
  const lastSeenMsgCountRef = useRef(0);
  const [soundOn, setSoundOn] = useState(() => {
    const saved = safeStorageGet('dorm_sound_on');
    return saved === null ? true : saved === 'true';
  });
  const soundOnRef = useRef(soundOn);
  const prevTasksMapRef = useRef(null);
  const initialChatLoadedRef = useRef(false);

  useEffect(() => {
    soundOnRef.current = soundOn;
    safeStorageSet('dorm_sound_on', String(soundOn));
  }, [soundOn]);

  // Two-step destructive action guard (replaces native confirm())
  const [confirmingReset, setConfirmingReset] = useState(false);

  // Toast feedback (routes ALL errors — tasks, reset, auth, chat — visibly)
  const [toast, setToast] = useState(null);
  const [toastClosing, setToastClosing] = useState(false);
  const toastTimerRef = useRef(null);
  const toastExitRef = useRef(null);
  const dropdownExitRef = useRef(null);
  const dissolveTimerRef = useRef(null);
  const checkTimerRef = useRef(null);
  const sendSuccessRef = useRef(null);
  const confettiTimersRef = useRef([]);

  // Completed tasks map: { "danee__Monday": { doneBy, task, day } }
  const [completedTasks, setCompletedTasks] = useState(() => {
    const saved = getSafeStorageJson('dorm_completed_tasks', {});
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  });
  const [togglingKey, setTogglingKey] = useState('');
  const [resettingWeek, setResettingWeek] = useState(false);

  // Auth & live chat state
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(isFirebaseConfigured);
  const [messages, setMessages] = useState([
    {
      id: 'welcome-1',
      senderName: 'Dorm Board',
      senderEmail: 'dorm@local',
      text: 'Fixed weekly schedule is active. Anyone can read chat; sign in with Google to post.',
      createdAtLabel: 'PINNED',
    },
  ]);
  const [draft, setDraft] = useState('');
  const [chatError, setChatError] = useState('');
  const [sending, setSending] = useState(false);

  // Subtle shake when signed-out user taps locked composer or hits chat error
  const [composerShake, setComposerShake] = useState(false);
  const shakeTimerRef = useRef(null);

  // Layout & scroll refs
  const dropdownRef = useRef(null);
  const chatSectionRef = useRef(null);
  const scheduleSectionRef = useRef(null);
  const searchInputRef = useRef(null);
  const lastScrollYRef = useRef(0);
  const manualExpandUntilRef = useRef(0);
  const navHoveredRef = useRef(false);
  const desktopChatEndRef = useRef(null);
  const mobileChatEndRef = useRef(null);
  const desktopComposerRef = useRef(null);
  const mobileComposerRef = useRef(null);

  function dismissToast() {
    if (!toast || toastClosing) return;
    setToastClosing(true);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    if (toastExitRef.current) clearTimeout(toastExitRef.current);
    toastExitRef.current = setTimeout(() => {
      setToast(null);
      setToastClosing(false);
    }, 240);
  }

  function showToast(message, { showSignIn = false, tone = 'info' } = {}) {
    if (toastExitRef.current) clearTimeout(toastExitRef.current);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastClosing(false);
    setToast({ id: Date.now(), message, showSignIn, tone });
    toastTimerRef.current = setTimeout(() => dismissToast(), 4600);
  }

  function closeIdentityDropdown() {
    if (!identityDropdownOpen || identityClosing) return;
    setIdentityClosing(true);
    if (dropdownExitRef.current) clearTimeout(dropdownExitRef.current);
    dropdownExitRef.current = setTimeout(() => {
      setIdentityDropdownOpen(false);
      setIdentityClosing(false);
    }, 190);
  }

  function toggleIdentityDropdown() {
    if (identityDropdownOpen && !identityClosing) {
      closeIdentityDropdown();
    } else {
      if (dropdownExitRef.current) clearTimeout(dropdownExitRef.current);
      setIdentityClosing(false);
      setIdentityDropdownOpen(true);
    }
  }

  function handleClearSearch() {
    if (!searchQuery) return;
    setDissolvingQuery(searchQuery);
    setSearchQuery('');
    if (dissolveTimerRef.current) clearTimeout(dissolveTimerRef.current);
    dissolveTimerRef.current = setTimeout(() => setDissolvingQuery(''), 440);
  }

  function spawnConfetti(originX, originY, count = 18, palette = null) {
    const colors = palette || ['#C6E8BC', '#8AD4E3', '#BAC4F5', '#F0CFA0', '#F4A6A1', '#EEF2EB'];
    const batchId = Date.now() + Math.random();
    const x = typeof originX === 'number' ? originX : window.innerWidth / 2;
    const y = typeof originY === 'number' ? originY : window.innerHeight * 0.35;

    const newPieces = Array.from({ length: count }, (_, idx) => {
      const angle = (Math.PI * 2 * idx) / count + (Math.random() - 0.5) * 0.55;
      const dist = 62 + Math.random() * 115;
      return {
        id: `${batchId}-${idx}`,
        x,
        y,
        w: 5 + Math.random() * 6,
        h: 4 + Math.random() * 6,
        round: Math.random() > 0.55,
        color: colors[idx % colors.length],
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist - 42,
        rot: (Math.random() - 0.5) * 520,
        dur: 680 + Math.random() * 380,
        delay: Math.random() * 65,
      };
    });

    setConfettiPieces((prev) => [...prev, ...newPieces]);
    const t = setTimeout(() => {
      const ids = new Set(newPieces.map((p) => p.id));
      setConfettiPieces((prev) => prev.filter((p) => !ids.has(p.id)));
    }, 1150);
    confettiTimersRef.current.push(t);
  }

  function toggleMessageLike(msgId) {
    setLikesMap((prev) => {
      const current = prev[msgId] || { liked: false, count: 0 };
      const nextLiked = !current.liked;
      return {
        ...prev,
        [msgId]: {
          liked: nextLiked,
          count: Math.max(0, current.count + (nextLiked ? 1 : -1)),
        },
      };
    });
  }

  function toggleDayCheer(day) {
    setDayCheers((prev) => {
      const current = prev[day] || { liked: false, count: 0 };
      const nextLiked = !current.liked;
      return {
        ...prev,
        [day]: {
          liked: nextLiked,
          count: Math.max(0, current.count + (nextLiked ? 1 : -1)),
        },
      };
    });
  }

  function triggerComposerShake() {
    setComposerShake(false);
    if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    requestAnimationFrame(() => {
      setComposerShake(true);
      shakeTimerRef.current = setTimeout(() => setComposerShake(false), 360);
    });
  }

  // Persist theme & sync root dark class
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    safeStorageSet('dorm_dark_mode', String(darkMode));
  }, [darkMode]);

  useEffect(() => {
    safeStorageSet(LIKE_STORAGE_KEY, JSON.stringify(likesMap));
  }, [likesMap]);

  useEffect(() => {
    safeStorageSet(CHEER_STORAGE_KEY, JSON.stringify(dayCheers));
  }, [dayCheers]);

  // Brief organic-shimmer skeleton reveal on initial load (#12)
  useEffect(() => {
    const t = setTimeout(() => setBooting(false), 420);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    safeStorageSet('dorm_pinned_identity', pinnedIdentity);
  }, [pinnedIdentity]);

  useEffect(() => {
    safeStorageSet('dorm_completed_tasks', JSON.stringify(completedTasks));
  }, [completedTasks]);

  // Close dropdown/drawer on outside click or Escape key
  useEffect(() => {
    function handleOutsideClick(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        closeIdentityDropdown();
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        closeIdentityDropdown();
        setMobileChatOpen(false);
        setConfirmingReset(false);
        setGooeyOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  });

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (toastExitRef.current) clearTimeout(toastExitRef.current);
      if (dropdownExitRef.current) clearTimeout(dropdownExitRef.current);
      if (dissolveTimerRef.current) clearTimeout(dissolveTimerRef.current);
      if (checkTimerRef.current) clearTimeout(checkTimerRef.current);
      if (sendSuccessRef.current) clearTimeout(sendSuccessRef.current);
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
      confettiTimersRef.current.forEach((t) => clearTimeout(t));
    };
  }, []);

  // Auth listener
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  // Real-time task completion listener (errors go to toast!)
  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    const unsub = onSnapshot(
      collection(db, 'dorm_task_completions'),
      (snapshot) => {
        const nextMap = {};
        snapshot.docs.forEach((d) => {
          const data = d.data();
          nextMap[d.id] = {
            doneBy: data.doneBy || 'Housemate',
            task: data.task || '',
            day: data.day || '',
          };
        });

        if (prevTasksMapRef.current) {
          snapshot.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const d = change.doc.data();
              const who = d.doneBy || 'Someone';
              if (soundOnRef.current) playNotifySound('check');
              showToast(`${who} ticked ${d.task || 'a chore'} (${d.day || ''})`, {
                tone: 'success',
              });
            } else if (change.type === 'removed') {
              const d = change.doc.data();
              if (soundOnRef.current) playNotifySound('uncheck');
              showToast(`Unchecked: ${d.task || 'chore'} (${d.day || ''})`, {
                tone: 'info',
              });
            }
          });
        }

        prevTasksMapRef.current = nextMap;
        setCompletedTasks(nextMap);
      },
      (err) => {
        showToast(err.message || 'Unable to sync task checkmarks right now.', {
          tone: 'warn',
        });
      }
    );
    return () => unsub();
  }, []);

  // Real-time chat messages listener
  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    const q = query(
      collection(db, 'dorm_chat_messages'),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => {
          const data = d.data();
          const ts = data.createdAt?.toDate ? data.createdAt.toDate() : null;
          return {
            id: d.id,
            senderName: data.senderName || 'Housemate',
            senderEmail: data.senderEmail || '',
            text: data.text || '',
            createdAtLabel: ts
              ? ts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : 'NOW',
          };
        });

        if (initialChatLoadedRef.current) {
          snapshot.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const d = change.doc.data();
              const isSelf =
                user?.email && d.senderEmail && d.senderEmail === user.email;
              if (!isSelf) {
                if (soundOnRef.current) playNotifySound('msg');
                const preview = (d.text || '').slice(0, 48);
                showToast(`${d.senderName || 'Housemate'}: ${preview}`, {
                  tone: 'info',
                });
              }
            }
          });
        } else {
          initialChatLoadedRef.current = true;
        }

        setMessages(list);
        setChatError('');
        if (!mobileChatOpen && lastSeenMsgCountRef.current > 0 && list.length > lastSeenMsgCountRef.current) {
          setUnreadMobileCount((prev) => prev + (list.length - lastSeenMsgCountRef.current));
        }
        lastSeenMsgCountRef.current = list.length;
      },
      (err) => {
        setChatError(err.message || 'Unable to load chat messages.');
      }
    );
    return () => unsub();
  }, [mobileChatOpen, user?.email]);

  // Auto-scroll chat panels on new message
  useEffect(() => {
    desktopChatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    if (mobileChatOpen) {
      mobileChatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages.length, mobileChatOpen]);

  // #21: Smoothly collapse/expand the Liquid Glass navigation bar on scroll
  useEffect(() => {
    lastScrollYRef.current = window.scrollY || 0;
    let ticking = false;

    function handleScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const y = window.scrollY || 0;
        const delta = y - lastScrollYRef.current;
        const nearBottom =
          document.documentElement.scrollHeight - (window.innerHeight + y) < 56;

        if (
          y < 64 ||
          nearBottom ||
          mobileChatOpen ||
          navHoveredRef.current ||
          Date.now() < manualExpandUntilRef.current
        ) {
          setNavCollapsed(false);
          lastScrollYRef.current = y;
        } else if (delta > 12 && y > 100) {
          setNavCollapsed(true);
          lastScrollYRef.current = y;
        } else if (delta < -12) {
          setNavCollapsed(false);
          lastScrollYRef.current = y;
        }

        ticking = false;
      });
    }

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [mobileChatOpen]);

  function expandFloatingNav() {
    manualExpandUntilRef.current = Date.now() + 1800;
    setNavCollapsed(false);
  }

  // Smoothly switch light/dark theme using View Transitions API when supported
  function handleToggleTheme() {
    const nextDark = !darkMode;
    if (
      typeof document !== 'undefined' &&
      typeof document.startViewTransition === 'function'
    ) {
      document.startViewTransition(() => {
        setDarkMode(nextDark);
      });
    } else {
      setDarkMode(nextDark);
    }
  }

  // Toggle task completion (uses pinned identity or signed-in Google name for doneBy attribution!)
  async function toggleTaskCompletion(housemate, day, task, eventObj = null) {
    if (!task) return;
    const key = makeTaskKey(housemate, day);
    const isCurrentlyDone = Boolean(completedTasks[key]);
    const actorName =
      user?.displayName ||
      user?.email?.split('@')[0] ||
      pinnedIdentity ||
      housemate;

    setTogglingKey(key);

    if (soundOnRef.current) {
      playNotifySound(isCurrentlyDone ? 'uncheck' : 'check');
    }

    // Trigger #4 confetti burst + #20 checkbox ripple when completing a chore!
    if (!isCurrentlyDone) {
      setJustCheckedKey(key);
      if (checkTimerRef.current) clearTimeout(checkTimerRef.current);
      checkTimerRef.current = setTimeout(() => setJustCheckedKey(''), 620);

      const rect = eventObj?.currentTarget?.getBoundingClientRect?.();
      const ox = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const oy = rect ? rect.top + rect.height / 2 : window.innerHeight * 0.4;

      const dayTotal = FIXED_SCHEDULE.filter((r) => Boolean(r.tasks[day])).length;
      const dayDoneAfter =
        FIXED_SCHEDULE.filter(
          (r) => r.tasks[day] && completedTasks[makeTaskKey(r.housemate, day)]
        ).length + 1;

      const isDayComplete = dayTotal > 0 && dayDoneAfter === dayTotal;
      spawnConfetti(
        ox,
        oy,
        isDayComplete ? 36 : 16,
        isDayComplete
          ? ['#C6E8BC', '#76D367', '#F0CFA0', '#8AD4E3', '#FFFFFF']
          : ['#C6E8BC', TASK_META[task]?.accentHex || '#8AD4E3', '#EEF2EB']
      );

      if (isDayComplete) {
        showToast(`${day} is 100% cleared — nice teamwork!`, { tone: 'success' });
      }
    }

    // Optimistic update
    setCompletedTasks((prev) => {
      const next = { ...prev };
      if (isCurrentlyDone) {
        delete next[key];
      } else {
        next[key] = { doneBy: actorName, task, day };
      }
      return next;
    });

    if (isFirebaseConfigured && db) {
      try {
        const ref = doc(db, 'dorm_task_completions', key);
        if (isCurrentlyDone) {
          await deleteDoc(ref);
        } else {
          await setDoc(ref, {
            housemate,
            day,
            task,
            doneBy: actorName,
            doneByUid: user?.uid || null,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        // Revert optimistic update on failure and surface toast
        setCompletedTasks((prev) => {
          const reverted = { ...prev };
          if (isCurrentlyDone) {
            reverted[key] = { doneBy: actorName, task, day };
          } else {
            delete reverted[key];
          }
          return reverted;
        });
        showToast(err.message || 'Could not save checkmark to cloud.', {
          tone: 'warn',
        });
      }
    }

    setTogglingKey('');
  }

  // Confirmed two-step weekly reset (no confirm() popup!)
  async function executeResetWeekCheckmarks() {
    setResettingWeek(true);
    setConfirmingReset(false);
    const snapshotBefore = { ...completedTasks };
    setCompletedTasks({});

    if (isFirebaseConfigured && db) {
      try {
        const snap = await getDocs(collection(db, 'dorm_task_completions'));
        await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
        showToast('All weekly checkmarks cleared.', { tone: 'success' });
      } catch (err) {
        setCompletedTasks(snapshotBefore);
        showToast(err.message || 'Could not clear checkmarks in Firestore.', {
          tone: 'warn',
        });
      }
    } else {
      showToast('Weekly checkmarks cleared locally.', { tone: 'success' });
    }

    setResettingWeek(false);
  }

  // Auth handlers
  async function handleGoogleLogin() {
    setChatError('');
    if (!isFirebaseConfigured || !auth || !googleProvider) {
      showToast('Firebase Auth is unavailable in this environment.', { tone: 'warn' });
      return;
    }
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in — you can now post in Housemate Chat.', {
        tone: 'success',
      });
    } catch (err) {
      const msg = err.message || 'Google sign-in failed.';
      setChatError(msg);
      showToast(msg, { tone: 'warn' });
    }
  }

  async function handleLogout() {
    setChatError('');
    if (!auth) return;
    try {
      await signOut(auth);
      showToast('Signed out — chat stays visible in read-only mode.', {
        tone: 'info',
      });
    } catch (err) {
      showToast(err.message || 'Sign-out failed.', { tone: 'warn' });
    }
  }

  function handleLockedComposerClick() {
    if (isFirebaseConfigured && !user) {
      triggerComposerShake();
      showToast('Sign in with Google to send chat messages.', {
        showSignIn: true,
        tone: 'warn',
      });
    }
  }

  async function handleSendMessage(e) {
    e.preventDefault();
    const trimmed = draft.trim();
    setChatError('');

    if (!isFirebaseConfigured || !db) {
      triggerComposerShake();
      setChatError('Configure Firebase to save live chat messages.');
      return;
    }
    if (!user) {
      triggerComposerShake();
      showToast('Sign in with Google before posting in chat.', {
        showSignIn: true,
        tone: 'warn',
      });
      return;
    }
    if (!trimmed) {
      triggerComposerShake();
      return;
    }

    setSending(true);
    try {
      await addDoc(collection(db, 'dorm_chat_messages'), {
        text: trimmed,
        senderName: user.displayName || user.email || 'Housemate',
        senderEmail: user.email || '',
        senderUid: user.uid,
        createdAt: serverTimestamp(),
      });
      setDraft('');
      setSendSuccess(true);
      if (sendSuccessRef.current) clearTimeout(sendSuccessRef.current);
      sendSuccessRef.current = setTimeout(() => setSendSuccess(false), 1800);
    } catch (err) {
      const msg = err.message || 'Could not send message.';
      triggerComposerShake();
      setChatError(msg);
      showToast(msg, { tone: 'warn' });
    } finally {
      setSending(false);
    }
  }

  // Open chat & optionally prefill a swap request
  function openChatWithPrompt(prefillText = '') {
    if (prefillText) {
      setDraft(prefillText);
    }
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileChatOpen(true);
      setUnreadMobileCount(0);
      setTimeout(() => mobileComposerRef.current?.focus(), 200);
    } else {
      chatSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      setTimeout(() => desktopComposerRef.current?.focus(), 260);
    }
  }

  function handleLiquidTabClick(tabId) {
    if (navCollapsed) {
      expandFloatingNav();
      return;
    }

    if (tabId === 'matrix' || tabId === 'agenda' || tabId === 'mates') {
      if (viewMode === tabId) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setViewMode(tabId);
        scheduleSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }
      return;
    }

    if (tabId === 'chat') {
      openChatWithPrompt();
      return;
    }

    if (tabId === 'search') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => {
        searchInputRef.current?.focus({ preventScroll: true });
      }, 280);
    }
  }

  // Total completed chores across the fixed weekly schedule
  const completedCount = useMemo(() => {
    let count = 0;
    FIXED_SCHEDULE.forEach((row) => {
      DAYS.forEach((day) => {
        if (row.tasks[day] && completedTasks[makeTaskKey(row.housemate, day)]) {
          count += 1;
        }
      });
    });
    return count;
  }, [completedTasks]);

  const progressPercent =
    TOTAL_WEEKLY_TASKS > 0
      ? Math.round((completedCount / TOTAL_WEEKLY_TASKS) * 100)
      : 0;

  // Per-task bento counts
  const taskStats = useMemo(() => {
    const stats = {};
    TASK_KEYS.forEach((task) => {
      let total = 0;
      let done = 0;
      FIXED_SCHEDULE.forEach((row) => {
        DAYS.forEach((day) => {
          if (row.tasks[day] === task) {
            total += 1;
            if (completedTasks[makeTaskKey(row.housemate, day)]) {
              done += 1;
            }
          }
        });
      });
      stats[task] = { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
    });
    return stats;
  }, [completedTasks]);

  // Consistent filtered housemate rows
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FIXED_SCHEDULE.filter((row) => {
      const taskValues = Object.values(row.tasks).filter(Boolean);
      const matchesTask =
        activeTaskFilter === 'all' || taskValues.includes(activeTaskFilter);
      const matchesSearch =
        !q ||
        row.housemate.toLowerCase().includes(q) ||
        taskValues.some((t) => t.toLowerCase().includes(q));
      return matchesTask && matchesSearch;
    }).sort((a, b) => {
      // Float pinned identity ("Who am I?") to the top so user sees their duties first!
      if (a.housemate === pinnedIdentity) return -1;
      if (b.housemate === pinnedIdentity) return 1;
      return 0;
    });
  }, [searchQuery, activeTaskFilter, pinnedIdentity]);

  // Consistent filtered Selected Day assignments (fixes the original inconsistency bug!)
  const dayAssignments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FIXED_SCHEDULE.map((row) => ({
      housemate: row.housemate,
      task: row.tasks[selectedDay] || '',
      key: makeTaskKey(row.housemate, selectedDay),
    }))
      .filter((entry) => {
        if (!entry.task) return false;
        const matchesSearch =
          !q ||
          entry.housemate.toLowerCase().includes(q) ||
          entry.task.toLowerCase().includes(q);
        return matchesSearch;
      })
      .sort((a, b) => {
        if (a.housemate === pinnedIdentity) return -1;
        if (b.housemate === pinnedIdentity) return 1;
        return 0;
      });
  }, [selectedDay, searchQuery, pinnedIdentity]);

  // Personal summary for pinned identity
  const mySummary = useMemo(() => {
    if (!pinnedIdentity) return null;
    const row = FIXED_SCHEDULE.find((r) => r.housemate === pinnedIdentity);
    if (!row) return null;
    const entries = DAYS.filter((d) => row.tasks[d]).map((d) => ({
      day: d,
      task: row.tasks[d],
      done: Boolean(completedTasks[makeTaskKey(row.housemate, d)]),
    }));
    const todayTask = row.tasks[todayName] || '';
    const todayDone = todayTask
      ? Boolean(completedTasks[makeTaskKey(row.housemate, todayName)])
      : false;
    return {
      total: entries.length,
      done: entries.filter((e) => e.done).length,
      todayTask,
      todayDone,
      entries,
    };
  }, [pinnedIdentity, completedTasks, todayName]);

  const hasActiveFilters =
    activeTaskFilter !== 'all' || searchQuery.trim() !== '' || selectedDay !== todayName;

  function resetFilters() {
    setActiveTaskFilter('all');
    setSearchQuery('');
    setSelectedDay(todayName);
  }

  const isChatLocked = isFirebaseConfigured && !user;
  const formattedTodayDate = useMemo(() => {
    try {
      return new Date().toLocaleDateString('en-MY', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
      });
    } catch {
      return todayName;
    }
  }, [todayName]);

  const currentDayCheer = dayCheers[selectedDay] || { liked: false, count: 0 };
  const activeDockTab = mobileChatOpen ? 'chat' : viewMode;
  const hasPinnedUndoneToday = Boolean(mySummary?.todayTask && !mySummary?.todayDone);
  const orbCircumference = 2 * Math.PI * 29;
  const orbDashOffset = orbCircumference * (1 - progressPercent / 100);
  const avatarRingCircumference = 2 * Math.PI * 16;
  const avatarRingDashOffset = avatarRingCircumference * (1 - progressPercent / 100);
  const dockTabs = [
    {
      id: 'matrix',
      label: 'Matrix View',
      short: 'Matrix',
      render: (active) => <NavHomeIcon filled={active} size={22} />,
    },
    {
      id: 'agenda',
      label: 'Agenda View',
      short: 'Agenda',
      render: (active) => <NavAgendaIcon filled={active} size={21} />,
    },
    {
      id: 'chat',
      label: unreadMobileCount > 0 ? `Chat (${unreadMobileCount} new)` : 'Housemate Chat',
      short: 'Chat',
      badge: unreadMobileCount > 0,
      render: (active) => <NavSendIcon filled={active} size={21} />,
    },
    {
      id: 'search',
      label: 'Search Chores',
      short: 'Search',
      render: () => <NavSearchIcon size={21} />,
    },
    {
      id: 'mates',
      label: pinnedIdentity
        ? `${pinnedIdentity} · ${progressPercent}% done`
        : `Crew · ${progressPercent}% done`,
      short: pinnedIdentity ? pinnedIdentity : `Crew · ${progressPercent}%`,
      render: (active) => (
        <span className="relative flex h-9 w-9 items-center justify-center">
          <svg
            aria-hidden="true"
            viewBox="0 0 36 36"
            className="absolute inset-0 h-9 w-9 -rotate-90"
          >
            <circle
              cx="18"
              cy="18"
              r="16"
              fill="none"
              stroke={darkMode ? 'rgba(255,255,255,0.14)' : 'rgba(23,27,22,0.14)'}
              strokeWidth="2"
            />
            <circle
              cx="18"
              cy="18"
              r="16"
              fill="none"
              stroke={darkMode ? '#C6E8BC' : '#3C7A31'}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray={avatarRingCircumference}
              strokeDashoffset={avatarRingDashOffset}
              style={{ transition: 'stroke-dashoffset 0.5s ease' }}
            />
          </svg>
          <span
            className="flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-extrabold tracking-tight"
            style={{
              backgroundColor: active
                ? 'var(--mint)'
                : darkMode
                ? 'rgba(255,255,255,0.14)'
                : 'rgba(23,27,22,0.10)',
              color: active ? 'var(--mint-ink)' : 'var(--ink-primary)',
            }}
          >
            {pinnedIdentity ? getInitials(pinnedIdentity) : '08'}
          </span>
          {(hasPinnedUndoneToday || progressPercent === 100) && (
            <span
              className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full"
              style={{
                backgroundColor: hasPinnedUndoneToday ? '#FF453A' : '#56C348',
                border: `1.5px solid ${darkMode ? '#181B18' : '#EEF2EB'}`,
              }}
            />
          )}
        </span>
      ),
    },
  ];

  return (
    <div className={`dorm-shell atmospheric-bg ${darkMode ? 'is-dark' : ''}`}>
      {/* Self-contained design tokens, typography, animations & print CSS */}
      <style>{DESIGN_SYSTEM_CSS}</style>

      {/* Hidden SVG metaball filter for #5 Gooey Plus Reveal quick-action menu */}
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        style={{ position: 'absolute', pointerEvents: 'none' }}
      >
        <defs>
          <filter id="gooey-fab-filter">
            <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>

      {/* #4 Viewport-anchored confetti particle layer */}
      <ConfettiBurst pieces={confettiPieces} />

      {/* #17 Top-right toast notification with enter/exit morph & draining bar */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className={`no-print fixed left-4 right-4 top-4 z-[70] mx-auto max-w-sm overflow-hidden rounded-2xl sm:left-auto sm:right-5 sm:top-5 sm:mx-0 ${
            toastClosing ? 'anim-toast-out' : 'anim-toast-in'
          }`}
          style={{
            backgroundColor: darkMode
              ? 'rgba(24, 27, 24, 0.96)'
              : 'rgba(242, 245, 240, 0.97)',
            color: 'var(--ink-primary)',
            border: '1px solid var(--border-strong)',
            boxShadow: 'var(--shadow-float)',
            backdropFilter: 'blur(12px)',
          }}
        >
          <div className="flex items-center gap-3 px-4 py-3 text-xs font-medium sm:text-[13px]">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{
                backgroundColor:
                  toast.tone === 'success'
                    ? '#66BE58'
                    : toast.tone === 'warn'
                    ? '#E07A74'
                    : '#8E9CE6',
              }}
            />
            <p className="flex-1 leading-snug">{toast.message}</p>
            {toast.showSignIn && (
              <button
                type="button"
                onClick={() => {
                  dismissToast();
                  handleGoogleLogin();
                }}
                className="mint-pill-btn shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer"
              >
                Sign in
              </button>
            )}
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Dismiss notification"
              className="shrink-0 rounded-full p-1 opacity-60 transition-opacity hover:opacity-100 cursor-pointer"
              style={{ color: 'var(--ink-primary)' }}
            >
              <CloseIcon size={13} />
            </button>
          </div>
          <div
            className="toast-timer-bar h-0.5 w-full"
            style={{
              backgroundColor:
                toast.tone === 'success'
                  ? '#66BE58'
                  : toast.tone === 'warn'
                  ? '#E07A74'
                  : 'var(--mint)',
            }}
          />
        </div>
      )}

      {/* Clean header shown only when printing */}
      <div className="print-only-header px-4 pt-4">
        <h1 className="text-xl font-bold tracking-tight">
          Rumahku Syurgaku — Dorm Cleaning Timetable
        </h1>
        <p className="mt-0.5 text-xs">
          Printed {formattedTodayDate} · Fixed Weekly Schedule ({completedCount}/
          {TOTAL_WEEKLY_TASKS} completed)
        </p>
      </div>

      <div className="mx-auto flex w-full max-w-[1380px] flex-col gap-5 px-4 pb-28 pt-4 sm:gap-6 sm:px-6 sm:pt-6 lg:px-8">
        {/* ================================================================
            A. SIGNATURE MASTHEAD RIBBON
            With #13 Masked Text Reveal, #14 Shimmer Text, #6 Icon Swap Theme
            ================================================================ */}
        <header
          className="no-print anim-rise organic-shimmer rounded-[26px] px-5 py-4 sm:px-7 sm:py-5"
          style={{
            backgroundColor: 'var(--bg-ribbon)',
            color: 'var(--ink-ribbon)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            {/* Brand + Title */}
            <div className="flex items-center gap-3.5">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition-transform duration-300 hover:rotate-6 hover:scale-105"
                style={{
                  backgroundColor: darkMode
                    ? 'rgba(18, 22, 17, 0.10)'
                    : 'rgba(220, 236, 214, 0.14)',
                }}
              >
                <BrandMark />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="shimmer-text-ribbon font-mono-meta text-[10px] font-semibold uppercase">
                    Dorm Roster · Fixed Weekly
                  </span>
                  <span className="text-xs opacity-90" aria-hidden="true">
                    🥀🐺💺
                  </span>
                </div>
                <h1 className="anim-text-reveal truncate text-xl font-extrabold tracking-[-0.03em] sm:text-2xl">
                  Rumahku Syurgaku
                </h1>
              </div>
            </div>

            {/* Onion-inspired tiny monospace metadata strip (desktop) */}
            <div className="hidden items-center gap-7 xl:flex">
              <div>
                <div className="font-mono-meta text-[9px] uppercase opacity-60">
                  Today
                </div>
                <div className="font-mono-meta mt-0.5 text-[11px] font-semibold uppercase">
                  {formattedTodayDate}
                </div>
              </div>
              <div
                className="h-6 w-px"
                style={{ backgroundColor: 'currentColor', opacity: 0.16 }}
              />
              <div>
                <div className="font-mono-meta text-[9px] uppercase opacity-60">
                  Crew
                </div>
                <div className="font-mono-meta mt-0.5 text-[11px] font-semibold uppercase">
                  08 Mates · {TOTAL_WEEKLY_TASKS} Chores
                </div>
              </div>
              <div
                className="h-6 w-px"
                style={{ backgroundColor: 'currentColor', opacity: 0.16 }}
              />
              <div>
                <div className="font-mono-meta text-[9px] uppercase opacity-60">
                  Completion
                </div>
                <div className="font-mono-meta mt-0.5 text-[11px] font-semibold uppercase tabular-nums">
                  <AnimatedNumber value={completedCount} />/{TOTAL_WEEKLY_TASKS} (
                  <AnimatedNumber value={progressPercent} suffix="%" />)
                </div>
              </div>
            </div>

            {/* Right controls: #6 Icon Swap theme button + CTA pill */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const next = !soundOn;
                  setSoundOn(next);
                  if (next) playNotifySound('msg');
                }}
                aria-label={soundOn ? 'Mute alert sounds' : 'Unmute alert sounds'}
                title={soundOn ? 'Sound alerts on' : 'Sound alerts muted'}
                className="flex h-10 w-10 items-center justify-center rounded-full transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                style={{
                  backgroundColor: darkMode
                    ? 'rgba(18, 22, 17, 0.12)'
                    : 'rgba(220, 236, 214, 0.14)',
                  color: 'var(--ink-ribbon)',
                  opacity: soundOn ? 1 : 0.5,
                }}
              >
                <span className="text-sm">{soundOn ? '🔔' : '🔕'}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleTheme}
                aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                title={darkMode ? 'Light mode (Sage Stone)' : 'Dark mode (Obsidian)'}
                className="flex h-10 w-10 items-center justify-center rounded-full transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                style={{
                  backgroundColor: darkMode
                    ? 'rgba(18, 22, 17, 0.12)'
                    : 'rgba(220, 236, 214, 0.14)',
                  color: 'var(--ink-ribbon)',
                }}
              >
                <span className="icon-swap-slot h-4 w-4">
                  <span className={`icon-swap-item ${darkMode ? 'is-active' : 'is-hidden-cw'}`}>
                    <SunIcon />
                  </span>
                  <span className={`icon-swap-item ${!darkMode ? 'is-active' : 'is-hidden-ccw'}`}>
                    <MoonIcon />
                  </span>
                </span>
              </button>

              {isFirebaseConfigured && !authLoading ? (
                user ? (
                  <button
                    type="button"
                    onClick={() => openChatWithPrompt()}
                    className="flex h-10 items-center gap-2.5 rounded-full px-4 text-xs font-semibold transition-transform hover:-translate-y-0.5 active:scale-95 sm:text-sm cursor-pointer"
                    style={{
                      backgroundColor: darkMode ? '#141714' : '#DCECD6',
                      color: darkMode ? '#EEF2EB' : '#121611',
                    }}
                  >
                    <span className="max-w-[110px] truncate">
                      {user.displayName?.split(' ')[0] || 'Signed in'}
                    </span>
                    <span
                      className="h-2.5 w-2.5 rounded-full anim-live-dot"
                      style={{ backgroundColor: '#76D367' }}
                    />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    className="flex h-10 items-center gap-2.5 rounded-full px-4 text-xs font-semibold transition-transform hover:-translate-y-0.5 active:scale-95 sm:text-sm cursor-pointer"
                    style={{
                      backgroundColor: darkMode ? '#141714' : '#DCECD6',
                      color: darkMode ? '#EEF2EB' : '#121611',
                    }}
                  >
                    <span>Sign in</span>
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: darkMode ? '#C6E8BC' : '#181B18' }}
                    />
                  </button>
                )
              ) : null}
            </div>
          </div>
        </header>

        {/* ================================================================
            B. COMMAND BAR WITH #11 INPUT DISSOLVE & #16 DROPDOWN MORPH
            ================================================================ */}
        <section
          style={{ animationDelay: '45ms' }}
          className="no-print anim-rise relative z-30 flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
        >
          {/* Centered sleek command bar */}
          <div
            className="flex min-h-14 flex-1 items-center gap-2.5 rounded-full px-4 py-2 sm:px-5 transition-shadow focus-within:ring-2 focus-within:ring-[#C6E8BC]/30"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-strong)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <span style={{ color: 'var(--ink-muted)' }}>
              <SearchIcon />
            </span>

            <div className="relative flex min-w-0 flex-1 items-center">
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter housemate or chore (e.g. danee, singki)..."
                aria-label="Filter housemate or chore"
                className="min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
                style={{ color: 'var(--ink-primary)' }}
              />
              {/* #11: Ghost blur-dissolve overlay when clearing input */}
              {dissolvingQuery && (
                <span
                  aria-hidden="true"
                  className="input-dissolve-ghost absolute inset-y-0 left-0 flex items-center truncate text-sm"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  {dissolvingQuery}
                </span>
              )}
            </div>

            {searchQuery && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search"
                className="rounded-full p-1 opacity-60 transition-transform hover:scale-110 hover:opacity-100 cursor-pointer"
                style={{ color: 'var(--ink-primary)' }}
              >
                <CloseIcon size={14} />
              </button>
            )}

            {/* #16: Morphing "I'm..." Identity Dropdown Pill */}
            <div ref={dropdownRef} className="relative shrink-0">
              <button
                type="button"
                onClick={toggleIdentityDropdown}
                aria-haspopup="listbox"
                aria-expanded={identityDropdownOpen && !identityClosing}
                className="flex min-h-9 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all hover:scale-[1.02] cursor-pointer"
                style={{
                  backgroundColor: pinnedIdentity ? 'var(--mint)' : 'var(--bg-input)',
                  color: pinnedIdentity ? 'var(--mint-ink)' : 'var(--ink-primary)',
                  border: `1px solid ${pinnedIdentity ? 'transparent' : 'var(--border-hairline)'}`,
                }}
              >
                <span className="max-w-[96px] truncate sm:max-w-[130px]">
                  <TextSwap text={pinnedIdentity || "I'm..."} />
                </span>
                <ChevronDownIcon open={identityDropdownOpen && !identityClosing} />
              </button>

              {identityDropdownOpen && (
                <div
                  role="listbox"
                  className={`subtle-scroll absolute right-0 top-[calc(100%+10px)] z-50 max-h-80 w-64 overflow-y-auto rounded-[20px] p-1.5 ${
                    identityClosing ? 'anim-dropdown-out' : 'anim-dropdown-in'
                  }`}
                  style={{
                    backgroundColor: darkMode ? '#1C1F1C' : '#F2F5F0',
                    border: '1px solid var(--border-strong)',
                    boxShadow: 'var(--shadow-float)',
                  }}
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={!pinnedIdentity}
                    onClick={() => {
                      setPinnedIdentity('');
                      closeIdentityDropdown();
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors cursor-pointer"
                    style={{
                      backgroundColor: !pinnedIdentity ? 'var(--bg-surface-hover)' : 'transparent',
                    }}
                  >
                    <span
                      className="flex h-4 w-4 shrink-0 items-center justify-center"
                      style={{ color: !pinnedIdentity ? 'var(--ink-primary)' : 'transparent' }}
                    >
                      <AnimatedCheckSvg checked={!pinnedIdentity} size={13} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold" style={{ color: 'var(--ink-primary)' }}>
                        Everyone
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                        Show all housemates equally
                      </div>
                    </div>
                  </button>

                  <div
                    className="my-1.5 mx-2 h-px"
                    style={{ backgroundColor: 'var(--border-hairline)' }}
                  />

                  {FIXED_SCHEDULE.map((row) => {
                    const isSelected = pinnedIdentity === row.housemate;
                    const count = Object.values(row.tasks).filter(Boolean).length;
                    const todayChore = row.tasks[todayName];
                    return (
                      <button
                        key={row.housemate}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setPinnedIdentity(row.housemate);
                          closeIdentityDropdown();
                          showToast(`Pinned "${row.housemate}" — your chores appear first.`, {
                            tone: 'success',
                          });
                        }}
                        className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-all hover:translate-x-0.5 cursor-pointer"
                        style={{
                          backgroundColor: isSelected ? 'var(--bg-surface-hover)' : 'transparent',
                        }}
                      >
                        <span
                          className="flex h-4 w-4 shrink-0 items-center justify-center"
                          style={{ color: isSelected ? 'var(--mint)' : 'transparent' }}
                        >
                          <AnimatedCheckSvg checked={isSelected} size={13} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div
                            className="truncate text-xs font-semibold"
                            style={{ color: 'var(--ink-primary)' }}
                          >
                            {row.housemate}
                          </div>
                          <div
                            className="truncate text-[11px]"
                            style={{ color: 'var(--ink-muted)' }}
                          >
                            {todayChore ? `Today: ${todayChore}` : `${count} chores / week`}
                          </div>
                        </div>
                        {todayChore && (
                          <span
                            className="shrink-0 rounded-full px-2 py-0.5 font-mono-meta text-[9px] uppercase"
                            style={{
                              backgroundColor: 'var(--mint-soft)',
                              color: darkMode ? 'var(--mint)' : '#2C5E22',
                            }}
                          >
                            Today
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Segmented View Switcher Pill */}
          <div
            className="flex items-center self-start rounded-full p-1 md:self-auto"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-hairline)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            {[
              { id: 'matrix', label: 'Matrix' },
              { id: 'agenda', label: 'Agenda' },
              { id: 'mates', label: 'Mates' },
            ].map((tab) => {
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className="min-h-9 rounded-full px-4 py-1.5 text-xs font-semibold transition-all duration-200 cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--mint)' : 'transparent',
                    color: active ? 'var(--mint-ink)' : 'var(--ink-secondary)',
                    transform: active ? 'scale(1.02)' : 'scale(1)',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Pinned "My Duty" Compact Callout Banner */}
        {mySummary && (
          <section
            className="no-print anim-rise organic-shimmer flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-5 py-3.5"
            style={{
              backgroundColor: darkMode
                ? 'rgba(198, 232, 188, 0.09)'
                : 'rgba(170, 214, 158, 0.34)',
              border: '1px solid var(--mint-ring)',
            }}
          >
            <div className="flex flex-wrap items-center gap-3">
              <span
                className="font-mono-meta rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase"
                style={{
                  backgroundColor: 'var(--mint)',
                  color: 'var(--mint-ink)',
                }}
              >
                My Duty · {pinnedIdentity}
              </span>
              <span className="text-sm font-medium" style={{ color: 'var(--ink-primary)' }}>
                {mySummary.todayTask ? (
                  <>
                    Today ({todayName}):{' '}
                    <strong className="font-bold">{mySummary.todayTask}</strong>
                    {' — '}
                    <TextSwap text={mySummary.todayDone ? 'completed' : 'pending'} />
                  </>
                ) : (
                  <>No chore assigned for you today ({todayName}). Enjoy the break!</>
                )}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {mySummary.todayTask && (
                <button
                  type="button"
                  onClick={(e) =>
                    toggleTaskCompletion(pinnedIdentity, todayName, mySummary.todayTask, e)
                  }
                  className="mint-pill-btn rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <TextSwap text={mySummary.todayDone ? 'Undo done' : 'Mark done'} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setPinnedIdentity('')}
                className="rounded-full px-2.5 py-1.5 text-xs font-medium opacity-70 hover:opacity-100 cursor-pointer"
                style={{ color: 'var(--ink-primary)' }}
              >
                Unpin
              </button>
            </div>
          </section>
        )}

        {/* ================================================================
            C. ASYMMETRIC BENTO HERO
            Left: #1 3D Tilt Cards + #15 Organic Shimmer
            Right: #8 Avatar Group Hover + #9 Card Stack Hover + #20 Checkboxes
            ================================================================ */}
        <section
          style={{ animationDelay: '90ms' }}
          className="no-print anim-rise grid grid-cols-1 gap-4 lg:grid-cols-12"
        >
          {/* LEFT: 2×2 Atmospheric Task Filter 3D Tilt Bento Cards */}
          <div className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:col-span-5">
            {TASK_KEYS.map((taskKey) => {
              const meta = TASK_META[taskKey];
              const stat = taskStats[taskKey];
              const isActive = activeTaskFilter === taskKey;
              return (
                <TiltBentoCard
                  key={taskKey}
                  onClick={() =>
                    setActiveTaskFilter((prev) => (prev === taskKey ? 'all' : taskKey))
                  }
                  className="bento-card organic-shimmer group flex min-h-[158px] flex-col justify-between overflow-hidden rounded-[24px] p-4 text-left sm:min-h-[176px] sm:p-5 cursor-pointer"
                  style={{
                    backgroundImage: darkMode ? meta.glowDark : meta.glowLight,
                    borderColor: isActive ? meta.accentHex : 'var(--border-hairline)',
                    boxShadow: isActive
                      ? `0 0 0 1px ${meta.accentHex}, var(--shadow-card)`
                      : 'var(--shadow-card)',
                  }}
                >
                  {/* Top row: Icon circle + Animated Mono count */}
                  <div className="tilt-inner relative z-10 flex w-full items-start justify-between gap-2">
                    <span
                      className="flex h-10 w-10 items-center justify-center rounded-full transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"
                      style={{
                        backgroundColor: darkMode
                          ? 'rgba(255, 255, 255, 0.08)'
                          : 'rgba(20, 24, 19, 0.07)',
                        color: darkMode ? meta.accentDarkText : meta.accentLightText,
                      }}
                    >
                      <TaskIcon task={taskKey} size={18} />
                    </span>

                    <div className="text-right">
                      <div
                        className="font-mono-meta text-[10px] font-semibold uppercase"
                        style={{ color: 'var(--ink-primary)' }}
                      >
                        <AnimatedNumber value={stat.done} />/{stat.total}
                      </div>
                      <div
                        className="font-mono-meta text-[9px] uppercase"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        <TextSwap text={isActive ? 'ACTIVE' : 'FILTER'} />
                      </div>
                    </div>
                  </div>

                  {/* Bottom row: Bold task label + mini bar */}
                  <div className="tilt-inner relative z-10 mt-6 w-full">
                    <div
                      className="text-lg font-bold tracking-[-0.02em] sm:text-xl"
                      style={{ color: 'var(--ink-primary)' }}
                    >
                      {meta.label}
                    </div>
                    <div className="mt-0.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {meta.description}
                    </div>
                    <div
                      className="mt-3 h-1 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: 'var(--border-hairline)' }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-500 ease-out"
                        style={{
                          width: `${stat.pct}%`,
                          backgroundColor: meta.accentHex,
                        }}
                      />
                    </div>
                  </div>
                </TiltBentoCard>
              );
            })}
          </div>

          {/* RIGHT: Selected Day Focus & Progress Console */}
          <div className="bento-card flex flex-col justify-between rounded-[24px] p-5 sm:p-6 lg:col-span-7">
            <div>
              {/* Top Title + Weekly Progress Readout + Two-Step Safe Reset */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="font-mono-meta text-[10px] uppercase"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      (SELECTED DAY)
                    </span>
                    {selectedDay === todayName && (
                      <span
                        className="font-mono-meta rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase"
                        style={{
                          backgroundColor: 'var(--mint-soft)',
                          color: darkMode ? 'var(--mint)' : '#2B5B22',
                        }}
                      >
                        Today
                      </span>
                    )}
                    <LikeButton
                      liked={currentDayCheer.liked}
                      count={currentDayCheer.count}
                      label={`cheer ${selectedDay}`}
                      onToggle={() => toggleDayCheer(selectedDay)}
                    />
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="font-mono-meta text-[9px] uppercase underline underline-offset-2 opacity-75 hover:opacity-100 cursor-pointer"
                        style={{ color: 'var(--ink-secondary)' }}
                      >
                        Reset Filters
                      </button>
                    )}
                  </div>
                  <h2
                    key={selectedDay}
                    className="anim-text-reveal mt-1 text-2xl font-bold tracking-[-0.03em] sm:text-[28px]"
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    {selectedDay} Focus
                  </h2>
                </div>

                <div className="flex flex-col items-end gap-1.5">
                  <div className="flex items-baseline gap-2">
                    <span
                      className={`text-2xl font-extrabold tracking-tight tabular-nums ${
                        progressPercent === 100 ? 'shimmer-text' : ''
                      }`}
                      style={{ color: 'var(--ink-primary)' }}
                    >
                      <AnimatedNumber value={progressPercent} suffix="%" />
                    </span>
                    <span
                      className="font-mono-meta text-[10px] uppercase tabular-nums"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      <AnimatedNumber value={completedCount} />/{TOTAL_WEEKLY_TASKS} DONE
                    </span>
                  </div>

                  {/* Two-step inline safe Reset Week */}
                  {completedCount > 0 && (
                    <div className="flex items-center gap-1.5">
                      {!confirmingReset ? (
                        <button
                          type="button"
                          disabled={resettingWeek}
                          onClick={() => setConfirmingReset(true)}
                          className="font-mono-meta text-[10px] uppercase underline underline-offset-2 opacity-70 transition-opacity hover:opacity-100 cursor-pointer"
                          style={{ color: 'var(--danger-ink)' }}
                        >
                          <TextSwap text="Reset week" />
                        </button>
                      ) : (
                        <div className="anim-dropdown-in flex items-center gap-1.5">
                          <span
                            className="font-mono-meta text-[9px] uppercase"
                            style={{ color: 'var(--danger-ink)' }}
                          >
                            Wipe all?
                          </span>
                          <button
                            type="button"
                            disabled={resettingWeek}
                            onClick={executeResetWeekCheckmarks}
                            className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold cursor-pointer"
                            style={{
                              backgroundColor: 'var(--danger-soft)',
                              color: 'var(--danger-ink)',
                              border: '1px solid var(--danger-border)',
                            }}
                          >
                            <TextSwap text={resettingWeek ? 'Clearing...' : 'Yes'} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingReset(false)}
                            className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold cursor-pointer"
                            style={{
                              backgroundColor: 'var(--bg-input)',
                              color: 'var(--ink-secondary)',
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Pistachio Progress Rail with Organic Shimmer */}
              <div
                className="mt-4 h-2 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--bg-input)' }}
              >
                <div
                  className="organic-shimmer h-full rounded-full transition-all duration-500 ease-out"
                  style={{
                    width: `${progressPercent}%`,
                    backgroundColor: 'var(--mint)',
                  }}
                />
              </div>

              {/* Crew Avatars (#8 Avatar Group Hover) + Upcoming Deck (#9 Card Stack Hover) */}
              <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
                <div className="flex flex-col gap-1.5">
                  <span
                    className="font-mono-meta text-[9px] uppercase"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    Crew Today (Hover / Tap to Pin)
                  </span>
                  <AvatarGroup
                    rows={FIXED_SCHEDULE}
                    todayName={todayName}
                    completedTasks={completedTasks}
                    pinnedIdentity={pinnedIdentity}
                    darkMode={darkMode}
                    onSelectMate={(name) =>
                      setPinnedIdentity((prev) => (prev === name ? '' : name))
                    }
                  />
                </div>

                <DayCardStack
                  selectedDay={selectedDay}
                  todayName={todayName}
                  completedTasks={completedTasks}
                  darkMode={darkMode}
                  onSelectDay={setSelectedDay}
                />
              </div>

              {/* Single Unified Day Selector Pills */}
              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                {DAYS.map((day) => {
                  const isSelected = day === selectedDay;
                  const isToday = day === todayName;
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setSelectedDay(day)}
                      className="flex min-h-9 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all hover:-translate-y-0.5 cursor-pointer"
                      style={{
                        backgroundColor: isSelected ? 'var(--mint)' : 'var(--bg-input)',
                        color: isSelected ? 'var(--mint-ink)' : 'var(--ink-secondary)',
                        border: `1px solid ${isSelected ? 'transparent' : 'var(--border-hairline)'}`,
                      }}
                    >
                      <span>{day.slice(0, 3)}</span>
                      {isToday && (
                        <span
                          className="h-1.5 w-1.5 rounded-full anim-live-dot"
                          style={{
                            backgroundColor: isSelected
                              ? 'var(--mint-ink)'
                              : darkMode
                              ? 'var(--mint)'
                              : '#2D6B22',
                          }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* #20 Daily Checklist — Tactile Checkbox Check + Ripple + Strike Wipe */}
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {booting ? (
                  [0, 1, 2, 3].map((i) => <div key={i} className="skeleton-block h-[68px]" />)
                ) : dayAssignments.length === 0 ? (
                  <div
                    className="col-span-full rounded-2xl px-4 py-7 text-center text-xs"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      color: 'var(--ink-muted)',
                    }}
                  >
                    No chores match the current filter on {selectedDay}.
                  </div>
                ) : (
                  dayAssignments.map((item, idx) => {
                    const meta = TASK_META[item.task];
                    const completion = completedTasks[item.key];
                    const isDone = Boolean(completion);
                    const isJustChecked = justCheckedKey === item.key;
                    const isMe = item.housemate === pinnedIdentity;
                    const isDimmed =
                      activeTaskFilter !== 'all' && item.task !== activeTaskFilter;

                    return (
                      <button
                        key={item.key}
                        type="button"
                        disabled={togglingKey === item.key}
                        onClick={(e) =>
                          toggleTaskCompletion(item.housemate, selectedDay, item.task, e)
                        }
                        className="anim-rise group flex min-h-[68px] items-center gap-3 rounded-2xl p-3 text-left transition-all hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
                        style={{
                          animationDelay: `${idx * 35}ms`,
                          backgroundColor: isDone
                            ? 'var(--mint-soft)'
                            : 'var(--bg-surface-strong)',
                          border: `1px solid ${
                            isDone
                              ? 'var(--mint-ring)'
                              : isMe
                              ? 'var(--border-strong)'
                              : 'var(--border-hairline)'
                          }`,
                          opacity: isDimmed ? 0.35 : 1,
                        }}
                      >
                        <span
                          className={`anim-check-box flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                            isJustChecked ? 'just-checked' : ''
                          }`}
                          style={{
                            backgroundColor: isDone ? 'var(--mint)' : 'transparent',
                            color: isDone ? 'var(--mint-ink)' : 'transparent',
                            border: `1.5px solid ${
                              isDone ? 'var(--mint)' : 'var(--border-strong)'
                            }`,
                          }}
                        >
                          <AnimatedCheckSvg checked={isDone} size={12} />
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`strike-wipe truncate text-sm font-semibold ${
                                isDone ? 'is-done opacity-75' : ''
                              }`}
                              style={{ color: 'var(--ink-primary)' }}
                            >
                              {item.housemate}
                            </span>
                            {isMe && (
                              <span
                                className="font-mono-meta shrink-0 rounded px-1 py-0.5 text-[8px] font-semibold uppercase"
                                style={{
                                  backgroundColor: 'var(--mint)',
                                  color: 'var(--mint-ink)',
                                }}
                              >
                                Me
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span
                              className="inline-flex items-center gap-1 text-[11px] font-medium"
                              style={{
                                color: darkMode ? meta.accentDarkText : meta.accentLightText,
                              }}
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: meta.accentHex }}
                              />
                              {item.task}
                            </span>
                            {isDone && completion?.doneBy && (
                              <span
                                className="font-mono-meta truncate text-[9px] uppercase anim-text-swap"
                                style={{ color: 'var(--ink-muted)' }}
                              >
                                · BY {completion.doneBy.split(' ')[0]}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* #19: Learn More Hover — Underline Wipe + Double Arrow Pass-Through */}
            <div className="mt-5 flex items-center justify-between border-t pt-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
              <button
                type="button"
                onClick={() =>
                  openChatWithPrompt(`Anyone free to swap ${selectedDay} chores?`)
                }
                className="learn-link text-xs font-semibold cursor-pointer"
                style={{ color: 'var(--ink-primary)' }}
              >
                <span>Need to swap a {selectedDay} duty? Ask in chat</span>
                <span className="learn-arrow-box">
                  <span className="learn-arrow-primary">
                    <ArrowRightIcon size={14} />
                  </span>
                  <span className="learn-arrow-secondary">
                    <ArrowRightIcon size={14} />
                  </span>
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* ================================================================
            D. MAIN WORKSPACE: SCHEDULE (With #12 Skeleton Reveal) + DOCKED CHAT
            ================================================================ */}
        <section
          style={{ animationDelay: '150ms' }}
          className="anim-rise grid grid-cols-1 gap-5 lg:grid-cols-12"
        >
          {/* SCHEDULE WORKSPACE */}
          <div ref={scheduleSectionRef} className="lg:col-span-8">
            <div className="bento-card overflow-hidden rounded-[24px]">
              {/* Workspace Header */}
              <div
                className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4 sm:px-6"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <div>
                  <span
                    className="font-mono-meta text-[10px] uppercase"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    (
                    <TextSwap
                      text={
                        viewMode === 'matrix'
                          ? 'WEEKLY TIMETABLE'
                          : viewMode === 'agenda'
                          ? 'DAY-BY-DAY AGENDA'
                          : 'HOUSEMATE DIRECTORY'
                      }
                    />
                    )
                  </span>
                  <h2
                    key={viewMode}
                    className="anim-text-reveal mt-0.5 text-lg font-bold tracking-tight"
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    {viewMode === 'matrix'
                      ? 'Full Week Roster'
                      : viewMode === 'agenda'
                      ? 'Mobile-First Daily Cards'
                      : 'Crew Workload'}
                  </h2>
                </div>

                <span
                  className="font-mono-meta rounded-full px-3 py-1 text-[10px] uppercase"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <AnimatedNumber value={filteredRows.length} /> / {FIXED_SCHEDULE.length} mates
                </span>
              </div>

              {booting ? (
                <ScheduleSkeleton />
              ) : (
                <>
                  {/* VIEW 1: WEEKLY MATRIX */}
                  {viewMode === 'matrix' && (
                    <div className="subtle-scroll overflow-x-auto anim-rise">
                      <table className="w-full min-w-[780px] border-collapse text-left">
                        <thead>
                          <tr
                            className="border-b"
                            style={{
                              borderColor: 'var(--border-hairline)',
                              backgroundColor: 'var(--bg-surface-strong)',
                            }}
                          >
                            <th
                              className="sticky left-0 z-10 w-[23%] px-5 py-3.5 font-mono-meta text-[10px] font-semibold uppercase"
                              style={{
                                color: 'var(--ink-muted)',
                                backgroundColor: 'var(--bg-surface-strong)',
                                borderRight: '1px solid var(--border-hairline)',
                              }}
                            >
                              Housemate
                            </th>
                            {DAYS.map((day) => {
                              const isColSelected = day === selectedDay;
                              const isToday = day === todayName;
                              return (
                                <th
                                  key={day}
                                  onClick={() => setSelectedDay(day)}
                                  title={`Focus ${day}`}
                                  className="cursor-pointer px-2 py-3.5 text-center transition-colors"
                                  style={{
                                    backgroundColor: isColSelected
                                      ? 'var(--mint-soft)'
                                      : 'transparent',
                                    borderRight: '1px solid var(--border-hairline)',
                                  }}
                                >
                                  <div
                                    className="font-mono-meta text-[10px] font-semibold uppercase"
                                    style={{
                                      color: isColSelected
                                        ? darkMode
                                          ? 'var(--mint)'
                                          : '#22511B'
                                        : 'var(--ink-secondary)',
                                    }}
                                  >
                                    {day.slice(0, 3)}
                                  </div>
                                  {isToday && (
                                    <div
                                      className="font-mono-meta mt-0.5 text-[8px] font-semibold uppercase"
                                      style={{
                                        color: darkMode ? 'var(--mint)' : '#2E6A25',
                                      }}
                                    >
                                      Today
                                    </div>
                                  )}
                                </th>
                              );
                            })}
                          </tr>
                        </thead>

                        <tbody>
                          {filteredRows.length === 0 ? (
                            <tr>
                              <td
                                colSpan={8}
                                className="px-6 py-12 text-center text-sm"
                                style={{ color: 'var(--ink-muted)' }}
                              >
                                No housemates match your filter.{' '}
                                <button
                                  type="button"
                                  onClick={resetFilters}
                                  className="font-semibold underline cursor-pointer"
                                  style={{ color: 'var(--ink-primary)' }}
                                >
                                  Reset filters
                                </button>
                              </td>
                            </tr>
                          ) : (
                            filteredRows.map((row) => {
                              const rowTasks = Object.values(row.tasks).filter(Boolean);
                              const rowDone = DAYS.filter(
                                (d) =>
                                  row.tasks[d] &&
                                  completedTasks[makeTaskKey(row.housemate, d)]
                              ).length;
                              const isMe = row.housemate === pinnedIdentity;

                              return (
                                <tr
                                  key={row.housemate}
                                  className="border-b last:border-b-0"
                                  style={{ borderColor: 'var(--border-hairline)' }}
                                >
                                  <td
                                    className="sticky left-0 z-10 px-5 py-3.5"
                                    style={{
                                      backgroundColor: isMe
                                        ? 'var(--bg-surface-hover)'
                                        : 'var(--bg-surface)',
                                      borderRight: '1px solid var(--border-hairline)',
                                    }}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPinnedIdentity((prev) =>
                                            prev === row.housemate ? '' : row.housemate
                                          )
                                        }
                                        title={
                                          isMe
                                            ? 'Unpin your name'
                                            : `Pin "${row.housemate}" as me`
                                        }
                                        className="flex min-w-0 items-center gap-1.5 text-left hover:underline cursor-pointer"
                                      >
                                        <span
                                          className="truncate text-[13px] font-semibold"
                                          style={{ color: 'var(--ink-primary)' }}
                                        >
                                          {row.housemate}
                                        </span>
                                        {isMe && (
                                          <span
                                            className="font-mono-meta shrink-0 rounded px-1 py-0.5 text-[8px] font-semibold uppercase"
                                            style={{
                                              backgroundColor: 'var(--mint)',
                                              color: 'var(--mint-ink)',
                                            }}
                                          >
                                            Me
                                          </span>
                                        )}
                                      </button>

                                      <span
                                        className="font-mono-meta shrink-0 rounded-full px-2 py-0.5 text-[9px] tabular-nums"
                                        style={{
                                          backgroundColor:
                                            rowDone === rowTasks.length
                                              ? 'var(--mint-soft)'
                                              : 'var(--bg-input)',
                                          color:
                                            rowDone === rowTasks.length
                                              ? darkMode
                                                ? 'var(--mint)'
                                                : '#255B1D'
                                              : 'var(--ink-muted)',
                                        }}
                                      >
                                        <AnimatedNumber value={rowDone} />/{rowTasks.length}
                                      </span>
                                    </div>
                                  </td>

                                  {DAYS.map((day) => {
                                    const task = row.tasks[day] || '';
                                    const meta = task ? TASK_META[task] : null;
                                    const taskKey = makeTaskKey(row.housemate, day);
                                    const completion = completedTasks[taskKey];
                                    const isDone = Boolean(completion);
                                    const isJustChecked = justCheckedKey === taskKey;
                                    const isColSelected = day === selectedDay;
                                    const isFilteredOut =
                                      activeTaskFilter !== 'all' &&
                                      task &&
                                      task !== activeTaskFilter;

                                    return (
                                      <td
                                        key={taskKey}
                                        className="px-1.5 py-2.5 text-center align-middle"
                                        style={{
                                          backgroundColor: isColSelected
                                            ? 'var(--mint-soft)'
                                            : 'transparent',
                                          borderRight: '1px solid var(--border-hairline)',
                                        }}
                                      >
                                        {task ? (
                                          <button
                                            type="button"
                                            disabled={togglingKey === taskKey}
                                            onClick={(e) =>
                                              toggleTaskCompletion(
                                                row.housemate,
                                                day,
                                                task,
                                                e
                                              )
                                            }
                                            title={
                                              isDone
                                                ? `Done by ${
                                                    completion?.doneBy || 'housemate'
                                                  } — click to undo`
                                                : `Mark ${task} done (${day})`
                                            }
                                            className={`mx-auto flex min-h-10 w-full flex-col items-center justify-center rounded-xl px-1.5 py-1.5 text-[10px] font-semibold leading-tight transition-all hover:-translate-y-0.5 active:scale-95 cursor-pointer ${
                                              isJustChecked ? 'just-checked' : ''
                                            }`}
                                            style={{
                                              backgroundColor: isDone
                                                ? 'var(--mint-soft)'
                                                : darkMode
                                                ? meta.chipBgDark
                                                : meta.chipBgLight,
                                              border: `1px solid ${
                                                isDone
                                                  ? 'var(--mint-ring)'
                                                  : darkMode
                                                  ? meta.chipBorderDark
                                                  : meta.chipBorderLight
                                              }`,
                                              color: isDone
                                                ? 'var(--ink-muted)'
                                                : darkMode
                                                ? meta.accentDarkText
                                                : meta.accentLightText,
                                              opacity: isFilteredOut ? 0.25 : 1,
                                            }}
                                          >
                                            <span className="flex items-center gap-1">
                                              {isDone && (
                                                <span
                                                  className={`anim-check-box flex h-3.5 w-3.5 items-center justify-center rounded-full ${
                                                    isJustChecked ? 'just-checked' : ''
                                                  }`}
                                                  style={{
                                                    backgroundColor: 'var(--mint)',
                                                    color: 'var(--mint-ink)',
                                                  }}
                                                >
                                                  <AnimatedCheckSvg checked={isDone} size={9} />
                                                </span>
                                              )}
                                              <span className={`strike-wipe ${isDone ? 'is-done' : ''}`}>
                                                {meta.shortLabel}
                                              </span>
                                            </span>
                                          </button>
                                        ) : (
                                          <span
                                            className="text-xs opacity-25"
                                            style={{ color: 'var(--ink-muted)' }}
                                          >
                                            —
                                          </span>
                                        )}
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* VIEW 2: AGENDA */}
                  {viewMode === 'agenda' && (
                    <div className="divide-y anim-rise" style={{ borderColor: 'var(--border-hairline)' }}>
                      {DAYS.map((day) => {
                        const entries = FIXED_SCHEDULE.map((r) => ({
                          housemate: r.housemate,
                          task: r.tasks[day] || '',
                        })).filter((item) => {
                          if (!item.task) return false;
                          const q = searchQuery.trim().toLowerCase();
                          const matchSearch =
                            !q ||
                            item.housemate.toLowerCase().includes(q) ||
                            item.task.toLowerCase().includes(q);
                          const matchTask =
                            activeTaskFilter === 'all' || item.task === activeTaskFilter;
                          return matchSearch && matchTask;
                        });
                        if (entries.length === 0) return null;

                        const doneCount = entries.filter(
                          (e) => completedTasks[makeTaskKey(e.housemate, day)]
                        ).length;

                        return (
                          <div key={day} className="p-4 sm:p-5">
                            <div className="mb-3 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <h3
                                  className="text-base font-bold tracking-tight"
                                  style={{ color: 'var(--ink-primary)' }}
                                >
                                  {day}
                                </h3>
                                {day === todayName && (
                                  <span
                                    className="font-mono-meta rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase"
                                    style={{
                                      backgroundColor: 'var(--mint)',
                                      color: 'var(--mint-ink)',
                                    }}
                                  >
                                    Today
                                  </span>
                                )}
                              </div>
                              <span
                                className="font-mono-meta text-[10px] uppercase tabular-nums"
                                style={{ color: 'var(--ink-muted)' }}
                              >
                                <AnimatedNumber value={doneCount} />/{entries.length} done
                              </span>
                            </div>

                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {entries.map((entry) => {
                                const meta = TASK_META[entry.task];
                                const taskKey = makeTaskKey(entry.housemate, day);
                                const completion = completedTasks[taskKey];
                                const isDone = Boolean(completion);
                                const isJustChecked = justCheckedKey === taskKey;
                                return (
                                  <button
                                    key={taskKey}
                                    type="button"
                                    onClick={(e) =>
                                      toggleTaskCompletion(
                                        entry.housemate,
                                        day,
                                        entry.task,
                                        e
                                      )
                                    }
                                    className="flex min-h-14 items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left transition-all active:scale-[0.98] cursor-pointer"
                                    style={{
                                      backgroundColor: isDone
                                        ? 'var(--mint-soft)'
                                        : 'var(--bg-surface-strong)',
                                      border: `1px solid ${
                                        isDone
                                          ? 'var(--mint-ring)'
                                          : 'var(--border-hairline)'
                                      }`,
                                    }}
                                  >
                                    <span
                                      className={`anim-check-box flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                                        isJustChecked ? 'just-checked' : ''
                                      }`}
                                      style={{
                                        backgroundColor: isDone
                                          ? 'var(--mint)'
                                          : 'transparent',
                                        color: isDone
                                          ? 'var(--mint-ink)'
                                          : 'transparent',
                                        border: `1.5px solid ${
                                          isDone
                                            ? 'var(--mint)'
                                            : 'var(--border-strong)'
                                        }`,
                                      }}
                                    >
                                      <AnimatedCheckSvg checked={isDone} size={12} />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <div
                                        className={`strike-wipe truncate text-sm font-semibold ${
                                          isDone ? 'is-done opacity-70' : ''
                                        }`}
                                        style={{ color: 'var(--ink-primary)' }}
                                      >
                                        {entry.housemate}
                                      </div>
                                      <div
                                        className="font-mono-meta mt-0.5 text-[10px]"
                                        style={{
                                          color: darkMode
                                            ? meta.accentDarkText
                                            : meta.accentLightText,
                                        }}
                                      >
                                        {entry.task}
                                        {isDone && completion?.doneBy
                                          ? ` · BY ${completion.doneBy.split(' ')[0]}`
                                          : ''}
                                      </div>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* VIEW 3: BY HOUSEMATE DIRECTORY */}
                  {viewMode === 'mates' && (
                    <div className="grid grid-cols-1 gap-3.5 p-4 sm:grid-cols-2 sm:p-5 anim-rise">
                      {filteredRows.map((row) => {
                        const duties = DAYS.filter((d) => row.tasks[d]).map((d) => ({
                          day: d,
                          task: row.tasks[d],
                          key: makeTaskKey(row.housemate, d),
                        }));
                        const done = duties.filter((d) => completedTasks[d.key]).length;
                        const pct = Math.round((done / duties.length) * 100);
                        const isMe = row.housemate === pinnedIdentity;

                        return (
                          <div
                            key={row.housemate}
                            className="flex flex-col rounded-[20px] p-4 transition-transform duration-200 hover:-translate-y-0.5"
                            style={{
                              backgroundColor: 'var(--bg-surface-strong)',
                              border: `1px solid ${
                                isMe ? 'var(--mint-ring)' : 'var(--border-hairline)'
                              }`,
                            }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h3
                                  className="break-all text-sm font-bold"
                                  style={{ color: 'var(--ink-primary)' }}
                                >
                                  {row.housemate}
                                </h3>
                                <div
                                  className="font-mono-meta mt-0.5 text-[10px] uppercase tabular-nums"
                                  style={{ color: 'var(--ink-muted)' }}
                                >
                                  <AnimatedNumber value={done} />/{duties.length} chores (
                                  <AnimatedNumber value={pct} suffix="%" />)
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  setPinnedIdentity((prev) =>
                                    prev === row.housemate ? '' : row.housemate
                                  )
                                }
                                className="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold cursor-pointer"
                                style={{
                                  backgroundColor: isMe
                                    ? 'var(--mint)'
                                    : 'var(--bg-input)',
                                  color: isMe
                                    ? 'var(--mint-ink)'
                                    : 'var(--ink-secondary)',
                                }}
                              >
                                <TextSwap text={isMe ? 'Pinned' : 'Pin me'} />
                              </button>
                            </div>

                            <div
                              className="my-3 h-1.5 w-full overflow-hidden rounded-full"
                              style={{ backgroundColor: 'var(--bg-input)' }}
                            >
                              <div
                                className="h-full rounded-full transition-all duration-500"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: 'var(--mint)',
                                }}
                              />
                            </div>

                            <div className="flex flex-col gap-1.5">
                              {duties.map((duty) => {
                                const meta = TASK_META[duty.task];
                                const isDone = Boolean(completedTasks[duty.key]);
                                return (
                                  <button
                                    key={duty.key}
                                    type="button"
                                    onClick={(e) =>
                                      toggleTaskCompletion(
                                        row.housemate,
                                        duty.day,
                                        duty.task,
                                        e
                                      )
                                    }
                                    className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition-colors cursor-pointer"
                                    style={{
                                      backgroundColor: isDone
                                        ? 'var(--mint-soft)'
                                        : 'var(--bg-surface)',
                                      border: '1px solid var(--border-hairline)',
                                    }}
                                  >
                                    <span className="flex items-center gap-2">
                                      <span
                                        className="h-2 w-2 rounded-full"
                                        style={{
                                          backgroundColor: isDone
                                            ? '#76D367'
                                            : meta.accentHex,
                                        }}
                                      />
                                      <span
                                        className="font-mono-meta text-[10px] uppercase"
                                        style={{ color: 'var(--ink-muted)' }}
                                      >
                                        {duty.day.slice(0, 3)}
                                      </span>
                                      <span
                                        className={`strike-wipe font-medium ${
                                          isDone ? 'is-done opacity-70' : ''
                                        }`}
                                        style={{ color: 'var(--ink-primary)' }}
                                      >
                                        {duty.task}
                                      </span>
                                    </span>
                                    <span
                                      className="inline-flex h-4 w-4 items-center justify-center"
                                      style={{
                                        color: isDone
                                          ? darkMode
                                            ? 'var(--mint)'
                                            : '#2B6222'
                                          : 'transparent',
                                      }}
                                    >
                                      <AnimatedCheckSvg checked={isDone} size={12} />
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* RIGHT: STICKY DOCKED HOUSEMATE CHAT (Desktop >= lg) */}
          <aside ref={chatSectionRef} className="no-print hidden lg:col-span-4 lg:block">
            <div className="sticky top-6">
              <ChatPanel
                darkMode={darkMode}
                messages={messages}
                chatLoading={booting}
                user={user}
                authLoading={authLoading}
                isChatLocked={isChatLocked}
                draft={draft}
                setDraft={setDraft}
                sending={sending}
                sendSuccess={sendSuccess}
                composerShake={composerShake}
                chatError={chatError}
                likesMap={likesMap}
                onToggleLike={toggleMessageLike}
                handleSendMessage={handleSendMessage}
                handleLockedComposerClick={handleLockedComposerClick}
                handleGoogleLogin={handleGoogleLogin}
                handleLogout={handleLogout}
                chatEndRef={desktopChatEndRef}
                composerInputRef={desktopComposerRef}
              />
            </div>
          </aside>
        </section>

        {/* Minimal editorial footer metadata */}
        <footer
          className="no-print flex flex-wrap items-center justify-between gap-2 border-t pt-4 font-mono-meta text-[10px] uppercase"
          style={{
            borderColor: 'var(--border-hairline)',
            color: 'var(--ink-muted)',
          }}
        >
          <span>(RUMAHKU SYURGAKU · FIXED WEEKLY SCHEDULE)</span>
          <span>TAP ANY CHORE TO CHECK OFF · SYNCED LIVE</span>
        </footer>
      </div>

      {/* #5: Gooey Plus Reveal Quick Action Menu */}
      <GooeyQuickMenu
        open={gooeyOpen}
        onToggle={setGooeyOpen}
        darkMode={darkMode}
        navCollapsed={navCollapsed}
        onJumpToday={() => {
          setSelectedDay(todayName);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          showToast(`Focused on ${todayName} (Today).`, { tone: 'info' });
        }}
        onOpenSwap={() => openChatWithPrompt(`Anyone free to swap ${selectedDay} chores?`)}
        onPrint={() => window.print()}
      />

      {/* ==================================================================
          E. MOBILE SLIDE-UP CHAT SHEET DRAWER
          ================================================================== */}
      {mobileChatOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex flex-col justify-end lg:hidden"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.56)', backdropFilter: 'blur(4px)' }}
          onClick={() => setMobileChatOpen(false)}
        >
          <div
            className="anim-sheet max-h-[86dvh] w-full overflow-hidden rounded-t-[28px] p-2 pb-4"
            onClick={(e) => e.stopPropagation()}
          >
            <ChatPanel
              darkMode={darkMode}
              messages={messages}
              chatLoading={booting}
              user={user}
              authLoading={authLoading}
              isChatLocked={isChatLocked}
              draft={draft}
              setDraft={setDraft}
              sending={sending}
              sendSuccess={sendSuccess}
              composerShake={composerShake}
              chatError={chatError}
              likesMap={likesMap}
              onToggleLike={toggleMessageLike}
              handleSendMessage={handleSendMessage}
              handleLockedComposerClick={handleLockedComposerClick}
              handleGoogleLogin={handleGoogleLogin}
              handleLogout={handleLogout}
              chatEndRef={mobileChatEndRef}
              composerInputRef={mobileComposerRef}
              onCloseMobile={() => setMobileChatOpen(false)}
            />
          </div>
        </div>
      )}

      {/* ==================================================================
          F. #21 INSTAGRAM / iOS 26 LIQUID GLASS COLLAPSING TAB BAR
          Smoothly shrinks into a single floating circular orb on scroll
          ================================================================== */}
      <nav
        aria-label="Navigation tab bar"
        onMouseEnter={() => {
          navHoveredRef.current = true;
        }}
        onMouseLeave={() => {
          navHoveredRef.current = false;
        }}
        className="no-print pointer-events-none fixed bottom-3.5 left-4 right-4 z-40 mx-auto max-w-[1380px] sm:bottom-5 sm:left-6 sm:right-6"
      >
        <div className="liquid-dock-rail">
          <div
            className={`liquid-dock-pill ${navCollapsed ? 'is-collapsed' : ''}`}
            onClick={() => {
              if (navCollapsed) expandFloatingNav();
            }}
          >
            {/* Outer progress ring visible smoothly when shrunk into single orb */}
            <svg
              aria-hidden="true"
              viewBox="0 0 62 62"
              className="liquid-orb-ring"
            >
              <circle
                cx="31"
                cy="31"
                r="29"
                fill="none"
                stroke={darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(23,27,22,0.12)'}
                strokeWidth="2"
              />
              <circle
                cx="31"
                cy="31"
                r="29"
                fill="none"
                stroke={darkMode ? '#C6E8BC' : '#3C7A31'}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeDasharray={orbCircumference}
                strokeDashoffset={orbDashOffset}
                style={{ transition: 'stroke-dashoffset 0.5s ease' }}
              />
            </svg>

            {dockTabs.map((tab) => {
              const isActive = activeDockTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-label={
                    navCollapsed && isActive
                      ? `Expand navigation (${tab.short}, ${progressPercent}% done)`
                      : tab.label
                  }
                  aria-current={isActive ? 'page' : undefined}
                  aria-hidden={navCollapsed && !isActive}
                  tabIndex={navCollapsed && !isActive ? -1 : 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleLiquidTabClick(tab.id);
                  }}
                  className={`liquid-dock-item ${isActive ? 'is-active' : ''}`}
                  style={{
                    color: isActive
                      ? darkMode
                        ? '#FFFFFF'
                        : '#121611'
                      : darkMode
                      ? 'rgba(238, 242, 235, 0.72)'
                      : 'rgba(23, 27, 22, 0.68)',
                  }}
                >
                  {isActive && <span className="liquid-active-bubble" aria-hidden="true" />}

                  <span className="relative z-10 flex items-center justify-center">
                    {tab.render(isActive)}
                    {tab.badge && (
                      <span
                        className="absolute -right-1 -top-1 flex h-2.5 w-2.5 rounded-full bg-[#FF453A]"
                        style={{
                          boxShadow: `0 0 0 2px ${darkMode ? '#181B18' : '#EEF2EB'}`,
                        }}
                      />
                    )}
                  </span>

                  <span
                    className="liquid-dock-tip font-mono-meta rounded-full px-2.5 py-1 text-[9px] font-semibold uppercase"
                    style={{
                      backgroundColor: darkMode ? '#141714' : '#181B18',
                      color: '#EEF2EB',
                      border: '1px solid rgba(255,255,255,0.12)',
                      boxShadow: 'var(--shadow-float)',
                    }}
                  >
                    {navCollapsed && isActive
                      ? `Tap to expand · ${progressPercent}%`
                      : tab.short}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>
    </div>
  );
}