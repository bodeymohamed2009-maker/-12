// =====================================================
// SmartCare – Firebase Config
// =====================================================
// ضع بيانات Firebase الحقيقية هنا إذا كان لديك مشروع
// أو اتركها فارغة لاستخدام الـ Mock Mode
// =====================================================
const REAL_FIREBASE_CONFIG = {
  apiKey: "",           // <-- ضع مفتاحك هنا
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

const IS_MOCK_MODE = !REAL_FIREBASE_CONFIG.apiKey || REAL_FIREBASE_CONFIG.apiKey === "";

let db, auth;

if (!IS_MOCK_MODE) {
  // ✅ Real Firebase Mode
  try {
    if (!firebase.apps.length) {
      firebase.initializeApp(REAL_FIREBASE_CONFIG);
    }
    db = firebase.firestore();
    auth = firebase.auth();
    console.log("✅ SmartCare: Firebase connected (Real Mode)");
  } catch (e) {
    console.error("Firebase init failed:", e);
    setupMockMode();
  }
} else {
  // ✅ Mock Mode – no Firebase calls at all
  console.log("🟡 SmartCare: Running in Mock/Offline Mode");
  setupMockMode();
}

function setupMockMode() {
  // Mock auth
  auth = {
    _listeners: [],
    onAuthStateChanged(cb) {
      // Fire immediately from localStorage
      const isLogged = localStorage.getItem('mock_logged_in') === 'true';
      setTimeout(() => {
        if (isLogged) cb({ uid: 'mock-user-123', email: localStorage.getItem('mock_email') || 'parent@smartcare.com' });
        else cb(null);
      }, 300);
      // Return unsubscribe
      return () => {};
    },
    signInWithEmailAndPassword: async (email, pass) => {
      return new Promise((resolve, reject) => {
        setTimeout(() => {
          if (email && pass && pass.length >= 6) {
            localStorage.setItem('mock_logged_in', 'true');
            localStorage.setItem('mock_email', email);
            resolve({ user: { uid: 'mock-user-123', email } });
          } else if (!pass || pass.length < 6) {
            reject({ code: 'auth/wrong-password', message: 'Wrong password' });
          } else {
            reject({ code: 'auth/invalid-email', message: 'Invalid email' });
          }
        }, 700);
      });
    },
    createUserWithEmailAndPassword: async (email, pass) => {
      return new Promise((resolve, reject) => {
        setTimeout(() => {
          if (email && pass) {
            localStorage.setItem('mock_logged_in', 'true');
            localStorage.setItem('mock_email', email);
            resolve({ user: { uid: 'mock-user-' + Date.now(), email } });
          } else {
            reject({ code: 'auth/invalid-email', message: 'Invalid email' });
          }
        }, 700);
      });
    },
    signOut: async () => {
      localStorage.removeItem('mock_logged_in');
      localStorage.removeItem('mock_email');
      return Promise.resolve();
    },
    sendPasswordResetEmail: async (email) => {
      if (!email) throw { code: 'auth/invalid-email' };
      return Promise.resolve();
    },
    currentUser: null
  };

  // Mock Firestore db
  db = {
    collection: (name) => ({
      doc: (id) => ({
        get: async () => ({ exists: false, data: () => ({}) }),
        set: async () => {},
        update: async () => {},
        delete: async () => {},
        collection: (subName) => ({
          orderBy: () => ({
            limit: () => ({
              get: async () => ({ empty: true, docs: [] }),
              onSnapshot: (cb) => { cb({ empty: true, docs: [] }); return () => {}; }
            })
          }),
          add: async () => ({ id: 'mock-' + Math.random().toString(36).substr(2,9) })
        })
      }),
      where: (field, op, val) => ({
        where: (f2, op2, v2) => ({
          get: async () => ({ empty: true, docs: [] }),
          onSnapshot: (cb) => { cb({ empty: true, docs: [] }); return () => {}; }
        }),
        get: async () => ({ empty: true, docs: [] }),
        onSnapshot: (cb) => { cb({ empty: true, docs: [] }); return () => {}; }
      }),
      add: async () => ({ id: 'mock-' + Math.random().toString(36).substr(2,9) })
    })
  };
}
