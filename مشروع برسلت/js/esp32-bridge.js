(function () {
  const supportsSerial = typeof navigator !== 'undefined' && !!navigator.serial;

  const state = {
    childId: null,
    port: null,
    reader: null,
    connected: false,
    connecting: false,
    mode: 'dns', // DNS/hostname reachability via HTTP ping
    baseUrl: null,
    httpTimer: null,
    httpPollMs: 2000,
    health: {
      lastOkAt: null,
      lastFailAt: null,
      consecutiveFails: 0,
      lastLatencyMs: null
    },
    lastSeen: null,
    lastError: null,
    disconnectReason: null,
    logs: [],
    statusListeners: new Set(),
    readingListeners: new Set(),
    stopRequested: false
  };

  function nowIso() {
    return new Date().toISOString();
  }

  function pushLog(kind, message) {
    state.logs.push({ ts: nowIso(), kind, message: String(message || '') });
    if (state.logs.length > 250) state.logs = state.logs.slice(-250);
  }

  function statusSnapshot() {
    return {
      supportsSerial,
      connected: state.connected,
      connecting: state.connecting,
      mode: state.mode,
      baseUrl: state.baseUrl,
      health: { ...state.health },
      childId: state.childId,
      lastSeen: state.lastSeen,
      lastError: state.lastError,
      disconnectReason: state.disconnectReason,
      logs: state.logs.slice()
    };
  }

  function emitStatus() {
    const snap = statusSnapshot();
    for (const cb of state.statusListeners) {
      try {
        cb(snap);
      } catch {}
    }
  }

  function emitReading(childId, reading) {
    for (const cb of state.readingListeners) {
      try {
        cb(childId, reading);
      } catch {}
    }
  }

  function markDisconnected(reason) {
    const oldPort = state.port;
    state.disconnectReason = reason ? String(reason) : null;
    state.connected = false;
    state.connecting = false;
    state.stopRequested = true;
    state.port = null;
    state.reader = null;
    state.mode = 'dns';
    state.health = { lastOkAt: null, lastFailAt: null, consecutiveFails: 0, lastLatencyMs: null };
    if (state.httpTimer) {
      try { clearInterval(state.httpTimer); } catch {}
    }
    state.httpTimer = null;
    if (reason) pushLog('info', `Disconnected: ${reason}`);
    try {
      oldPort?.close?.();
    } catch {}
    emitStatus();
  }

  function parseCsvLine(line) {
    // Example: "hr=80,temp=36.7,spo2=98"
    const obj = {};
    for (const part of String(line).split(',')) {
      const [kRaw, vRaw] = part.split('=');
      const k = String(kRaw || '').trim().toLowerCase();
      const v = String(vRaw || '').trim();
      if (!k) continue;
      obj[k] = v;
    }
    if (!Object.keys(obj).length) return null;
    return {
      heart_rate: obj.hr ?? obj.heart_rate ?? obj.heartrate ?? null,
      temperature: obj.temp ?? obj.temperature ?? null,
      spo2: obj.spo2 ?? obj.sp02 ?? obj.spO2 ?? obj.o2 ?? null,
      timestamp: obj.ts ?? obj.timestamp ?? null,
      source: 'esp32'
    };
  }

  function normalizeBaseUrl(input) {
    const raw = String(input || '').trim();
    if (!raw) return null;
    if (/^https?:\/\//i.test(raw)) return raw.replace(/\/+$/, '');
    return `http://${raw}`.replace(/\/+$/, '');
  }

  function mapHttpPayloadToVitals(payload) {
    // Expected from `code.ino`:
    // { device_id, child_id, temperature, battery, heart_rate, timestamp }
    const p = payload || {};
    const ts = typeof p.timestamp === 'number' ? p.timestamp : Number(p.timestamp);
    const d = Number.isFinite(ts) ? new Date(ts * 1000) : new Date();
    return {
      heart_rate: p.heart_rate,
      temperature: p.temperature,
      spo2: p.spo2 ?? null,
      battery: p.battery ?? null,
      device_id: p.device_id ?? null,
      timestamp: d,
      source: 'esp32_http'
    };
  }

  async function fetchJsonWithTimeout(url, timeoutMs) {
    const ms = Math.max(300, Number(timeoutMs || 2500));
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    const started = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    try {
      const res = await fetch(url, { method: 'GET', cache: 'no-store', signal: ctrl.signal });
      const ended = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const latencyMs = Math.round(ended - started);
      if (!res.ok) {
        const err = new Error(`http_${res.status}`);
        err.code = `http_${res.status}`;
        throw err;
      }
      const json = await res.json();
      return { json, latencyMs };
    } finally {
      clearTimeout(t);
    }
  }

  function parseLine(line) {
    const trimmed = String(line || '').trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const obj = JSON.parse(trimmed);
        return { ...obj, source: obj.source || 'esp32' };
      } catch {
        return null;
      }
    }
    return parseCsvLine(trimmed);
  }

  async function handleLine(line) {
    pushLog('in', line);
    const reading = parseLine(line);
    if (!reading) return;
    if (!state.childId) return;

    try {
      // `saveVitalsReading` is defined in `js/app.js`.
      if (typeof saveVitalsReading === 'function') {
        const saved = await saveVitalsReading(state.childId, reading, { source: 'esp32' });
        state.lastSeen = nowIso();
        emitStatus();
        emitReading(state.childId, saved);
        return;
      }
    } catch (e) {
      state.lastError = e?.message || String(e || 'Failed to save reading');
      pushLog('error', state.lastError);
      emitStatus();
    }
  }

  async function readLoop() {
    if (!state.port) return;
    const textDecoder = new TextDecoder();
    const reader = state.port.readable.getReader();
    state.reader = reader;

    let buffer = '';
    try {
      while (!state.stopRequested) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += textDecoder.decode(value, { stream: true });
        let idx;
        while ((idx = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 1);
          await handleLine(line);
        }
      }
    } catch (e) {
      if (!state.stopRequested) {
        state.lastError = e?.message || String(e || 'Serial read failed');
        pushLog('error', state.lastError);
        emitStatus();
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {}
      state.reader = null;
      if (!state.stopRequested) markDisconnected('read_loop_ended');
    }
  }

  async function connectSerial(opts = {}) {
    if (!supportsSerial) {
      const err = new Error('serial_not_supported');
      err.code = 'serial_not_supported';
      throw err;
    }
    if (state.connected || state.connecting) return;

    state.connecting = true;
    state.lastError = null;
    state.disconnectReason = null;
    emitStatus();

    try {
      const baudRate = Number(opts.baudRate || 115200);
      pushLog('info', `Requesting serial port (baud ${baudRate})...`);
      emitStatus();

      const port = await navigator.serial.requestPort();
      await port.open({ baudRate });

      state.port = port;
      state.connected = true;
      state.mode = 'serial';
      state.stopRequested = false;
      state.lastSeen = nowIso();
      pushLog('info', 'Connected.');
      emitStatus();

      readLoop();
    } catch (e) {
      state.lastError = e?.message || String(e || 'Connect failed');
      pushLog('error', state.lastError);
      state.connected = false;
      try {
        if (state.port) await state.port.close();
      } catch {}
      state.port = null;
      throw e;
    } finally {
      state.connecting = false;
      emitStatus();
    }
  }

  async function disconnect() {
    if (!state.connected && !state.connecting && !state.port) return;
    state.stopRequested = true;
    pushLog('info', 'Disconnecting...');
    emitStatus();

    try {
      try {
        await state.reader?.cancel?.();
      } catch {}
      try {
        state.reader?.releaseLock?.();
      } catch {}
      state.reader = null;
      try {
        await state.port?.close?.();
      } catch {}
    } finally {
      markDisconnected('user');
    }
  }

  async function pingOnce() {
    const url = state.baseUrl;
    if (!url) return;
    const dataUrl = `${url}/data`;
    const { json: payload, latencyMs } = await fetchJsonWithTimeout(dataUrl, 2500);
    state.connected = true;
    state.health.lastOkAt = nowIso();
    state.health.lastLatencyMs = latencyMs;
    state.health.consecutiveFails = 0;
    state.lastError = null;
    state.disconnectReason = null;
    const vitals = mapHttpPayloadToVitals(payload);
    pushLog('in', JSON.stringify(payload));
    if (state.childId && typeof saveVitalsReading === 'function') {
      const saved = await saveVitalsReading(state.childId, vitals, { source: 'esp32_http' });
      state.lastSeen = nowIso();
      emitReading(state.childId, saved);
    }
    emitStatus();
  }

  function ensureAutoPing() {
    if (state.httpTimer) return;
    state.httpTimer = setInterval(() => {
      pingOnce().catch((e) => {
        state.lastError = e?.message || String(e || 'no_response');
        state.health.lastFailAt = nowIso();
        state.health.consecutiveFails = (state.health.consecutiveFails || 0) + 1;
        // Mark unconnected if there isn't any response.
        state.connected = false;
        state.disconnectReason = 'no_response';
        emitStatus();
      });
    }, state.httpPollMs);
    // Fire immediately
    pingOnce().catch(() => {});
  }

  function setChildId(childId) {
    state.childId = childId || null;
    ensureAutoPing();
    emitStatus();
  }

  function setBaseUrl(baseUrl) {
    state.baseUrl = normalizeBaseUrl(baseUrl);
    ensureAutoPing();
    emitStatus();
  }

  function onStatus(cb) {
    if (typeof cb !== 'function') return () => {};
    state.statusListeners.add(cb);
    try {
      cb(statusSnapshot());
    } catch {}
    return () => state.statusListeners.delete(cb);
  }

  function onReading(cb) {
    if (typeof cb !== 'function') return () => {};
    state.readingListeners.add(cb);
    return () => state.readingListeners.delete(cb);
  }

  function clearLogs() {
    state.logs = [];
    emitStatus();
  }

  // Auto-detect unplug/disconnect (best-effort).
  try {
    if (supportsSerial && navigator.serial?.addEventListener) {
      navigator.serial.addEventListener('disconnect', (event) => {
        if (event?.port && state.port && event.port === state.port) {
          markDisconnected('device_disconnected');
        }
      });
    }
  } catch {}

  window.SmartCareESP32 = {
    setChildId,
    setBaseUrl,
    onStatus,
    onReading,
    clearLogs,
    getStatus: statusSnapshot,
    checkConnection: async () => {
      const url = state.baseUrl;
      if (!url) return { ok: false, reason: 'missing_base_url' };
      try {
        const { json, latencyMs } = await fetchJsonWithTimeout(`${url}/info`, 2500);
        state.connected = true;
        state.health.lastOkAt = nowIso();
        state.health.lastLatencyMs = latencyMs;
        state.health.consecutiveFails = 0;
        state.lastError = null;
        state.disconnectReason = null;
        emitStatus();
        return { ok: true, info: json, latencyMs };
      } catch (e) {
        state.connected = false;
        state.health.lastFailAt = nowIso();
        state.health.consecutiveFails = (state.health.consecutiveFails || 0) + 1;
        state.lastError = e?.message || String(e || 'no_response');
        state.disconnectReason = 'no_response';
        emitStatus();
        return { ok: false, error: state.lastError };
      }
    }
  };

  // Default to esp32.local and start auto-ping.
  try {
    const saved = localStorage.getItem('sc_esp32_baseurl') || 'esp32.local';
    state.baseUrl = normalizeBaseUrl(saved) || 'http://esp32.local';
  } catch {
    state.baseUrl = 'http://esp32.local';
  }
  ensureAutoPing();
})();
