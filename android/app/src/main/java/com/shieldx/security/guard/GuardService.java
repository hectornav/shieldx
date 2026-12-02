package com.shieldx.security.guard;

import android.app.AppOpsManager;
import android.app.KeyguardManager;
import android.app.Notification;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.ServiceInfo;
import android.database.ContentObserver;
import android.hardware.camera2.CameraManager;
import android.media.AudioManager;
import android.media.AudioRecordingConfiguration;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.Process;
import android.provider.Settings;

import com.shieldx.security.engine.AppScanner;
import com.shieldx.security.engine.SpecialAccess;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Protección en tiempo real (servicio en primer plano):
 *  - Analiza cada app nueva o actualizada nada más instalarse.
 *  - Detecta cuándo se usa la cámara o el micrófono y a qué app se atribuye;
 *    avisa si ocurre con la pantalla apagada o sin ninguna app visible.
 *  - Avisa cuando una app obtiene accesibilidad o acceso a notificaciones.
 */
public class GuardService extends Service {

    public static final String PREF_ENABLED = "guard_enabled";

    private HandlerThread thread;
    private Handler handler;
    private final ExecutorService scanExecutor = Executors.newSingleThreadExecutor();
    private BroadcastReceiver packageReceiver;
    private CameraManager.AvailabilityCallback cameraCallback;
    private AudioManager.AudioRecordingCallback audioCallback;
    private ContentObserver accessObserver;
    private final Set<String> camerasInUse = new HashSet<>();
    private boolean micActive;
    private final Set<String> torchesOn = new HashSet<>();
    private CameraManager.TorchCallback torchCallback;
    private Set<String> knownAccessibility = new HashSet<>();
    private Set<String> knownListeners = new HashSet<>();

    public static void start(Context ctx) {
        Intent i = new Intent(ctx, GuardService.class);
        if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
        else ctx.startService(i);
    }

    public static void stop(Context ctx) {
        ctx.stopService(new Intent(ctx, GuardService.class));
    }

    public static boolean isEnabled(Context ctx) {
        return ctx.getSharedPreferences(com.shieldx.security.engine.ThreatDb.PREFS, MODE_PRIVATE)
            .getBoolean(PREF_ENABLED, false);
    }

    public static void setEnabled(Context ctx, boolean on) {
        ctx.getSharedPreferences(com.shieldx.security.engine.ThreatDb.PREFS, MODE_PRIVATE)
            .edit().putBoolean(PREF_ENABLED, on).apply();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        Notification n = Notifier.builder(this, Notifier.CH_GUARD)
            .setContentTitle("ShieldX protege tu dispositivo")
            .setContentText("Analizando instalaciones y vigilando cámara y micrófono")
            .setContentIntent(Notifier.openApp(this, "protection"))
            .setOngoing(true)
            .build();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(Notifier.ID_GUARD, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(Notifier.ID_GUARD, n);
        }
        thread = new HandlerThread("shieldx-guard");
        thread.start();
        handler = new Handler(thread.getLooper());
        registerPackageWatcher();
        registerCameraWatcher();
        registerMicWatcher();
        registerAccessWatcher();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        try { if (packageReceiver != null) unregisterReceiver(packageReceiver); } catch (Exception ignored) {}
        try {
            if (cameraCallback != null) ((CameraManager) getSystemService(CAMERA_SERVICE)).unregisterAvailabilityCallback(cameraCallback);
            if (torchCallback != null) ((CameraManager) getSystemService(CAMERA_SERVICE)).unregisterTorchCallback(torchCallback);
        } catch (Exception ignored) {}
        try {
            if (audioCallback != null && Build.VERSION.SDK_INT >= 24) {
                ((AudioManager) getSystemService(AUDIO_SERVICE)).unregisterAudioRecordingCallback(audioCallback);
            }
        } catch (Exception ignored) {}
        try { if (accessObserver != null) getContentResolver().unregisterContentObserver(accessObserver); } catch (Exception ignored) {}
        scanExecutor.shutdownNow();
        if (thread != null) thread.quitSafely();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    // ══════════════════════════════════════
    //  Instalaciones
    // ══════════════════════════════════════
    private void registerPackageWatcher() {
        packageReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent intent) {
                Uri data = intent.getData();
                if (data == null) return;
                String pkg = data.getSchemeSpecificPart();
                boolean replacing = intent.getBooleanExtra(Intent.EXTRA_REPLACING, false);
                if (Intent.ACTION_PACKAGE_ADDED.equals(intent.getAction()) && replacing) return; // llegará REPLACED
                scanExecutor.execute(() -> scanInstalled(pkg, replacing));
            }
        };
        IntentFilter f = new IntentFilter();
        f.addAction(Intent.ACTION_PACKAGE_ADDED);
        f.addAction(Intent.ACTION_PACKAGE_REPLACED);
        f.addDataScheme("package");
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(packageReceiver, f, null, handler, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(packageReceiver, f, null, handler);
    }

    private void scanInstalled(String pkg, boolean update) {
        try {
            AppScanner scanner = new AppScanner(this);
            JSONObject r = scanner.scanPackage(pkg);
            scanner.saveCache();
            reportScan(this, r, update);
        } catch (Exception e) {
            EventLog.add(this, "install", EventLog.INFO, "App instalada: " + pkg, "No se pudo analizar: " + e.getMessage(), pkg);
        }
    }

    /** Registra y, si hace falta, notifica el resultado de analizar una app. Compartido con el job diario. */
    public static void reportScan(Context ctx, JSONObject r, boolean update) {
        String name = r.optString("appName", r.optString("packageName"));
        String pkg = r.optString("packageName");
        String verdict = r.optString("verdict");
        String action = update ? "actualizada" : "instalada";
        JSONArray reasons = r.optJSONArray("reasons");
        String why = reasons != null && reasons.length() > 0 ? reasons.optJSONObject(0).optString("text") : "";
        switch (verdict) {
            case AppScanner.MALWARE: {
                JSONObject t = r.optJSONObject("threat");
                String fam = t != null ? t.optString("family") : "malware";
                EventLog.add(ctx, "install", EventLog.DANGER, "Malware: " + name, fam + " — " + why, pkg);
                Notifier.alert(ctx, "⚠ Malware detectado: " + name, "Identificada como " + fam + ". Toca para eliminarla.", "scanner");
                break;
            }
            case AppScanner.DANGEROUS:
                EventLog.add(ctx, "install", EventLog.DANGER, "App peligrosa " + action + ": " + name, why, pkg);
                Notifier.alert(ctx, "App peligrosa: " + name, why, "scanner");
                break;
            case AppScanner.SUSPICIOUS:
                EventLog.add(ctx, "install", EventLog.WARNING, "App sospechosa " + action + ": " + name, why, pkg);
                Notifier.alert(ctx, "Revisa esta app: " + name, why, "scanner");
                break;
            default:
                EventLog.add(ctx, "install", EventLog.INFO, "App " + action + " y analizada: " + name, "Sin amenazas detectadas", pkg);
        }
    }

    // ══════════════════════════════════════
    //  Cámara y micrófono
    // ══════════════════════════════════════
    private void registerCameraWatcher() {
        try {
            CameraManager cm = (CameraManager) getSystemService(CAMERA_SERVICE);
            cameraCallback = new CameraManager.AvailabilityCallback() {
                @Override
                public void onCameraUnavailable(String id) {
                    if (camerasInUse.add(id) && camerasInUse.size() == 1) {
                        // Se espera un poco: la linterna también "ocupa" la cámara y su
                        // callback puede llegar después; y así se ignoran usos fugaces.
                        handler.postDelayed(() -> {
                            if (!camerasInUse.isEmpty() && torchesOn.isEmpty()) onSensorStarted("camera", "la cámara");
                        }, 800);
                    }
                }

                @Override
                public void onCameraAvailable(String id) {
                    camerasInUse.remove(id);
                }
            };
            cm.registerAvailabilityCallback(cameraCallback, handler);
            torchCallback = new CameraManager.TorchCallback() {
                @Override
                public void onTorchModeChanged(String id, boolean enabled) {
                    if (enabled) torchesOn.add(id); else torchesOn.remove(id);
                }
            };
            cm.registerTorchCallback(torchCallback, handler);
        } catch (Exception ignored) {}
    }

    private void registerMicWatcher() {
        if (Build.VERSION.SDK_INT < 24) return;
        try {
            AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
            audioCallback = new AudioManager.AudioRecordingCallback() {
                @Override
                public void onRecordingConfigChanged(List<AudioRecordingConfiguration> configs) {
                    boolean active = configs != null && !configs.isEmpty();
                    if (active && !micActive) onSensorStarted("microphone", "el micrófono");
                    micActive = active;
                }
            };
            am.registerAudioRecordingCallback(audioCallback, handler);
        } catch (Exception ignored) {}
    }

    private void onSensorStarted(String type, String what) {
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        boolean screenOn = pm != null && pm.isInteractive();
        KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
        if (screenOn && km != null && km.isKeyguardLocked() && "camera".equals(type)) {
            // Pantalla de bloqueo encendida: es el desbloqueo facial del sistema.
            return;
        }
        if (screenOn && !hasUsageAccess()) {
            // Sin acceso de uso no se sabe qué app está delante: avisar sería
            // acusar a ciegas (la app Cámara, una videollamada…). Sólo se registra.
            EventLog.add(this, type, EventLog.INFO, "Uso de " + what,
                "Concede «Acceso de uso» para saber qué app lo ha usado.", null);
            return;
        }
        String fg = foregroundApp();
        String fgName = fg != null ? label(fg) : null;
        boolean onLauncher = fg != null && fg.equals(launcherPackage());
        if (!screenOn) {
            EventLog.add(this, type, EventLog.DANGER, "Uso de " + what + " con la pantalla apagada",
                "Alguna app en segundo plano ha activado " + what + ". Revisa las apps con este permiso.", null);
            Notifier.alert(this, "Se ha activado " + what + " con la pantalla apagada",
                "Una app en segundo plano está usando " + what + ". Toca para ver qué apps tienen este permiso.", "protection");
        } else if (fg == null || onLauncher) {
            EventLog.add(this, type, EventLog.WARNING, "Uso de " + what + " sin app visible",
                "Se activó " + what + " mientras estabas en la pantalla de inicio.", null);
            Notifier.alert(this, "Uso de " + what + " en segundo plano",
                "Se ha activado " + what + " sin ninguna app abierta.", "protection");
        } else {
            EventLog.add(this, type, EventLog.INFO, fgName + " usó " + what, "App en primer plano", fg);
        }
    }

    /** App en primer plano según UsageStats (requiere acceso de uso). */
    private String foregroundApp() {
        try {
            UsageStatsManager usm = (UsageStatsManager) getSystemService(USAGE_STATS_SERVICE);
            long now = System.currentTimeMillis();
            // Ventana amplia: si sólo se mira el último minuto, una app que lleva
            // más tiempo delante no aparece y parecería que no hay ninguna.
            UsageEvents events = usm.queryEvents(now - 6 * 60 * 60_000L, now);
            UsageEvents.Event e = new UsageEvents.Event();
            String last = null;
            while (events.hasNextEvent()) {
                events.getNextEvent(e);
                int t = e.getEventType();
                if (t == UsageEvents.Event.MOVE_TO_FOREGROUND) last = e.getPackageName();
                else if (t == UsageEvents.Event.MOVE_TO_BACKGROUND && e.getPackageName().equals(last)) last = null;
            }
            return last;
        } catch (Exception e) {
            return null;
        }
    }

    @SuppressWarnings("deprecation")
    private boolean hasUsageAccess() {
        try {
            AppOpsManager ops = (AppOpsManager) getSystemService(APP_OPS_SERVICE);
            int mode = Build.VERSION.SDK_INT >= 29
                ? ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), getPackageName())
                : ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), getPackageName());
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) {
            return false;
        }
    }

    private String launcherPackage() {
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        ResolveInfo ri = getPackageManager().resolveActivity(home, PackageManager.MATCH_DEFAULT_ONLY);
        return ri != null && ri.activityInfo != null ? ri.activityInfo.packageName : null;
    }

    private String label(String pkg) {
        try {
            PackageManager pm = getPackageManager();
            return pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString();
        } catch (Exception e) {
            return pkg;
        }
    }

    // ══════════════════════════════════════
    //  Nuevos accesos especiales
    // ══════════════════════════════════════
    private void registerAccessWatcher() {
        SpecialAccess s = SpecialAccess.snapshot(this);
        knownAccessibility = new HashSet<>(s.accessibility);
        knownListeners = new HashSet<>(s.notificationListeners);
        accessObserver = new ContentObserver(handler) {
            @Override
            public void onChange(boolean selfChange) {
                checkAccessChanges();
            }
        };
        getContentResolver().registerContentObserver(
            Settings.Secure.getUriFor(Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES), false, accessObserver);
        getContentResolver().registerContentObserver(
            Settings.Secure.getUriFor("enabled_notification_listeners"), false, accessObserver);
    }

    private void checkAccessChanges() {
        SpecialAccess s = SpecialAccess.snapshot(this);
        for (String pkg : s.accessibility) {
            if (!knownAccessibility.contains(pkg) && !pkg.equals(getPackageName())) {
                String name = label(pkg);
                EventLog.add(this, "access", EventLog.WARNING, name + " ha obtenido accesibilidad",
                    "Puede leer la pantalla y pulsar por ti. Si no lo has activado tú, desactívalo.", pkg);
                Notifier.alert(this, name + " ahora controla la pantalla",
                    "Ha obtenido el servicio de accesibilidad. Si no lo activaste tú, es muy peligroso.", "scanner");
                scanExecutor.execute(() -> scanInstalled(pkg, true));
            }
        }
        for (String pkg : s.notificationListeners) {
            if (!knownListeners.contains(pkg) && !pkg.equals(getPackageName())) {
                String name = label(pkg);
                EventLog.add(this, "access", EventLog.WARNING, name + " lee tus notificaciones",
                    "Puede ver mensajes y códigos de verificación.", pkg);
            }
        }
        knownAccessibility = new HashSet<>(s.accessibility);
        knownListeners = new HashSet<>(s.notificationListeners);
    }
}
