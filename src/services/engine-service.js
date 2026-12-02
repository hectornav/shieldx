/* ═══════════════════════════════════════════════════════════════
   ShieldX — Motor antimalware (puente con ShieldXEngine nativo)
   Escaneo profundo, protección en tiempo real, filtro DNS,
   detector de estafas y LLM local.
   ═══════════════════════════════════════════════════════════════ */

import { registerPlugin, Capacitor } from '@capacitor/core';

const Engine = registerPlugin('ShieldXEngine');

export const isNative = () => Capacitor.isNativePlatform();

/** Escapa texto que viene de apps o mensajes (nombres, remitentes…) antes de meterlo en innerHTML. */
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

/** Rasgos del clasificador → explicación corta en español. */
const SIGNAL_LABELS = {
  SEND_SMS: 'puede enviar SMS', READ_SMS: 'lee tus SMS', RECEIVE_SMS: 'intercepta SMS entrantes',
  WRITE_SMS: 'modifica SMS', 'android.telephony.SmsManager': 'usa la API de envío de SMS',
  'android.telephony.gsm.SmsManager': 'usa la API antigua de SMS', sendMultipartTextMessage: 'envía SMS largos',
  'TelephonyManager.getDeviceId': 'lee el IMEI', 'TelephonyManager.getSubscriberId': 'lee el IMSI de la SIM',
  'TelephonyManager.getLine1Number': 'lee tu número de teléfono', 'TelephonyManager.getSimSerialNumber': 'lee el número de serie de la SIM',
  'Runtime.exec': 'ejecuta comandos del sistema', chmod: 'cambia permisos de archivos', '/system/bin': 'accede a binarios del sistema',
  createSubprocess: 'crea procesos', DexClassLoader: 'carga código descargado', abortBroadcast: 'oculta SMS entrantes',
  'android.intent.action.BOOT_COMPLETED': 'se inicia al encender el móvil', RECEIVE_BOOT_COMPLETED: 'se inicia al encender el móvil',
  INSTALL_PACKAGES: 'puede instalar otras apps', READ_CONTACTS: 'lee tus contactos', READ_CALL_LOG: 'lee tu registro de llamadas',
  RECORD_AUDIO: 'graba audio', CAMERA: 'usa la cámara', BIND_DEVICE_ADMIN: 'pide ser administrador',
  BIND_ACCESSIBILITY_SERVICE: 'pide accesibilidad', SYSTEM_ALERT_WINDOW: 'dibuja sobre otras apps',
  INTERNET: 'acceso a internet', 'Ljava.lang.Class.getResource': 'lee recursos ocultos',
  READ_HISTORY_BOOKMARKS: 'lee el historial del navegador', 'android.intent.action.SENDTO': 'envía mensajes',
  // Nombres del modelo MH-100K (Clase.método / acción de intent)
  'SmsManager.sendTextMessage': 'envía SMS', 'SmsManager.getDefault': 'usa la API de SMS',
  'SmsManager.sendMultipartTextMessage': 'envía SMS largos', 'SmsMessage.createFromPdu': 'lee SMS entrantes',
  'TelephonyManager.getDeviceId': 'lee el IMEI', 'TelephonyManager.getSubscriberId': 'lee el IMSI de la SIM',
  'TelephonyManager.getLine1Number': 'lee tu número de teléfono', 'TelephonyManager.getSimSerialNumber': 'lee el número de serie de la SIM',
  'DevicePolicyManager.lockNow': 'puede bloquear el móvil', 'DevicePolicyManager.isAdminActive': 'comprueba si es administrador',
  'DevicePolicyManager.resetPassword': 'puede cambiar el PIN', 'PackageManager.setComponentEnabledSetting': 'puede ocultar su icono',
  'AccessibilityService.performGlobalAction': 'pulsa botones por ti', 'AccessibilityNodeInfo.performAction': 'interactúa con otras apps',
  'WindowManager.addView': 'dibuja sobre otras apps', 'MediaRecorder.start': 'graba audio o vídeo',
  'AudioRecord.startRecording': 'graba el micrófono', 'Camera.open': 'abre la cámara',
  'ContentResolver.query': 'consulta datos de otras apps', 'ActivityManager.getRunningTasks': 'vigila qué apps usas',
  'DexClassLoader.<init>': 'carga código descargado', 'Runtime.exec': 'ejecuta comandos del sistema',
  'AlarmManager.setRepeating': 'se despierta periódicamente', 'PowerManager.newWakeLock': 'mantiene el móvil despierto',
  SMS_RECEIVED: 'intercepta SMS entrantes', BOOT_COMPLETED: 'se inicia al encender el móvil', USER_PRESENT: 'se activa al desbloquear',
  DEVICE_ADMIN_ENABLED: 'pide ser administrador', NEW_OUTGOING_CALL: 'vigila tus llamadas', PHONE_STATE: 'vigila tus llamadas',
  PACKAGE_ADDED: 'vigila las apps que instalas', SCREEN_OFF: 'se activa con la pantalla apagada', CONNECTIVITY_CHANGE: 'reacciona a cambios de red',
  READ_PHONE_STATE: 'lee el estado del teléfono', GET_TASKS: 'vigila qué apps usas', WRITE_SETTINGS: 'cambia ajustes del sistema',
  REQUEST_INSTALL_PACKAGES: 'puede instalar otras apps', CHANGE_WIFI_STATE: 'cambia la Wi-Fi', ACCESS_WIFI_STATE: 'lee la Wi-Fi',
};

export function signalLabel(name) {
  return SIGNAL_LABELS[name] || name.replace(/^L/, '').replace(/^android\.(intent\.action|permission)\./, '');
}

export const EngineService = {
  // ── Escaneo ──
  async deepScan({ includeSystem = false, onProgress } = {}) {
    const handle = onProgress
      ? await Engine.addListener('scanProgress', e => onProgress(e.percent, e.app, e.done, e.total))
      : null;
    try {
      return await Engine.deepScan({ includeSystem });
    } finally {
      handle?.remove();
    }
  },
  scanApp: packageName => Engine.scanApp({ packageName }),
  scanApkFile: path => Engine.scanApkFile({ path }),
  getEngineInfo: () => Engine.getEngineInfo(),
  updateThreatDb: () => Engine.updateThreatDb(),
  getSpecialAccess: () => Engine.getSpecialAccess(),
  openSystemScreen: (screen, packageName) => Engine.openSystemScreen({ screen, packageName }),

  // ── Protección en tiempo real ──
  getProtectionStatus: () => Engine.getProtectionStatus(),
  requestNotificationPermission: () => Engine.requestNotificationPermission(),
  setGuardEnabled: enabled => Engine.setGuardEnabled({ enabled }),
  startVpn: () => Engine.startVpn(),
  stopVpn: () => Engine.stopVpn(),
  getNetworkActivity: (limit = 60) => Engine.getNetworkActivity({ limit }),
  getEvents: (limit = 100, type) => Engine.getEvents({ limit, type }),
  clearEvents: () => Engine.clearEvents(),

  // ── Estafas ──
  analyzeMessage: text => Engine.analyzeMessage({ text }),

  // ── LLM local ──
  llmStatus: () => Engine.llmStatus(),
  llmDownload: id => Engine.llmDownload({ id }),
  llmCancelDownload: () => Engine.llmCancelDownload(),
  llmDelete: id => Engine.llmDelete({ id }),
  llmSetActive: id => Engine.llmSetActive({ id }),

  /**
   * Genera texto con el LLM local. onText recibe el texto acumulado a medida que llega.
   * @param {{kind:'app'|'message'|'ask', app?:object, text?:string, analysis?:object, question?:string, context?:string}} req
   * @returns {Promise<string>} texto final
   */
  async llmGenerate(req, onText) {
    let requestId = null;
    const early = [];
    let finish;
    const done = new Promise(resolve => { finish = resolve; });
    const handle = await Engine.addListener('llmToken', e => {
      if (requestId === null) { early.push(e); return; }
      if (e.requestId !== requestId) return;
      onText?.(e.text, e.done);
      if (e.done) finish(e.text);
    });
    try {
      ({ requestId } = await Engine.llmGenerate(req));
      for (const e of early) {
        if (e.requestId !== requestId) continue;
        onText?.(e.text, e.done);
        if (e.done) finish(e.text);
      }
      return await done;
    } finally {
      handle.remove();
    }
  },

  // ── Navegación desde notificaciones ──
  async consumeLaunchPage() {
    try {
      return (await Engine.consumeLaunchPage()).page || null;
    } catch {
      return null;
    }
  },
  onNavigate(cb) {
    return Engine.addListener('navigate', e => cb(e.page));
  },
};
