package com.shieldx.security.guard;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileReader;
import java.io.FileWriter;
import java.util.ArrayList;
import java.util.List;

/**
 * Registro local de lo que detecta la protección en tiempo real
 * (instalaciones, uso de cámara/micrófono, dominios bloqueados, estafas).
 * Nunca sale del dispositivo.
 */
public final class EventLog {

    public static final String INFO = "info";
    public static final String WARNING = "warning";
    public static final String DANGER = "danger";

    private static final int MAX_EVENTS = 600;
    private static final Object LOCK = new Object();

    public static void add(Context ctx, String type, String severity, String title, String detail, String pkg) {
        try {
            JSONObject e = new JSONObject();
            e.put("ts", System.currentTimeMillis());
            e.put("type", type);
            e.put("severity", severity);
            e.put("title", title);
            e.put("detail", detail != null ? detail : "");
            if (pkg != null) e.put("pkg", pkg);
            synchronized (LOCK) {
                File f = file(ctx);
                try (FileWriter w = new FileWriter(f, true)) {
                    w.write(e.toString());
                    w.write('\n');
                }
                if (f.length() > 400_000) trim(f);
            }
        } catch (Exception ignored) {}
    }

    /** Eventos más recientes primero. */
    public static JSONArray list(Context ctx, int limit, String type) {
        JSONArray out = new JSONArray();
        synchronized (LOCK) {
            List<String> lines = readLines(file(ctx));
            for (int i = lines.size() - 1; i >= 0 && out.length() < limit; i--) {
                try {
                    JSONObject e = new JSONObject(lines.get(i));
                    if (type == null || type.equals(e.optString("type"))) out.put(e);
                } catch (Exception ignored) {}
            }
        }
        return out;
    }

    public static void clear(Context ctx) {
        synchronized (LOCK) {
            //noinspection ResultOfMethodCallIgnored
            file(ctx).delete();
        }
    }

    private static void trim(File f) throws Exception {
        List<String> lines = readLines(f);
        int from = Math.max(0, lines.size() - MAX_EVENTS);
        try (FileWriter w = new FileWriter(f, false)) {
            for (int i = from; i < lines.size(); i++) {
                w.write(lines.get(i));
                w.write('\n');
            }
        }
    }

    private static List<String> readLines(File f) {
        List<String> lines = new ArrayList<>();
        if (!f.exists()) return lines;
        try (BufferedReader r = new BufferedReader(new FileReader(f))) {
            String l;
            while ((l = r.readLine()) != null) if (!l.isEmpty()) lines.add(l);
        } catch (Exception ignored) {}
        return lines;
    }

    private static File file(Context ctx) {
        return new File(ctx.getFilesDir(), "events.jsonl");
    }

    private EventLog() {}
}
