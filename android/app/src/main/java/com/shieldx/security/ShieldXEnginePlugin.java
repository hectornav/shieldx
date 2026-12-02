package com.shieldx.security;

import android.Manifest;
import android.app.AppOpsManager;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.net.VpnService;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.shieldx.security.ai.LocalLlm;
import com.shieldx.security.ai.ScamNotificationListener;
import com.shieldx.security.ai.ScamTextAnalyzer;
import com.shieldx.security.engine.AppScanner;
import com.shieldx.security.engine.MalwareClassifier;
import com.shieldx.security.engine.SpecialAccess;
import com.shieldx.security.engine.ThreatDb;
import com.shieldx.security.engine.ThreatDbUpdater;
import com.shieldx.security.guard.DailyScanJob;
import com.shieldx.security.guard.EventLog;
import com.shieldx.security.guard.GuardService;
import com.shieldx.security.guard.Notifier;
import com.shieldx.security.net.NetActivity;
import com.shieldx.security.net.ShieldVpnService;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Puente JS ↔ motor antimalware: escaneo profundo, base de amenazas,
 * protección en tiempo real, filtro DNS, detector de estafas y LLM local.
 */
@CapacitorPlugin(
    name = "ShieldXEngine",
    permissions = {
        @Permission(alias = "notifications", strings = {Manifest.permission.POST_NOTIFICATIONS})
    }
)
public class ShieldXEnginePlugin extends Plugin {

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final ExecutorService fastExecutor = Executors.newCachedThreadPool();
    private final AtomicInteger llmRequests = new AtomicInteger();
    private volatile boolean scanning;
    private String pendingPage;

    @Override
    public void load() {
        Context ctx = getContext();
        Notifier.ensureChannels(ctx);
        DailyScanJob.schedule(ctx);
        if (GuardService.isEnabled(ctx)) {
            try { GuardService.start(ctx); } catch (Exception ignored) {}
        }
        if (getActivity() != null) pendingPage = getActivity().getIntent().getStringExtra("shieldx_page");
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        String page = intent.getStringExtra("shieldx_page");
        if (page != null) notifyListeners("navigate", new JSObject().put("page", page));
    }

    @PluginMethod
    public void consumeLaunchPage(PluginCall call) {
        JSObject r = new JSObject();
        r.put("page", pendingPage);
        pendingPage = null;
        call.resolve(r);
    }

    // ══════════════════════════════════════
    //  Escaneo
    // ══════════════════════════════════════
    @PluginMethod
    public void deepScan(PluginCall call) {
        if (scanning) {
            call.reject("Ya hay un análisis en curso");
            return;
        }
        boolean includeSystem = call.getBoolean("includeSystem", false);
        scanning = true;
        executor.execute(() -> {
            long start = System.currentTimeMillis();
            try {
                AppScanner scanner = new AppScanner(getContext());
                JSONArray apps = scanner.scanAll(includeSystem, (done, total, name) ->
                    notifyListeners("scanProgress", new JSObject()
                        .put("done", done).put("total", total).put("app", name)
                        .put("percent", total == 0 ? 100 : Math.round(done * 100f / total))));
                int malware = 0, dangerous = 0, suspicious = 0;
                for (int i = 0; i < apps.length(); i++) {
                    switch (apps.getJSONObject(i).optString("verdict")) {
                        case AppScanner.MALWARE: malware++; break;
                        case AppScanner.DANGEROUS: dangerous++; break;
                        case AppScanner.SUSPICIOUS: suspicious++; break;
                        default: break;
                    }
                }
                JSObject r = new JSObject();
                r.put("apps", apps);
                r.put("summary", new JSObject().put("total", apps.length()).put("malware", malware)
                    .put("dangerous", dangerous).put("suspicious", suspicious)
                    .put("clean", apps.length() - malware - dangerous - suspicious));
                r.put("engine", engineInfo(scanner.model(), scanner.db()));
                r.put("durationMs", System.currentTimeMillis() - start);
                getContext().getSharedPreferences(ThreatDb.PREFS, Context.MODE_PRIVATE)
                    .edit().putLong("last_full_scan", System.currentTimeMillis()).apply();
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Error en el análisis: " + e.getMessage());
            } finally {
                scanning = false;
            }
        });
    }

    @PluginMethod
    public void scanApp(PluginCall call) {
        String pkg = call.getString("packageName");
        if (pkg == null) {
            call.reject("packageName es obligatorio");
            return;
        }
        fastExecutor.execute(() -> {
            try {
                AppScanner s = new AppScanner(getContext());
                JSONObject r = s.scanPackage(pkg);
                s.saveCache();
                call.resolve(JSObject.fromJSONObject(r));
            } catch (Exception e) {
                call.reject("No se pudo analizar: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void scanApkFile(PluginCall call) {
        String path = call.getString("path");
        if (path == null) {
            call.reject("path es obligatorio");
            return;
        }
        fastExecutor.execute(() -> {
            try {
                call.resolve(JSObject.fromJSONObject(new AppScanner(getContext()).scanApkFile(path)));
            } catch (Exception e) {
                call.reject("No se pudo analizar el APK: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void getEngineInfo(PluginCall call) {
        fastExecutor.execute(() -> {
            try {
                call.resolve(engineInfo(MalwareClassifier.load(getContext()), ThreatDb.get(getContext())));
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    private JSObject engineInfo(MalwareClassifier model, ThreatDb db) {
        android.content.SharedPreferences p = getContext().getSharedPreferences(ThreatDb.PREFS, Context.MODE_PRIVATE);
        JSObject o = new JSObject();
        o.put("modelVersion", model.version());
        o.put("modelThreshold", model.threshold());
        o.put("dbVersion", db.version);
        o.put("knownPackages", db.packageCount());
        o.put("knownCertificates", db.certCount());
        o.put("knownApkHashes", db.apkHashCount());
        o.put("dbCheckedAt", p.getLong("db_checked_at", 0));
        o.put("lastFullScan", p.getLong("last_full_scan", 0));
        o.put("lastBackgroundScan", p.getLong("last_background_scan", 0));
        o.put("updateUrl", ThreatDb.updateUrl(getContext()));
        return o;
    }

    @PluginMethod
    public void updateThreatDb(PluginCall call) {
        fastExecutor.execute(() -> {
            ThreatDbUpdater.Outcome o = ThreatDbUpdater.update(getContext());
            if (o.updated) EventLog.add(getContext(), "update", EventLog.INFO, "Base de amenazas actualizada", "Versión " + o.version, null);
            JSObject r = new JSObject();
            r.put("updated", o.updated);
            r.put("version", o.version);
            r.put("error", o.error);
            call.resolve(r);
        });
    }

    @PluginMethod
    public void getSpecialAccess(PluginCall call) {
        SpecialAccess s = SpecialAccess.snapshot(getContext());
        JSObject r = new JSObject();
        r.put("accessibility", labeled(s.accessibility));
        r.put("deviceAdmins", labeled(s.deviceAdmins));
        r.put("notificationListeners", labeled(s.notificationListeners));
        r.put("defaultIme", s.defaultIme);
        r.put("defaultSms", s.defaultSms);
        call.resolve(r);
    }

    private JSArray labeled(Set<String> pkgs) {
        JSArray a = new JSArray();
        PackageManager pm = getContext().getPackageManager();
        for (String p : pkgs) {
            String name = p;
            boolean system = false;
            try {
                android.content.pm.ApplicationInfo ai = pm.getApplicationInfo(p, 0);
                name = pm.getApplicationLabel(ai).toString();
                system = (ai.flags & android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0;
            } catch (Exception ignored) {}
            a.put(new JSObject().put("packageName", p).put("appName", name).put("isSystem", system));
        }
        return a;
    }

    // ══════════════════════════════════════
    //  Ajustes del sistema para retirar accesos
    // ══════════════════════════════════════
    @PluginMethod
    public void openSystemScreen(PluginCall call) {
        String screen = call.getString("screen", "");
        String pkg = call.getString("packageName");
        Intent i;
        switch (screen) {
            case "accessibility": i = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS); break;
            case "deviceAdmin": i = new Intent().setComponent(new ComponentName("com.android.settings",
                "com.android.settings.DeviceAdminSettings")); break;
            case "notificationListeners": i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS); break;
            case "overlay": i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                pkg != null ? Uri.parse("package:" + pkg) : null); break;
            case "usageAccess": i = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS); break;
            case "privateDns": i = new Intent("android.settings.WIRELESS_SETTINGS"); break;
            case "appDetails": i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + (pkg != null ? pkg : getContext().getPackageName()))); break;
            case "safeMode": i = new Intent(Settings.ACTION_SETTINGS); break;
            default:
                call.reject("Pantalla desconocida: " + screen);
                return;
        }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(i);
        } catch (Exception e) {
            // Algunos fabricantes no exponen la pantalla concreta: abrir Seguridad
            try {
                getContext().startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Exception ignored) {}
        }
        call.resolve();
    }

    // ══════════════════════════════════════
    //  Protección en tiempo real
    // ══════════════════════════════════════
    @PluginMethod
    public void getProtectionStatus(PluginCall call) {
        Context ctx = getContext();
        JSObject r = new JSObject();
        r.put("guardEnabled", GuardService.isEnabled(ctx));
        r.put("vpnEnabled", ShieldVpnService.isEnabled(ctx));
        r.put("vpnRunning", ShieldVpnService.isRunning());
        r.put("privateDnsBypass", ShieldVpnService.privateDnsBypasses(ctx));
        r.put("scamFilterEnabled", notificationAccessGranted());
        r.put("usageAccess", usageAccessGranted());
        r.put("notificationsAllowed", notificationsAllowed());
        r.put("llmReady", LocalLlm.get(ctx).isReady());
        call.resolve(r);
    }

    private boolean notificationAccessGranted() {
        String flat = Settings.Secure.getString(getContext().getContentResolver(), "enabled_notification_listeners");
        ComponentName me = new ComponentName(getContext(), ScamNotificationListener.class);
        return flat != null && (flat.contains(me.flattenToString()) || flat.contains(me.flattenToShortString()));
    }

    @SuppressWarnings("deprecation")
    private boolean usageAccessGranted() {
        AppOpsManager ops = (AppOpsManager) getContext().getSystemService(Context.APP_OPS_SERVICE);
        int mode;
        if (Build.VERSION.SDK_INT >= 29) {
            mode = ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), getContext().getPackageName());
        } else {
            mode = ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), getContext().getPackageName());
        }
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    private boolean notificationsAllowed() {
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        return nm.areNotificationsEnabled();
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED) {
            call.resolve(new JSObject().put("granted", notificationsAllowed()));
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationPermissionResult");
    }

    @PermissionCallback
    private void notificationPermissionResult(PluginCall call) {
        call.resolve(new JSObject().put("granted", getPermissionState("notifications") == PermissionState.GRANTED));
    }

    @PluginMethod
    public void setGuardEnabled(PluginCall call) {
        boolean on = call.getBoolean("enabled", false);
        GuardService.setEnabled(getContext(), on);
        try {
            if (on) GuardService.start(getContext());
            else GuardService.stop(getContext());
            EventLog.add(getContext(), "guard", EventLog.INFO,
                on ? "Protección en tiempo real activada" : "Protección en tiempo real desactivada", null, null);
            call.resolve(new JSObject().put("enabled", on));
        } catch (Exception e) {
            GuardService.setEnabled(getContext(), false);
            call.reject("No se pudo iniciar la protección: " + e.getMessage());
        }
    }

    @PluginMethod
    public void startVpn(PluginCall call) {
        Intent consent = VpnService.prepare(getContext());
        if (consent != null) {
            startActivityForResult(call, consent, "vpnConsentResult");
            return;
        }
        launchVpn(call);
    }

    @ActivityCallback
    private void vpnConsentResult(PluginCall call, ActivityResult result) {
        if (VpnService.prepare(getContext()) != null) {
            call.resolve(new JSObject().put("started", false).put("reason", "denied"));
            return;
        }
        launchVpn(call);
    }

    private void launchVpn(PluginCall call) {
        ShieldVpnService.setEnabled(getContext(), true);
        ShieldVpnService.start(getContext());
        call.resolve(new JSObject().put("started", true));
    }

    @PluginMethod
    public void stopVpn(PluginCall call) {
        ShieldVpnService.setEnabled(getContext(), false);
        ShieldVpnService.stop(getContext());
        call.resolve(new JSObject().put("stopped", true));
    }

    @PluginMethod
    public void getNetworkActivity(PluginCall call) {
        try {
            call.resolve(JSObject.fromJSONObject(NetActivity.snapshot(call.getInt("limit", 60))));
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void getEvents(PluginCall call) {
        JSObject r = new JSObject();
        r.put("events", EventLog.list(getContext(), call.getInt("limit", 100), call.getString("type")));
        call.resolve(r);
    }

    @PluginMethod
    public void clearEvents(PluginCall call) {
        EventLog.clear(getContext());
        call.resolve();
    }

    // ══════════════════════════════════════
    //  Estafas
    // ══════════════════════════════════════
    @PluginMethod
    public void analyzeMessage(PluginCall call) {
        String text = call.getString("text", "");
        fastExecutor.execute(() -> {
            try {
                call.resolve(JSObject.fromJSONObject(new ScamTextAnalyzer(getContext()).analyze(text, null)));
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    // ══════════════════════════════════════
    //  LLM local
    // ══════════════════════════════════════
    @PluginMethod
    public void llmStatus(PluginCall call) {
        try {
            call.resolve(JSObject.fromJSONObject(LocalLlm.get(getContext()).status()));
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void llmDownload(PluginCall call) {
        try {
            long id = LocalLlm.get(getContext()).download(call.getString("id", "qwen2.5-0.5b"));
            call.resolve(new JSObject().put("downloadId", id));
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void llmCancelDownload(PluginCall call) {
        LocalLlm.get(getContext()).cancelDownload();
        call.resolve();
    }

    @PluginMethod
    public void llmDelete(PluginCall call) {
        LocalLlm.get(getContext()).delete(call.getString("id", ""));
        call.resolve();
    }

    @PluginMethod
    public void llmSetActive(PluginCall call) {
        try {
            LocalLlm.get(getContext()).setActive(call.getString("id", ""));
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    /**
     * Genera una respuesta. Resuelve en seguida con un requestId; el texto llega
     * por el evento "llmToken" ({requestId, text, done}) a medida que se genera.
     * kind: "app" (app=JSON del escáner) | "message" (text, analysis) | "ask" (question, context)
     */
    @PluginMethod
    public void llmGenerate(PluginCall call) {
        LocalLlm llm = LocalLlm.get(getContext());
        if (!llm.isReady()) {
            call.reject("Descarga primero un modelo de IA");
            return;
        }
        String prompt;
        switch (call.getString("kind", "ask")) {
            case "app":
                prompt = LocalLlm.appPrompt(call.getObject("app", new JSObject()));
                break;
            case "message":
                prompt = LocalLlm.messagePrompt(call.getString("text", ""), call.getObject("analysis", new JSObject()));
                break;
            default:
                prompt = LocalLlm.questionPrompt(call.getString("question", ""), call.getString("context", ""));
        }
        int requestId = llmRequests.incrementAndGet();
        llm.generate(prompt, (text, done) -> notifyListeners("llmToken",
            new JSObject().put("requestId", requestId).put("text", text).put("done", done)));
        call.resolve(new JSObject().put("requestId", requestId));
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        fastExecutor.shutdown();
        super.handleOnDestroy();
    }
}
