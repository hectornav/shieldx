package com.shieldx.security.net;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Actividad DNS reciente (sólo en memoria) y detector de dominios generados
 * algorítmicamente (DGA), típicos de malware que busca su servidor de control.
 */
public final class NetActivity {

    private static final int MAX_RECENT = 300;
    private static final ArrayDeque<JSONObject> recent = new ArrayDeque<>();
    private static final Map<String, int[]> perApp = new HashMap<>();   // app → {consultas, bloqueadas}
    private static final Map<String, Set<String>> domainsPerApp = new HashMap<>();
    private static long since = System.currentTimeMillis();
    private static int total, blocked;

    static synchronized void record(String app, String domain, String reason) {
        total++;
        if (reason != null) blocked++;
        int[] c = perApp.get(app);
        if (c == null) perApp.put(app, c = new int[2]);
        c[0]++;
        if (reason != null) c[1]++;
        Set<String> ds = domainsPerApp.get(app);
        if (ds == null) domainsPerApp.put(app, ds = new HashSet<>());
        if (ds.size() < 500) ds.add(domain);
        try {
            JSONObject e = new JSONObject().put("ts", System.currentTimeMillis()).put("app", app).put("domain", domain);
            if (reason != null) e.put("blocked", reason);
            recent.addFirst(e);
            while (recent.size() > MAX_RECENT) recent.removeLast();
        } catch (Exception ignored) {}
    }

    public static synchronized JSONObject snapshot(int limit) {
        JSONObject o = new JSONObject();
        try {
            o.put("since", since).put("total", total).put("blocked", blocked);
            JSONArray r = new JSONArray();
            int i = 0;
            for (JSONObject e : recent) {
                if (i++ >= limit) break;
                r.put(e);
            }
            o.put("recent", r);
            List<Map.Entry<String, int[]>> apps = new ArrayList<>(perApp.entrySet());
            Collections.sort(apps, (a, b) -> b.getValue()[0] - a.getValue()[0]);
            JSONArray top = new JSONArray();
            for (int k = 0; k < Math.min(15, apps.size()); k++) {
                Map.Entry<String, int[]> e = apps.get(k);
                Set<String> ds = domainsPerApp.get(e.getKey());
                top.put(new JSONObject().put("app", e.getKey()).put("queries", e.getValue()[0])
                    .put("blocked", e.getValue()[1]).put("domains", ds != null ? ds.size() : 0));
            }
            o.put("apps", top);
        } catch (Exception ignored) {}
        return o;
    }

    public static synchronized void reset() {
        recent.clear();
        perApp.clear();
        domainsPerApp.clear();
        total = blocked = 0;
        since = System.currentTimeMillis();
    }

    // ── Heurística DGA ──

    private static final Set<String> CDN_SUFFIXES = new HashSet<>(java.util.Arrays.asList(
        "amazonaws.com", "cloudfront.net", "googleusercontent.com", "gstatic.com", "googleapis.com",
        "akamaized.net", "akamaihd.net", "fbcdn.net", "firebaseio.com", "appspot.com", "azureedge.net",
        "cloudflare.net", "edgekey.net", "doubleclick.net", "googlesyndication.com", "app-measurement.com",
        "crashlytics.com", "windows.net", "trafficmanager.net", "fastly.net"));

    /** Puntuación 0..1; >= 0.75 parece un dominio generado por algoritmo. */
    public static double dgaScore(String domain) {
        String d = domain.toLowerCase(Locale.ROOT);
        for (String s : CDN_SUFFIXES) if (d.endsWith(s)) return 0;
        String[] labels = d.split("\\.");
        if (labels.length < 2) return 0;
        String sld = labels[labels.length - 2];
        if (sld.length() <= 3 && labels.length >= 3) sld = labels[labels.length - 3]; // co.uk, com.es…
        if (sld.length() < 10) return 0;

        int digits = 0, vowels = 0, maxConsonantRun = 0, run = 0;
        int[] freq = new int[128];
        for (char c : sld.toCharArray()) {
            if (c < 128) freq[c]++;
            if (Character.isDigit(c)) { digits++; run = 0; }
            else if ("aeiou".indexOf(c) >= 0) { vowels++; run = 0; }
            else if (Character.isLetter(c)) { run++; maxConsonantRun = Math.max(maxConsonantRun, run); }
        }
        double entropy = 0;
        for (int f : freq) {
            if (f == 0) continue;
            double p = (double) f / sld.length();
            entropy -= p * (Math.log(p) / Math.log(2));
        }
        double score = 0;
        if (entropy > 3.5) score += 0.35;
        if (entropy > 3.9) score += 0.15;
        if (sld.length() >= 16) score += 0.15;
        double vr = (double) vowels / sld.length();
        if (vr < 0.22) score += 0.2;
        if (maxConsonantRun >= 5) score += 0.2;
        if (digits > 0 && digits < sld.length() && (double) digits / sld.length() > 0.2) score += 0.15;
        return Math.min(1, score);
    }

    private NetActivity() {}
}
