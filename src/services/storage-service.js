/* ═══════════════════════════════════════════════════════════════
   ShieldX — Storage / Persistence Service
   ═══════════════════════════════════════════════════════════════ */

const PREFIX = 'shieldx_';

export const StorageService = {
  get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  },

  set(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch (e) {
      console.warn('Storage write failed:', e);
    }
  },

  remove(key) {
    localStorage.removeItem(PREFIX + key);
  },

  // ── App-specific getters/setters ──
  getLastScan() {
    return this.get('last_scan', null);
  },

  setLastScan(data) {
    this.set('last_scan', { ...data, timestamp: Date.now() });
  },

  getSecurityScore() {
    return this.get('security_score', 85);
  },

  setSecurityScore(score) {
    this.set('security_score', score);
  },

  getDeviceFingerprint() {
    return this.get('device_fingerprint', null);
  },

  setDeviceFingerprint(fp) {
    this.set('device_fingerprint', fp);
  },

  getSIMHistory() {
    return this.get('sim_history', []);
  },

  addSIMRecord(record) {
    const history = this.getSIMHistory();
    history.push({ ...record, timestamp: Date.now() });
    this.set('sim_history', history.slice(-50)); // Keep last 50
  },

  getScanHistory() {
    return this.get('scan_history', []);
  },

  addScanRecord(record) {
    const history = this.getScanHistory();
    history.push({ ...record, timestamp: Date.now() });
    this.set('scan_history', history.slice(-20));
  },

  getSettings() {
    return this.get('settings', {
      autoScan: true,
      notifications: true,
      scanFrequency: 'daily',
      deepScan: false,
      language: 'es',
    });
  },

  updateSettings(partial) {
    const current = this.getSettings();
    this.set('settings', { ...current, ...partial });
  },
};
