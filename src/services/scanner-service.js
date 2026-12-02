/* ═══════════════════════════════════════════════════════════════
   ShieldX — App Analyzer Service
   Lists installed apps, checks origin (Play Store vs sideloaded),
   and reviews permissions.
   ═══════════════════════════════════════════════════════════════ */

import { registerPlugin } from '@capacitor/core';
import { StorageService } from './storage-service.js';
import { EngineService, isNative } from './engine-service.js';

/** Versión ligera de una app para guardar en localStorage. */
const slim = a => ({ name: a.appName, pkg: a.packageName, verdict: a.verdict, riskScore: a.riskScore, threat: a.threat });

const ShieldXNative = registerPlugin('ShieldXNative');

// Dangerous permission groups (Android real permission names)
const DANGEROUS_PERM_MAP = {
  'android.permission.READ_SMS':            { name: 'Leer SMS', risk: 'high', icon: 'sms' },
  'android.permission.SEND_SMS':            { name: 'Enviar SMS', risk: 'high', icon: 'sms' },
  'android.permission.RECEIVE_SMS':         { name: 'Recibir SMS', risk: 'high', icon: 'sms' },
  'android.permission.CAMERA':              { name: 'Cámara', risk: 'medium', icon: 'cam' },
  'android.permission.ACCESS_FINE_LOCATION': { name: 'Ubicación Precisa', risk: 'medium', icon: 'loc' },
  'android.permission.ACCESS_COARSE_LOCATION': { name: 'Ubicación Aprox.', risk: 'low', icon: 'loc' },
  'android.permission.READ_CONTACTS':       { name: 'Leer Contactos', risk: 'medium', icon: 'usr' },
  'android.permission.WRITE_CONTACTS':      { name: 'Escribir Contactos', risk: 'high', icon: 'usr' },
  'android.permission.CALL_PHONE':          { name: 'Llamar', risk: 'high', icon: 'tel' },
  'android.permission.READ_PHONE_STATE':    { name: 'Estado del Teléfono', risk: 'medium', icon: 'tel' },
  'android.permission.RECORD_AUDIO':        { name: 'Grabar Audio', risk: 'high', icon: 'mic' },
  'android.permission.READ_EXTERNAL_STORAGE': { name: 'Leer Almacenamiento', risk: 'low', icon: 'disk' },
  'android.permission.WRITE_EXTERNAL_STORAGE': { name: 'Escribir Almacenamiento', risk: 'medium', icon: 'disk' },
  'android.permission.SYSTEM_ALERT_WINDOW': { name: 'Dibujar Encima', risk: 'high', icon: 'win' },
  'android.permission.BIND_ACCESSIBILITY_SERVICE': { name: 'Accesibilidad', risk: 'high', icon: 'acc' },
  'android.permission.BIND_DEVICE_ADMIN':   { name: 'Admin. Dispositivo', risk: 'critical', icon: 'key' },
  'android.permission.INTERNET':            { name: 'Internet', risk: 'low', icon: 'net' },
  'android.permission.READ_CALL_LOG':       { name: 'Registro de Llamadas', risk: 'high', icon: 'log' },
  'android.permission.BODY_SENSORS':        { name: 'Sensores Corporales', risk: 'medium', icon: 'bio' },
};

/**
 * Analyze a single app — checks origin and permissions
 */
function analyzeApp(app) {
  const perms = app.permissions || [];

  // 1. Apps from Play Store are considered "verified"
  if (app.fromPlayStore || app.isSystem) {
    return { status: 'verified' };
  }

  // 2. Sideloaded apps with many dangerous permissions → flag for review
  const dangerousPerms = perms.filter(p => {
    const info = DANGEROUS_PERM_MAP[p];
    return info && (info.risk === 'high' || info.risk === 'critical');
  });

  if (dangerousPerms.length >= 4) {
    return {
      status: 'review',
      category: 'excessive_perms',
      reason: `App no verificada con ${dangerousPerms.length} permisos sensibles`,
    };
  }

  // 3. Sideloaded apps with many total permissions
  if (perms.length > 15) {
    return {
      status: 'review',
      category: 'excessive_perms',
      reason: `App con ${perms.length} permisos solicitados (fuera de Play Store)`,
    };
  }

  // 4. All other sideloaded apps — just mark as not from Play Store
  return {
    status: 'sideloaded',
    category: 'sideloaded',
    reason: 'Instalada fuera de Google Play Store',
  };
}

export const ScannerService = {
  /**
   * Análisis completo con el motor nativo: firmas de amenazas, clasificador
   * local, accesos especiales activos y heurísticas.
   * @param {function} onProgress - callback(percent, currentApp)
   */
  async runFullScan(onProgress, { includeSystem = false } = {}) {
    const empty = {
      totalApps: 0, verified: 0, sideloaded: 0, review: 0,
      threatList: [], sideloadedList: [], reviewList: [], permissionReport: [], permissionChanges: [],
      scanDuration: 0, timestamp: Date.now(),
    };
    if (!isNative()) {
      StorageService.setAppScore(100);
      return { ...empty, score: 100, noNative: true };
    }

    const res = await EngineService.deepScan({ includeSystem, onProgress });
    const apps = res.apps || [];
    const results = { ...empty, totalApps: apps.length, scanDuration: res.durationMs, engine: res.engine, summary: res.summary };

    for (const app of apps) {
      const item = { ...app, name: app.appName, pkg: app.packageName, perms: app.permissions || [] };
      if (app.verdict === 'malware' || app.verdict === 'dangerous') results.threatList.push(item);
      else if (app.verdict === 'suspicious') { results.review++; results.reviewList.push(item); }
      else if (!app.isSystem && !app.fromStore) { results.sideloaded++; results.sideloadedList.push(item); }
      else results.verified++;

      for (const p of app.grantedPermissions || []) {
        const info = DANGEROUS_PERM_MAP[p];
        if (!info) continue;
        const existing = results.permissionReport.find(r => r.perm === p);
        if (existing) existing.apps.push(app.appName);
        else results.permissionReport.push({ perm: p, ...info, apps: [app.appName] });
      }
    }
    const order = { malware: 0, dangerous: 1 };
    results.threatList.sort((a, b) => order[a.verdict] - order[b.verdict] || b.riskScore - a.riskScore);
    results.reviewList.sort((a, b) => b.riskScore - a.riskScore);

    const s = res.summary;
    const score = Math.max(0, Math.round(100 - s.malware * 40 - s.dangerous * 20 - s.suspicious * 5));

    StorageService.setAppScore(score);
    StorageService.setLastScan({ ...results, threatList: results.threatList.map(slim), reviewList: results.reviewList.map(slim), sideloadedList: [] });
    StorageService.addScanRecord({
      score, review: results.review, sideloaded: results.sideloaded, apps: results.totalApps,
      threats: results.threatList.length,
    });

    const permSnapshot = {};
    for (const app of apps) {
      if (app.permissions?.length) permSnapshot[app.packageName] = { name: app.appName, perms: [...app.permissions] };
    }
    results.permissionChanges = this._detectPermissionChanges(permSnapshot);
    StorageService.setPermissionSnapshot(permSnapshot);

    return { ...results, score };
  },

  /**
   * Detect permission changes between current and previous snapshot
   */
  _detectPermissionChanges(currentSnapshot) {
    const previous = StorageService.getPermissionSnapshot();
    if (!previous || !previous.data) return [];

    const changes = [];
    const prevData = previous.data;

    for (const [pkg, current] of Object.entries(currentSnapshot)) {
      if (!prevData[pkg]) continue; // New app, skip

      const prevPerms = new Set(prevData[pkg].perms || []);
      const newPerms = current.perms.filter(p => !prevPerms.has(p));

      if (newPerms.length > 0) {
        // Only report dangerous/notable permissions
        const notableNew = newPerms
          .filter(p => DANGEROUS_PERM_MAP[p])
          .map(p => ({
            perm: p,
            ...DANGEROUS_PERM_MAP[p],
          }));

        if (notableNew.length > 0) {
          changes.push({
            pkg,
            appName: current.name,
            newPerms: notableNew,
          });
        }
      }
    }

    return changes;
  },

  /**
   * Quick analysis — checks only app origins (faster)
   */
  async runQuickScan(onProgress) {
    let apps = [];
    try {
      const nativeResult = await ShieldXNative.getInstalledApps();
      apps = (nativeResult.apps || []).filter(a => a.hasLauncher || (!a.isSystem && !a.fromPlayStore));
    } catch {
      apps = [];
    }

    let sideloaded = 0;
    for (let i = 0; i < apps.length; i++) {
      await new Promise(r => setTimeout(r, 15 + Math.random() * 35));
      const percent = Math.round(((i + 1) / apps.length) * 100);
      if (onProgress) onProgress(percent, apps[i].appName || apps[i].packageName);

      const analysis = analyzeApp(apps[i]);
      if (analysis.status !== 'verified') sideloaded++;
    }

    return { sideloaded, total: apps.length, noNative: apps.length === 0 };
  },

  /**
   * Export installed apps list as TXT or CSV
   * @param {'txt'|'csv'} format
   */
  async exportAppList(format = 'txt') {
    let apps = [];
    try {
      const nativeResult = await ShieldXNative.getInstalledApps();
      apps = (nativeResult.apps || []).filter(a => a.hasLauncher);
    } catch {
      return null;
    }

    if (apps.length === 0) return null;

    const date = new Date().toLocaleDateString('es-ES');

    if (format === 'csv') {
      const lines = ['Nombre,Paquete,Versión,Origen,Instalada,Actualizada'];
      for (const app of apps.sort((a, b) => a.appName.localeCompare(b.appName))) {
        const origin = app.fromPlayStore ? 'Play Store' : (app.isSystem ? 'Sistema' : 'Externa');
        const installed = new Date(app.installTime).toLocaleDateString('es-ES');
        const updated = new Date(app.updateTime).toLocaleDateString('es-ES');
        lines.push(`"${app.appName}","${app.packageName}","${app.versionName || 'N/A'}","${origin}","${installed}","${updated}"`);
      }
      return { text: lines.join('\n'), filename: `shieldx_apps_${date}.csv` };
    }

    // TXT format
    const lines = [
      `ShieldX — Lista de Apps Instaladas`,
      `Fecha: ${date}`,
      `Total: ${apps.length} apps`,
      `${'─'.repeat(50)}`,
      '',
    ];
    for (const app of apps.sort((a, b) => a.appName.localeCompare(b.appName))) {
      const origin = app.fromPlayStore ? 'Play Store' : (app.isSystem ? 'Sistema' : 'Externa');
      lines.push(`${app.appName}`);
      lines.push(`  ${app.packageName} v${app.versionName || 'N/A'}`);
      lines.push(`  ${origin}`);
      lines.push('');
    }
    return { text: lines.join('\n'), filename: `shieldx_apps_${date}.txt` };
  },

  /**
   * Uninstall an app using system uninstall dialog
   */
  async uninstallApp(packageName) {
    try {
      await ShieldXNative.uninstallApp({ packageName });
      return true;
    } catch (e) {
      console.error('Uninstall failed:', e);
      return false;
    }
  },

  /**
   * Open app settings for manual review
   */
  async openAppSettings(packageName) {
    try {
      await ShieldXNative.openAppSettings({ packageName });
      return true;
    } catch (e) {
      console.error('Open settings failed:', e);
      return false;
    }
  },

  /**
   * Share text content via Android share sheet
   */
  async shareText(text, title = 'ShieldX') {
    try {
      await ShieldXNative.shareText({ text, title });
      return true;
    } catch (e) {
      console.error('Share failed:', e);
      return false;
    }
  },

  getPermissionInfo() {
    return DANGEROUS_PERM_MAP;
  },
};
