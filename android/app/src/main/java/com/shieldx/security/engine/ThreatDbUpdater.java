package com.shieldx.security.engine;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;

/**
 * Descarga actualizaciones de la base de amenazas y del modelo desde
 * {update_url}/manifest.json. Cada fichero se verifica con su SHA-256
 * antes de sustituir al anterior.
 */
public final class ThreatDbUpdater {

    public static final class Outcome {
        public final boolean updated;
        public final String version;
        public final String error;

        Outcome(boolean updated, String version, String error) {
            this.updated = updated;
            this.version = version;
            this.error = error;
        }
    }

    private static final String[] ALLOWED = {"threat_db.json", "blocklist.txt.gz", "malware_model.json"};

    public static synchronized Outcome update(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(ThreatDb.PREFS, Context.MODE_PRIVATE);
        String base = ThreatDb.updateUrl(ctx);
        if (!base.endsWith("/")) base += "/";
        if (!base.startsWith("https://")) return new Outcome(false, null, "La URL de actualización debe usar HTTPS");
        try {
            JSONObject manifest = new JSONObject(new String(Io.httpGet(base + "manifest.json", 64 * 1024), StandardCharsets.UTF_8));
            String version = manifest.getString("version");
            String current = prefs.getString("db_version", "");
            if (version.compareTo(current) <= 0 && new File(ThreatDb.dir(ctx), "threat_db.json").exists()) {
                prefs.edit().putLong("db_checked_at", System.currentTimeMillis()).apply();
                return new Outcome(false, current, null);
            }
            JSONObject files = manifest.getJSONObject("files");
            for (Iterator<String> it = files.keys(); it.hasNext(); ) {
                String name = it.next();
                if (!isAllowed(name)) continue;
                String expected = files.getJSONObject(name).getString("sha256");
                byte[] data = Io.httpGet(base + name, 32 * 1024 * 1024);
                String got = Io.digest("SHA-256", data);
                if (!got.equalsIgnoreCase(expected)) {
                    return new Outcome(false, current, "Firma incorrecta en " + name);
                }
                Io.writeAtomic(new File(ThreatDb.dir(ctx), name), data);
            }
            prefs.edit()
                .putString("db_version", version)
                .putLong("db_checked_at", System.currentTimeMillis())
                .apply();
            ThreatDb.invalidate();
            AppScanner.clearCache(ctx);
            return new Outcome(true, version, null);
        } catch (Exception e) {
            return new Outcome(false, prefs.getString("db_version", ""), e.getMessage());
        }
    }

    private static boolean isAllowed(String name) {
        for (String a : ALLOWED) if (a.equals(name)) return true;
        return false;
    }

    private ThreatDbUpdater() {}
}
