package com.shieldx.security.engine;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.zip.GZIPInputStream;

/**
 * Base de amenazas: paquetes, certificados y hashes de APK conocidos,
 * dominios C2 y lista de bloqueo DNS. Se carga de filesDir/threatdb
 * (actualizada) o, si no existe, de los assets incluidos en la app.
 */
public final class ThreatDb {

    public static final String PREFS = "shieldx_engine";
    public static final String DEFAULT_UPDATE_URL = "https://hectornav.github.io/shieldx/threatdb/";

    private static volatile ThreatDb instance;
    private static volatile Set<String> blocklist;

    public final String version;
    private final Map<String, String> packages = new HashMap<>();
    private final Map<String, String> certSha1 = new HashMap<>();
    private final Map<String, String> certSha256 = new HashMap<>();
    private final Map<String, String> apkSha256 = new HashMap<>();
    private final Map<String, String> c2 = new HashMap<>();

    private ThreatDb(JSONObject j) throws Exception {
        version = j.optString("version", "?");
        JSONObject pk = j.optJSONObject("packages");
        if (pk != null) {
            for (Iterator<String> it = pk.keys(); it.hasNext(); ) {
                String p = it.next();
                packages.put(p, pk.getJSONObject(p).optString("family", "Malware"));
            }
        }
        fill(j.optJSONObject("cert_sha1"), certSha1, true);
        fill(j.optJSONObject("cert_sha256"), certSha256, true);
        fill(j.optJSONObject("apk_sha256"), apkSha256, false);
        fill(j.optJSONObject("c2_domains"), c2, false);
    }

    private static void fill(JSONObject o, Map<String, String> into, boolean upper) throws Exception {
        if (o == null) return;
        for (Iterator<String> it = o.keys(); it.hasNext(); ) {
            String k = it.next();
            into.put(upper ? k.toUpperCase(Locale.ROOT) : k.toLowerCase(Locale.ROOT), o.getString(k));
        }
    }

    /** Para pruebas y herramientas: base a partir de JSON ya cargado. */
    public static ThreatDb fromJson(JSONObject j) throws Exception {
        return new ThreatDb(j);
    }

    static File dir(Context ctx) {
        return new File(ctx.getFilesDir(), "threatdb");
    }

    public static ThreatDb get(Context ctx) {
        ThreatDb db = instance;
        if (db != null) return db;
        synchronized (ThreatDb.class) {
            if (instance == null) instance = load(ctx.getApplicationContext());
            return instance;
        }
    }

    /** Fuerza la recarga tras una actualización. */
    public static synchronized void invalidate() {
        instance = null;
        blocklist = null;
    }

    private static ThreatDb load(Context ctx) {
        File f = new File(dir(ctx), "threat_db.json");
        if (f.exists()) {
            try {
                return new ThreatDb(new JSONObject(Io.readText(f)));
            } catch (Exception ignored) {
                // corrupta: caer a la incluida
            }
        }
        try (InputStream in = ctx.getAssets().open("threatdb/threat_db.json")) {
            return new ThreatDb(new JSONObject(Io.readText(in)));
        } catch (Exception e) {
            try {
                return new ThreatDb(new JSONObject());
            } catch (Exception impossible) {
                throw new IllegalStateException(impossible);
            }
        }
    }

    public String matchPackage(String pkg) { return packages.get(pkg); }

    public String matchCertSha1(String hex) { return hex == null ? null : certSha1.get(hex.toUpperCase(Locale.ROOT)); }

    public String matchCertSha256(String hex) { return hex == null ? null : certSha256.get(hex.toUpperCase(Locale.ROOT)); }

    public String matchApk(String sha256) { return sha256 == null ? null : apkSha256.get(sha256.toLowerCase(Locale.ROOT)); }

    /** Familia del C2 si el dominio (o un dominio padre) es un servidor conocido. */
    public String matchC2(String host) {
        if (host == null) return null;
        String h = host.toLowerCase(Locale.ROOT);
        while (true) {
            String fam = c2.get(h);
            if (fam != null) return fam;
            int dot = h.indexOf('.');
            if (dot < 0 || h.indexOf('.', dot + 1) < 0) return null;
            h = h.substring(dot + 1);
        }
    }

    public int packageCount() { return packages.size(); }

    public int certCount() { return certSha1.size() + certSha256.size(); }

    public int apkHashCount() { return apkSha256.size(); }

    // ── Lista de bloqueo DNS (se carga sólo cuando la usa el filtro) ──

    public static Set<String> blocklist(Context ctx) {
        Set<String> b = blocklist;
        if (b != null) return b;
        synchronized (ThreatDb.class) {
            if (blocklist == null) blocklist = loadBlocklist(ctx.getApplicationContext());
            return blocklist;
        }
    }

    private static Set<String> loadBlocklist(Context ctx) {
        Set<String> set = new HashSet<>(200_000);
        File f = new File(dir(ctx), "blocklist.txt.gz");
        try (InputStream raw = f.exists() ? new FileInputStream(f) : ctx.getAssets().open("threatdb/blocklist.txt.gz");
             BufferedReader r = new BufferedReader(new InputStreamReader(new GZIPInputStream(raw), StandardCharsets.UTF_8))) {
            String line;
            while ((line = r.readLine()) != null) {
                if (!line.isEmpty()) set.add(line);
            }
        } catch (Exception ignored) {
            // sin lista: el filtro sólo registra
        }
        return set;
    }

    /** true si el dominio o algún dominio padre está bloqueado. */
    public static boolean isBlocked(Set<String> list, String host) {
        String h = host.toLowerCase(Locale.ROOT);
        while (true) {
            if (list.contains(h)) return true;
            int dot = h.indexOf('.');
            if (dot < 0 || h.indexOf('.', dot + 1) < 0) return false;
            h = h.substring(dot + 1);
        }
    }

    public static String updateUrl(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return p.getString("update_url", DEFAULT_UPDATE_URL);
    }
}
