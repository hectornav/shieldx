/* ═══════════════════════════════════════════════════════════════
   ShieldX — Scanner Service (REAL Virus / Threat Detection)
   Uses native ShieldXPlugin to read actual installed apps
   ═══════════════════════════════════════════════════════════════ */

import { registerPlugin } from '@capacitor/core';
import { StorageService } from './storage-service.js';
import { threatDB } from '../data/threat-db.js';

const ShieldXNative = registerPlugin('ShieldXNative');

// Known suspicious package patterns
const SUSPICIOUS_PATTERNS = [
  /\.hack\./i, /\.crack\./i, /\.cheat\./i, /\.spy\./i,
  /\.keylog/i, /\.stealth/i, /\.hidden/i, /\.fake\./i,
  /\.phish/i, /\.malware/i, /\.trojan/i, /\.adware/i,
  /\.xposed/i, /lucky\.?patch/i, /game\.?guard/i,
];

// Dangerous permission groups (Android real permission names)
const DANGEROUS_PERM_MAP = {
  'android.permission.READ_SMS':            { name: 'Leer SMS', risk: 'high', icon: '💬' },
  'android.permission.SEND_SMS':            { name: 'Enviar SMS', risk: 'high', icon: '💬' },
  'android.permission.RECEIVE_SMS':         { name: 'Recibir SMS', risk: 'high', icon: '💬' },
  'android.permission.CAMERA':              { name: 'Cámara', risk: 'medium', icon: '📷' },
  'android.permission.ACCESS_FINE_LOCATION': { name: 'Ubicación Precisa', risk: 'medium', icon: '📍' },
  'android.permission.ACCESS_COARSE_LOCATION': { name: 'Ubicación Aprox.', risk: 'low', icon: '📍' },
  'android.permission.READ_CONTACTS':       { name: 'Leer Contactos', risk: 'medium', icon: '👥' },
  'android.permission.WRITE_CONTACTS':      { name: 'Escribir Contactos', risk: 'high', icon: '👥' },
  'android.permission.CALL_PHONE':          { name: 'Llamar', risk: 'high', icon: '📞' },
  'android.permission.READ_PHONE_STATE':    { name: 'Estado del Teléfono', risk: 'medium', icon: '📞' },
  'android.permission.RECORD_AUDIO':        { name: 'Grabar Audio', risk: 'high', icon: '🎙️' },
  'android.permission.READ_EXTERNAL_STORAGE': { name: 'Leer Almacenamiento', risk: 'low', icon: '💾' },
  'android.permission.WRITE_EXTERNAL_STORAGE': { name: 'Escribir Almacenamiento', risk: 'medium', icon: '💾' },
  'android.permission.SYSTEM_ALERT_WINDOW': { name: 'Dibujar Encima', risk: 'high', icon: '🪟' },
  'android.permission.BIND_ACCESSIBILITY_SERVICE': { name: 'Accesibilidad', risk: 'high', icon: '♿' },
  'android.permission.BIND_DEVICE_ADMIN':   { name: 'Admin. Dispositivo', risk: 'critical', icon: '🔑' },
  'android.permission.INTERNET':            { name: 'Internet', risk: 'low', icon: '🌐' },
  'android.permission.READ_CALL_LOG':       { name: 'Registro de Llamadas', risk: 'high', icon: '📋' },
  'android.permission.BODY_SENSORS':        { name: 'Sensores Corporales', risk: 'medium', icon: '💓' },
};

/**
 * Analyze a single app for threats
 */
function analyzeApp(app) {
  const pkg = app.packageName;
  const perms = app.permissions || [];

  // 1. Check against known threat patterns in package name
  const matchesThreat = threatDB.some(t => pkg.toLowerCase().includes(t.pattern));
  const matchesSuspicious = SUSPICIOUS_PATTERNS.some(p => p.test(pkg));

  if (matchesThreat || matchesSuspicious) {
    const threatMatch = threatDB.find(t => pkg.toLowerCase().includes(t.pattern));
    return {
      status: 'threat',
      type: threatMatch?.type || 'suspicious',
      severity: threatMatch?.severity || 'high',
      reason: threatMatch?.desc || 'Nombre de paquete sospechoso',
    };
  }

  // 2. Check for non-Play Store apps with dangerous permissions
  if (!app.fromPlayStore && !app.isSystem) {
    const dangerousPerms = perms.filter(p => {
      const info = DANGEROUS_PERM_MAP[p];
      return info && (info.risk === 'high' || info.risk === 'critical');
    });

    if (dangerousPerms.length >= 4) {
      return {
        status: 'warning',
        type: 'suspicious',
        severity: 'medium',
        reason: `App no verificada con ${dangerousPerms.length} permisos de alto riesgo`,
      };
    }
  }

  // 3. Check for sideloaded apps requesting too many permissions  
  if (!app.fromPlayStore && !app.isSystem && perms.length > 15) {
    return {
      status: 'warning',
      type: 'excessive_perms',
      severity: 'low',
      reason: `App con ${perms.length} permisos solicitados (no de Play Store)`,
    };
  }

  return { status: 'safe' };
}

export const ScannerService = {
  /**
   * Run a full scan using REAL installed apps from the device
   * @param {function} onProgress - callback(percent, currentApp)
   * @returns {Promise<ScanResult>}
   */
  async runFullScan(onProgress) {
    const results = {
      totalApps: 0,
      safeApps: 0,
      warnings: 0,
      threats: 0,
      threatsList: [],
      warningsList: [],
      permissionReport: [],
      scanDuration: 0,
      timestamp: Date.now(),
    };

    const startTime = Date.now();
    let apps = [];

    // Try to get REAL apps from native plugin
    try {
      const nativeResult = await ShieldXNative.getInstalledApps();
      apps = nativeResult.apps || [];
      // Filter to only user-visible apps (have launcher) + non-system sideloaded
      apps = apps.filter(a => a.hasLauncher || (!a.isSystem && !a.fromPlayStore));
    } catch (e) {
      console.warn('Native plugin not available, using limited web data:', e);
      // In browser, we have no apps to scan
      apps = [];
    }

    if (apps.length === 0) {
      // No native access — inform user
      results.totalApps = 0;
      results.scanDuration = Date.now() - startTime;
      StorageService.setSecurityScore(100);
      StorageService.setLastScan(results);
      StorageService.addScanRecord({ score: 100, threats: 0, warnings: 0, apps: 0 });
      return { ...results, score: 100, noNative: true };
    }

    results.totalApps = apps.length;

    for (let i = 0; i < apps.length; i++) {
      const app = apps[i];
      
      // Small delay for visual feedback
      await new Promise(r => setTimeout(r, 30 + Math.random() * 70));
      
      const percent = Math.round(((i + 1) / apps.length) * 100);
      if (onProgress) onProgress(percent, app.appName || app.packageName);

      // Analyze this app
      const analysis = analyzeApp(app);
      const perms = app.permissions || [];

      if (analysis.status === 'threat') {
        results.threats++;
        results.threatsList.push({
          name: app.appName,
          pkg: app.packageName,
          type: analysis.type,
          risk: analysis.severity,
          reason: analysis.reason,
          fromPlayStore: app.fromPlayStore,
          perms,
        });
      } else if (analysis.status === 'warning') {
        results.warnings++;
        results.warningsList.push({
          name: app.appName,
          pkg: app.packageName,
          reason: analysis.reason,
          fromPlayStore: app.fromPlayStore,
          perms,
        });
      } else {
        results.safeApps++;
      }

      // Build permission report (only for dangerous perms)
      perms.forEach(p => {
        const permInfo = DANGEROUS_PERM_MAP[p];
        if (!permInfo) return;

        const existing = results.permissionReport.find(r => r.perm === p);
        if (existing) {
          existing.apps.push(app.appName);
        } else {
          results.permissionReport.push({
            perm: p,
            ...permInfo,
            apps: [app.appName],
          });
        }
      });
    }

    results.scanDuration = Date.now() - startTime;

    // Calculate security score
    const baseScore = 100;
    const threatPenalty = results.threats * 25;
    const warningPenalty = results.warnings * 5;
    const score = Math.max(0, Math.min(100, baseScore - threatPenalty - warningPenalty));

    StorageService.setSecurityScore(score);
    StorageService.setLastScan(results);
    StorageService.addScanRecord({
      score, threats: results.threats, warnings: results.warnings, apps: results.totalApps,
    });

    return { ...results, score };
  },

  /**
   * Quick scan — checks only for known threats (faster)
   */
  async runQuickScan(onProgress) {
    let apps = [];
    try {
      const nativeResult = await ShieldXNative.getInstalledApps();
      apps = (nativeResult.apps || []).filter(a => a.hasLauncher || (!a.isSystem && !a.fromPlayStore));
    } catch {
      apps = [];
    }

    let threats = 0;
    for (let i = 0; i < apps.length; i++) {
      await new Promise(r => setTimeout(r, 15 + Math.random() * 35));
      const percent = Math.round(((i + 1) / apps.length) * 100);
      if (onProgress) onProgress(percent, apps[i].appName || apps[i].packageName);

      const analysis = analyzeApp(apps[i]);
      if (analysis.status === 'threat') threats++;
    }

    return { threats, total: apps.length, noNative: apps.length === 0 };
  },

  /**
   * Uninstall a real app using system uninstall dialog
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

  getPermissionInfo() {
    return DANGEROUS_PERM_MAP;
  },
};
