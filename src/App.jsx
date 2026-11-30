import React, { useEffect, useMemo, useState } from 'react';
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
  addDoc,
  query,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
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

const TASK_BADGE_CLASSES = {
  'buang sampah':
    'bg-rose-100 text-rose-900 ring-1 ring-rose-300/90 hover:bg-rose-200/90',
  'cuci singki':
    'bg-emerald-100 text-emerald-900 ring-1 ring-emerald-300/90 hover:bg-emerald-200/90',
  'kemas meja':
    'bg-sky-100 text-sky-900 ring-1 ring-sky-300/90 hover:bg-sky-200/90',
  'sapu lantai':
    'bg-amber-100 text-amber-900 ring-1 ring-amber-300/90 hover:bg-amber-200/90',
};

function getTodayDayName() {
  const jsDay = new Date().getDay();
  return jsDay === 0 ? 'Sunday' : DAYS[jsDay - 1];
}

export default function App() {
  const todayName = getTodayDayName();
  const [selectedHousemate, setSelectedHousemate] = useState('all');
  const [selectedDay, setSelectedDay] = useState(todayName);
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(isFirebaseConfigured);
  const [messages, setMessages] = useState([
    {
      id: 'welcome-1',
      senderName: 'Dorm Board',
      senderEmail: 'dorm@local',
      text: 'Fixed weekly schedule is active. Sign in with Google to post live chat messages.',
      createdAtLabel: 'Pinned',
    },
  ]);
  const [draft, setDraft] = useState('');
  const [chatError, setChatError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !db || !user) return;

    const q = query(
      collection(db, 'dorm_chat_messages'),
      orderBy('createdAt', 'asc'),
      limit(100)
    );

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((doc) => {
          const data = doc.data();
          const ts = data.createdAt?.toDate ? data.createdAt.toDate() : null;
          return {
            id: doc.id,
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
  }, [user]);

  const visibleRows = useMemo(() => {
    if (selectedHousemate === 'all') return FIXED_SCHEDULE;
    return FIXED_SCHEDULE.filter((row) => row.housemate === selectedHousemate);
  }, [selectedHousemate]);

  const dayAssignments = useMemo(() => {
    return FIXED_SCHEDULE.map((row) => ({
      housemate: row.housemate,
      task: row.tasks[selectedDay] || '',
    })).filter((entry) => entry.task);
  }, [selectedDay]);

  async function handleGoogleLogin() {
    setChatError('');
    if (!isFirebaseConfigured || !auth) {
      setChatError('Add your Firebase config in FIREBASE_CONFIG first to use Google Sign-In.');
      return;
    }
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setChatError(err.message || 'Google sign-in failed.');
    }
  }

  async function handleLogout() {
    setChatError('');
    if (!auth) return;
    try {
      await signOut(auth);
    } catch (err) {
      setChatError(err.message || 'Sign-out failed.');
    }
  }

  async function handleSendMessage(e) {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    setChatError('');

    if (!isFirebaseConfigured || !db || !user) {
      setChatError('Sign in with Google and configure Firebase to save chat messages.');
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
      setChatError(err.message || 'Could not send message.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="font-sans min-h-screen bg-gradient-to-br from-slate-100 via-indigo-50/40 to-emerald-50/40 text-slate-900 antialiased selection:bg-indigo-200 selection:text-indigo-950">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Header */}
        <header className="no-print animate-fade-up flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/85 px-6 py-5 shadow-sm backdrop-blur-md transition-all duration-300 hover:shadow-md">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500 animate-soft-pulse" />
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Fixed Weekly Roster
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Dorm Cleaning Timetable
            </h1>
            <p className="text-sm text-slate-600">
              Same weekly duties every week · Unassigned days stay clean and blank
            </p>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:bg-indigo-50/60 hover:shadow active:translate-y-0 active:scale-[0.98] cursor-pointer"
          >
            <span>Print Timetable</span>
          </button>
        </header>

        {/* Controls & Day Summary */}
        <section
          style={{ animationDelay: '75ms' }}
          className="no-print animate-fade-up grid grid-cols-1 gap-4 rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md md:grid-cols-3"
        >
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="housemate-select"
              className="text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Filter by Housemate
            </label>
            <select
              id="housemate-select"
              value={selectedHousemate}
              onChange={(e) => setSelectedHousemate(e.target.value)}
              className="rounded-xl border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium text-slate-900 shadow-2xs transition-all duration-200 hover:border-indigo-400 hover:bg-white focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/15"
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
              className="text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Inspect Day Tasks
            </label>
            <select
              id="day-select"
              value={selectedDay}
              onChange={(e) => setSelectedDay(e.target.value)}
              className="rounded-xl border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium text-slate-900 shadow-2xs transition-all duration-200 hover:border-indigo-400 hover:bg-white focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/15"
            >
              {DAYS.map((day) => (
                <option key={day} value={day}>
                  {day} {day === todayName ? '(Today)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div
            key={selectedDay}
            className="animate-msg-pop rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/80 to-white px-4 py-3 transition-all duration-300"
          >
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-indigo-900">
                {selectedDay} Duties
              </span>
              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                {dayAssignments.length} assigned
              </span>
            </div>

            {dayAssignments.length === 0 ? (
              <p className="text-xs text-slate-500">No tasks assigned on {selectedDay}.</p>
            ) : (
              <ul className="max-h-24 space-y-1 overflow-y-auto pr-1 text-xs text-slate-700">
                {dayAssignments.map((item) => (
                  <li
                    key={`${selectedDay}-${item.housemate}-${item.task}`}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white/80 px-2 py-1 transition-colors duration-150 hover:bg-indigo-50/70"
                  >
                    <span className="truncate font-semibold text-slate-800">{item.housemate}</span>
                    <span className="shrink-0 font-medium text-indigo-700">{item.task}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Timetable */}
        <section
          style={{ animationDelay: '150ms' }}
          className="animate-fade-up overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-shadow duration-300 hover:shadow-md"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] table-fixed border-collapse text-center">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-100/90">
                  <th className="w-[21%] border-r border-slate-300 px-3 py-3.5 text-left text-xs font-bold uppercase tracking-wider text-slate-700">
                    Housemate
                  </th>
                  {DAYS.map((day) => {
                    const isHighlightedDay = day === selectedDay;
                    return (
                      <th
                        key={day}
                        className={`w-[11.28%] border-r border-slate-200 px-2 py-3.5 text-xs font-bold uppercase tracking-wider transition-colors duration-200 last:border-r-0 ${
                          isHighlightedDay
                            ? 'bg-indigo-100/80 text-indigo-950'
                            : 'text-slate-700'
                        }`}
                      >
                        <div className="flex flex-col items-center gap-0.5">
                          <span>{day.slice(0, 3)}</span>
                          <span className="text-[10px] font-medium normal-case text-slate-500">
                            {day === todayName ? 'Today' : day}
                          </span>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200">
                {visibleRows.map((row, rowIndex) => (
                  <tr
                    key={row.housemate}
                    style={{ animationDelay: `${180 + rowIndex * 35}ms` }}
                    className="animate-fade-up group transition-colors duration-200 hover:bg-slate-50/80"
                  >
                    <td className="border-r border-slate-200 bg-white px-3 py-3 text-left text-sm font-semibold text-slate-800 transition-colors duration-200 group-hover:bg-indigo-50/40">
                      <span className="block truncate">{row.housemate}</span>
                    </td>

                    {DAYS.map((day) => {
                      const task = row.tasks[day] || '';
                      const badgeClass = task ? TASK_BADGE_CLASSES[task] : '';
                      const isSelectedCol = day === selectedDay;

                      return (
                        <td
                          key={`${row.housemate}-${day}`}
                          className={`h-14 border-r border-slate-200 px-1.5 py-2 transition-colors duration-200 last:border-r-0 ${
                            isSelectedCol ? 'bg-indigo-50/25' : 'bg-white'
                          }`}
                        >
                          {task ? (
                            <span
                              className={`inline-flex items-center justify-center rounded-lg px-2 py-1 text-xs font-semibold leading-tight shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.03] hover:shadow-xs ${badgeClass}`}
                            >
                              {task}
                            </span>
                          ) : null}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Housemate Chat */}
        <section
          style={{ animationDelay: '240ms' }}
          className="no-print animate-fade-up rounded-2xl border border-slate-200/80 bg-white/90 p-6 shadow-sm backdrop-blur-md transition-shadow duration-300 hover:shadow-md"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                Housemate Chat
              </h2>
              <p className="text-xs text-slate-600 sm:text-sm">
                {isFirebaseConfigured
                  ? 'Sign in with Google to coordinate cleaning swaps and updates'
                  : 'Preview mode — configure Firebase to enable live Google SSO chat'}
              </p>
            </div>

            {isFirebaseConfigured && !authLoading && (
              <div>
                {user ? (
                  <div className="animate-msg-pop flex items-center gap-2.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <span className="max-w-[180px] truncate font-semibold text-slate-900">
                      {user.displayName || user.email}
                    </span>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition-all duration-150 hover:bg-rose-50 hover:text-rose-700 hover:ring-rose-200 active:scale-95 cursor-pointer"
                    >
                      Sign out
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-indigo-700 hover:shadow active:translate-y-0 active:scale-[0.98] sm:text-sm cursor-pointer"
                  >
                    Sign in with Google
                  </button>
                )}
              </div>
            )}
          </div>

          {chatError && (
            <div className="animate-msg-pop mb-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800 sm:text-sm">
              {chatError}
            </div>
          )}

          <div className="mb-4 flex max-h-72 flex-col gap-2.5 overflow-y-auto rounded-xl border border-slate-200/90 bg-slate-50/80 p-3.5">
            {isFirebaseConfigured && !user ? (
              <p className="py-6 text-center text-sm text-slate-500">
                Sign in with Google above to view and post housemate messages.
              </p>
            ) : messages.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No messages yet. Say hello to start the thread!
              </p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className="animate-msg-pop rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-2xs transition-all duration-200 hover:border-indigo-200 hover:shadow-xs"
                >
                  <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="font-bold text-slate-800">{m.senderName}</span>
                    <span className="tabular-nums">{m.createdAtLabel}</span>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-700">{m.text}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSendMessage} className="flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              placeholder={
                !isFirebaseConfigured || user
                  ? 'Write a message (e.g., swapping buang sampah today)...'
                  : 'Sign in with Google to type a message...'
              }
              value={draft}
              disabled={isFirebaseConfigured && !user}
              onChange={(e) => setDraft(e.target.value)}
              className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-all duration-200 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/15 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
            />
            <button
              type="submit"
              disabled={sending || (isFirebaseConfigured && !user)}
              className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-indigo-600 hover:shadow active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:hover:translate-y-0 disabled:hover:shadow-none cursor-pointer"
            >
              {sending ? 'Sending...' : 'Send'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
