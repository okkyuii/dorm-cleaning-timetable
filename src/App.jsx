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

const TASK_STYLES = {
  'buang sampah': {
    bg: '#f6b8b0',
    text: '#5a1c16',
    border: '#d9958d',
  },
  'cuci singki': {
    bg: '#b7dfc3',
    text: '#174926',
    border: '#8ec29d',
  },
  'kemas meja': {
    bg: '#b8d8f2',
    text: '#163e61',
    border: '#8cbce3',
  },
  'sapu lantai': {
    bg: '#f9d4a4',
    text: '#633b0c',
    border: '#deb57d',
  },
};

function getTodayDayName() {
  const jsDay = new Date().getDay();
  return jsDay === 0 ? 'Sunday' : DAYS[jsDay - 1];
}

export default function App() {
  const [selectedHousemate, setSelectedHousemate] = useState('all');
  const [selectedDay, setSelectedDay] = useState(getTodayDayName);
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
    <div className="page-shell">
      <header className="top-bar no-print">
        <div>
          <h1>Dorm Cleaning Timetable</h1>
          <p className="subtitle">Fixed weekly schedule · Blank cells mean no task assigned</p>
        </div>
        <div className="top-actions">
          <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
            Print Timetable
          </button>
        </div>
      </header>

      <section className="card no-print controls-grid">
        <div className="control-group">
          <label htmlFor="housemate-select">Filter by housemate</label>
          <select
            id="housemate-select"
            value={selectedHousemate}
            onChange={(e) => setSelectedHousemate(e.target.value)}
          >
            <option value="all">All 8 housemates</option>
            {FIXED_SCHEDULE.map((row) => (
              <option key={row.housemate} value={row.housemate}>
                {row.housemate}
              </option>
            ))}
          </select>
        </div>

        <div className="control-group">
          <label htmlFor="day-select">Check designated tasks for day</label>
          <select
            id="day-select"
            value={selectedDay}
            onChange={(e) => setSelectedDay(e.target.value)}
          >
            {DAYS.map((day) => (
              <option key={day} value={day}>
                {day} {day === getTodayDayName() ? '(Today)' : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="today-summary">
          <span className="summary-title">{selectedDay} Assignments</span>
          {dayAssignments.length === 0 ? (
            <span className="summary-empty">No tasks assigned</span>
          ) : (
            <ul className="summary-list">
              {dayAssignments.map((item) => (
                <li key={`${selectedDay}-${item.housemate}-${item.task}`}>
                  <strong>{item.housemate}</strong>: {item.task}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="card table-card">
        <div className="table-wrap">
          <table className="timetable">
            <thead>
              <tr>
                <th className="col-housemate">HOUSEMATE</th>
                {DAYS.map((day) => (
                  <th key={day} className="col-day">
                    {day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr key={row.housemate}>
                  <td className="cell-housemate">{row.housemate}</td>
                  {DAYS.map((day) => {
                    const task = row.tasks[day] || '';
                    const style = task ? TASK_STYLES[task] : null;
                    return (
                      <td
                        key={`${row.housemate}-${day}`}
                        className="cell-day"
                        style={
                          style
                            ? {
                                backgroundColor: style.bg,
                                color: style.text,
                                borderColor: '#4b5563',
                              }
                            : {
                                backgroundColor: '#ffffff',
                                color: '#111827',
                                borderColor: '#4b5563',
                              }
                        }
                      >
                        {task}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card chat-card no-print">
        <div className="chat-header">
          <div>
            <h2>Housemate Chat</h2>
            <p className="subtitle">
              {isFirebaseConfigured
                ? 'Signed-in Google accounts can post updates & task swaps'
                : 'Preview mode — add your Firebase config to enable live Google SSO chat'}
            </p>
          </div>

          {isFirebaseConfigured && !authLoading && (
            <div>
              {user ? (
                <div className="auth-badge">
                  <span>{user.displayName || user.email}</span>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
                    Sign out
                  </button>
                </div>
              ) : (
                <button type="button" className="btn btn-primary" onClick={handleGoogleLogin}>
                  Sign in with Google
                </button>
              )}
            </div>
          )}
        </div>

        {chatError && <div className="error-banner">{chatError}</div>}

        <div className="chat-log">
          {isFirebaseConfigured && !user ? (
            <p className="muted-note">Sign in with Google above to view and send messages.</p>
          ) : messages.length === 0 ? (
            <p className="muted-note">No messages yet. Start the conversation below.</p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="chat-msg">
                <div className="chat-meta">
                  <strong>{m.senderName}</strong>
                  <span>{m.createdAtLabel}</span>
                </div>
                <p>{m.text}</p>
              </div>
            ))
          )}
        </div>

        <form className="chat-form" onSubmit={handleSendMessage}>
          <input
            type="text"
            placeholder={
              !isFirebaseConfigured || user
                ? 'Message housemates (e.g. swapping buang sampah)...'
                : 'Sign in with Google to type a message...'
            }
            value={draft}
            disabled={isFirebaseConfigured && !user}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={sending || (isFirebaseConfigured && !user)}
          >
            {sending ? 'Sending...' : 'Send'}
          </button>
        </form>
      </section>
    </div>
  );
}