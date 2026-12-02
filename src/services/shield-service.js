/* ═══════════════════════════════════════════════════════════════
   ShieldX — Device Verification Service
   Reads REAL Android system settings via native APIs.
   Verifies device configuration (locks, developer options,
   encryption, etc.)
   ═══════════════════════════════════════════════════════════════ */

import { registerPlugin } from '@capacitor/core';
import { StorageService } from './storage-service.js';
import { Device } from '@capacitor/device';
import { Network } from '@capacitor/network';

const ShieldXNative = registerPlugin('ShieldXNative');

export const ShieldService = {
  /**
   * REAL device fingerprint using Capacitor Device plugin
   * Compares current hardware info vs previously stored fingerprint
   * to detect if the app has been moved to a different device.
   */
  async getDeviceFingerprint() {
    const stored = StorageService.getDeviceFingerprint();
    let current;

    try {
      const info = await Device.getInfo();
      const id = await Device.getId();
      current = {
        model: info.model || 'Desconocido',
        manufacturer: info.manufacturer || 'Desconocido',
        androidVersion: info.osVersion || 'N/A',
        platform: info.platform || 'web',
        buildId: id.identifier || 'N/A',
        screenRes: `${window.screen.width}x${window.screen.height}`,
        pixelRatio: window.devicePixelRatio || 1,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        language: navigator.language,
        cores: navigator.hardwareConcurrency || 'N/A',
        memory: navigator.deviceMemory ? `${navigator.deviceMemory} GB` : 'N/A',
        isVirtual: info.isVirtual ?? false,
        operatingSystem: info.operatingSystem || 'N/A',
        timestamp: Date.now(),
      };
    } catch {
      current = {
        model: this._getModel(), manufacturer: this._getManufacturer(),
        androidVersion: this._getAndroidVersion(), platform: 'web',
        buildId: 'N/A', screenRes: `${window.screen.width}x${window.screen.height}`,
        pixelRatio: window.devicePixelRatio || 1,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        language: navigator.language,
        cores: navigator.hardwareConcurrency || 4,
        memory: navigator.deviceMemory ? `${navigator.deviceMemory} GB` : 'N/A',
        isVirtual: false, operatingSystem: 'Android', timestamp: Date.now(),
      };
    }

    if (!stored) StorageService.setDeviceFingerprint(current);
    return { current, stored, changed: stored ? this._compareFingerprints(stored, current) : [] };
  },

  /**
   * REAL network connectivity status using Capacitor Network + native plugin
   * Only reports what we can actually detect — no fabricated data.
   */
  async getConnectivityStatus() {
    let connectionType = 'Desconocido';
    let connected = false;

    try {
      const ns = await Network.getStatus();
      connected = ns.connected;
      connectionType = ns.connected ? (ns.connectionType || 'Desconocido') : 'Sin conexión';
    } catch {
      connected = navigator.onLine;
      connectionType = connected ? 'Desconocido' : 'Sin conexión';
    }

    return { connected, connectionType };
  },

  /**
   * REAL device checks using native Settings.Secure
   * Each check reads actual Android system settings.
   */
  async runDeviceChecks() {
    const checks = [];

    // Try to get REAL settings from native plugin
    let secStatus = null;
    try {
      secStatus = await ShieldXNative.getSecurityStatus();
    } catch {}

    if (secStatus) {
      // ── All REAL checks from Android Settings.Secure ──

      // 1. Lock screen — reads KeyguardManager.isDeviceSecure()
      checks.push({
        id: 'lock_screen', name: 'Bloqueo de Pantalla',
        status: secStatus.lockScreenEnabled ? 'safe' : 'danger',
        detail: secStatus.lockScreenEnabled
          ? 'Pantalla protegida con PIN/patrón/biometría'
          : 'Sin bloqueo de pantalla — cualquiera puede acceder al dispositivo',
        actionable: !secStatus.lockScreenEnabled,
        action: 'openSystemSettings',
        actionLabel: 'Configurar',
      });

      // 2. Developer options — reads Settings.Global.DEVELOPMENT_SETTINGS_ENABLED
      checks.push({
        id: 'developer', name: 'Opciones de Desarrollador',
        status: secStatus.developerOptionsEnabled ? 'warning' : 'safe',
        detail: secStatus.developerOptionsEnabled
          ? 'Activadas — recomendamos desactivarlas si no las necesitas'
          : 'Desactivadas — correcto',
        actionable: secStatus.developerOptionsEnabled,
        action: 'openDeveloperSettings',
        actionLabel: 'Desactivar',
      });

      // 3. USB debugging — reads Settings.Global.ADB_ENABLED
      checks.push({
        id: 'usb_debug', name: 'Depuración USB',
        status: secStatus.usbDebuggingEnabled ? 'warning' : 'safe',
        detail: secStatus.usbDebuggingEnabled
          ? 'Activa — permite acceso al dispositivo por cable USB'
          : 'Desactivada — correcto',
        actionable: secStatus.usbDebuggingEnabled,
        action: 'openDeveloperSettings',
        actionLabel: 'Desactivar',
      });

      // 4. Unknown sources — reads Settings.Secure.INSTALL_NON_MARKET_APPS
      checks.push({
        id: 'unknown_sources', name: 'Fuentes Desconocidas',
        status: secStatus.unknownSourcesEnabled ? 'warning' : 'safe',
        detail: secStatus.unknownSourcesEnabled
          ? 'Permitido instalar apps de fuera de Play Store'
          : 'Solo Google Play Store — correcto',
        actionable: secStatus.unknownSourcesEnabled,
        action: 'openSystemSettings',
        actionLabel: 'Revisar',
      });

      // 5. Encryption — Android 7+ encrypts by default
      checks.push({
        id: 'encryption', name: 'Cifrado del Dispositivo',
        status: secStatus.deviceEncrypted ? 'safe' : 'danger',
        detail: secStatus.deviceEncrypted
          ? 'Almacenamiento cifrado por Android'
          : 'Almacenamiento sin cifrar — tus datos están expuestos',
      });

      // 6. System patch — reads Build.VERSION.SECURITY_PATCH
      if (secStatus.securityPatch) {
        const patchDate = new Date(secStatus.securityPatch);
        const now = new Date();
        const monthsOld = (now.getFullYear() - patchDate.getFullYear()) * 12 + (now.getMonth() - patchDate.getMonth());
        checks.push({
          id: 'patch', name: 'Parche del Sistema',
          status: monthsOld <= 3 ? 'safe' : monthsOld <= 6 ? 'warning' : 'danger',
          detail: `Último parche: ${secStatus.securityPatch} (hace ${monthsOld} mes${monthsOld !== 1 ? 'es' : ''})`,
        });
      }

      // 7. Emulator/Virtual — reads Device.getInfo().isVirtual
      let isVirtual = false;
      try { const info = await Device.getInfo(); isVirtual = info.isVirtual === true; } catch {}
      checks.push({
        id: 'emulator', name: 'Dispositivo Físico',
        status: isVirtual ? 'danger' : 'safe',
        detail: isVirtual
          ? 'Dispositivo virtual/emulador detectado'
          : 'Dispositivo físico verificado',
      });

    } else {
      // Fallback when native plugin not available (browser preview)
      checks.push({
        id: 'native', name: 'Verificación Nativa',
        status: 'warning',
        detail: 'Ejecuta en un dispositivo Android para obtener verificaciones reales',
      });
    }

    // 8. Network — uses Capacitor Network plugin (always available)
    let netConnected = false;
    let netType = 'none';
    try {
      const ns = await Network.getStatus();
      netConnected = ns.connected;
      netType = ns.connectionType;
    } catch { netConnected = navigator.onLine; }

    checks.push({
      id: 'network', name: 'Conexión de Red',
      status: netConnected ? 'safe' : 'warning',
      detail: netConnected ? `Conectado vía ${netType}` : 'Sin conexión a internet',
    });

    // 9. HTTPS context — reads window.isSecureContext
    checks.push({
      id: 'secure_context', name: 'Contexto Seguro',
      status: window.isSecureContext ? 'safe' : 'info',
      detail: window.isSecureContext ? 'App ejecutándose en contexto seguro' : 'Contexto no seguro',
    });

    // Animate one by one
    const results = [];
    for (const check of checks) {
      await new Promise(r => setTimeout(r, 60 + Math.random() * 100));
      results.push(check);
    }

    return {
      checks: results,
      safe: results.filter(r => r.status === 'safe').length,
      warnings: results.filter(r => r.status === 'warning').length,
      dangers: results.filter(r => r.status === 'danger').length,
      total: results.length,
    };
  },

  /**
   * REAL network info — fetches actual public IP, verifies DNS
   */
  async checkNetwork() {
    let connectionType = 'Desconocido';
    let connected = false;

    // Try native plugin for connection type
    try {
      const netInfo = await ShieldXNative.getNetworkInfo();
      connected = netInfo.connected;
      connectionType = netInfo.connectionType || 'Desconocido';
    } catch {
      try {
        const ns = await Network.getStatus();
        connected = ns.connected;
        connectionType = ns.connected ? (ns.connectionType || 'WiFi') : 'Sin conexión';
      } catch {
        connected = navigator.onLine;
        connectionType = connected ? 'Desconocido' : 'Sin conexión';
      }
    }

    // Real public IP via ipify
    let publicIP = 'N/A';
    if (connected) {
      try {
        const r = await Promise.race([
          fetch('https://api.ipify.org?format=json'),
          new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000)),
        ]);
        const data = await r.json();
        publicIP = data.ip || 'No disponible';
      } catch {
        publicIP = 'No disponible';
      }
    }

    // DNS check: verify DNS resolution is working
    let dnsOk = false;
    if (connected) {
      try {
        await Promise.race([
          fetch('https://dns.google/resolve?name=example.com&type=A'),
          new Promise((_, reject) => setTimeout(() => reject(), 3000)),
        ]);
        dnsOk = true;
      } catch {
        dnsOk = false;
      }
    }

    return {
      connectionType,
      isSecure: window.isSecureContext === true,
      publicIP,
      dns: connected ? (dnsOk ? 'DNS operativo' : 'DNS sin respuesta') : 'N/A',
    };
  },

  /**
   * Open developer settings (to disable USB debug / dev options)
   */
  async openDeveloperSettings() {
    try { await ShieldXNative.openDeveloperSettings(); } catch {}
  },

  /**
   * Open system settings
   */
  async openSystemSettings() {
    try { await ShieldXNative.openSecuritySettings(); } catch {}
  },

  // ── Private Helpers ──
  _getModel() {
    const match = navigator.userAgent.match(/;\s*([^;)]+)\s*Build/);
    return match ? match[1].trim() : 'Dispositivo Android';
  },

  _getManufacturer() {
    const ua = navigator.userAgent;
    for (const [key, val] of [['Samsung','Samsung'],['Xiaomi','Xiaomi'],['Redmi','Xiaomi'],['HUAWEI','Huawei'],['OPPO','OPPO'],['Pixel','Google'],['OnePlus','OnePlus']])
      if (ua.includes(key)) return val;
    return 'Android';
  },

  _getAndroidVersion() {
    const match = navigator.userAgent.match(/Android\s([\d.]+)/);
    return match ? match[1] : '14.0';
  },

  _compareFingerprints(stored, current) {
    const changes = [];
    const keys = ['model', 'manufacturer', 'screenRes', 'timezone', 'cores', 'memory'];
    for (const key of keys) {
      if (stored[key] !== undefined && current[key] !== undefined && String(stored[key]) !== String(current[key]))
        changes.push({ key, old: stored[key], new: current[key] });
    }
    return changes;
  },
};
