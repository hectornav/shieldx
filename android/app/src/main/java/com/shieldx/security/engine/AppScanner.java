package com.shieldx.security.engine;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.InstallSourceInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.ServiceInfo;
import android.content.pm.ActivityInfo;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Motor de análisis de apps. Para cada app combina:
 *  1. Firmas: paquete, certificado y hash del APK contra la base de amenazas.
 *  2. Clasificador local (MalwareClassifier) sobre permisos, intents y DEX.
 *  3. Accesos especiales activos (accesibilidad, admin, notificaciones…).
 *  4. Heurísticas: origen, icono oculto, suplantación de nombre, URLs a C2.
 * y devuelve un veredicto con las razones en lenguaje claro.
 */
public final class AppScanner {

    public interface Progress {
        void onProgress(int done, int total, String appName);
    }

    public static final String CLEAN = "clean";
    public static final String SUSPICIOUS = "suspicious";
    public static final String DANGEROUS = "dangerous";
    public static final String MALWARE = "malware";

    private static final Set<String> TRUSTED_STORES = new HashSet<>(Arrays.asList(
        "com.android.vending", "com.google.android.feedback", "com.google.android.packageinstaller.store",
        "com.sec.android.app.samsungapps", "com.amazon.venezia", "com.huawei.appmarket",
        "com.xiaomi.mipicks", "com.xiaomi.market", "com.heytap.market", "com.oppo.market",
        "com.vivo.appstore", "com.oneplus.market", "org.fdroid.fdroid"));

    /** Nombre visible → paquetes oficiales. Otro paquete con ese nombre es una suplantación. */
    private static final Map<String, Set<String>> KNOWN_APPS = new HashMap<>();
    private static final Set<String> SYSTEM_LOOKALIKE_NAMES = new HashSet<>(Arrays.asList(
        "system update", "actualización del sistema", "actualizacion del sistema", "system service",
        "servicio del sistema", "android update", "google services", "servicios de google",
        "google play services", "wifi", "wi-fi", "update", "system", "sync services", "device health"));

    static {
        known("whatsapp", "com.whatsapp", "com.whatsapp.w4b");
        known("whatsapp business", "com.whatsapp.w4b");
        known("telegram", "org.telegram.messenger", "org.telegram.messenger.web");
        known("chrome", "com.android.chrome");
        known("google chrome", "com.android.chrome");
        known("play store", "com.android.vending");
        known("google play store", "com.android.vending");
        known("instagram", "com.instagram.android");
        known("facebook", "com.facebook.katana", "com.facebook.lite");
        known("messenger", "com.facebook.orca", "com.facebook.mlite");
        known("gmail", "com.google.android.gm");
        known("youtube", "com.google.android.youtube");
        known("netflix", "com.netflix.mediaclient");
        known("signal", "org.thoughtcrime.securesms");
        known("tiktok", "com.zhiliaoapp.musically", "com.ss.android.ugc.trill");
        known("google", "com.google.android.googlequicksearchbox");
        known("paypal", "com.paypal.android.p2pmobile");
        known("google pay", "com.google.android.apps.walletnfcrel", "com.google.android.apps.nbu.paisa.user");
        known("google wallet", "com.google.android.apps.walletnfcrel");
    }

    private static void known(String label, String... pkgs) {
        KNOWN_APPS.put(label, new HashSet<>(Arrays.asList(pkgs)));
    }

    private final Context ctx;
    private final PackageManager pm;
    private final MalwareClassifier model;
    private final ThreatDb db;
    private final SpecialAccess access;
    private final Map<String, Set<String>> intentsByPackage = new HashMap<>();
    private final JSONObject cache;
    private boolean cacheDirty;

    public AppScanner(Context ctx) throws Exception {
        this.ctx = ctx.getApplicationContext();
        this.pm = this.ctx.getPackageManager();
        this.model = MalwareClassifier.load(this.ctx);
        this.db = ThreatDb.get(this.ctx);
        this.access = SpecialAccess.snapshot(this.ctx);
        this.cache = loadCache(this.ctx);
        buildIntentIndex();
    }

    public MalwareClassifier model() { return model; }

    public ThreatDb db() { return db; }

    // ══════════════════════════════════════
    //  Escaneo de todas las apps instaladas
    // ══════════════════════════════════════
    public JSONArray scanAll(boolean includeSystem, Progress progress) {
        List<PackageInfo> pkgs = pm.getInstalledPackages(0);
        List<PackageInfo> targets = new ArrayList<>();
        for (PackageInfo p : pkgs) {
            if (p.packageName.equals(ctx.getPackageName())) continue;
            boolean system = isSystem(p.applicationInfo);
            if (system && !includeSystem && !isUpdatedSystem(p.applicationInfo)) continue;
            targets.add(p);
        }
        JSONArray out = new JSONArray();
        for (int i = 0; i < targets.size(); i++) {
            PackageInfo p = targets.get(i);
            String label = label(p.applicationInfo);
            if (progress != null) progress.onProgress(i, targets.size(), label);
            try {
                out.put(scanPackage(p.packageName));
            } catch (Exception e) {
                JSONObject err = new JSONObject();
                try {
                    err.put("packageName", p.packageName).put("appName", label)
                        .put("verdict", CLEAN).put("riskScore", 0).put("error", e.getMessage())
                        .put("reasons", new JSONArray());
                } catch (Exception ignored) {}
                out.put(err);
            }
        }
        if (progress != null) progress.onProgress(targets.size(), targets.size(), "");
        saveCache();
        return out;
    }

    // ══════════════════════════════════════
    //  Escaneo de una app instalada
    // ══════════════════════════════════════
    @SuppressWarnings("deprecation")
    public JSONObject scanPackage(String packageName) throws Exception {
        int flags = PackageManager.GET_PERMISSIONS | PackageManager.GET_SERVICES | PackageManager.GET_RECEIVERS;
        PackageInfo p = pm.getPackageInfo(packageName, flags);
        ApplicationInfo ai = p.applicationInfo;
        boolean system = isSystem(ai);
        String installer = installer(packageName);
        boolean fromStore = installer != null && TRUSTED_STORES.contains(installer);
        boolean fromPlay = "com.android.vending".equals(installer);
        boolean sideloaded = !system && !fromStore;
        String label = label(ai);

        Set<String> perms = shortPermissions(p);
        Set<String> granted = grantedPermissions(p);
        Set<String> intents = intentsByPackage.containsKey(packageName)
            ? intentsByPackage.get(packageName) : new HashSet<>();

        // ── Partes costosas, cacheadas por versión de la app / modelo / base ──
        String stamp = p.lastUpdateTime + "|" + model.version() + "|" + db.version;
        JSONObject cached = cache.optJSONObject(packageName);
        JSONObject heavy;
        if (cached != null && stamp.equals(cached.optString("stamp"))) {
            heavy = cached;
        } else {
            heavy = analyzeApk(ai.sourceDir, perms, intents, p);
            heavy.put("stamp", stamp);
            cache.put(packageName, heavy);
            cacheDirty = true;
        }

        // ── Veredicto ──
        Verdict v = new Verdict(sideloaded);
        String famPkg = db.matchPackage(packageName);
        String famCert = heavy.optString("certFamily", null);
        String famApk = db.matchApk(heavy.optString("sha256", null));
        if (famApk != null) v.threat(famApk, "hash", "El archivo coincide con malware conocido: " + famApk);
        if (famCert != null) v.threat(famCert, "certificate", "Firmada con el certificado de " + famCert);
        if (famPkg != null) v.threat(famPkg, "package", "Paquete identificado como " + famPkg);
        String c2 = heavy.optString("c2Family", null);
        if (c2 != null) v.add("c2_url", 45, 45, "Contiene direcciones de servidores de control de " + c2);

        double prob = heavy.optDouble("mlProbability", 0);
        boolean mlHit = heavy.optBoolean("mlMalicious", false);
        if (mlHit) {
            v.add("ml", 40, 12, String.format(Locale.ROOT,
                "La IA local la clasifica como probable malware (%d%%)", Math.round(prob * 100)));
            if (prob >= 0.95) v.add("ml_high", 10, 5, "Confianza muy alta del modelo");
        }

        boolean acc = access.accessibility.contains(packageName) && !system;
        boolean admin = access.deviceAdmins.contains(packageName) && !system;
        boolean notif = access.notificationListeners.contains(packageName) && !system;
        boolean overlay = !system && access.canDrawOverlays(packageName, ai.uid);
        boolean ime = packageName.equals(access.defaultIme) && !system;
        boolean sms = packageName.equals(access.defaultSms) && !system;
        if (acc) v.add("accessibility", 25, 8, "Tiene el servicio de accesibilidad ACTIVADO (puede leer la pantalla y pulsar por ti)");
        if (admin) v.add("device_admin", 25, 8, "Es administrador del dispositivo (impide desinstalarla)");
        if (notif) v.add("notification_listener", 12, 4, "Lee todas tus notificaciones (incluidos códigos SMS)");
        if (overlay) v.add("overlay", 10, 2, "Puede mostrar ventanas encima de otras apps");
        if (ime) v.add("ime", 20, 4, "Es tu teclado: ve todo lo que escribes");
        if (sms) v.add("default_sms", 15, 3, "Es la app de SMS por defecto");
        boolean smsPerms = perms.contains("READ_SMS") || perms.contains("RECEIVE_SMS") || perms.contains("SEND_SMS");
        if (acc && (smsPerms || overlay)) {
            v.add("banker_combo", 20, 5, "Combinación típica de troyano bancario (accesibilidad + SMS/superposición)");
        }

        boolean hiddenIcon = !system && pm.getLaunchIntentForPackage(packageName) == null
            && !isLauncherlessByDesign(p) && hasBackgroundComponents(p);
        if (hiddenIcon) v.add("hidden_icon", 15, 3, "No tiene icono en el menú pero ejecuta servicios en segundo plano");

        String norm = label.trim().toLowerCase(Locale.ROOT);
        Set<String> official = KNOWN_APPS.get(norm);
        if (official != null && !official.contains(packageName)) {
            v.add("impersonation", 45, 30, "Se hace pasar por \"" + label + "\" pero no es la app oficial");
        } else if (!system && SYSTEM_LOOKALIKE_NAMES.contains(norm)) {
            v.add("system_lookalike", 20, 5, "Usa un nombre genérico de sistema (\"" + label + "\")");
        }
        if (sideloaded) {
            v.add("sideloaded", 8, 0, installer == null
                ? "Instalada fuera de una tienda oficial"
                : "Instalada desde " + installer + " (no es una tienda oficial)");
            if (ai.targetSdkVersion > 0 && ai.targetSdkVersion < 23) {
                v.add("old_target", 5, 0, "Diseñada para Android antiguo (evita los permisos en tiempo de ejecución)");
            }
        }

        JSONObject r = new JSONObject();
        r.put("packageName", packageName);
        r.put("appName", label);
        r.put("versionName", p.versionName != null ? p.versionName : "");
        r.put("isSystem", system);
        r.put("installer", installer != null ? installer : JSONObject.NULL);
        r.put("fromStore", fromStore);
        r.put("fromPlayStore", fromPlay);
        r.put("installTime", p.firstInstallTime);
        r.put("updateTime", p.lastUpdateTime);
        r.put("verdict", v.verdict());
        r.put("riskScore", v.score());
        r.put("threat", v.threatJson());
        r.put("reasons", v.reasons);
        JSONObject ml = new JSONObject();
        ml.put("probability", prob);
        ml.put("malicious", mlHit);
        ml.put("signals", heavy.optJSONArray("mlSignals") != null ? heavy.getJSONArray("mlSignals") : new JSONArray());
        ml.put("dexScanned", heavy.optBoolean("dexScanned"));
        ml.put("modelVersion", model.version());
        r.put("ml", ml);
        JSONObject a = new JSONObject();
        a.put("accessibility", acc).put("deviceAdmin", admin).put("notificationListener", notif)
            .put("overlay", overlay).put("defaultIme", ime).put("defaultSms", sms);
        r.put("access", a);
        r.put("hiddenIcon", hiddenIcon);
        r.put("sha256", heavy.optString("sha256", ""));
        r.put("certSha256", heavy.optString("certSha256", ""));
        r.put("permissions", new JSONArray(p.requestedPermissions != null ? Arrays.asList(p.requestedPermissions) : new ArrayList<String>()));
        r.put("grantedPermissions", new JSONArray(granted));
        return r;
    }

    // ══════════════════════════════════════
    //  Escaneo de un APK sin instalar (Descargas)
    // ══════════════════════════════════════
    @SuppressWarnings("deprecation")
    public JSONObject scanApkFile(String path) throws Exception {
        int flags = PackageManager.GET_PERMISSIONS | PackageManager.GET_SERVICES | PackageManager.GET_RECEIVERS
            | (Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES);
        PackageInfo p = pm.getPackageArchiveInfo(path, flags);
        if (p == null) throw new IllegalArgumentException("No es un APK válido");
        Set<String> perms = shortPermissions(p);
        JSONObject heavy = analyzeApk(path, perms, new HashSet<>(), p);
        Verdict v = new Verdict(true);
        String famPkg = db.matchPackage(p.packageName);
        String famCert = heavy.optString("certFamily", null);
        String famApk = db.matchApk(heavy.optString("sha256", null));
        if (famApk != null) v.threat(famApk, "hash", "El archivo coincide con malware conocido: " + famApk);
        if (famCert != null) v.threat(famCert, "certificate", "Firmado con el certificado de " + famCert);
        if (famPkg != null) v.threat(famPkg, "package", "Paquete identificado como " + famPkg);
        String c2 = heavy.optString("c2Family", null);
        if (c2 != null) v.add("c2_url", 45, 45, "Contiene direcciones de servidores de control de " + c2);
        double prob = heavy.optDouble("mlProbability", 0);
        if (heavy.optBoolean("mlMalicious")) {
            v.add("ml", 40, 40, String.format(Locale.ROOT,
                "La IA local lo clasifica como probable malware (%d%%)", Math.round(prob * 100)));
        }
        JSONObject r = new JSONObject();
        r.put("path", path);
        r.put("fileName", new File(path).getName());
        r.put("packageName", p.packageName);
        r.put("verdict", v.verdict());
        r.put("riskScore", v.score());
        r.put("threat", v.threatJson());
        r.put("reasons", v.reasons);
        r.put("ml", new JSONObject().put("probability", prob).put("malicious", heavy.optBoolean("mlMalicious"))
            .put("signals", heavy.optJSONArray("mlSignals")));
        r.put("sha256", heavy.optString("sha256", ""));
        return r;
    }

    // ── Hash, certificado, DEX y modelo ──
    private JSONObject analyzeApk(String apkPath, Set<String> perms, Set<String> intents, PackageInfo p) throws Exception {
        JSONObject h = new JSONObject();
        File apk = new File(apkPath);
        if (apk.canRead()) h.put("sha256", Io.sha256(apk));

        List<byte[]> certs = signingCerts(p);
        for (byte[] c : certs) {
            String s1 = Io.digest("SHA-1", c).toUpperCase(Locale.ROOT);
            String s256 = Io.digest("SHA-256", c).toUpperCase(Locale.ROOT);
            if (!h.has("certSha256")) h.put("certSha256", s256);
            String fam = db.matchCertSha1(s1);
            if (fam == null) fam = db.matchCertSha256(s256);
            if (fam != null) h.put("certFamily", fam);
        }

        MalwareClassifier.DexMatch dex = model.newDexMatch();
        final String[] c2 = {null};
        long dexBytes = -1;
        try {
            dexBytes = DexStringScanner.scan(apkPath, new DexStringScanner.Visitor() {
                @Override
                public void onString(String s) {
                    dex.onString(s);
                    if (c2[0] == null) {
                        int i = s.indexOf("://");
                        if (i > 0 && i < 10) {
                            String host = hostOf(s.substring(i + 3));
                            if (host != null) c2[0] = db.matchC2(host);
                        }
                    }
                }

                @Override
                public void onMethodRef(String ref) {
                    dex.onMethodRef(ref);
                }
            });
        } catch (Exception ignored) {
            // APK ilegible (split raro, protegido…): el modelo usa sólo permisos/intents
        }
        Set<String> actions = new HashSet<>();
        try {
            actions = ManifestActions.shortNames(ManifestActions.read(apkPath));
        } catch (Exception ignored) {}
        boolean dexOk = dexBytes >= 0;
        MalwareClassifier.Result res = model.score(perms, intents, actions, dexOk ? dex : null);
        h.put("dexScanned", dexOk);
        h.put("mlProbability", res.probability);
        // Sin DEX el modelo pierde la mitad de las señales: sólo marcar con confianza muy alta
        h.put("mlMalicious", dexOk ? res.malicious : res.probability >= 0.97);
        h.put("mlSignals", new JSONArray(res.topSignals));
        if (c2[0] != null) h.put("c2Family", c2[0]);
        return h;
    }

    @SuppressWarnings("deprecation")
    private List<byte[]> signingCerts(PackageInfo p) {
        List<byte[]> out = new ArrayList<>();
        try {
            Signature[] sigs = null;
            if (Build.VERSION.SDK_INT >= 28) {
                if (p.signingInfo == null && p.packageName != null) {
                    try {
                        p = pm.getPackageInfo(p.packageName, PackageManager.GET_SIGNING_CERTIFICATES);
                    } catch (PackageManager.NameNotFoundException ignored) {}
                }
                if (p.signingInfo != null) {
                    sigs = p.signingInfo.hasMultipleSigners()
                        ? p.signingInfo.getApkContentsSigners()
                        : p.signingInfo.getSigningCertificateHistory();
                }
            } else {
                if (p.signatures == null && p.packageName != null) {
                    try {
                        p = pm.getPackageInfo(p.packageName, PackageManager.GET_SIGNATURES);
                    } catch (PackageManager.NameNotFoundException ignored) {}
                }
                sigs = p.signatures;
            }
            if (sigs != null) for (Signature s : sigs) out.add(s.toByteArray());
        } catch (Exception ignored) {}
        return out;
    }

    // ── Índice acción de intent → paquetes que la escuchan ──
    @SuppressWarnings("deprecation")
    private void buildIntentIndex() {
        if (model.intentActions().isEmpty()) return; // los modelos nuevos leen las acciones del manifest
        int flags = PackageManager.GET_DISABLED_COMPONENTS;
        for (String action : model.intentActions()) {
            for (Intent i : intentVariants(action)) {
                List<ResolveInfo> found = new ArrayList<>();
                try { found.addAll(pm.queryBroadcastReceivers(i, flags)); } catch (Exception ignored) {}
                try { found.addAll(pm.queryIntentActivities(i, flags)); } catch (Exception ignored) {}
                for (ResolveInfo ri : found) {
                    String pkg = ri.activityInfo != null ? ri.activityInfo.packageName : null;
                    if (pkg == null) continue;
                    Set<String> set = intentsByPackage.get(pkg);
                    if (set == null) intentsByPackage.put(pkg, set = new HashSet<>());
                    set.add(action);
                }
            }
        }
    }

    private static List<Intent> intentVariants(String action) {
        List<Intent> list = new ArrayList<>();
        list.add(new Intent(action));
        if (action.startsWith("android.intent.action.PACKAGE_")) {
            list.add(new Intent(action, Uri.parse("package:x")));
        } else if (action.endsWith(".SEND") || action.endsWith(".SEND_MULTIPLE")) {
            list.add(new Intent(action).setType("*/*"));
        } else if (action.endsWith(".SENDTO")) {
            list.add(new Intent(action, Uri.parse("smsto:1")));
            list.add(new Intent(action, Uri.parse("mailto:a@b.c")));
        } else if (action.endsWith(".CALL")) {
            list.add(new Intent(action, Uri.parse("tel:1")));
        }
        return list;
    }

    // ── Helpers ──
    private static Set<String> shortPermissions(PackageInfo p) {
        Set<String> out = new HashSet<>();
        if (p.requestedPermissions != null) for (String s : p.requestedPermissions) out.add(shortName(s));
        if (p.services != null) for (ServiceInfo s : p.services) if (s.permission != null) out.add(shortName(s.permission));
        if (p.receivers != null) for (ActivityInfo r : p.receivers) if (r.permission != null) out.add(shortName(r.permission));
        return out;
    }

    private static Set<String> grantedPermissions(PackageInfo p) {
        Set<String> out = new HashSet<>();
        if (p.requestedPermissions == null || p.requestedPermissionsFlags == null) return out;
        for (int i = 0; i < p.requestedPermissions.length; i++) {
            if ((p.requestedPermissionsFlags[i] & PackageInfo.REQUESTED_PERMISSION_GRANTED) != 0) {
                out.add(p.requestedPermissions[i]);
            }
        }
        return out;
    }

    private static String shortName(String perm) {
        int dot = perm.lastIndexOf('.');
        return dot >= 0 ? perm.substring(dot + 1) : perm;
    }

    private static boolean hasBackgroundComponents(PackageInfo p) {
        return (p.services != null && p.services.length > 0) || (p.receivers != null && p.receivers.length > 0);
    }

    /** Teclados, fondos animados, servicios de accesibilidad legítimos… no tienen icono a propósito. */
    private static boolean isLauncherlessByDesign(PackageInfo p) {
        if (p.services == null) return false;
        for (ServiceInfo s : p.services) {
            if ("android.permission.BIND_INPUT_METHOD".equals(s.permission)
                || "android.permission.BIND_WALLPAPER".equals(s.permission)
                || "android.permission.BIND_TEXT_SERVICE".equals(s.permission)
                || "android.permission.BIND_PRINT_SERVICE".equals(s.permission)
                || "android.permission.BIND_AUTOFILL_SERVICE".equals(s.permission)) {
                return true;
            }
        }
        return false;
    }

    private static boolean isSystem(ApplicationInfo ai) {
        return (ai.flags & ApplicationInfo.FLAG_SYSTEM) != 0;
    }

    private static boolean isUpdatedSystem(ApplicationInfo ai) {
        return (ai.flags & ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) != 0;
    }

    private String label(ApplicationInfo ai) {
        try {
            return pm.getApplicationLabel(ai).toString();
        } catch (Exception e) {
            return ai.packageName;
        }
    }

    @SuppressWarnings("deprecation")
    private String installer(String pkg) {
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                InstallSourceInfo info = pm.getInstallSourceInfo(pkg);
                String s = info.getInstallingPackageName();
                return s != null ? s : info.getInitiatingPackageName();
            }
            return pm.getInstallerPackageName(pkg);
        } catch (Exception e) {
            return null;
        }
    }

    static String hostOf(String rest) {
        int end = 0;
        while (end < rest.length()) {
            char c = rest.charAt(end);
            if (c == '/' || c == ':' || c == '?' || c == '#' || c == '"' || c == '\'' || Character.isWhitespace(c)) break;
            end++;
        }
        String host = rest.substring(0, end).toLowerCase(Locale.ROOT);
        int at = host.lastIndexOf('@');
        if (at >= 0) host = host.substring(at + 1);
        return host.contains(".") ? host : null;
    }

    // ── Caché persistente de la parte costosa ──
    private static File cacheFile(Context ctx) {
        return new File(ctx.getFilesDir(), "scan_cache.json");
    }

    private static JSONObject loadCache(Context ctx) {
        try {
            File f = cacheFile(ctx);
            if (f.exists()) return new JSONObject(Io.readText(f));
        } catch (Exception ignored) {}
        return new JSONObject();
    }

    public void saveCache() {
        if (!cacheDirty) return;
        try {
            Io.writeAtomic(cacheFile(ctx), cache.toString().getBytes(StandardCharsets.UTF_8));
            cacheDirty = false;
        } catch (Exception ignored) {}
    }

    public static void clearCache(Context ctx) {
        //noinspection ResultOfMethodCallIgnored
        cacheFile(ctx).delete();
    }

    // ── Acumulador de razones y puntuación ──
    private static final class Verdict {
        final boolean sideloaded;
        final JSONArray reasons = new JSONArray();
        int points;
        String family;
        String source;

        Verdict(boolean sideloaded) {
            this.sideloaded = sideloaded;
        }

        /** Coincidencia con la base de amenazas: es malware conocido. */
        void threat(String family, String source, String text) {
            if (this.family == null) {
                this.family = family;
                this.source = source;
            }
            add("threat_" + source, 100, 100, text);
        }

        /** Suma puntos; las apps de tienda oficial reciben el peso reducido. */
        void add(String code, int sideloadedPoints, int storePoints, String text) {
            int pts = sideloaded ? sideloadedPoints : storePoints;
            points += pts;
            try {
                reasons.put(new JSONObject().put("code", code).put("text", text).put("points", pts));
            } catch (Exception ignored) {}
        }

        int score() {
            return Math.min(100, points);
        }

        String verdict() {
            if (family != null) return MALWARE;
            if (points >= 60) return DANGEROUS;
            if (points >= 30) return SUSPICIOUS;
            return CLEAN;
        }

        Object threatJson() throws Exception {
            if (family == null) return JSONObject.NULL;
            return new JSONObject().put("family", family).put("source", source);
        }
    }
}
