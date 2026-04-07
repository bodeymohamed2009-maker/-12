(function () {
  const appRoot = document.getElementById('app');
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  function $(sel, root = document) {
    return root.querySelector(sel);
  }
  function $all(sel, root = document) {
    return Array.from(root.querySelectorAll(sel));
  }

  function on(root, eventName, selector, handler) {
    const listener = (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const hit = target.closest(selector);
      if (!hit || !root.contains(hit)) return;
      handler(event, hit);
    };
    root.addEventListener(eventName, listener);
    return () => root.removeEventListener(eventName, listener);
  }

  function safeText(value) {
    return String(value ?? '').replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
  }

  function parseHash() {
    const raw = (location.hash || '#/').slice(1) || '/';
    const normalized = raw.startsWith('/') ? raw : '/' + raw;
    const qIndex = normalized.indexOf('?');
    const path = qIndex === -1 ? normalized : normalized.slice(0, qIndex);
    const query = new URLSearchParams(qIndex === -1 ? '' : normalized.slice(qIndex + 1));
    return { path, query };
  }

  function navigate(path, opts = {}) {
    const { replace = false } = opts;
    const target = `#${path.startsWith('/') ? path : '/' + path}`;
    if (replace) {
      const base = `${location.pathname}${location.search}`;
      location.replace(`${base}${target}`);
      return;
    }
    location.hash = target;
  }

  async function authOnce() {
    return new Promise((resolve) => {
      const unsub = auth.onAuthStateChanged((user) => {
        try {
          if (typeof unsub === 'function') unsub();
        } catch {}
        resolve(user || null);
      });
    });
  }

  const state = { cleanup: null };
  window.SmartCare = { navigate };

  function setCurrentNav(path) {
    $all('[data-nav]').forEach((a) => a.removeAttribute('aria-current'));
    const group =
      path.startsWith('/parent') ? 'parent' : path.startsWith('/doctor') ? 'doctor' : path.startsWith('/system') ? 'system' : 'home';
    const hit = $(`[data-nav="${group}"]`);
    if (hit) hit.setAttribute('aria-current', 'page');
  }

  function syncTopbarAuth(user, profile) {
    const authActions = document.getElementById('auth-actions');
    const userMenu = document.getElementById('user-menu');
    const userSummary = document.getElementById('user-summary');
    const userName = document.getElementById('user-name');
    const userRole = document.getElementById('user-role');
    const dashboardLink = document.getElementById('user-dashboard-link');

    const navParent = document.querySelector('[data-nav="parent"]');
    const navDoctor = document.querySelector('[data-nav="doctor"]');
    const navSystem = document.querySelector('[data-nav="system"]');
    if (!authActions || !userMenu || !userSummary || !userName || !userRole) return;

    if (!user) {
      authActions.classList.remove('hidden');
      userMenu.classList.add('hidden');
      if (navParent) navParent.classList.add('hidden');
      if (navDoctor) navDoctor.classList.remove('hidden');
      if (navSystem) navSystem.classList.remove('hidden');
      return;
    }
    authActions.classList.add('hidden');
    userMenu.classList.remove('hidden');
    const displayName = profile?.name || user.email || 'User';
    userName.textContent = displayName;
    userRole.textContent = profile?.role ? (profile.role === 'doctor' ? t('doctor') : t('parent')) : '—';
    userSummary.textContent = (displayName || 'U').trim().charAt(0).toUpperCase();

    const role = profile?.role || 'parent';
    const isDoctor = role === 'doctor';
    if (dashboardLink) dashboardLink.setAttribute('href', isDoctor ? '#/doctor' : '#/parent');

    if (navParent) navParent.classList.toggle('hidden', isDoctor);
    if (navDoctor) navDoctor.classList.toggle('hidden', !isDoctor);
    if (navSystem) navSystem.classList.remove('hidden');
  }

  function view(title, html, mount) {
    return { title, html, mount };
  }

  function mountView(v) {
    if (state.cleanup) {
      try {
        state.cleanup();
      } catch {}
      state.cleanup = null;
    }
    document.title = v.title ? `${v.title} — SmartCare` : 'SmartCare Bracelet';
    appRoot.innerHTML = v.html;
    try {
      updateUITexts();
    } catch {}
    state.cleanup = (typeof v.mount === 'function' ? v.mount() : null) || null;
    document.getElementById('main')?.focus?.();
  }

  function routeGuardRequiresAuth(path) {
    return path.startsWith('/parent') || path.startsWith('/system/esp32');
  }

  function renderLanding() {
    const flow = window.SMARTCARE_FLOW;
    const parentSteps = (flow?.parentFlow || [])
      .map(
        (s) => `<li class="item"><div>
        <div class="item-title">${safeText(currentLang === 'ar' ? s.ar : s.en)}</div>
        <div class="item-sub">${safeText(s.en)}</div>
      </div><span class="pill">→</span></li>`
      )
      .join('');
    const doctorSteps = (flow?.doctorFlow || [])
      .map(
        (s) => `<li class="item"><div>
        <div class="item-title">${safeText(currentLang === 'ar' ? s.ar : s.en)}</div>
        <div class="item-sub">${safeText(s.en)}</div>
      </div><span class="pill">→</span></li>`
      )
      .join('');

    return view(
      'SmartCare',
      `
      <section class="hero-grid">
        <div class="liquid card">
          <div class="kicker">SmartCare Bracelet</div>
          <h1 class="h1" style="margin:10px 0 8px;">
            <span data-i18n="appTagline">${safeText(t('appTagline'))}</span>
          </h1>
          <p class="muted" style="max-width:72ch">
            Real‑time vitals, instant alerts, and secure doctor access — designed as a scalable SaaS workflow (Parent + Doctor + Verification).
          </p>

          <div class="hero-actions">
            <a class="btn primary" href="#/register">✦ <span data-i18n="register">${safeText(t('register'))}</span></a>
            <a class="btn" href="#/login">↗ <span data-i18n="login">${safeText(t('login'))}</span></a>
            <a class="btn ghost" href="#/doctor">🩺 <span data-i18n="doctorPortal">${safeText(t('doctorPortal'))}</span></a>
          </div>

          <div class="mt-2 grid-2">
            <div class="stat">
              <div>
                <div class="item-title" data-i18n="realtimeTitle">${safeText(t('realtimeTitle'))}</div>
                <div class="item-sub">Firestore listeners • Instant UI updates • Notifications</div>
              </div>
              <span class="pill good">Live</span>
            </div>
            <div class="stat">
              <div>
                <div class="item-title" data-i18n="emergencyTitle">${safeText(t('emergencyTitle'))}</div>
                <div class="item-sub">Critical temp → Emergency UI + share profile</div>
              </div>
              <span class="pill bad">SOS</span>
            </div>
          </div>
        </div>

        <aside class="stack">
          <section class="liquid card">
            <div class="split">
              <div>
                <div class="kicker" data-i18n="parentApp">${safeText(t('parentApp'))}</div>
                <div class="muted">Register → Add child → Connect → Monitor</div>
              </div>
              <a class="btn small" href="#/parent">↗</a>
            </div>
            <ol class="list mt-1" aria-label="Parent flow">${parentSteps}</ol>
          </section>

          <section class="liquid card">
            <div class="split">
              <div>
                <div class="kicker" data-i18n="doctorPortal">${safeText(t('doctorPortal'))}</div>
                <div class="muted">QR token or National ID → View → Add verified record</div>
              </div>
              <a class="btn small" href="#/doctor">↗</a>
            </div>
            <ol class="list mt-1" aria-label="Doctor flow">${doctorSteps}</ol>
          </section>
        </aside>
      </section>
      `,
      () => null
    );
  }

  function renderLogin() {
    return view(
      t('login'),
      `
      <section class="liquid card" style="max-width:520px; margin-inline:auto;">
        <div class="dialog-head">
          <div>
            <div class="kicker">SmartCare</div>
            <div class="h2" data-i18n="login">${safeText(t('login'))}</div>
            <div class="muted" data-i18n="appTagline">${safeText(t('appTagline'))}</div>
          </div>
        </div>

        <form class="form" id="login-form" autocomplete="on">
          <div class="field">
            <label class="label" for="login-email" data-i18n="email">${safeText(t('email'))}</label>
            <input class="input" id="login-email" type="email" required autocomplete="email" />
          </div>
          <div class="field">
            <label class="label" for="login-pass" data-i18n="password">${safeText(t('password'))}</label>
            <input class="input" id="login-pass" type="password" required autocomplete="current-password" />
          </div>

          <div id="login-error" class="error hidden"></div>

          <button class="btn primary block" type="submit">
            <span data-i18n="loginBtn">${safeText(t('loginBtn'))}</span>
          </button>

          <div class="split faint">
            <button class="btn small ghost" type="button" id="forgot-btn" data-i18n="forgotPassword">${safeText(
              t('forgotPassword')
            )}</button>
            <a class="btn small" href="#/register" data-i18n="register">${safeText(t('register'))}</a>
          </div>

          <div class="faint" style="text-align:center">
            <a href="#/doctor" class="muted" data-i18n="doctorAccess">${safeText(t('doctorAccess'))}</a>
          </div>
        </form>
      </section>
      `,
      () => {
        const form = $('#login-form');
        const errEl = $('#login-error');
        const forgotBtn = $('#forgot-btn');
        if (!form || !errEl || !forgotBtn) return null;

        forgotBtn.addEventListener('click', async () => {
          const email = $('#login-email')?.value?.trim?.() || '';
          if (!email) {
            showToast(t('required'), 'error');
            return;
          }
          try {
            await auth.sendPasswordResetEmail(email);
            showToast(currentLang === 'ar' ? 'تم إرسال رابط إعادة التعيين' : 'Reset link sent', 'success');
          } catch {
            showToast(t('tryAgain'), 'error');
          }
        });

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          errEl.classList.add('hidden');
          const email = $('#login-email')?.value?.trim?.() || '';
          const pass = $('#login-pass')?.value || '';

          const submit = form.querySelector('button[type="submit"]');
          if (submit) submit.disabled = true;

          try {
            await auth.signInWithEmailAndPassword(email, pass);
            const user = await authOnce();
            const profile = await getUserProfile(user?.uid);
            if (profile?.role === 'doctor') navigate('/doctor', { replace: true });
            else navigate('/parent', { replace: true });
          } catch (err) {
            errEl.textContent = err?.message || t('error');
            errEl.classList.remove('hidden');
          } finally {
            if (submit) submit.disabled = false;
          }
        });

        return null;
      }
    );
  }

  function renderRegister() {
    return view(
      t('register'),
      `
      <section class="liquid card" style="max-width:620px; margin-inline:auto;">
        <div class="dialog-head">
          <div>
            <div class="kicker">SmartCare</div>
            <div class="h2" data-i18n="register">${safeText(t('register'))}</div>
            <div class="muted" data-i18n="appTagline">${safeText(t('appTagline'))}</div>
          </div>
        </div>

        <form class="form" id="register-form" autocomplete="on">
          <div class="field">
            <label class="label" data-i18n="role">${safeText(t('role'))}</label>
            <div class="split">
              <label class="pill" style="cursor:pointer;">
                <input type="radio" name="role" value="parent" checked />
                <span data-i18n="parent">${safeText(t('parent'))}</span>
              </label>
              <label class="pill" style="cursor:pointer;">
                <input type="radio" name="role" value="doctor" />
                <span data-i18n="doctor">${safeText(t('doctor'))}</span>
              </label>
            </div>
          </div>

          <div class="form-row">
            <div class="field">
              <label class="label" for="reg-name" data-i18n="name">${safeText(t('name'))}</label>
              <input class="input" id="reg-name" type="text" required autocomplete="name" />
            </div>
            <div class="field">
              <label class="label" for="reg-phone" data-i18n="phone">${safeText(t('phone'))}</label>
              <input class="input" id="reg-phone" type="tel" autocomplete="tel" />
            </div>
          </div>

          <div class="field">
            <label class="label" for="reg-email" data-i18n="email">${safeText(t('email'))}</label>
            <input class="input" id="reg-email" type="email" required autocomplete="email" />
          </div>

          <div class="field">
            <label class="label" for="reg-nid" data-i18n="nationalId">${safeText(t('nationalId'))}</label>
            <input class="input" id="reg-nid" type="text" inputmode="numeric" pattern="\\d{14}" maxlength="14" placeholder="14" />
            <div class="hint">${currentLang === 'ar' ? 'اختياري. اكتب 14 رقمًا بدون مسافات.' : 'Optional. Enter 14 digits without spaces.'}</div>
          </div>

          <div class="field hidden" id="specialty-field">
            <label class="label" for="reg-specialty" data-i18n="specialty">${safeText(t('specialty'))}</label>
            <input class="input" id="reg-specialty" type="text" />
          </div>

          <div class="form-row">
            <div class="field">
              <label class="label" for="reg-pass" data-i18n="password">${safeText(t('password'))}</label>
              <input class="input" id="reg-pass" type="password" required autocomplete="new-password" />
            </div>
            <div class="field">
              <label class="label" for="reg-confirm" data-i18n="confirmPassword">${safeText(t('confirmPassword'))}</label>
              <input class="input" id="reg-confirm" type="password" required autocomplete="new-password" />
            </div>
          </div>

          <div id="reg-error" class="error hidden"></div>

          <button class="btn primary block" type="submit" id="reg-submit">
            <span data-i18n="registerBtn">${safeText(t('registerBtn'))}</span>
          </button>

          <div class="split faint">
            <div><span data-i18n="hasAccount">${safeText(t('hasAccount'))}</span></div>
            <a class="btn small" href="#/login" data-i18n="login">${safeText(t('login'))}</a>
          </div>
        </form>
      </section>
      `,
      () => {
        const form = $('#register-form');
        const errEl = $('#reg-error');
        const submit = $('#reg-submit');
        const specialtyField = $('#specialty-field');
        if (!form || !errEl || !submit || !specialtyField) return null;

        function getRole() {
          return form.querySelector('input[name="role"]:checked')?.value || 'parent';
        }

        form.addEventListener('change', () => {
          specialtyField.classList.toggle('hidden', getRole() !== 'doctor');
        });

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          errEl.classList.add('hidden');

          const role = getRole();
          const name = $('#reg-name')?.value?.trim?.() || '';
          const phone = $('#reg-phone')?.value?.trim?.() || '';
          const email = $('#reg-email')?.value?.trim?.() || '';
          const nid = $('#reg-nid')?.value?.trim?.() || '';
          const specialty = $('#reg-specialty')?.value?.trim?.() || '';
          const pass = $('#reg-pass')?.value || '';
          const confirm = $('#reg-confirm')?.value || '';

          if (pass.length < 6) {
            errEl.textContent = t('passwordShort');
            errEl.classList.remove('hidden');
            return;
          }
          if (pass !== confirm) {
            errEl.textContent = t('passwordMismatch');
            errEl.classList.remove('hidden');
            return;
          }
          if (nid && nid.length !== 14) {
            errEl.textContent = currentLang === 'ar' ? 'الرقم القومي يجب أن يكون 14 رقماً' : 'National ID must be 14 digits';
            errEl.classList.remove('hidden');
            return;
          }

          submit.disabled = true;
          submit.querySelector('span').textContent = t('registering');

          try {
            const cred = await auth.createUserWithEmailAndPassword(email, pass);
            try {
              await cred.user.updateProfile({ displayName: name });
            } catch {}
            await setUserProfile(cred.user.uid, {
              uid: cred.user.uid,
              name,
              email,
              phone,
              role,
              national_id: nid || '',
              specialty: role === 'doctor' ? specialty : ''
            });
            showToast(t('success'), 'success');
            if (role === 'doctor') navigate('/doctor', { replace: true });
            else navigate('/parent', { replace: true });
          } catch (err) {
            errEl.textContent = err?.message || t('error');
            errEl.classList.remove('hidden');
          } finally {
            submit.disabled = false;
            submit.querySelector('span').textContent = t('registerBtn');
          }
        });

        return null;
      }
    );
  }

  function renderSystem() {
    const flow = window.SMARTCARE_FLOW;
    const parent = (flow?.parentFlow || [])
      .map(
        (s, i) => `<li class="item"><div>
        <div class="item-title">${i + 1}. ${safeText(currentLang === 'ar' ? s.ar : s.en)}</div>
        <div class="item-sub">${safeText(s.en)}</div>
      </div><span class="pill">→</span></li>`
      )
      .join('');
    const doctor = (flow?.doctorFlow || [])
      .map(
        (s, i) => `<li class="item"><div>
        <div class="item-title">${i + 1}. ${safeText(currentLang === 'ar' ? s.ar : s.en)}</div>
        <div class="item-sub">${safeText(s.en)}</div>
      </div><span class="pill">→</span></li>`
      )
      .join('');
    const cols = (flow?.firestoreCollections || [])
      .map(
        (c) => `
      <article class="item">
        <div style="display:grid; gap:6px;">
          <div class="item-title">${safeText(c.name)}</div>
          <div class="item-sub">${safeText((c.fields || []).join(', '))}</div>
        </div>
        <span class="pill">Firebase</span>
      </article>
    `
      )
      .join('');

    return view(
      t('overviewTitle'),
      `
      <section class="stack">
        <header class="liquid card">
          <div class="kicker" data-i18n="overviewTitle">${safeText(t('overviewTitle'))}</div>
          <div class="h2" style="margin:10px 0 8px;" data-i18n="userFlowTitle">${safeText(t('userFlowTitle'))}</div>
          <div class="muted">
            ${
              currentLang === 'ar'
                ? 'مبني حسب ملف مسار المستخدم داخل المشروع: ولي أمر ↔ طبيب ↔ تحقق.'
                : 'Built from the project user-flow file: Parent ↔ Doctor ↔ Verification.'
            }
          </div>
        </header>

        <section class="grid-2">
          <div class="liquid card">
            <div class="h2" style="font-size:22px; margin:0;" data-i18n="parentApp">${safeText(t('parentApp'))}</div>
            <ol class="list mt-1">${parent}</ol>
          </div>
          <div class="liquid card">
            <div class="h2" style="font-size:22px; margin:0;" data-i18n="doctorPortal">${safeText(t('doctorPortal'))}</div>
            <ol class="list mt-1">${doctor}</ol>
          </div>
        </section>

        <section class="liquid card">
          <div class="split mb-2">
            <div class="h2" style="font-size:22px; margin:0;" data-i18n="firestoreTitle">${safeText(t('firestoreTitle'))}</div>
            <span class="pill">Collections</span>
          </div>
          <div class="list">${cols}</div>
        </section>

        <section class="liquid card">
          <div class="split">
            <div>
              <div class="h2" style="font-size:22px; margin:0;" data-i18n="esp32Bridge">${safeText(t('esp32Bridge'))}</div>
              <div class="muted" data-i18n="deviceBridgeDesc">${safeText(t('deviceBridgeDesc'))}</div>
            </div>
            <a class="btn small primary" href="#/system/esp32">↗ <span data-i18n="connectEsp32">${safeText(t('connectEsp32'))}</span></a>
          </div>
        </section>
      </section>
      `,
      () => null
    );
  }

  function renderEsp32Bridge(query) {
    const preselectChild = query?.get?.('child') || '';
    const backHref = preselectChild ? `#/parent/child/${encodeURIComponent(preselectChild)}` : '#/parent';

    return view(
      t('esp32Bridge'),
      `
      <section class="stack" style="max-width:920px; margin-inline:auto;">
        <header class="liquid card">
          <div class="kicker">ESP32</div>
          <div class="h2" style="margin:10px 0 8px;" data-i18n="esp32Bridge">${safeText(t('esp32Bridge'))}</div>
          <div class="muted" data-i18n="deviceBridgeDesc">${safeText(t('deviceBridgeDesc'))}</div>
          <div class="hero-actions" style="justify-content:flex-start;">
            <a class="btn small" href="${backHref}">← <span data-i18n="dashboard">${safeText(t('dashboard'))}</span></a>
          </div>
        </header>

        <section class="liquid card">
          <div id="bridge-unsupported" class="error hidden" data-i18n="serialNotSupported">${safeText(t('serialNotSupported'))}</div>

          <div class="field">
            <label class="label" data-i18n="esp32Mode">${safeText(t('esp32Mode'))}</label>
            <div class="segmented" role="radiogroup" aria-label="ESP32 mode">
              <label class="seg">
                <input type="radio" name="esp32-mode" value="serial" checked />
                <span data-i18n="esp32ModeSerial">${safeText(t('esp32ModeSerial'))}</span>
              </label>
              <label class="seg">
                <input type="radio" name="esp32-mode" value="http" />
                <span data-i18n="esp32ModeWifi">${safeText(t('esp32ModeWifi'))}</span>
              </label>
            </div>
            <div class="faint mt-1" data-i18n="esp32Tip">${safeText(t('esp32Tip'))}</div>
          </div>

          <div class="form-row">
            <div class="field">
              <label class="label" for="bridge-child" data-i18n="selectChild">${safeText(t('selectChild'))}</label>
              <select class="select" id="bridge-child"></select>
            </div>
            <div class="field">
              <label class="label" for="bridge-baud" id="bridge-baud-label">${currentLang === 'ar' ? 'معدل البود' : 'Baud rate'}</label>
              <input class="input" id="bridge-baud" type="number" value="115200" min="300" step="300" />
            </div>
          </div>

          <div class="form-row hidden" id="bridge-http-row">
            <div class="field">
              <label class="label" for="bridge-baseurl" data-i18n="esp32BaseUrl">${safeText(t('esp32BaseUrl'))}</label>
              <input class="input" id="bridge-baseurl" type="text" inputmode="url" placeholder="esp32.local" />
            </div>
            <div class="field">
              <label class="label" for="bridge-poll" data-i18n="esp32PollMs">${safeText(t('esp32PollMs'))}</label>
              <input class="input" id="bridge-poll" type="number" value="2000" min="500" step="500" />
            </div>
          </div>

          <div class="split">
            <button class="btn primary" type="button" id="bridge-connect"><span data-i18n="connectEsp32">${safeText(t('connectEsp32'))}</span></button>
            <button class="btn ghost hidden" type="button" id="bridge-disconnect"><span data-i18n="disconnect">${safeText(t('disconnect'))}</span></button>
            <button class="btn hidden" type="button" id="bridge-test"><span data-i18n="esp32Test">${safeText(t('esp32Test'))}</span></button>
            <button class="btn" type="button" id="bridge-clear"><span data-i18n="clearLog">${safeText(t('clearLog'))}</span></button>
          </div>

          <div class="muted mt-1" id="bridge-status">—</div>
          <pre class="log-box mt-1" id="bridge-log" aria-label="Serial log"></pre>
        </section>

        <section class="liquid card">
          <div class="h2" style="font-size:22px; margin:0;" data-i18n="expectedPayload">${safeText(t('expectedPayload'))}</div>
          <div class="muted mt-1">
            ${currentLang === 'ar' ? 'أرسل سطرًا واحدًا لكل قراءة (JSON أو CSV) عبر Serial.' : 'Send one line per reading (JSON or CSV) over Serial.'}
          </div>
          <pre class="code-box mt-1">{"heart_rate":80,"temperature":36.7,"spo2":98}</pre>
          <div class="faint mt-1">${currentLang === 'ar' ? 'أو' : 'Or'}: <code>hr=80,temp=36.7,spo2=98</code></div>
        </section>
      </section>
      `,
      () => {
        let active = true;
        let user = null;
        let children = [];
        let offStatus = null;
        let offReading = null;
        let lastDeviceWriteAt = 0;
        let mode = 'serial';

        function renderFromStatus(s) {
          const connectBtn = $('#bridge-connect');
          const disconnectBtn = $('#bridge-disconnect');
          const statusEl = $('#bridge-status');
          const logEl = $('#bridge-log');
          const testBtn = $('#bridge-test');
          if (!connectBtn || !disconnectBtn || !statusEl || !logEl) return;

          const unsupported = $('#bridge-unsupported');
          if (mode === 'serial' && !s.supportsSerial) unsupported?.classList.remove('hidden');
          else unsupported?.classList.add('hidden');

          connectBtn.classList.toggle('hidden', s.connected || s.connecting);
          disconnectBtn.classList.toggle('hidden', !s.connected);
          if (testBtn) testBtn.classList.toggle('hidden', mode !== 'http' || s.connected || s.connecting);

          const modeLabel =
            mode === 'http'
              ? (currentLang === 'ar' ? 'Wi‑Fi' : 'Wi‑Fi')
              : (currentLang === 'ar' ? 'USB' : 'USB');
          const target = mode === 'http' ? (s.baseUrl || $('#bridge-baseurl')?.value || '—') : (currentLang === 'ar' ? 'Serial' : 'Serial');

          statusEl.textContent = s.connected
            ? `${currentLang === 'ar' ? 'متصل' : 'Connected'} • ${modeLabel} • ${safeText(target)} • ${currentLang === 'ar' ? 'آخر نشاط' : 'Last activity'}: ${s.lastSeen || '—'}`
            : s.connecting
              ? `${currentLang === 'ar' ? 'جارٍ الاتصال…' : 'Connecting…'} • ${modeLabel} • ${safeText(target)}`
              : s.lastError
                ? `${currentLang === 'ar' ? 'خطأ' : 'Error'}: ${s.lastError}`
                : s.disconnectReason
                  ? `${currentLang === 'ar' ? 'غير متصل' : 'Disconnected'} • ${safeText(s.disconnectReason)}`
                  : (currentLang === 'ar' ? 'غير متصل' : 'Disconnected');

          logEl.textContent = (s.logs || [])
            .map((x) => `[${x.ts}] ${x.kind.toUpperCase()}: ${x.message}`)
            .join('\n');
          logEl.scrollTop = logEl.scrollHeight;
        }

        function setMode(nextMode) {
          mode = nextMode === 'http' ? 'http' : 'serial';
          const httpRow = $('#bridge-http-row');
          const baudLabel = $('#bridge-baud-label');
          const baudInput = $('#bridge-baud');
          if (httpRow) httpRow.classList.toggle('hidden', mode !== 'http');
          if (baudInput) baudInput.closest?.('.field')?.classList.toggle?.('hidden', mode !== 'serial');
          if (baudLabel) baudLabel.textContent = currentLang === 'ar' ? 'معدل البود' : 'Baud rate';

          // Persist mode preference.
          try { localStorage.setItem('sc_esp32_mode', mode); } catch {}

          // Re-render status with new mode context.
          try { renderFromStatus(window.SmartCareESP32?.getStatus?.() || {}); } catch {}
        }

        async function loadChildren() {
          user = await authOnce();
          if (!active) return;
          if (!user) {
            navigate('/login', { replace: true });
            return;
          }
          const profile = await getUserProfile(user.uid);
          if (!active) return;
          if (profile?.role === 'doctor') {
            navigate('/doctor', { replace: true });
            return;
          }

          children = await getChildrenByParent(user.uid);
          if (!active) return;

          const select = $('#bridge-child');
          if (!select) return;
          select.innerHTML = '';
          for (const c of children) {
            const opt = document.createElement('option');
            opt.value = c.id;
            opt.textContent = c.name || '—';
            select.appendChild(opt);
          }

          const pick = children.some((c) => c.id === preselectChild) ? preselectChild : children[0]?.id || '';
          if (pick) select.value = pick;
          try {
            window.SmartCareESP32?.setChildId?.(select.value || null);
          } catch {}
        }

        function loadHttpPrefs() {
          const base = readJson('sc_esp32_baseurl', 'esp32.local');
          const poll = readJson('sc_esp32_pollms', 2000);
          const baseEl = $('#bridge-baseurl');
          const pollEl = $('#bridge-poll');
          if (baseEl) baseEl.value = String(base || 'esp32.local');
          if (pollEl) pollEl.value = String(poll || 2000);
          try { window.SmartCareESP32?.setBaseUrl?.(baseEl?.value || ''); } catch {}
        }

        $('#bridge-clear')?.addEventListener('click', () => {
          try { window.SmartCareESP32?.clearLogs?.(); } catch {}
        });

        $('#bridge-child')?.addEventListener('change', async () => {
          const id = $('#bridge-child')?.value || '';
          try { window.SmartCareESP32?.setChildId?.(id || null); } catch {}
          if (user && id) {
            try { await updateChild(id, user.uid, { bracelet_connected: true, device_type: 'esp32' }); } catch {}
          }
        });

        // Mode toggle (UI-only). Connectivity is determined by DNS reachability (esp32.local).
        $all('input[name="esp32-mode"]').forEach((el) => {
          el.addEventListener('change', () => {
            const next = $(`input[name="esp32-mode"]:checked`)?.value || 'serial';
            setMode(next);
          });
        });

        $('#bridge-baseurl')?.addEventListener('input', () => {
          const v = $('#bridge-baseurl')?.value || '';
          try { writeJson('sc_esp32_baseurl', v); } catch {}
          try { window.SmartCareESP32?.setBaseUrl?.(v); } catch {}
        });
        $('#bridge-poll')?.addEventListener('input', () => {
          const v = Number($('#bridge-poll')?.value || 2000);
          try { writeJson('sc_esp32_pollms', v); } catch {}
        });

        $('#bridge-connect')?.addEventListener('click', async () => {
          const id = $('#bridge-child')?.value || '';
          const baud = Number($('#bridge-baud')?.value || 115200);
          const baseUrl = $('#bridge-baseurl')?.value || '';
          const pollMs = Number($('#bridge-poll')?.value || 2000);
          if (!id) return;
          try {
            window.SmartCareESP32?.setChildId?.(id);
            // No manual connect: we only set the host (DNS) and child id, auto-ping will decide connected/unconnected.
            if (mode === 'http') {
              window.SmartCareESP32?.setBaseUrl?.(baseUrl);
              try { writeJson('sc_esp32_pollms', pollMs); } catch {}
            }
            if (user) {
              try { await updateChild(id, user.uid, { bracelet_connected: true, device_type: 'esp32' }); } catch {}
            }
          } catch (e) {
            showToast(e?.code === 'serial_not_supported' ? t('serialNotSupported') : (e?.message || t('error')), 'error');
          }
        });

        $('#bridge-disconnect')?.addEventListener('click', async () => {
          const id = $('#bridge-child')?.value || '';
          if (user && id) {
            try { await updateChild(id, user.uid, { bracelet_connected: false }); } catch {}
          }
        });

        $('#bridge-test')?.addEventListener('click', async () => {
          const baseUrl = $('#bridge-baseurl')?.value || '';
          try {
            await window.SmartCareESP32?.testHttp?.(baseUrl);
            showToast(currentLang === 'ar' ? 'تم الاتصال بنجاح' : 'Connection OK', 'success');
          } catch (e) {
            showToast(e?.message || t('error'), 'error');
          }
        });

        try {
          offStatus = window.SmartCareESP32?.onStatus?.(renderFromStatus) || null;
        } catch {}
        try {
          offReading = window.SmartCareESP32?.onReading?.((childId, reading) => {
            if (!childId || !reading) return;
            if (!active) return;
            // Surface that data is flowing without being noisy.
            if (childId === ($('#bridge-child')?.value || '')) {
              const d = reading.timestamp?.toDate ? reading.timestamp.toDate() : reading.timestamp ? new Date(reading.timestamp) : null;
              const last = d && !Number.isNaN(d.getTime()) ? d.toLocaleString(currentLang === 'ar' ? 'ar-EG' : 'en-US') : '—';
              $('#bridge-status').textContent = `${currentLang === 'ar' ? 'تصل قراءات الآن' : 'Readings are coming in'} • ${last}`;

              const now = Date.now();
              if (user && now - lastDeviceWriteAt > 10000) {
                lastDeviceWriteAt = now;
                updateChild(childId, user.uid, { bracelet_connected: true, device_last_seen: new Date().toISOString() }).catch(() => {});
              }
            }
          }) || null;
        } catch {}

        // Restore mode and prefs
        try {
          const savedMode = localStorage.getItem('sc_esp32_mode') || 'serial';
          const el = $(`input[name="esp32-mode"][value="${savedMode}"]`);
          if (el) el.checked = true;
          setMode(savedMode);
        } catch {
          setMode('serial');
        }
        loadHttpPrefs();

        loadChildren();

        return () => {
          active = false;
          try { if (typeof offStatus === 'function') offStatus(); } catch {}
          try { if (typeof offReading === 'function') offReading(); } catch {}
        };
      }
    );
  }

  function renderNotFound() {
    return view(
      currentLang === 'ar' ? 'غير موجود' : 'Not found',
      `
      <section class="liquid card" style="max-width:640px; margin-inline:auto;">
        <div class="h2">${currentLang === 'ar' ? 'الصفحة غير موجودة' : 'Page not found'}</div>
        <div class="muted mt-1">${
          currentLang === 'ar' ? 'ارجع للرئيسية أو اختر مسار من الشريط العلوي.' : 'Go home or pick a route from the top bar.'
        }</div>
        <div class="hero-actions">
          <a class="btn primary" href="#/">${currentLang === 'ar' ? 'الرئيسية' : 'Home'}</a>
          <a class="btn" href="#/parent">${safeText(t('dashboard'))}</a>
        </div>
      </section>
      `,
      () => null
    );
  }

  function alertLabel(alertType) {
    const map = { high_temp: 'alertHighTemp', low_spo2: 'alertLowSpo2', high_hr: 'alertHighHR', low_hr: 'alertLowHR' };
    const k = map[alertType] || null;
    return k ? t(k) : currentLang === 'ar' ? 'تنبيه' : 'Alert';
  }

  function severityPill(sev) {
    if (sev === 'critical') return 'bad';
    if (sev === 'warning') return 'warn';
    return 'good';
  }

  function renderParentDashboard() {
    return view(
      t('dashboard'),
      `
      <section class="stack">
        <header class="split">
          <div>
            <div class="kicker" data-i18n="dashboard">${safeText(t('dashboard'))}</div>
            <div class="h2" id="welcome-title">—</div>
          </div>
          <div class="split">
            <a class="btn primary" href="#/parent/add-child">➕ <span data-i18n="addChild">${safeText(t('addChild'))}</span></a>
            <button class="btn" type="button" id="refresh-btn">⟳ <span>${currentLang === 'ar' ? 'تحديث' : 'Refresh'}</span></button>
          </div>
        </header>

        <section class="grid-2" aria-label="Stats">
          <div class="stat"><div><div class="item-title" data-i18n="totalChildren">${safeText(t('totalChildren'))}</div><div class="item-sub">${
            currentLang === 'ar' ? 'عدد الأطفال' : 'Total children'
          }</div></div><strong id="stat-children">—</strong></div>
          <div class="stat"><div><div class="item-title" data-i18n="activeAlerts">${safeText(t('activeAlerts'))}</div><div class="item-sub">${
            currentLang === 'ar' ? 'غير مقروءة' : 'Unread'
          }</div></div><strong id="stat-alerts">—</strong></div>
          <div class="stat"><div><div class="item-title" data-i18n="totalRecords">${safeText(t('totalRecords'))}</div><div class="item-sub">${
            currentLang === 'ar' ? 'زيارات وسجلات' : 'Visits & entries'
          }</div></div><strong id="stat-records">—</strong></div>
          <div class="stat"><div><div class="item-title">${currentLang === 'ar' ? 'الحالة' : 'Status'}</div><div class="item-sub">${
            currentLang === 'ar' ? 'آخر قراءة' : 'Latest reading'
          }</div></div><span class="pill good" id="stat-status">${currentLang === 'ar' ? 'طبيعي' : 'Normal'}</span></div>
        </section>

        <section class="liquid card">
          <div class="split mb-2">
            <div class="h2" style="font-size:22px; margin:0;">👶 <span data-i18n="totalChildren">${safeText(t('totalChildren'))}</span></div>
            <a class="btn small" href="#/parent/add-child">+ <span data-i18n="addChild">${safeText(t('addChild'))}</span></a>
          </div>
          <div id="children-list" class="list"></div>
          <div id="children-empty" class="muted" style="text-align:center; padding: 18px; display:none;">
            ${currentLang === 'ar' ? 'لا يوجد أطفال بعد. ابدأ بإضافة طفل.' : 'No children yet. Start by adding a child.'}
          </div>
        </section>

        <section class="liquid card">
          <div class="split mb-2">
            <div class="h2" style="font-size:22px; margin:0;">🚨 <span data-i18n="recentAlerts">${safeText(t('recentAlerts'))}</span></div>
            <button class="btn small" type="button" id="mark-all-btn" data-i18n="markAllRead">${safeText(t('markAllRead'))}</button>
          </div>
          <div id="alerts-list" class="list"></div>
          <div id="alerts-empty" class="muted" style="text-align:center; padding: 18px; display:none;">
            ${safeText(t('allGood'))}
          </div>
        </section>
      </section>
      `,
      () => {
        let active = true;
        let children = [];

        async function load() {
          const user = await authOnce();
          if (!active) return;
          if (!user) {
            navigate('/login', { replace: true });
            return;
          }

          const profile = await getUserProfile(user.uid);
          if (!active) return;
          if (profile?.role === 'doctor') {
            navigate('/doctor', { replace: true });
            return;
          }

          $('#welcome-title').textContent = (currentLang === 'ar' ? 'أهلاً، ' : 'Welcome, ') + (profile?.name || user.email || '—');

          children = await getChildrenByParent(user.uid);
          if (!active) return;

          $('#stat-children').textContent = String(children.length);
          $('#children-empty').style.display = children.length ? 'none' : 'block';

          const childrenList = $('#children-list');
          childrenList.innerHTML = `<div class="muted" style="text-align:center; padding: 14px;">${
            currentLang === 'ar' ? 'جارٍ التحميل…' : 'Loading…'
          }</div>`;

          let totalAlerts = 0;
          let totalRecords = 0;
          let worst = 'good';

          const summaries = await Promise.all(
            children.map(async (child) => {
              const [vitals, alerts, records] = await Promise.all([
                getLatestVitals(child.id),
                getUnreadAlerts(child.id),
                getMedicalHistory(child.id)
              ]);
              return { child, vitals, alerts, records };
            })
          );
          if (!active) return;

          childrenList.innerHTML = '';

          for (const { child, vitals, alerts, records } of summaries) {

            totalAlerts += alerts.length;
            totalRecords += records.length;

            const status = getVitalStatus('temperature', vitals?.temperature);
            const pill = status === 'high' ? 'bad' : status === 'low' ? 'warn' : 'good';
            if (pill === 'bad') worst = 'bad';
            else if (pill === 'warn' && worst !== 'bad') worst = 'warn';

            // Connectivity = live bridge OR recently seen device ping.
            const s = window.SmartCareESP32?.getStatus?.();
            const mine = !!(s?.connected && s?.childId === child.id);
            const lastSeen = child.device_last_seen ? new Date(child.device_last_seen) : null;
            const recent = lastSeen && !Number.isNaN(lastSeen.getTime()) ? (Date.now() - lastSeen.getTime()) < (60 * 1000) : false;
            const connected = mine || recent;
            const connectPill = connected
              ? `<span class="pill good" data-i18n="braceletConnected">${safeText(t('braceletConnected'))}</span>`
              : `<span class="pill warn" data-i18n="braceletNotConnected">${safeText(t('braceletNotConnected'))}</span>`;

            childrenList.insertAdjacentHTML(
              'beforeend',
              `
              <a class="item" href="#/parent/child/${encodeURIComponent(child.id)}">
                <div style="display:grid; gap:4px;">
                  <div class="item-title">${safeText(child.name || '—')}</div>
                  <div class="item-sub">💓 ${safeText(vitals?.heart_rate ?? '—')} • 🌡️ ${safeText(vitals?.temperature ?? '—')}°C • 🫁 ${safeText(
                vitals?.spo2 ?? '—'
              )}%</div>
                </div>
                <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
                  ${connectPill}
                  ${alerts.length ? `<span class="pill bad">🚨 ${alerts.length}</span>` : `<span class="pill good">✓</span>`}
                </div>
              </a>
              `
            );
          }

          $('#stat-alerts').textContent = String(totalAlerts);
          $('#stat-records').textContent = String(totalRecords);
          const statusPill = $('#stat-status');
          statusPill.className = `pill ${worst}`;
          statusPill.textContent =
            worst === 'bad'
              ? currentLang === 'ar'
                ? 'حرِج'
                : 'Critical'
              : worst === 'warn'
                ? currentLang === 'ar'
                  ? 'تحذير'
                  : 'Warning'
                : currentLang === 'ar'
                  ? 'طبيعي'
                  : 'Normal';

          // Alerts list (recent)
          const alertItems = [];
          for (const { child, alerts } of summaries) for (const a of alerts) alertItems.push({ ...a, child });
          alertItems.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

          const alertsList = $('#alerts-list');
          alertsList.innerHTML = '';
          $('#alerts-empty').style.display = alertItems.length ? 'none' : 'block';

          for (const a of alertItems.slice(0, 12)) {
            alertsList.insertAdjacentHTML(
              'beforeend',
              `
              <div class="item" data-alert-id="${safeText(a.id)}">
                <div style="display:grid; gap:4px;">
                  <div class="item-title">${safeText(alertLabel(a.type))} — ${safeText(a.child?.name || '')}</div>
                  <div class="item-sub">${safeText(new Date(a.timestamp).toLocaleString(currentLang === 'ar' ? 'ar-EG' : 'en-US'))}</div>
                </div>
                <div style="display:flex; gap:10px; align-items:center;">
                  <span class="pill ${severityPill(a.severity)}">${safeText(a.severity || '')}</span>
                  <button class="btn small" type="button" data-action="mark-read">${safeText(t('markRead'))}</button>
                </div>
              </div>
              `
            );
          }
        }

        $('#refresh-btn')?.addEventListener('click', load);

        const offMarkRead = on(appRoot, 'click', '#alerts-list [data-action="mark-read"]', async (e, btn) => {
          const row = btn.closest('[data-alert-id]');
          const id = row?.getAttribute('data-alert-id');
          if (!id) return;
          await markAlertRead(id);
          showToast(t('alertMarked'), 'success');
          load();
        });

        $('#mark-all-btn')?.addEventListener('click', async () => {
          const list = $('#alerts-list');
          const ids = $all('[data-alert-id]', list)
            .map((el) => el.getAttribute('data-alert-id'))
            .filter(Boolean);
          for (const id of ids) await markAlertRead(id);
          load();
        });

        load();
        return () => {
          active = false;
          try { offMarkRead(); } catch {}
        };
      }
    );
  }

  function renderAddChild() {
    return view(
      t('addChild'),
      `
      <section class="liquid card" style="max-width:760px; margin-inline:auto;">
        <header class="split mb-2">
          <div>
            <div class="kicker" data-i18n="addChild">${safeText(t('addChild'))}</div>
            <div class="h2" id="child-form-title" data-i18n="addChildTitle">${safeText(t('addChildTitle'))}</div>
            <div class="muted">${
              currentLang === 'ar' ? 'املأ البيانات الأساسية، ثم اربط السوار من ملف الطفل.' : 'Add basics now, then connect the bracelet from the child profile.'
            }</div>
          </div>
          <a class="btn small" href="#/parent">← <span data-i18n="dashboard">${safeText(t('dashboard'))}</span></a>
        </header>

        <form class="form" id="child-form">
          <div class="form-row">
            <div class="field">
              <label class="label" for="c-name" data-i18n="childName">${safeText(t('childName'))}</label>
              <input class="input" id="c-name" required />
            </div>
            <div class="field">
              <label class="label" for="c-nid" data-i18n="childNationalId">${safeText(t('childNationalId'))}</label>
              <input class="input" id="c-nid" inputmode="numeric" pattern="\\d{14}" maxlength="14" placeholder="14" />
              <div class="hint">${currentLang === 'ar' ? 'اختياري. 14 رقمًا بدون مسافات.' : 'Optional. 14 digits without spaces.'}</div>
            </div>
          </div>

          <div class="form-row">
            <div class="field">
              <label class="label" for="c-birth" data-i18n="birthDate">${safeText(t('birthDate'))}</label>
              <input class="input" id="c-birth" type="date" required />
            </div>
            <div class="field">
              <label class="label" for="c-weight" data-i18n="childWeight">${safeText(t('childWeight'))}</label>
              <input class="input" id="c-weight" type="number" step="0.1" min="1" max="200" />
            </div>
          </div>

          <div class="form-row">
            <div class="field">
              <label class="label" for="c-blood" data-i18n="childBloodType">${safeText(t('childBloodType'))}</label>
              <select class="select" id="c-blood">
                <option value="">—</option>
                <option value="A+">A+</option><option value="A-">A-</option>
                <option value="B+">B+</option><option value="B-">B-</option>
                <option value="AB+">AB+</option><option value="AB-">AB-</option>
                <option value="O+">O+</option><option value="O-">O-</option>
              </select>
            </div>
            <div class="field">
              <label class="label" for="c-allergies" data-i18n="childAllergies">${safeText(t('childAllergies'))}</label>
              <input class="input" id="c-allergies" placeholder="${currentLang === 'ar' ? 'مثال: لاكتوز, فول سوداني' : 'e.g. Lactose, peanuts'}" />
              <div class="faint" style="font-size:12px;">${currentLang === 'ar' ? 'افصل بين العناصر بفاصلة' : 'Comma-separated'}</div>
            </div>
          </div>

          <div id="child-error" class="error hidden"></div>

          <div class="split">
            <a class="btn" href="#/parent" data-i18n="cancel">${safeText(t('cancel'))}</a>
            <button class="btn primary" type="submit" id="child-submit"><span data-i18n="saveChild">${safeText(t('saveChild'))}</span></button>
          </div>
        </form>
      </section>
      `,
      () => {
        let active = true;
        const { query } = parseHash();
        const editId = query.get('edit');

        async function loadEditIfAny() {
          const user = await authOnce();
          if (!active) return;
          if (!user) {
            navigate('/login', { replace: true });
            return;
          }
          if (!editId) return;

          const child = await getChild(editId);
          if (!active) return;
          if (!child || child.user_id !== user.uid) {
            navigate('/parent', { replace: true });
            return;
          }

          $('#child-form-title').textContent = t('editChild');
          $('#c-name').value = child.name || '';
          $('#c-nid').value = child.national_id || '';
          if (child.birth_date) {
            const d = child.birth_date.toDate ? child.birth_date.toDate() : new Date(child.birth_date);
            if (!Number.isNaN(d.getTime())) $('#c-birth').value = d.toISOString().split('T')[0];
          }
          $('#c-weight').value = child.weight || '';
          $('#c-blood').value = child.blood_type || '';
          $('#c-allergies').value = (child.allergies || []).join(', ');
        }

        $('#child-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const errorEl = $('#child-error');
          errorEl.classList.add('hidden');

          const user = await authOnce();
          if (!active) return;
          if (!user) {
            navigate('/login', { replace: true });
            return;
          }

          const name = $('#c-name').value.trim();
          const nid = $('#c-nid').value.trim();
          const birth = $('#c-birth').value;
          const weight = $('#c-weight').value ? Number($('#c-weight').value) : null;
          const blood = $('#c-blood').value;
          const allergies = $('#c-allergies').value
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean);

          if (!name || !birth) {
            errorEl.textContent = t('required');
            errorEl.classList.remove('hidden');
            return;
          }
          if (nid && nid.length !== 14) {
            errorEl.textContent = t('invalidNid');
            errorEl.classList.remove('hidden');
            return;
          }

          const btn = $('#child-submit');
          btn.disabled = true;
          btn.querySelector('span').textContent = t('saving');
          try {
            if (editId) {
              await updateChild(editId, user.uid, { name, national_id: nid, birth_date: birth, weight, blood_type: blood, allergies });
              showToast(t('childSaved'), 'success');
              navigate(`/parent/child/${encodeURIComponent(editId)}`, { replace: true });
            } else {
              const child = await createChild(user.uid, { name, national_id: nid, birth_date: birth, weight, blood_type: blood, allergies, bracelet_connected: false });
              showToast(t('childSaved'), 'success');
              navigate(`/parent/child/${encodeURIComponent(child.id)}`, { replace: true });
            }
          } catch (err) {
            errorEl.textContent = err?.message || t('error');
            errorEl.classList.remove('hidden');
          } finally {
            btn.disabled = false;
            btn.querySelector('span').textContent = t('saveChild');
          }
        });

        loadEditIfAny();
        return () => {
          active = false;
        };
      }
    );
  }

  function renderChildProfile(childId) {
    return view(
      currentLang === 'ar' ? 'ملف الطفل' : 'Child Profile',
      `
      <section class="stack">
        <header class="split">
          <div>
            <div class="kicker">${currentLang === 'ar' ? 'الملف' : 'Profile'}</div>
            <div class="h2" id="child-name">—</div>
            <div class="muted" id="child-sub">—</div>
          </div>
          <div class="split">
            <a class="btn small" href="#/parent">← <span data-i18n="dashboard">${safeText(t('dashboard'))}</span></a>
            <a class="btn small" href="#/parent/add-child?edit=${encodeURIComponent(childId)}">✎ <span data-i18n="edit">${safeText(t('edit'))}</span></a>
          </div>
        </header>

        <section class="liquid card">
          <div class="split">
            <div class="stack" style="gap:8px;">
              <div class="split" style="gap:10px; flex-wrap:wrap;">
                <span class="pill" id="bracelet-pill">—</span>
                <span class="pill hidden" id="device-pill">ESP32</span>
                <span class="pill bad" id="emergency-pill" style="display:none;">SOS</span>
              </div>
              <div class="faint" id="device-last">—</div>
            </div>
            <div class="split">
              <button class="btn small primary" type="button" id="connect-btn" data-i18n="connectEsp32">${safeText(t('connectEsp32'))}</button>
              <button class="btn small" type="button" id="record-open">➕ <span data-i18n="addRecord">${safeText(t('addRecord'))}</span></button>
              <details class="menu">
                <summary class="btn small ghost"><span data-i18n="more">${safeText(t('more'))}</span></summary>
                <div class="liquid card menu-panel">
                  <div class="stack">
                    <button class="btn small" type="button" id="qr-open">📲 <span data-i18n="generateQR">${safeText(t('generateQR'))}</span></button>
                    <button class="btn small" type="button" id="sim-btn">⟡ <span data-i18n="simulateVitals">${safeText(t('simulateVitals'))}</span></button>
                    <a class="btn small ghost" id="esp32-bridge-link" href="#/system/esp32?child=${encodeURIComponent(childId)}"><span data-i18n="esp32Bridge">${safeText(t('esp32Bridge'))}</span></a>
                  </div>
                </div>
              </details>
            </div>
          </div>

          <div class="mt-2 grid-2">
            <div class="stat"><div><div class="item-title">💓 <span data-i18n="heartRate">${safeText(t('heartRate'))}</span></div><div class="item-sub">${safeText(t('bpm'))}</div></div><strong id="v-hr">—</strong></div>
            <div class="stat"><div><div class="item-title">🌡️ <span data-i18n="temperature">${safeText(t('temperature'))}</span></div><div class="item-sub">${safeText(t('celsius'))}</div></div><strong id="v-tmp">—</strong></div>
            <div class="stat"><div><div class="item-title">🫁 <span data-i18n="spo2">${safeText(t('spo2'))}</span></div><div class="item-sub">%</div></div><strong id="v-spo2">—</strong></div>
            <div class="stat">
              <div>
                <div class="item-title">🔋 ${currentLang === 'ar' ? 'البطارية' : 'Battery'}</div>
                <div class="item-sub">%</div>
              </div>
              <div class="battery-wrap" id="v-batt-wrap" aria-label="Battery">
                <div class="battery" role="img" aria-label="Battery" data-percent="0">
                  <div class="battery-fill"></div>
                </div>
                <strong id="v-batt">—</strong>
              </div>
            </div>
            <div class="stat"><div><div class="item-title">${currentLang === 'ar' ? 'الحالة' : 'Status'}</div><div class="item-sub">${currentLang === 'ar' ? 'تقييم سريع' : 'Quick check'}</div></div><span class="pill good" id="v-pill">${safeText(t('normal'))}</span></div>
          </div>
        </section>

        <section class="liquid card">
          <div class="split mb-2">
            <div class="h2" style="font-size:22px; margin:0;">📈 <span data-i18n="vitalsChart">${safeText(t('vitalsChart'))}</span></div>
            <span class="muted" data-i18n="last20">${safeText(t('last20'))}</span>
          </div>
          <div style="height:320px;">
            <canvas id="vitals-chart" aria-label="Vitals chart" role="img"></canvas>
          </div>
        </section>

        <section class="liquid card">
          <div class="split mb-2">
            <div class="h2" style="font-size:22px; margin:0;">📋 <span data-i18n="medicalHistory">${safeText(t('medicalHistory'))}</span></div>
            <div class="split">
              <span class="pill">${currentLang === 'ar' ? '🟢 مُعتمد' : '🟢 Verified'}</span>
              <span class="pill">${currentLang === 'ar' ? '🟡 مضاف من ولي الأمر' : '🟡 Parent added'}</span>
            </div>
          </div>
          <div id="timeline" class="list"></div>
          <div id="timeline-empty" class="muted" style="text-align:center; padding: 18px; display:none;">
            ${safeText(t('noRecordsSub'))}
          </div>
        </section>
      </section>

      <dialog id="record-dialog">
        <div class="liquid card dialog-card">
          <div class="dialog-head">
            <div class="dialog-title" id="record-dialog-title" data-i18n="addRecord">${safeText(t('addRecord'))}</div>
            <button class="x" type="button" data-close>✕</button>
          </div>
          <form class="form" id="record-form" method="dialog">
            <div class="form-row">
              <div class="field">
                <label class="label" for="r-doctor" data-i18n="doctorName">${safeText(t('doctorName'))}</label>
                <input class="input" id="r-doctor" />
              </div>
              <div class="field">
                <label class="label" for="r-date" data-i18n="visitDate">${safeText(t('visitDate'))}</label>
                <input class="input" id="r-date" type="date" />
              </div>
            </div>
            <div class="field">
              <label class="label" for="r-dx" data-i18n="diagnosis">${safeText(t('diagnosis'))}</label>
              <input class="input" id="r-dx" required />
            </div>
            <div class="field">
              <label class="label" for="r-meds" data-i18n="medications">${safeText(t('medications'))}</label>
              <input class="input" id="r-meds" placeholder="${currentLang === 'ar' ? 'افصل بفاصلة' : 'Comma-separated'}" />
            </div>
            <div class="field">
              <label class="label" for="r-notes" data-i18n="notes">${safeText(t('notes'))}</label>
              <textarea class="textarea" id="r-notes"></textarea>
            </div>
            <div id="record-error" class="error hidden"></div>
            <div class="split">
              <button class="btn" value="cancel" type="button" data-close data-i18n="cancel">${safeText(t('cancel'))}</button>
              <button class="btn primary" id="record-save" type="submit" data-i18n="saveRecord">${safeText(t('saveRecord'))}</button>
            </div>
          </form>
        </div>
      </dialog>

      <dialog id="qr-dialog">
        <div class="liquid card dialog-card">
          <div class="dialog-head">
            <div class="dialog-title" data-i18n="qrTitle">${safeText(t('qrTitle'))}</div>
            <button class="x" type="button" data-close>✕</button>
          </div>
          <div class="muted" data-i18n="qrDesc">${safeText(t('qrDesc'))}</div>
          <div class="mt-2 form">
            <div class="field">
              <label class="label" for="qr-exp" data-i18n="expiryLabel">${safeText(t('expiryLabel'))}</label>
              <select class="select" id="qr-exp">
                <option value="1" data-i18n="expiry1h">${safeText(t('expiry1h'))}</option>
                <option value="24" data-i18n="expiry24h">${safeText(t('expiry24h'))}</option>
                <option value="168" data-i18n="expiry7d">${safeText(t('expiry7d'))}</option>
              </select>
            </div>
            <button class="btn primary block" type="button" id="qr-generate">📲 <span data-i18n="generateQR">${safeText(t('generateQR'))}</span></button>
            <div id="qr-out" class="hidden">
              <div id="qr-canvas" style="display:grid; place-items:center; padding: 12px;"></div>
              <div class="pill" id="qr-url" style="justify-content:center; text-align:center; word-break:break-all;"></div>
              <div class="split mt-1">
                <button class="btn small" type="button" id="qr-copy" data-i18n="copyLink">${safeText(t('copyLink'))}</button>
                <a class="btn small" id="qr-open-link" target="_blank" rel="noreferrer">${currentLang === 'ar' ? 'فتح' : 'Open'}</a>
              </div>
            </div>
          </div>
        </div>
      </dialog>

      <dialog id="confirm-dialog">
        <div class="liquid card dialog-card">
          <div class="dialog-head">
            <div class="dialog-title" data-i18n="confirmDelete">${safeText(t('confirmDelete'))}</div>
            <button class="x" type="button" data-close>✕</button>
          </div>
          <div class="split">
            <button class="btn" type="button" data-close data-i18n="cancel">${safeText(t('cancel'))}</button>
            <button class="btn primary" type="button" id="confirm-delete" data-i18n="delete">${safeText(t('delete'))}</button>
          </div>
        </div>
      </dialog>
      `,
      () => {
        let active = true;
        let chart = null;
        let recordEditId = null;
        let pendingDeleteId = null;
        let child = null;
        let lastVitals = null;
        let unsubVitals = null;
        let lastReadingLabel = '';
        let offBridgeStatus = null;
        let chartRefreshTimer = null;

        function openDialog(id) {
          const d = document.getElementById(id);
          if (d && typeof d.showModal === 'function') d.showModal();
        }

        const offCloseDialogs = on(appRoot, 'click', 'dialog [data-close]', (e, btn) => btn.closest('dialog')?.close?.());

        async function load() {
          const user = await authOnce();
          if (!active) return;
          if (!user) {
            navigate('/login', { replace: true });
            return;
          }

          child = await getChild(childId);
          if (!active) return;
          if (!child || child.user_id !== user.uid) {
            navigate('/parent', { replace: true });
            return;
          }

          $('#child-name').textContent = child.name || '—';
          const age = calcAge(child.birth_date) || '—';
          $('#child-sub').textContent = `${t('age')}: ${age} • ${t('nationalId')}: ${child.national_id ? '••••' + child.national_id.slice(-4) : '—'}`;

          const bracelet = $('#bracelet-pill');
          bracelet.className = `pill ${child.bracelet_connected ? 'good' : 'warn'}`;
          bracelet.textContent = child.bracelet_connected ? t('braceletConnected') : t('braceletNotConnected');

          await refreshVitals();
          await refreshChart();
          await refreshTimeline();
          syncDeviceMeta();

          try {
            unsubVitals = db
              .collection('vitals')
              .doc(childId)
              .collection('readings')
              .orderBy('timestamp', 'desc')
              .limit(1)
              .onSnapshot((snap) => {
                if (!snap.empty) {
                  lastVitals = snap.docs[0].data();
                  renderVitals(lastVitals);
                  if (!chartRefreshTimer) {
                    chartRefreshTimer = setTimeout(async () => {
                      chartRefreshTimer = null;
                      await refreshChart();
                    }, 650);
                  }
                }
              });
          } catch {}
        }

        function renderVitals(v) {
          if (!v) return;
          $('#v-hr').textContent = v.heart_rate ?? '—';
          $('#v-tmp').textContent = v.temperature ?? '—';
          $('#v-spo2').textContent = v.spo2 ?? '—';
          const battVal = typeof v.battery === 'number' ? Math.max(0, Math.min(100, Math.round(v.battery))) : null;
          $('#v-batt').textContent = battVal === null ? '—' : String(battVal);
          const battEl = document.querySelector('#v-batt-wrap .battery');
          if (battEl) {
            battEl.dataset.percent = battVal === null ? '0' : String(battVal);
            battEl.setAttribute('aria-label', (currentLang === 'ar' ? 'البطارية' : 'Battery') + ` ${battVal === null ? '—' : battVal + '%'}`);
          }

          const lastEl = $('#device-last');
          if (lastEl) {
            const d = v.timestamp?.toDate ? v.timestamp.toDate() : v.timestamp ? new Date(v.timestamp) : null;
            lastReadingLabel = d && !Number.isNaN(d.getTime())
              ? `${currentLang === 'ar' ? 'آخر قراءة' : 'Last reading'}: ${d.toLocaleString(currentLang === 'ar' ? 'ar-EG' : 'en-US')}`
              : '';
            syncDeviceMeta();
          }

          const tempStatus = getVitalStatus('temperature', v.temperature);
          const spStatus = getVitalStatus('spo2', v.spo2);
          const hrStatus = getVitalStatus('heart_rate', v.heart_rate);
          const bad = tempStatus === 'high' || spStatus === 'low' || hrStatus === 'high' || hrStatus === 'low';

          const pill = $('#v-pill');
          pill.className = `pill ${bad ? 'bad' : 'good'}`;
          pill.textContent = bad ? (currentLang === 'ar' ? 'تحذير' : 'Warning') : t('normal');

          const emergency = $('#emergency-pill');
          const isEmergency = typeof v.temperature === 'number' && v.temperature >= 39.0;
          emergency.style.display = isEmergency ? 'inline-flex' : 'none';
        }

        function syncDeviceMeta() {
          const lastEl = $('#device-last');
          const devicePill = $('#device-pill');
          const connectBtn = $('#connect-btn');
          const bracelet = $('#bracelet-pill');

          const s = window.SmartCareESP32?.getStatus?.();
          const mine = !!(s?.connected && s?.childId === childId);
          const lastSeen = child?.device_last_seen ? new Date(child.device_last_seen) : null;
          const recent = lastSeen && !Number.isNaN(lastSeen.getTime()) ? (Date.now() - lastSeen.getTime()) < (60 * 1000) : false;

          if (devicePill) devicePill.classList.toggle('hidden', !mine);
          if (connectBtn) connectBtn.textContent = mine ? t('disconnect') : t('connectEsp32');

          if (bracelet) {
            const connected = mine || recent;
            bracelet.className = `pill ${connected ? 'good' : 'warn'}`;
            bracelet.textContent = connected ? t('braceletConnected') : t('braceletNotConnected');
          }

          if (lastEl) {
            const parts = [];
            if (lastReadingLabel) parts.push(lastReadingLabel);
            else parts.push(currentLang === 'ar' ? 'لا توجد قراءات بعد' : 'No readings yet');
            if (mine) {
              parts.push('ESP32');
              if (s?.lastSeen) parts.push((currentLang === 'ar' ? 'آخر اتصال' : 'Last link') + `: ${s.lastSeen}`);
            }
            if (!mine && recent) {
              parts.push((currentLang === 'ar' ? 'آخر ظهور' : 'Last seen') + `: ${lastSeen.toLocaleString(currentLang === 'ar' ? 'ar-EG' : 'en-US')}`);
            }
            lastEl.textContent = parts.join(' • ');
          }
        }

        async function refreshVitals() {
          lastVitals = await getLatestVitals(childId);
          if (!active) return;
          renderVitals(lastVitals);
        }

        async function refreshChart() {
          const data = await getVitalsHistory(childId, 20);
          if (!active) return;

          const labels = data.map((_, i) => String(i + 1));
          const hr = data.map((x) => x.heart_rate ?? null);
          const tmp = data.map((x) => x.temperature ?? null);
          const sp = data.map((x) => x.spo2 ?? null);
          const batt = data.map((x) => x.battery ?? null);
          const ctx = $('#vitals-chart')?.getContext?.('2d');
          if (!ctx || typeof Chart === 'undefined') return;

          if (chart) chart.destroy();
          chart = new Chart(ctx, {
            type: 'line',
            data: {
              labels,
              datasets: [
                { label: t('heartRate'), data: hr, borderColor: 'rgba(120,190,255,0.9)', tension: 0.32 },
                { label: t('temperature'), data: tmp, borderColor: 'rgba(255,130,170,0.9)', tension: 0.32 },
                { label: t('spo2'), data: sp, borderColor: 'rgba(140,255,200,0.9)', tension: 0.32 },
                { label: currentLang === 'ar' ? 'البطارية' : 'Battery', data: batt, borderColor: 'rgba(255,220,140,0.85)', tension: 0.32, yAxisID: 'y1' }
              ]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { labels: { color: 'rgba(240,244,255,0.72)' } } },
              scales: {
                x: { ticks: { color: 'rgba(240,244,255,0.52)' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                y: { ticks: { color: 'rgba(240,244,255,0.52)' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                y1: { position: 'right', min: 0, max: 100, ticks: { color: 'rgba(240,244,255,0.42)' }, grid: { drawOnChartArea: false } }
              }
            }
          });
        }

        function recordBadge(r) {
          return r.verified ? `<span class="pill good">🟢 ${safeText(t('verified'))}</span>` : `<span class="pill warn">🟡 ${safeText(t('parentAdded'))}</span>`;
        }

        async function refreshTimeline() {
          const list = $('#timeline');
          const empty = $('#timeline-empty');
          const records = await getMedicalHistory(childId);
          if (!active) return;
          list.innerHTML = '';
          empty.style.display = records.length ? 'none' : 'block';

          for (const r of records) {
            const meds = Array.isArray(r.medications) ? r.medications : typeof r.medications === 'string' ? [r.medications] : [];
            list.insertAdjacentHTML(
              'beforeend',
              `
              <article class="item" data-record-id="${safeText(r.id)}">
                <div style="display:grid; gap:6px;">
                  <div class="split">
                    <div class="item-title">${safeText(r.diagnosis || '—')}</div>
                    ${recordBadge(r)}
                  </div>
                  <div class="item-sub">👨‍⚕️ ${safeText(r.doctor_name || (currentLang === 'ar' ? 'غير محدد' : 'Unspecified'))} • 📅 ${safeText(formatDate(r.date) || '—')}</div>
                  ${meds.length ? `<div class="item-sub">💊 ${safeText(meds.join(' • '))}</div>` : ''}
                  ${r.notes ? `<div class="item-sub">${safeText(r.notes)}</div>` : ''}
                </div>
                <div style="display:flex; gap:8px; align-items:center; justify-content:flex-end; flex-wrap:wrap;">
                  <button class="btn small" type="button" data-action="edit">✎ ${safeText(t('edit'))}</button>
                  <button class="btn small ghost" type="button" data-action="delete">🗑 ${safeText(t('delete'))}</button>
                </div>
              </article>
              `
            );
          }
        }

        function resetRecordForm() {
          recordEditId = null;
          $('#record-dialog-title').textContent = t('addRecord');
          $('#r-doctor').value = '';
          $('#r-date').value = new Date().toISOString().slice(0, 10);
          $('#r-dx').value = '';
          $('#r-meds').value = '';
          $('#r-notes').value = '';
          $('#record-error').classList.add('hidden');
        }

        $('#record-open')?.addEventListener('click', () => {
          resetRecordForm();
          openDialog('record-dialog');
        });

        const offEdit = on(appRoot, 'click', '#timeline [data-action="edit"]', async (e, btn) => {
          const id = btn.closest('[data-record-id]')?.getAttribute('data-record-id');
          if (!id) return;
          const records = await getMedicalHistory(childId);
          const r = records.find((x) => x.id === id);
          if (!r) return;
          recordEditId = id;
          $('#record-dialog-title').textContent = t('edit');
          $('#r-doctor').value = r.doctor_name || '';
          const d = r.date?.toDate ? r.date.toDate() : r.date ? new Date(r.date) : null;
          if (d && !Number.isNaN(d.getTime())) $('#r-date').value = d.toISOString().slice(0, 10);
          $('#r-dx').value = r.diagnosis || '';
          $('#r-meds').value = Array.isArray(r.medications) ? r.medications.join(', ') : r.medications || '';
          $('#r-notes').value = r.notes || '';
          $('#record-error').classList.add('hidden');
          openDialog('record-dialog');
        });

        const offDelete = on(appRoot, 'click', '#timeline [data-action="delete"]', (e, btn) => {
          const id = btn.closest('[data-record-id]')?.getAttribute('data-record-id');
          if (!id) return;
          pendingDeleteId = id;
          openDialog('confirm-dialog');
        });

        $('#confirm-delete')?.addEventListener('click', async () => {
          if (!pendingDeleteId) return;
          await deleteMedicalRecord(pendingDeleteId);
          pendingDeleteId = null;
          document.getElementById('confirm-dialog')?.close?.();
          showToast(t('recordDeleted'), 'success');
          refreshTimeline();
        });

        $('#record-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const user = await authOnce();
          if (!active) return;
          if (!user) {
            navigate('/login', { replace: true });
            return;
          }

          const doctorName = $('#r-doctor').value.trim();
          const date = $('#r-date').value || new Date().toISOString().slice(0, 10);
          const diagnosis = $('#r-dx').value.trim();
          const medications = $('#r-meds').value
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean);
          const notes = $('#r-notes').value.trim();

          if (!diagnosis) {
            $('#record-error').textContent = t('required');
            $('#record-error').classList.remove('hidden');
            return;
          }

          const btn = $('#record-save');
          btn.disabled = true;
          try {
            if (recordEditId) {
              await updateMedicalRecord(recordEditId, { doctor_name: doctorName, diagnosis, medications, notes, date });
              showToast(t('recordUpdated'), 'success');
            } else {
              await addMedicalRecord(childId, user.uid, { doctor_name: doctorName, diagnosis, medications, notes, date }, false);
              showToast(t('recordAdded'), 'success');
            }
            document.getElementById('record-dialog')?.close?.();
            refreshTimeline();
          } catch (err) {
            $('#record-error').textContent = err?.message || t('error');
            $('#record-error').classList.remove('hidden');
          } finally {
            btn.disabled = false;
          }
        });

        $('#qr-open')?.addEventListener('click', () => {
          $('#qr-out').classList.add('hidden');
          openDialog('qr-dialog');
        });

        $('#qr-generate')?.addEventListener('click', async () => {
          const user = await authOnce();
          if (!active) return;
          if (!user) {
            navigate('/login', { replace: true });
            return;
          }
          const hours = Number($('#qr-exp').value || '24');
          const token = await createQRToken(childId, user.uid, hours);
          const url = `${location.origin}${location.pathname}#/doctor/view?token=${encodeURIComponent(token)}`;

          const host = $('#qr-canvas');
          host.innerHTML = '';
          const canvas = document.createElement('canvas');
          host.appendChild(canvas);
          try {
            await QRCode.toCanvas(canvas, url, { width: 220, margin: 1 });
          } catch {}
          $('#qr-url').textContent = url;
          $('#qr-open-link').setAttribute('href', url);
          $('#qr-out').classList.remove('hidden');
        });

        $('#qr-copy')?.addEventListener('click', async () => {
          const url = $('#qr-url')?.textContent || '';
          if (!url) return;
          try {
            await navigator.clipboard.writeText(url);
            showToast(t('linkCopied'), 'success');
          } catch {
            showToast(t('tryAgain'), 'error');
          }
        });

        $('#sim-btn')?.addEventListener('click', async () => {
          await simulateVitals(childId);
          await refreshVitals();
          await refreshChart();
          showToast(currentLang === 'ar' ? 'تمت إضافة قراءة جديدة' : 'New reading simulated', 'success');
        });

        const onVitalsEvent = (e) => {
          const d = e?.detail;
          if (!d || d.childId !== childId) return;
          refreshVitals();
          if (chartRefreshTimer) return;
          chartRefreshTimer = setTimeout(async () => {
            chartRefreshTimer = null;
            await refreshChart();
          }, 650);
        };
        window.addEventListener('smartcare:vitals', onVitalsEvent);

        try {
          offBridgeStatus = window.SmartCareESP32?.onStatus?.(() => syncDeviceMeta()) || null;
        } catch {}

        $('#connect-btn')?.addEventListener('click', async () => {
          const user = await authOnce();
          if (!active) return;
          if (!user) {
            navigate('/login', { replace: true });
            return;
          }

          const s = window.SmartCareESP32?.getStatus?.();
          if (s?.connected && s?.childId === childId) {
            try {
              await window.SmartCareESP32.disconnect();
              await updateChild(childId, user.uid, { bracelet_connected: false });
              if (child) child.bracelet_connected = false;
              syncDeviceMeta();
              showToast(currentLang === 'ar' ? 'تم قطع الاتصال' : 'Disconnected', 'success');
            } catch {
              showToast(t('error'), 'error');
            }
            return;
          }

          navigate(`/system/esp32?child=${encodeURIComponent(childId)}`);
        });

        load();
        return () => {
          active = false;
          try { window.removeEventListener('smartcare:vitals', onVitalsEvent); } catch {}
          try { if (chartRefreshTimer) clearTimeout(chartRefreshTimer); } catch {}
          try { if (typeof offBridgeStatus === 'function') offBridgeStatus(); } catch {}
          try {
            if (chart) chart.destroy();
          } catch {}
          try {
            if (typeof unsubVitals === 'function') unsubVitals();
          } catch {}
          try { offCloseDialogs(); } catch {}
          try { offEdit(); } catch {}
          try { offDelete(); } catch {}
        };
      }
    );
  }

  function renderDoctorSearch() {
    return view(
      t('doctorPortal'),
      `
      <section class="liquid card" style="max-width:620px; margin-inline:auto;">
        <div class="dialog-head">
          <div>
            <div class="kicker" data-i18n="doctorPortal">${safeText(t('doctorPortal'))}</div>
            <div class="h2" data-i18n="nationalIdSearch">${safeText(t('nationalIdSearch'))}</div>
            <div class="muted" data-i18n="doctorSearchSubtitle">${safeText(t('doctorSearchSubtitle'))}</div>
          </div>
        </div>

        <form class="form" id="nid-form">
          <div class="field">
            <label class="label" for="nid" data-i18n="nationalId">${safeText(t('nationalId'))}</label>
            <input class="input" id="nid" maxlength="14" inputmode="numeric" placeholder="14" required />
          </div>
          <div id="nid-error" class="error hidden"></div>
          <button class="btn primary block" type="submit" id="nid-submit">🔍 <span data-i18n="searchBtn">${safeText(t('searchBtn'))}</span></button>
          <div class="split faint">
            <a class="btn small" href="#/login" data-i18n="backToLogin">${safeText(t('backToLogin'))}</a>
            <a class="btn small ghost" href="#/system" data-i18n="system">${safeText(t('system'))}</a>
          </div>
        </form>
      </section>
      `,
      () => {
        const form = $('#nid-form');
        const errEl = $('#nid-error');
        const btn = $('#nid-submit');
        if (!form || !errEl || !btn) return null;

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          errEl.classList.add('hidden');
          const nid = $('#nid').value.trim();
          if (nid.length !== 14) {
            errEl.textContent = t('invalidNid');
            errEl.classList.remove('hidden');
            return;
          }
          btn.disabled = true;
          btn.querySelector('span').textContent = t('searching');
          try {
            const child = await searchChildByNationalId(nid);
            if (!child) {
              errEl.textContent = t('childNotFound');
              errEl.classList.remove('hidden');
              return;
            }
            navigate(`/doctor/view?nid=${encodeURIComponent(nid)}`);
          } catch (err) {
            errEl.textContent = err?.message || t('error');
            errEl.classList.remove('hidden');
          } finally {
            btn.disabled = false;
            btn.querySelector('span').textContent = t('searchBtn');
          }
        });

        return null;
      }
    );
  }

  function renderDoctorView(query) {
    const token = query.get('token');
    const nid = query.get('nid');

    return view(
      t('doctorViewTitle'),
      `
      <section class="stack">
        <header class="split">
          <div>
            <div class="kicker">${currentLang === 'ar' ? 'طبيب' : 'Doctor'}</div>
            <div class="h2" data-i18n="doctorViewTitle">${safeText(t('doctorViewTitle'))}</div>
            <div class="muted">${currentLang === 'ar' ? 'قراءة السجلات وإضافة تشخيص (حسب الصلاحية)' : 'Read records and add diagnosis (if authorized)'}</div>
          </div>
          <div class="split">
            <a class="btn small" href="#/doctor">← <span data-i18n="doctorPortal">${safeText(t('doctorPortal'))}</span></a>
            <button class="btn small primary hidden" type="button" id="dv-add">${safeText(t('addDiagnosis'))}</button>
          </div>
        </header>

        <section class="liquid card" id="dv-error" style="display:none;">
          <div class="h2" style="font-size:20px; margin:0;" id="dv-error-title">—</div>
          <div class="muted mt-1" data-i18n="tryAgain">${safeText(t('tryAgain'))}</div>
        </section>

        <section class="liquid card hidden" id="dv-body">
          <div class="split mb-2">
            <div>
              <div class="item-title" id="dv-name">—</div>
              <div class="item-sub" id="dv-meta">—</div>
            </div>
            <span class="pill" id="dv-mode">—</span>
          </div>

          <div class="grid-2">
            <div class="stat"><div><div class="item-title">💓 <span data-i18n="heartRate">${safeText(t('heartRate'))}</span></div><div class="item-sub">${safeText(t('bpm'))}</div></div><strong id="dv-hr">—</strong></div>
            <div class="stat"><div><div class="item-title">🌡️ <span data-i18n="temperature">${safeText(t('temperature'))}</span></div><div class="item-sub">${safeText(t('celsius'))}</div></div><strong id="dv-tmp">—</strong></div>
            <div class="stat"><div><div class="item-title">🫁 <span data-i18n="spo2">${safeText(t('spo2'))}</span></div><div class="item-sub">%</div></div><strong id="dv-spo2">—</strong></div>
            <div class="stat"><div><div class="item-title">${currentLang === 'ar' ? 'تنبيهات' : 'Alerts'}</div><div class="item-sub">${currentLang === 'ar' ? 'غير مقروءة' : 'Unread'}</div></div><strong id="dv-alerts">—</strong></div>
          </div>

          <div class="mt-2" style="height:320px;">
            <canvas id="dv-chart" aria-label="Vitals chart" role="img"></canvas>
          </div>
        </section>

        <section class="liquid card hidden" id="dv-timeline-wrap">
          <div class="split mb-2">
            <div class="h2" style="font-size:22px; margin:0;">📋 <span data-i18n="medicalHistory">${safeText(t('medicalHistory'))}</span></div>
            <span class="pill">${currentLang === 'ar' ? 'التحقق' : 'Verification'}</span>
          </div>
          <div id="dv-timeline" class="list"></div>
        </section>
      </section>

      <dialog id="dv-record-dialog">
        <div class="liquid card dialog-card">
          <div class="dialog-head">
            <div class="dialog-title" data-i18n="addDiagnosis">${safeText(t('addDiagnosis'))}</div>
            <button class="x" type="button" data-close>✕</button>
          </div>
          <form class="form" id="dv-record-form" method="dialog">
            <div class="form-row">
              <div class="field">
                <label class="label" for="dv-doctor" data-i18n="doctorName">${safeText(t('doctorName'))}</label>
                <input class="input" id="dv-doctor" />
              </div>
              <div class="field">
                <label class="label" for="dv-date" data-i18n="visitDate">${safeText(t('visitDate'))}</label>
                <input class="input" id="dv-date" type="date" />
              </div>
            </div>
            <div class="field">
              <label class="label" for="dv-dx" data-i18n="diagnosis">${safeText(t('diagnosis'))}</label>
              <input class="input" id="dv-dx" required />
            </div>
            <div class="field">
              <label class="label" for="dv-meds" data-i18n="medications">${safeText(t('medications'))}</label>
              <input class="input" id="dv-meds" placeholder="${currentLang === 'ar' ? 'افصل بفاصلة' : 'Comma-separated'}" />
            </div>
            <div class="field">
              <label class="label" for="dv-notes" data-i18n="notes">${safeText(t('notes'))}</label>
              <textarea class="textarea" id="dv-notes"></textarea>
            </div>
            <div id="dv-rec-error" class="error hidden"></div>
            <div class="split">
              <button class="btn" type="button" data-close data-i18n="cancel">${safeText(t('cancel'))}</button>
              <button class="btn primary" type="submit" id="dv-save" data-i18n="saveRecord">${safeText(t('saveRecord'))}</button>
            </div>
          </form>
        </div>
      </dialog>
      `,
      () => {
        let active = true;
        let chart = null;
        let loadedChildId = null;
        let canWrite = false;
        let unsubVitals = null;
        let chartRefreshTimer = null;

        function showError(key) {
          $('#dv-error').style.display = 'block';
          $('#dv-error-title').textContent = t(key);
          $('#dv-body').classList.add('hidden');
          $('#dv-timeline-wrap').classList.add('hidden');
        }

        function openDialog(id) {
          const d = document.getElementById(id);
          if (d && typeof d.showModal === 'function') d.showModal();
        }

        const offCloseDialogs = on(appRoot, 'click', 'dialog [data-close]', (e, btn) => btn.closest('dialog')?.close?.());

        function recordBadge(r) {
          return r.verified ? `<span class="pill good">🟢 ${safeText(t('verified'))}</span>` : `<span class="pill warn">🟡 ${safeText(t('parentAdded'))}</span>`;
        }

        function renderVitals(v) {
          $('#dv-hr').textContent = v?.heart_rate ?? '—';
          $('#dv-tmp').textContent = v?.temperature ?? '—';
          $('#dv-spo2').textContent = v?.spo2 ?? '—';
        }

        function renderChart(data) {
          const ctx = $('#dv-chart')?.getContext?.('2d');
          if (!ctx || typeof Chart === 'undefined') return;
          const labels = data.map((_, i) => String(i + 1));
          const hr = data.map((x) => x.heart_rate ?? null);
          const tmp = data.map((x) => x.temperature ?? null);
          const sp = data.map((x) => x.spo2 ?? null);
          if (chart) chart.destroy();
          chart = new Chart(ctx, {
            type: 'line',
            data: {
              labels,
              datasets: [
                { label: t('heartRate'), data: hr, borderColor: 'rgba(120,190,255,0.9)', tension: 0.32 },
                { label: t('temperature'), data: tmp, borderColor: 'rgba(255,130,170,0.9)', tension: 0.32 },
                { label: t('spo2'), data: sp, borderColor: 'rgba(140,255,200,0.9)', tension: 0.32 },
                { label: currentLang === 'ar' ? 'البطارية' : 'Battery', data: batt, borderColor: 'rgba(255,220,140,0.85)', tension: 0.32, yAxisID: 'y1' }
              ]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { labels: { color: 'rgba(240,244,255,0.72)' } } },
              scales: {
                x: { ticks: { color: 'rgba(240,244,255,0.52)' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                y: { ticks: { color: 'rgba(240,244,255,0.52)' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                y1: { position: 'right', min: 0, max: 100, ticks: { color: 'rgba(240,244,255,0.42)' }, grid: { drawOnChartArea: false } }
              }
            }
          });
        }

        async function load() {
          if (token) {
            const result = await validateQRToken(token);
            if (!result.valid) {
              showError(result.reason === 'expired' ? 'tokenExpired' : 'tokenInvalid');
              return;
            }
            loadedChildId = result.child_id;
            canWrite = result.access_type === 'write';
          } else if (nid) {
            const childDoc = await searchChildByNationalId(nid);
            if (!childDoc) {
              showError('childNotFound');
              return;
            }
            loadedChildId = childDoc.id;
            canWrite = true;
          } else {
            showError('tokenInvalid');
            return;
          }

          const child = await getChild(loadedChildId);
          if (!active) return;
          if (!child) {
            showError('tokenInvalid');
            return;
          }

          $('#dv-body').classList.remove('hidden');
          $('#dv-timeline-wrap').classList.remove('hidden');
          $('#dv-name').textContent = child.name || '—';
          $('#dv-meta').textContent = `${t('age')}: ${calcAge(child.birth_date) || '—'} • ${t('nationalId')}: ${
            child.national_id ? '••••' + child.national_id.slice(-4) : '—'
          }`;

          $('#dv-mode').className = `pill ${canWrite ? 'good' : 'warn'}`;
          $('#dv-mode').textContent = canWrite ? (currentLang === 'ar' ? 'إضافة متاحة 🟢' : 'Write enabled 🟢') : t('readOnly');
          $('#dv-add').classList.toggle('hidden', !canWrite);

          try {
            unsubVitals = db
              .collection('vitals')
              .doc(loadedChildId)
              .collection('readings')
              .orderBy('timestamp', 'desc')
              .limit(1)
              .onSnapshot((snap) => {
                if (!snap.empty) {
                  renderVitals(snap.docs[0].data());
                  if (!chartRefreshTimer) {
                    chartRefreshTimer = setTimeout(async () => {
                      chartRefreshTimer = null;
                      const hist = await getVitalsHistory(loadedChildId, 20);
                      if (!active) return;
                      renderChart(hist);
                    }, 650);
                  }
                }
              });
          } catch {}

          const latest = await getLatestVitals(loadedChildId);
          if (!active) return;
          renderVitals(latest);

          const hist = await getVitalsHistory(loadedChildId, 20);
          if (!active) return;
          renderChart(hist);

          const alerts = await getUnreadAlerts(loadedChildId);
          if (!active) return;
          $('#dv-alerts').textContent = String(alerts.length);

          const records = await getMedicalHistory(loadedChildId);
          if (!active) return;
          const tl = $('#dv-timeline');
          tl.innerHTML = '';
          for (const r of records) {
            const meds = Array.isArray(r.medications) ? r.medications : typeof r.medications === 'string' ? [r.medications] : [];
            tl.insertAdjacentHTML(
              'beforeend',
              `
              <article class="item">
                <div style="display:grid; gap:6px;">
                  <div class="split">
                    <div class="item-title">${safeText(r.diagnosis || '—')}</div>
                    ${recordBadge(r)}
                  </div>
                  <div class="item-sub">👨‍⚕️ ${safeText(r.doctor_name || (currentLang === 'ar' ? 'غير محدد' : 'Unspecified'))} • 📅 ${safeText(formatDate(r.date) || '—')}</div>
                  ${meds.length ? `<div class="item-sub">💊 ${safeText(meds.join(' • '))}</div>` : ''}
                  ${r.notes ? `<div class="item-sub">${safeText(r.notes)}</div>` : ''}
                </div>
              </article>
              `
            );
          }

          try {
            const user = await authOnce();
            const profile = user ? await getUserProfile(user.uid) : null;
            $('#dv-doctor').value = profile?.name || user?.email || '';
          } catch {}
          $('#dv-date').value = new Date().toISOString().slice(0, 10);
        }

        $('#dv-add')?.addEventListener('click', () => openDialog('dv-record-dialog'));

        $('#dv-record-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (!canWrite) return;
          const doctorName = $('#dv-doctor').value.trim();
          const date = $('#dv-date').value || new Date().toISOString().slice(0, 10);
          const diagnosis = $('#dv-dx').value.trim();
          const medications = $('#dv-meds').value
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean);
          const notes = $('#dv-notes').value.trim();
          if (!diagnosis) {
            $('#dv-rec-error').textContent = t('required');
            $('#dv-rec-error').classList.remove('hidden');
            return;
          }
          const btn = $('#dv-save');
          btn.disabled = true;
          $('#dv-rec-error').classList.add('hidden');
          try {
            const user = await authOnce();
            const uid = user?.uid || 'doctor-anon';
            await addMedicalRecord(loadedChildId, uid, { doctor_name: doctorName, doctor_id: user?.uid || '', diagnosis, medications, notes, date }, true);
            document.getElementById('dv-record-dialog')?.close?.();
            showToast(t('recordAdded'), 'success');
            navigate(location.hash.slice(1), { replace: true });
          } catch (err) {
            $('#dv-rec-error').textContent = err?.message || t('error');
            $('#dv-rec-error').classList.remove('hidden');
          } finally {
            btn.disabled = false;
          }
        });

        const onVitalsEvent = (e) => {
          const d = e?.detail;
          if (!d || !loadedChildId || d.childId !== loadedChildId) return;
          renderVitals(d.reading || null);
          if (chartRefreshTimer) return;
          chartRefreshTimer = setTimeout(async () => {
            chartRefreshTimer = null;
            const hist = await getVitalsHistory(loadedChildId, 20);
            if (!active) return;
            renderChart(hist);
          }, 650);
        };
        window.addEventListener('smartcare:vitals', onVitalsEvent);

        load().catch(() => showError('tokenInvalid'));

        return () => {
          active = false;
          try { window.removeEventListener('smartcare:vitals', onVitalsEvent); } catch {}
          try { if (chartRefreshTimer) clearTimeout(chartRefreshTimer); } catch {}
          try {
            if (chart) chart.destroy();
          } catch {}
          try {
            if (typeof unsubVitals === 'function') unsubVitals();
          } catch {}
          try { offCloseDialogs(); } catch {}
        };
      }
    );
  }

  async function renderRoute() {
    const { path, query } = parseHash();
    setCurrentNav(path);

    if (routeGuardRequiresAuth(path)) {
      const user = await authOnce();
      if (!user) {
        navigate('/login', { replace: true });
        return;
      }
    }

    if (path === '/') mountView(renderLanding());
    else if (path === '/login') mountView(renderLogin());
    else if (path === '/register') mountView(renderRegister());
    else if (path === '/system') mountView(renderSystem());
    else if (path === '/system/esp32') mountView(renderEsp32Bridge(query));
    else if (path === '/parent') mountView(renderParentDashboard());
    else if (path === '/parent/add-child') mountView(renderAddChild());
    else if (path.startsWith('/parent/child/')) {
      const id = decodeURIComponent(path.split('/').pop() || '');
      mountView(renderChildProfile(id));
    }
    else if (path === '/doctor') mountView(renderDoctorSearch());
    else if (path === '/doctor/view') mountView(renderDoctorView(query));
    else mountView(renderNotFound());
  }

  function setupLanguage() {
    try {
      initLanguage();
    } catch {}
    $all('.lang-btn').forEach((b) => {
      b.addEventListener('click', () => {
        applyLanguage(b.dataset.lang);
        renderRoute();
      });
    });
  }

  function setupLogout() {
    const btn = document.getElementById('logout-btn');
    if (!btn) return;
    btn.addEventListener('click', () => logoutUser());
  }

  function setupAuthSync() {
    auth.onAuthStateChanged(async (user) => {
      const profile = user ? await getUserProfile(user.uid) : null;
      syncTopbarAuth(user || null, profile);
    });
  }

  window.addEventListener('hashchange', renderRoute);
  window.addEventListener('load', () => {
    if (!location.hash) navigate('/', { replace: true });
    setupLanguage();
    setupLogout();
    setupAuthSync();
    renderRoute();
  });
})();
