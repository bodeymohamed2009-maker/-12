// Generic utilities
function showToast(msg, type = 'info') {
  const host = document.getElementById('toast-host');
  const toast = document.createElement('div');
  const klass = type === 'error' ? 'bad' : type === 'success' ? 'good' : '';
  toast.className = `toast ${klass}`.trim();
  toast.innerHTML = `<div>${msg}</div><button class="x" aria-label="Close">✕</button>`;

  const remove = () => toast.remove();
  toast.querySelector('button')?.addEventListener('click', remove);
  setTimeout(remove, 3200);

  if (host) {
    host.appendChild(toast);
    return;
  }

  toast.style.position = 'fixed';
  toast.style.bottom = '20px';
  toast.style.left = '50%';
  toast.style.transform = 'translateX(-50%)';
  toast.style.backgroundColor = type === 'error' ? '#ff4757' : '#00c896';
  toast.style.color = '#fff';
  toast.style.padding = '12px 24px';
  toast.style.borderRadius = '10px';
  toast.style.zIndex = '9999';
  document.body.appendChild(toast);
}

function smartNavigate(path, opts = {}) {
  const { replace = false } = opts;
  if (window.SmartCare && typeof window.SmartCare.navigate === 'function') {
    window.SmartCare.navigate(path, { replace });
    return;
  }
  const target = (path || '').includes('.html') ? path : `index.html#${path.startsWith('/') ? path : '/' + path}`;
  if (replace) window.location.replace(target);
  else window.location.href = target;
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function calcAge(birthDateStr) {
  if (!birthDateStr) return '';
  const d = typeof birthDateStr.toDate === 'function' ? birthDateStr.toDate() : new Date(birthDateStr);
  const now = new Date();
  const diff = now - d;
  const ageDate = new Date(diff); 
  return Math.abs(ageDate.getUTCFullYear() - 1970) + (currentLang === 'ar' ? ' سنوات' : ' years');
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = typeof dateStr.toDate === 'function' ? dateStr.toDate() : new Date(dateStr);
  return d.toLocaleDateString(currentLang === 'ar' ? 'ar-EG' : 'en-US');
}

function timeAgo(date) {
  if (!date) return '';
  const d = typeof date.toDate === 'function' ? date.toDate() : new Date(date);
  const diff = Math.floor((new Date() - d) / 1000);
  if (diff < 60) return currentLang === 'ar' ? 'الآن' : 'just now';
  if (diff < 3600) return Math.floor(diff/60) + (currentLang === 'ar' ? ' د' : ' m');
  if (diff < 86400) return Math.floor(diff/3600) + (currentLang === 'ar' ? ' س' : ' h');
  return Math.floor(diff/86400) + (currentLang === 'ar' ? ' يوم' : ' d');
}

function getVitalStatus(type, val) {
  if (val === null || val === undefined) return 'normal';
  if (type === 'heart_rate') {
    if (val > 120) return 'high';
    if (val < 60) return 'low';
    return 'normal';
  }
  if (type === 'temperature') {
    if (val >= 38.0) return 'high';
    if (val < 36.0) return 'low';
    return 'normal';
  }
  if (type === 'spo2') {
    if (val < 94) return 'low';
    return 'normal';
  }
  return 'normal';
}

function logoutUser() {
  auth.signOut().then(() => smartNavigate('/login', { replace: true }));
}

function requireAuth(cb) {
  auth.onAuthStateChanged(user => {
    if (user) cb(user);
    else smartNavigate('/login', { replace: true });
  });
}

function guestOnly() {
  auth.onAuthStateChanged(user => {
    if (user) smartNavigate('/parent', { replace: true });
  });
}

function setupNavbar(user, userData) {
  document.getElementById('nav-avatar').textContent = (userData.name || user.email || '?').charAt(0).toUpperCase();
  document.getElementById('nav-user-name').textContent = userData.name || user.email;
  document.getElementById('nav-user-role').textContent = t('parentAdded');
}

function setupUserDropdown() {
  const avatar = document.getElementById('nav-avatar');
  const dd = document.getElementById('user-dropdown');
  avatar.addEventListener('click', () => dd.classList.toggle('active'));
  document.addEventListener('click', e => {
    if (!avatar.contains(e.target) && !dd.contains(e.target)) dd.classList.remove('active');
  });
}

// ------ Firestore Mocks / Calls ------ //
// Using localStorage as Mock DB if Firebase is not configured properly
function guid() { return Math.random().toString(36).substring(2, 15); }

async function getUserProfile(uid) {
  if (!uid) return {};
  const localUsers = readJson('sc_users', {});
  const local = localUsers[uid] || {};
  try {
    const doc = await db.collection('users').doc(uid).get();
    const remote = (doc && typeof doc.data === 'function' ? doc.data() : null) || {};
    return { ...local, ...remote };
  } catch {
    return local;
  }
}

async function setUserProfile(uid, data) {
  if (!uid) return;
  const localUsers = readJson('sc_users', {});
  localUsers[uid] = { ...(localUsers[uid] || {}), ...data, uid };
  writeJson('sc_users', localUsers);
  try {
    await db.collection('users').doc(uid).set(localUsers[uid], { merge: true });
  } catch {}
}

function normalizeBirthDate(value) {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate().toISOString();
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

async function createChild(parentUid, data) {
  const id = guid() + guid();
  const child = {
    id,
    user_id: parentUid,
    name: data.name || '',
    national_id: data.national_id || '',
    birth_date: normalizeBirthDate(data.birth_date) || normalizeBirthDate(data.birthDate) || null,
    weight: data.weight ?? null,
    blood_type: data.blood_type || '',
    allergies: Array.isArray(data.allergies) ? data.allergies : [],
    bracelet_connected: !!data.bracelet_connected,
    createdAt: new Date().toISOString()
  };
  const children = readJson('sc_children', []);
  children.push(child);
  writeJson('sc_children', children);
  try {
    await db.collection('children').doc(id).set({
      ...child,
      birth_date: (typeof firebase !== 'undefined' && firebase.firestore && firebase.firestore.Timestamp && child.birth_date)
        ? firebase.firestore.Timestamp.fromDate(new Date(child.birth_date))
        : child.birth_date
    });
  } catch {}
  return child;
}

async function updateChild(childId, parentUid, patch) {
  const children = readJson('sc_children', []);
  const idx = children.findIndex(c => c.id === childId && (!parentUid || c.user_id === parentUid));
  if (idx !== -1) {
    children[idx] = {
      ...children[idx],
      ...patch,
      birth_date: patch.birth_date ? normalizeBirthDate(patch.birth_date) : children[idx].birth_date
    };
    writeJson('sc_children', children);
  }
  try {
    const data = { ...patch };
    if (data.birth_date) {
      data.birth_date = (typeof firebase !== 'undefined' && firebase.firestore && firebase.firestore.Timestamp)
        ? firebase.firestore.Timestamp.fromDate(new Date(normalizeBirthDate(data.birth_date)))
        : normalizeBirthDate(data.birth_date);
    }
    await db.collection('children').doc(childId).update(data);
  } catch {}
}

async function getChild(id) {
  const c = readJson('sc_children', []).find(x => x.id === id);
  if (c) return c;
  try {
    const doc = await db.collection('children').doc(id).get();
    return { id: doc.id, ...doc.data() };
  } catch(e) { return null; }
}

async function searchChildByNationalId(nid) {
  const children = readJson('sc_children', []);
  const c = children.find(x => x.national_id === nid);
  if (c) return c;
  try {
    const snap = await db.collection('children').where('national_id', '==', nid).get();
    if (snap.empty) return null;
    return { id: snap.docs[0].id, ...snap.docs[0].data() };
  } catch { return null; }
}

async function getChildrenByParent(uid) {
  const local = readJson('sc_children', []).filter(x => x.user_id === uid);
  try {
    const snap = await db.collection('children').where('user_id', '==', uid).get();
    const remote = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const byId = new Map();
    for (const r of remote) byId.set(r.id, r);
    for (const l of local) byId.set(l.id, { ...(byId.get(l.id) || {}), ...l });
    return [...byId.values()];
  } catch(e) {
    return local;
  }
}

async function getLatestVitals(childId) {
  const r = JSON.parse(localStorage.getItem(`sc_vitals_${childId}`)||'[]');
  // Only show real device readings (ESP32). Ignore old mock/sim entries.
  const real = Array.isArray(r) ? r.filter(x => {
    const src = String(x?.source || '').toLowerCase();
    return src === 'esp32' || src === 'esp32_http';
  }) : [];
  if (real.length > 0) return real[real.length-1];
  try {
    const snap = await db.collection('vitals').doc(childId).collection('readings').orderBy('timestamp','desc').limit(1).get();
    return snap.empty ? null : snap.docs[0].data();
  } catch {
    // No fake vitals: show empty until real readings arrive.
    return null;
  }
}

async function getVitalsHistory(childId, limit) {
  const r = JSON.parse(localStorage.getItem(`sc_vitals_${childId}`)||'[]');
  const real = Array.isArray(r) ? r.filter(x => {
    const src = String(x?.source || '').toLowerCase();
    return src === 'esp32' || src === 'esp32_http';
  }) : [];
  if (real.length > limit) return real.slice(-limit);
  if (real.length > 0) return real;
  try {
    const snap = await db.collection('vitals').doc(childId).collection('readings').orderBy('timestamp','desc').limit(limit).get();
    return snap.docs.map(d => d.data()).reverse();
  } catch {
    // No fake history: empty chart until real readings arrive.
    return [];
  }
}

function normalizeVitalsTimestamp(value) {
  if (!value) return new Date();
  if (value instanceof Date) return value;
  if (typeof value?.toDate === 'function') return value.toDate();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

function coerceNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function normalizeVitalsReading(reading, fallbackSource) {
  const r = reading || {};
  return {
    heart_rate: coerceNumber(r.heart_rate ?? r.hr ?? r.heartRate),
    temperature: coerceNumber(r.temperature ?? r.temp ?? r.t),
    spo2: coerceNumber(r.spo2 ?? r.spO2 ?? r.oxygen ?? r.o2),
    battery: coerceNumber(r.battery ?? r.batt ?? r.battery_level),
    device_id: r.device_id ? String(r.device_id) : (r.deviceId ? String(r.deviceId) : null),
    timestamp: normalizeVitalsTimestamp(r.timestamp ?? r.ts),
    source: String(r.source || fallbackSource || 'unknown')
  };
}

async function saveVitalsReading(childId, reading, opts = {}) {
  if (!childId) throw new Error('Missing childId');
  const normalized = normalizeVitalsReading(reading, opts.source);

  // Immediate UX warnings (toast) with cooldown to avoid spam.
  try {
    const cooldownMs = 60 * 1000;
    const now = Date.now();
    const store = (window.__sc_warn || (window.__sc_warn = {}));
    const key = (t) => `${childId}:${t}`;
    const canToast = (t) => !store[key(t)] || (now - store[key(t)] > cooldownMs);
    const mark = (t) => { store[key(t)] = now; };

    if (typeof normalized.temperature === 'number' && normalized.temperature >= 38.0 && canToast('high_temp')) {
      mark('high_temp');
      if (typeof showToast === 'function') {
        showToast((currentLang === 'ar' ? 'تنبيه: حرارة مرتفعة' : 'Warning: High temperature') + ` (${normalized.temperature}°C)`, 'error');
      }
    }
    if (typeof normalized.heart_rate === 'number' && (normalized.heart_rate > 140 || normalized.heart_rate < 50) && canToast('abnormal_hr')) {
      mark('abnormal_hr');
      if (typeof showToast === 'function') {
        showToast((currentLang === 'ar' ? 'تنبيه: نبض غير طبيعي' : 'Warning: Abnormal pulse') + ` (${normalized.heart_rate})`, 'error');
      }
    }
  } catch {}

  const list = readJson(`sc_vitals_${childId}`, []);
  list.push(normalized);
  writeJson(`sc_vitals_${childId}`, list);

  try {
    await db.collection('vitals').doc(childId).collection('readings').add(normalized);
  } catch {}

  try {
    await maybeCreateAlertsForVitals(childId, normalized);
  } catch {}

  try {
    window.dispatchEvent(new CustomEvent('smartcare:vitals', { detail: { childId, reading: normalized } }));
  } catch {}

  return normalized;
}

async function simulateVitals(childId) {
  const v = {
    heart_rate: Math.floor(70 + Math.random() * 40),
    temperature: +(36.0 + Math.random() * 3).toFixed(1),
    spo2: Math.floor(92 + Math.random() * 8),
    battery: Math.floor(40 + Math.random() * 60),
    timestamp: new Date(),
    source: 'sim'
  };
  return saveVitalsReading(childId, v, { source: 'sim' });
}

async function createAlert(childId, data) {
  const alert = {
    id: guid() + guid(),
    child_id: childId,
    type: data.type || 'info',
    message: data.message || '',
    severity: data.severity || 'warning',
    value: data.value ?? null,
    threshold: data.threshold ?? null,
    read: false,
    timestamp: data.timestamp || new Date().toISOString()
  };
  const alerts = readJson('sc_alerts', []);
  alerts.push(alert);
  writeJson('sc_alerts', alerts);
  try {
    await db.collection('alerts').doc(alert.id).set(alert);
  } catch {}
  return alert;
}

function recentSimilarAlertExists(childId, type, windowMs) {
  const now = Date.now();
  const alerts = readJson('sc_alerts', []);
  return alerts.some(a => a.child_id === childId && a.type === type && !a.read && (now - new Date(a.timestamp).getTime()) < windowMs);
}

async function maybeCreateAlertsForVitals(childId, v) {
  const cooldown = 12 * 60 * 1000;
  const hr = v.heart_rate ?? null;
  const tmp = v.temperature ?? null;
  const sp = v.spo2 ?? null;

  if (typeof tmp === 'number' && tmp >= 39.0 && !recentSimilarAlertExists(childId, 'high_temp', cooldown)) {
    await createAlert(childId, { type: 'high_temp', severity: 'critical', value: tmp, threshold: 39.0 });
  } else if (typeof tmp === 'number' && tmp >= 38.0 && !recentSimilarAlertExists(childId, 'high_temp', cooldown)) {
    await createAlert(childId, { type: 'high_temp', severity: 'warning', value: tmp, threshold: 38.0 });
  }

  if (typeof sp === 'number' && sp < 94 && !recentSimilarAlertExists(childId, 'low_spo2', cooldown)) {
    await createAlert(childId, { type: 'low_spo2', severity: sp < 92 ? 'critical' : 'warning', value: sp, threshold: 94 });
  }

  if (typeof hr === 'number' && hr > 120 && !recentSimilarAlertExists(childId, 'high_hr', cooldown)) {
    await createAlert(childId, { type: 'high_hr', severity: hr > 140 ? 'critical' : 'warning', value: hr, threshold: 120 });
  }

  if (typeof hr === 'number' && hr < 60 && !recentSimilarAlertExists(childId, 'low_hr', cooldown)) {
    await createAlert(childId, { type: 'low_hr', severity: hr < 50 ? 'critical' : 'warning', value: hr, threshold: 60 });
  }
}

async function getUnreadAlerts(childId) {
  const alerts = readJson('sc_alerts', [])
                     .filter(a => a.child_id === childId && !a.read);
  try {
    const snap = await db.collection('alerts').where('child_id','==',childId).where('read','==',false).get();
    return snap.docs.map(d => ({id:d.id, ...d.data()})).concat(alerts);
  } catch { return alerts; }
}
async function markAlertRead(alertId) {
  const alerts = readJson('sc_alerts', []);
  const a = alerts.find(x => x.id === alertId);
  if (a) { a.read = true; writeJson('sc_alerts', alerts); }
  try { await db.collection('alerts').doc(alertId).update({read:true}); } catch {}
}

// ------ Records (Dual Mode logic here) ------
async function getMedicalHistory(childId) {
  const r = readJson(`sc_records_${childId}`, []);
  try {
    const snap = await db.collection('medicalHistory').where('child_id','==',childId).get();
    const fb = snap.docs.map(d => ({id:d.id, ...d.data()}));
    const all = r.concat(fb);
    all.sort((a,b) => new Date(b.date) - new Date(a.date));
    return all;
  } catch {
    r.sort((a,b) => new Date(b.date) - new Date(a.date));
    return r;
  }
}

async function addMedicalRecord(childId, userId, data, isDoctor = false) {
  const record = {
    ...data,
    id: guid(),
    child_id: childId,
    created_by: userId,
    source: isDoctor ? 'doctor' : 'parent',
    verified: isDoctor,
    timestamp: new Date().toISOString()
  };
  const list = readJson(`sc_records_${childId}`, []);
  list.push(record);
  writeJson(`sc_records_${childId}`, list);
  try {
    await db.collection('medicalHistory').doc(record.id).set(record);
  } catch {}
}

async function updateMedicalRecord(id, data) {
  let updated = false;
  // Local check
  for (let key in localStorage) {
    if (key.startsWith('sc_records_')) {
      let list = JSON.parse(localStorage.getItem(key));
      let idx = list.findIndex(r => r.id === id);
      if (idx !== -1) {
        list[idx] = { ...list[idx], ...data };
        localStorage.setItem(key, JSON.stringify(list));
        updated = true;
      }
    }
  }
  try { await db.collection('medicalHistory').doc(id).update(data); } catch {}
}

async function deleteMedicalRecord(id) {
  for (let key in localStorage) {
    if (key.startsWith('sc_records_')) {
      let list = readJson(key, []);
      let filtered = list.filter(r => r.id !== id);
      writeJson(key, filtered);
    }
  }
  try { await db.collection('medicalHistory').doc(id).delete(); } catch {}
}

// Tokens
async function createQRToken(childId, ownerId, expiresHours) {
  const token = guid() + guid();
  const data = {
    token, child_id: childId, created_by: ownerId, access_type: "write", // Write as per dual mode
    expires_at: Date.now() + (expiresHours * 3600 * 1000)
  };
  const list = readJson('sc_qr_tokens', []);
  list.push(data);
  writeJson('sc_qr_tokens', list);
  try { await db.collection('qr_tokens').doc(token).set(data); } catch {}
  return token;
}

async function validateQRToken(token) {
  const list = readJson('sc_qr_tokens', []);
  const tLocal = list.find(x => x.token === token);
  let tk = tLocal;
  if (!tk) {
    try {
      const doc = await db.collection('qr_tokens').doc(token).get();
      if (doc.exists) tk = doc.data();
    } catch {}
  }
  if (!tk) return { valid: false, reason: 'not_found' };
  if (tk.expires_at < Date.now()) return { valid: false, reason: 'expired' };
  return { valid: true, child_id: tk.child_id, access_type: tk.access_type };
}
