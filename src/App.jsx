import React, { useEffect, useMemo, useRef, useState } from 'react';
import { initializeApp } from 'firebase/app';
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

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDpJ66sWXq86x5wo2teGPE8r7e61IY8Uo8",
  authDomain: "dorm-cleaning-timetable.firebaseapp.com",
  projectId: "dorm-cleaning-timetable",
  storageBucket: "dorm-cleaning-timetable.firebasestorage.app",
  messagingSenderId: "819640603226",
  appId: "1:819640603226:web:c175e41a6ad7710d66fe63"
};

const isFirebaseConfigured = Boolean(
  FIREBASE_CONFIG.apiKey &&
    !FIREBASE_CONFIG.apiKey.startsWith('YOUR_') &&
    FIREBASE_CONFIG.projectId &&
    !FIREBASE_CONFIG.projectId.startsWith('YOUR_')
);

let auth = null;
let db = null;
const googleProvider = new GoogleAuthProvider();

if (isFirebaseConfigured) {
  const firebaseApp = initializeApp(FIREBASE_CONFIG);
  auth = getAuth(firebaseApp);
  db = getFirestore(firebaseApp);
}

// Fixed weekly schedule (no rotation; unassigned cells stay blank)
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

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

const TOTAL_WEEKLY_TASKS = FIXED_SCHEDULE.reduce(
  (sum, row) => sum + Object.values(row.tasks).filter(Boolean).length,
  0
);

const TASK_META = {
  'buang sampah': {
    dot: 'bg-rose-500',
    badge:
      'bg-rose-100/90 text-rose-900 ring-1 ring-rose-300/90 hover:bg-rose-200 dark:bg-rose-950/80 dark:text-rose-200 dark:ring-rose-700/70 dark:hover:bg-rose-900/80',
    pillActive:
      'bg-rose-100 text-rose-900 ring-1 ring-rose-300 dark:bg-rose-950 dark:text-rose-200 dark:ring-rose-700',
  },
  'cuci singki': {
    dot: 'bg-emerald-500',
    badge:
      'bg-emerald-100/90 text-emerald-900 ring-1 ring-emerald-300/90 hover:bg-emerald-200 dark:bg-emerald-950/80 dark:text-emerald-200 dark:ring-emerald-700/70 dark:hover:bg-emerald-900/80',
    pillActive:
      'bg-emerald-100 text-emerald-900 ring-1 ring-emerald-300 dark:bg-emerald-950 dark:text-emerald-200 dark:ring-emerald-700',
  },
  'kemas meja': {
    dot: 'bg-sky-500',
    badge:
      'bg-sky-100/90 text-sky-900 ring-1 ring-sky-300/90 hover:bg-sky-200 dark:bg-sky-950/80 dark:text-sky-200 dark:ring-sky-700/70 dark:hover:bg-sky-900/80',
    pillActive:
      'bg-sky-100 text-sky-900 ring-1 ring-sky-300 dark:bg-sky-950 dark:text-sky-200 dark:ring-sky-700',
  },
  'sapu lantai': {
    dot: 'bg-amber-500',
    badge:
      'bg-amber-100/90 text-amber-900 ring-1 ring-amber-300/90 hover:bg-amber-200 dark:bg-amber-950/80 dark:text-amber-200 dark:ring-amber-700/70 dark:hover:bg-amber-900/80',
    pillActive:
      'bg-amber-100 text-amber-900 ring-1 ring-amber-300 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-700',
  },
};

const LIVE_MOTIFS = [
  { id: 'm1', symbol: '✦', speed: 0.08, className: 'top-16 left-[6%] text-lg text-indigo-500/45 dark:text-indigo-400/35 animate-live-spark' },
  { id: 'm2', symbol: '+', speed: -0.06, className: 'top-32 right-[8%] text-xl font-bold text-emerald-600/40 dark:text-emerald-400/35 animate-live-right' },
  { id: 'm3', symbol: '◇', speed: 0.05, className: 'top-[38%] left-[4%] text-base text-sky-600/40 dark:text-sky-400/35 animate-live-left' },
  { id: 'm4', symbol: '✦', speed: -0.09, className: 'top-[52%] right-[5%] text-base text-amber-600/45 dark:text-amber-300/35 animate-live-spark' },
  { id: 'm5', symbol: '+', speed: 0.07, className: 'top-[70%] left-[9%] text-lg font-bold text-rose-500/35 dark:text-rose-400/30 animate-live-right' },
  { id: 'm6', symbol: '◇', speed: -0.05, className: 'top-[78%] right-[12%] text-lg text-indigo-500/40 dark:text-indigo-400/35 animate-live-left' },
  { id: 'm7', symbol: '✦', speed: 0.06, className: 'top-[24%] left-[48%] hidden md:block text-sm text-emerald-600/30 dark:text-emerald-400/25 animate-live-left' },
  { id: 'm8', symbol: '+', speed: -0.07, className: 'top-[62%] left-[52%] hidden md:block text-base font-bold text-sky-600/30 dark:text-sky-400/25 animate-live-right' },
];

function getTodayDayName() {
  const jsDay = new Date().getDay();
  return jsDay === 0 ? 'Sunday' : DAYS[jsDay - 1];
}

function makeTaskKey(housemate, day) {
  return `${housemate}__${day}`;
}

export default function App() {
  const todayName = getTodayDayName();

  // Subtle scroll offset for live background parallax
  const [scrollY, setScrollY] = useState(0);

  // Dark mode persisted in localStorage (defaults to false / light)
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('dorm_dark_mode') === 'true';
    } catch {
      return false;
    }
  });

  // Toast notification state
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  // Shake feedback when signed-out user tries to send
  const [composerShake, setComposerShake] = useState(false);
  const shakeTimerRef = useRef(null);

  const [selectedHousemate, setSelectedHousemate] = useState('all');
  const [selectedDay, setSelectedDay] = useState(todayName);
  const [activeTaskFilter, setActiveTaskFilter] = useState('all');

  // Completed tasks map: { "danee__Monday": { doneBy: "...", task: "...", day: "..." } }
  const [completedTasks, setCompletedTasks] = useState(() => {
    try {
      const raw = localStorage.getItem('dorm_completed_tasks');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [togglingKey, setTogglingKey] = useState('');
  const [resettingWeek, setResettingWeek] = useState(false);

  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(isFirebaseConfigured);
  const [messages, setMessages] = useState([
    {
      id: 'welcome-1',
      senderName: 'Dorm Board',
      senderEmail: 'dorm@local',
      text: 'Fixed weekly schedule is active. Anyone can read chat; sign in with Google to post.',
      createdAtLabel: 'Pinned',
    },
  ]);
  const [draft, setDraft] = useState('');
  const [chatError, setChatError] = useState('');
  const [sending, setSending] = useState(false);
  const chatEndRef = useRef(null);

  useEffect(() => {
    let rafId = null;
    function onScroll() {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        setScrollY(window.scrollY || 0);
        rafId = null;
      });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  function showToast(message, { showSignIn = false, tone = 'info' } = {}) {
    setToast({
      id: Date.now(),
      message,
      showSignIn,
      tone,
    });
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 4500);
  }

  function triggerComposerShake() {
    setComposerShake(false);
    if (shakeTimerRef.current) {
      clearTimeout(shakeTimerRef.current);
    }
    requestAnimationFrame(() => {
      setComposerShake(true);
      shakeTimerRef.current = setTimeout(() => {
        setComposerShake(false);
      }, 360);
    });
  }

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('dorm_dark_mode', String(darkMode));
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    };
  }, []);

  function applyThemeClass(nextDark) {
    const root = document.documentElement;
    if (nextDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    setDarkMode(nextDark);
  }

  function handleToggleTheme() {
    const nextDark = !darkMode;
    if (typeof document !== 'undefined' && typeof document.startViewTransition === 'function') {
      document.startViewTransition(() => {
        applyThemeClass(nextDark);
      });
    } else {
      applyThemeClass(nextDark);
    }
  }

  useEffect(() => {
    try {
      localStorage.setItem('dorm_completed_tasks', JSON.stringify(completedTasks));
    } catch {
      // ignore storage errors
    }
  }, [completedTasks]);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  // Sync task completions from Firestore even when signed out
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
        setCompletedTasks(nextMap);
      },
      (err) => {
        setChatError(err.message || 'Unable to sync task checkmarks.');
      }
    );

    return () => unsub();
  }, []);

  // Read live chat messages from Firestore even when signed out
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
              : 'Just now',
          };
        });
        setMessages(list);
        setChatError('');
      },
      (err) => {
        setChatError(err.message || 'Unable to load chat messages.');
      }
    );

    return () => unsub();
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  async function toggleTaskCompletion(housemate, day, task) {
    if (!task) return;
    const key = makeTaskKey(housemate, day);
    const isCurrentlyDone = Boolean(completedTasks[key]);
    const actorName = user?.displayName || user?.email || 'Housemate';
    setTogglingKey(key);
    setChatError('');

    setCompletedTasks((prev) => {
      const copy = { ...prev };
      if (isCurrentlyDone) {
        delete copy[key];
      } else {
        copy[key] = {
          doneBy: actorName,
          task,
          day,
        };
      }
      return copy;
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
        setChatError(err.message || 'Could not save checkmark to Firestore.');
      }
    }

    setTogglingKey('');
  }

  async function handleResetWeekCheckmarks() {
    setResettingWeek(true);
    setChatError('');
    setCompletedTasks({});

    if (isFirebaseConfigured && db) {
      try {
        const snap = await getDocs(collection(db, 'dorm_task_completions'));
        await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
      } catch (err) {
        setChatError(err.message || 'Could not clear checkmarks in Firestore.');
      }
    }

    setResettingWeek(false);
  }

  const visibleRows = useMemo(() => {
    return FIXED_SCHEDULE.filter((row) => {
      const matchesHousemate =
        selectedHousemate === 'all' || row.housemate === selectedHousemate;
      if (!matchesHousemate) return false;
      if (activeTaskFilter === 'all') return true;
      return Object.values(row.tasks).includes(activeTaskFilter);
    });
  }, [selectedHousemate, activeTaskFilter]);

  const dayAssignments = useMemo(() => {
    return FIXED_SCHEDULE.map((row) => ({
      housemate: row.housemate,
      task: row.tasks[selectedDay] || '',
      key: makeTaskKey(row.housemate, selectedDay),
    })).filter((entry) => entry.task);
  }, [selectedDay]);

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
    TOTAL_WEEKLY_TASKS > 0 ? Math.round((completedCount / TOTAL_WEEKLY_TASKS) * 100) : 0;

  const hasActiveFilters =
    selectedHousemate !== 'all' || activeTaskFilter !== 'all' || selectedDay !== todayName;

  function resetFilters() {
    setSelectedHousemate('all');
    setActiveTaskFilter('all');
    setSelectedDay(todayName);
  }

  async function handleGoogleLogin() {
    setChatError('');
    if (!isFirebaseConfigured || !auth) {
      showToast('Add your Firebase config in FIREBASE_CONFIG first.', { tone: 'warn' });
      return;
    }
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in with Google — you can post in chat now.', { tone: 'success' });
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
      showToast('Signed out — chat is still visible in read-only mode.', { tone: 'info' });
    } catch (err) {
      setChatError(err.message || 'Sign-out failed.');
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
    if (!trimmed) return;
    setChatError('');

    if (!isFirebaseConfigured || !db) {
      setChatError('Configure Firebase to save chat messages.');
      return;
    }

    if (!user) {
      triggerComposerShake();
      showToast('You need to sign in with Google before posting in chat.', {
        showSignIn: true,
        tone: 'warn',
      });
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
    } catch (err) {
      const msg = err.message || 'Could not send message.';
      setChatError(msg);
      showToast(msg, { tone: 'warn' });
    } finally {
      setSending(false);
    }
  }

  const isChatLocked = isFirebaseConfigured && !user;

  return (
    <div className="font-sans relative min-h-dvh overflow-x-clip bg-gradient-to-br from-slate-100 via-indigo-50/50 to-emerald-50/40 text-slate-900 antialiased transition-colors duration-200 selection:bg-indigo-200 selection:text-indigo-950 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950/60 dark:text-slate-100 dark:selection:bg-indigo-700 dark:selection:text-white">
      {/* Live Moving Background Motifs with Scroll Parallax */}
      <div
        aria-hidden="true"
        className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      >
        {LIVE_MOTIFS.map((item) => {
          const offsetY = Math.max(-90, Math.min(90, scrollY * item.speed));
          return (
            <div
              key={item.id}
              style={{ transform: `translate3d(0, ${offsetY}px, 0)` }}
              className={`pointer-events-none fixed transition-transform duration-150 ease-out ${item.className}`}
            >
              <span className="block leading-none">{item.symbol}</span>
            </div>
          );
        })}
      </div>

      {/* Floating Toast Notification */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="no-print animate-toast-in fixed bottom-4 right-4 left-4 sm:left-auto sm:bottom-5 sm:right-5 z-50 flex max-w-sm items-center gap-3 rounded-2xl border border-slate-200/90 bg-white/95 px-4 py-3 text-xs font-medium text-slate-900 shadow-xl sm:text-sm dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100"
        >
          <span
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
              toast.tone === 'success'
                ? 'bg-emerald-500'
                : toast.tone === 'warn'
                ? 'bg-amber-500'
                : 'bg-indigo-500'
            }`}
          />
          <p className="flex-1 leading-snug">{toast.message}</p>
          {toast.showSignIn && (
            <button
              type="button"
              onClick={() => {
                setToast(null);
                handleGoogleLogin();
              }}
              className="shrink-0 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-all duration-200 hover:bg-indigo-700 active:scale-95 cursor-pointer"
            >
              Sign in
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
            className="shrink-0 rounded-md px-1.5 py-0.5 text-xs font-bold text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      <div className="relative z-10 mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Hero Header */}
        <header className="no-print animate-fade-up flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/95 px-5 py-5 shadow-sm transition-shadow duration-200 hover:shadow-md sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/80 dark:text-emerald-300 dark:ring-emerald-800/70">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-soft-pulse" />
                Today: {todayName}
              </span>
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200/70 dark:bg-indigo-950/80 dark:text-indigo-300 dark:ring-indigo-800/70">
                8 Housemates · Fixed Weekly Roster
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              Dorm Cleaning Timetable
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Consistent weekly schedule · Tap any task badge or checkmark to mark done
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Dark Mode Toggle */}
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Toggle dark mode"
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:bg-indigo-50/60 active:translate-y-0 active:scale-[0.98] sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-indigo-500 dark:hover:bg-slate-700 cursor-pointer"
            >
              <span
                className={`inline-block h-2.5 w-2.5 rounded-full transition-colors duration-200 ${
                  darkMode ? 'bg-amber-400' : 'bg-indigo-600'
                }`}
              />
              <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-10 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition-all duration-200 hover:-translate-y-0.5 hover:bg-indigo-100 active:translate-y-0 active:scale-[0.98] sm:text-sm dark:border-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300 dark:hover:bg-indigo-900 cursor-pointer"
              >
                Reset View
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:bg-indigo-50/60 hover:shadow active:translate-y-0 active:scale-[0.98] sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-indigo-500 dark:hover:bg-slate-700 cursor-pointer"
            >
              Print
            </button>
          </div>
        </header>

        {/* Weekly Completion Progress Bar */}
        <section
          style={{ animationDelay: '50ms' }}
          className="no-print animate-fade-up rounded-2xl border border-slate-200/80 bg-white/95 px-5 py-4 shadow-sm transition-shadow duration-200 dark:border-slate-800 dark:bg-slate-900/95"
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Weekly Completion
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                {completedCount} / {TOTAL_WEEKLY_TASKS} done ({progressPercent}%)
              </span>
            </div>

            {completedCount > 0 && (
              <button
                type="button"
                disabled={resettingWeek}
                onClick={handleResetWeekCheckmarks}
                className="rounded-lg px-2.5 py-1 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50 dark:text-rose-300 dark:hover:bg-rose-950/60 cursor-pointer"
              >
                {resettingWeek ? 'Clearing...' : 'Clear Checkmarks'}
              </button>
            )}
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
            <div
              style={{ width: `${progressPercent}%` }}
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-sky-500 to-emerald-500 transition-all duration-500 ease-out"
            />
          </div>
        </section>

        {/* Controls, Day Pills & Selected Day Card */}
        <section
          style={{ animationDelay: '90ms' }}
          className="no-print animate-fade-up grid grid-cols-1 gap-4 rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-sm lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900/95"
        >
          <div className="flex flex-col gap-3 lg:col-span-7">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="housemate-select"
                  className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400"
                >
                  Housemate
                </label>
                <select
                  id="housemate-select"
                  value={selectedHousemate}
                  onChange={(e) => setSelectedHousemate(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium text-slate-900 shadow-2xs transition-all duration-200 hover:border-indigo-400 hover:bg-white focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-indigo-500 dark:focus:bg-slate-800"
                >
                  <option value="all">All 8 housemates</option>
                  {FIXED_SCHEDULE.map((row) => (
                    <option key={row.housemate} value={row.housemate}>
                      {row.housemate}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="day-select"
                  className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400"
                >
                  Selected Day
                </label>
                <select
                  id="day-select"
                  value={selectedDay}
                  onChange={(e) => setSelectedDay(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium text-slate-900 shadow-2xs transition-all duration-200 hover:border-indigo-400 hover:bg-white focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-indigo-500 dark:focus:bg-slate-800"
                >
                  {DAYS.map((day) => (
                    <option key={day} value={day}>
                      {day} {day === todayName ? '(Today)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick Day Switcher Pills */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {DAYS.map((day) => {
                const isSelected = day === selectedDay;
                const isToday = day === todayName;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={`min-h-9 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-95 cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-600 text-white shadow-xs dark:bg-indigo-500'
                        : 'bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white'
                    }`}
                  >
                    {day.slice(0, 3)}
                    {isToday && !isSelected ? ' •' : ''}
                  </button>
                );
              })}
            </div>

            {/* Interactive Task Legend Filter */}
            <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Tasks:
              </span>
              {Object.entries(TASK_META).map(([taskName, meta]) => {
                const isActive = activeTaskFilter === taskName;
                return (
                  <button
                    key={taskName}
                    type="button"
                    onClick={() =>
                      setActiveTaskFilter((prev) => (prev === taskName ? 'all' : taskName))
                    }
                    className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 active:scale-95 cursor-pointer ${
                      isActive
                        ? `${meta.pillActive} ring-2 ring-indigo-500/60 shadow-2xs`
                        : 'bg-slate-50 text-slate-700 ring-1 ring-slate-200/80 hover:bg-slate-100 dark:bg-slate-800/80 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                    {taskName}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Assignment Card with Checkmarks */}
          <div
            key={`${selectedDay}-${activeTaskFilter}`}
            className="animate-msg-pop flex flex-col justify-between rounded-xl border border-indigo-100/90 bg-gradient-to-br from-indigo-50/85 via-white to-emerald-50/40 p-4 transition-colors duration-200 lg:col-span-5 dark:border-slate-800 dark:from-slate-800/90 dark:via-slate-900 dark:to-indigo-950/50"
          >
            <div>
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-950 dark:text-indigo-200">
                    {selectedDay} Schedule
                  </span>
                  {selectedDay === todayName && (
                    <span className="ml-2 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      TODAY
                    </span>
                  )}
                </div>
                <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                  {dayAssignments.filter((i) => completedTasks[i.key]).length}/
                  {dayAssignments.length} done
                </span>
              </div>

              {dayAssignments.length === 0 ? (
                <p className="rounded-lg bg-white/75 px-3 py-4 text-center text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                  No tasks assigned on {selectedDay}.
                </p>
              ) : (
                <ul className="max-h-36 space-y-1.5 overflow-y-auto pr-1 text-xs">
                  {dayAssignments.map((item) => {
                    const meta = TASK_META[item.task];
                    const isDone = Boolean(completedTasks[item.key]);
                    const isDimmed =
                      activeTaskFilter !== 'all' && item.task !== activeTaskFilter;

                    return (
                      <li
                        key={item.key}
                        className={`flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white/90 px-2.5 py-1.5 transition-all duration-200 hover:border-indigo-200 dark:border-slate-700/80 dark:bg-slate-800/80 dark:hover:border-indigo-600 ${
                          isDimmed ? 'opacity-40' : 'opacity-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            toggleTaskCompletion(item.housemate, selectedDay, item.task)
                          }
                          className="flex min-h-7 min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                        >
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] font-bold transition-all duration-200 ${
                              isDone
                                ? 'animate-check-pop border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-300 bg-white text-transparent dark:border-slate-600 dark:bg-slate-900'
                            }`}
                          >
                            ✓
                          </span>
                          <span
                            className={`truncate font-semibold transition-colors ${
                              isDone
                                ? 'text-slate-400 line-through dark:text-slate-500'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {item.housemate}
                          </span>
                        </button>

                        <span
                          className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold transition-opacity ${
                            meta ? meta.badge : 'bg-slate-100 text-slate-800'
                          } ${isDone ? 'opacity-60' : 'opacity-100'}`}
                        >
                          {item.task}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </section>

        {/* Weekly Timetable Table */}
        <section
          style={{ animationDelay: '150ms' }}
          className="animate-fade-up overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-shadow duration-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[840px] table-fixed border-collapse text-center">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-100/90 dark:border-slate-700 dark:bg-slate-800/90">
                  <th className="sticky left-0 z-10 w-[22%] border-r border-slate-300 bg-slate-100 px-4 py-3.5 text-left text-xs font-bold uppercase tracking-wider text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    Housemate
                  </th>
                  {DAYS.map((day) => {
                    const isHighlightedDay = day === selectedDay;
                    const isToday = day === todayName;
                    return (
                      <th
                        key={day}
                        onClick={() => setSelectedDay(day)}
                        title={`Focus ${day}`}
                        className={`w-[11.14%] border-r border-slate-200 px-2 py-3.5 text-xs font-bold uppercase tracking-wider transition-colors duration-200 last:border-r-0 cursor-pointer dark:border-slate-700/80 ${
                          isHighlightedDay
                            ? 'bg-indigo-100/90 text-indigo-950 dark:bg-indigo-950/80 dark:text-indigo-200'
                            : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-700/70'
                        }`}
                      >
                        <div className="flex flex-col items-center gap-0.5">
                          <span>{day.slice(0, 3)}</span>
                          <span
                            className={`text-[10px] font-semibold normal-case ${
                              isToday
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {isToday ? 'Today' : day}
                          </span>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200/90 dark:divide-slate-800">
                {visibleRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                    >
                      No housemates match the current filter.{' '}
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="font-semibold text-indigo-600 underline hover:text-indigo-800 dark:text-indigo-400 cursor-pointer"
                      >
                        Reset filters
                      </button>
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((row, rowIndex) => {
                    const rowTasks = Object.values(row.tasks).filter(Boolean);
                    const rowDone = DAYS.filter(
                      (d) => row.tasks[d] && completedTasks[makeTaskKey(row.housemate, d)]
                    ).length;

                    return (
                      <tr
                        key={row.housemate}
                        style={{ animationDelay: `${180 + rowIndex * 35}ms` }}
                        className="animate-fade-up group transition-colors duration-200 hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                      >
                        <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-3 text-left transition-colors duration-200 group-hover:bg-indigo-50/50 dark:border-slate-800 dark:bg-slate-900 dark:group-hover:bg-slate-800/90">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-200">
                              {row.housemate}
                            </span>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                rowDone === rowTasks.length && rowTasks.length > 0
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                              }`}
                            >
                              {rowDone}/{rowTasks.length}
                            </span>
                          </div>
                        </td>

                        {DAYS.map((day) => {
                          const task = row.tasks[day] || '';
                          const meta = task ? TASK_META[task] : null;
                          const taskKey = makeTaskKey(row.housemate, day);
                          const isDone = Boolean(completedTasks[taskKey]);
                          const isToggling = togglingKey === taskKey;
                          const isSelectedCol = day === selectedDay;
                          const isFilteredOut =
                            activeTaskFilter !== 'all' && task && task !== activeTaskFilter;

                          return (
                            <td
                              key={taskKey}
                              className={`h-14 border-r border-slate-200 px-1.5 py-2 transition-colors duration-200 last:border-r-0 dark:border-slate-800 ${
                                isSelectedCol
                                  ? 'bg-indigo-50/30 dark:bg-indigo-950/25'
                                  : 'bg-white dark:bg-slate-900'
                              }`}
                            >
                              {task ? (
                                <button
                                  type="button"
                                  disabled={isToggling}
                                  onClick={() => toggleTaskCompletion(row.housemate, day, task)}
                                  title={
                                    isDone
                                      ? `Completed — click to uncheck (${task})`
                                      : `Click to mark ${task} as done`
                                  }
                                  className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold leading-tight shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.03] hover:shadow-xs active:scale-95 cursor-pointer ${
                                    meta ? meta.badge : 'bg-slate-100 text-slate-800'
                                  } ${
                                    isDone
                                      ? 'ring-2 ring-emerald-500/80 opacity-85 line-through decoration-emerald-700 decoration-2 dark:decoration-emerald-400'
                                      : ''
                                  } ${isFilteredOut ? 'opacity-25' : ''}`}
                                >
                                  {isDone && (
                                    <span className="animate-check-pop inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-600 text-[9px] font-bold text-white no-underline">
                                      ✓
                                    </span>
                                  )}
                                  <span>{task}</span>
                                </button>
                              ) : null}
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
        </section>

        {/* Housemate Chat */}
        <section
          style={{ animationDelay: '240ms' }}
          className="no-print animate-fade-up rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-sm transition-shadow duration-200 hover:shadow-md sm:p-6 dark:border-slate-800 dark:bg-slate-900/95"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                  Housemate Chat
                </h2>
                {isChatLocked && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-300/70 dark:bg-amber-950/80 dark:text-amber-300 dark:ring-amber-800/70">
                    Read-only · Sign in to post
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 sm:text-sm dark:text-slate-400">
                {isFirebaseConfigured
                  ? user
                    ? 'Signed in — your messages post live to housemates'
                    : 'Everyone can read messages · Sign in with Google to send replies'
                  : 'Preview mode — configure Firebase to enable live chat'}
              </p>
            </div>

            {isFirebaseConfigured && !authLoading && (
              <div>
                {user ? (
                  <div className="animate-msg-pop flex items-center gap-2.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <span className="max-w-[160px] sm:max-w-[180px] truncate font-semibold text-slate-900 dark:text-white">
                      {user.displayName || user.email}
                    </span>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition-all duration-150 hover:bg-rose-50 hover:text-rose-700 hover:ring-rose-200 active:scale-95 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-rose-950 dark:hover:text-rose-300 cursor-pointer"
                    >
                      Sign out
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    className="min-h-10 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-indigo-700 hover:shadow active:translate-y-0 active:scale-[0.98] sm:text-sm cursor-pointer"
                  >
                    Sign in with Google
                  </button>
                )}
              </div>
            )}
          </div>

          {chatError && (
            <div className="animate-msg-pop mb-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800 sm:text-sm dark:border-rose-900 dark:bg-rose-950/80 dark:text-rose-200">
              {chatError}
            </div>
          )}

          <div className="mb-4 flex max-h-72 flex-col gap-2.5 overflow-y-auto rounded-xl border border-slate-200/90 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            {messages.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No messages yet. Say hello to start the thread!
              </p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className="animate-msg-pop rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-2xs transition-all duration-200 hover:border-indigo-200 hover:shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-800"
                >
                  <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {m.senderName}
                    </span>
                    <span className="tabular-nums">{m.createdAtLabel}</span>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {m.text}
                  </p>
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Sign-In Notice Banner When Signed Out */}
          {isChatLocked && (
            <div className="animate-msg-pop mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/90 bg-amber-50/80 px-4 py-3 text-xs text-amber-950 sm:text-sm dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-200/80 text-[11px] font-bold text-amber-900 dark:bg-amber-900 dark:text-amber-200">
                  !
                </span>
                <span>You need to sign in with Google to post messages in Housemate Chat.</span>
              </div>
              <button
                type="button"
                onClick={handleGoogleLogin}
                className="min-h-9 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-amber-800 active:scale-95 dark:bg-amber-600 dark:hover:bg-amber-500 cursor-pointer"
              >
                Sign in with Google
              </button>
            </div>
          )}

          <form
            onSubmit={handleSendMessage}
            onClick={isChatLocked ? handleLockedComposerClick : undefined}
            className={`flex flex-col gap-2.5 sm:flex-row ${
              composerShake ? 'animate-gentle-shake' : ''
            }`}
          >
            <input
              type="text"
              placeholder={
                isChatLocked
                  ? 'Sign in with Google to write a message...'
                  : 'Write a message (e.g., swapping buang sampah today)...'
              }
              value={draft}
              disabled={isChatLocked}
              onChange={(e) => setDraft(e.target.value)}
              className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-all duration-200 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/15 disabled:cursor-not-allowed disabled:border-amber-200 disabled:bg-amber-50/40 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:disabled:border-slate-800 dark:disabled:bg-slate-900/70 dark:disabled:text-slate-500"
            />
            <button
              type="submit"
              disabled={sending || isChatLocked}
              className="min-h-11 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-indigo-600 hover:shadow active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 disabled:hover:translate-y-0 disabled:hover:shadow-none dark:bg-indigo-600 dark:hover:bg-indigo-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-600 cursor-pointer"
            >
              {sending ? 'Sending...' : isChatLocked ? 'Sign in to Send' : 'Send'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}