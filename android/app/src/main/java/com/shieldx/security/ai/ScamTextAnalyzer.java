package com.shieldx.security.ai;

import android.content.Context;

import com.shieldx.security.engine.ThreatDb;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Detector de estafas en SMS / mensajes (smishing). Funciona sin red y sin LLM:
 * reglas sobre el texto + análisis de los enlaces contra la lista de phishing.
 * El LLM local (si está instalado) sólo se usa después para explicar el resultado.
 */
public final class ScamTextAnalyzer {

    public static final String SCAM = "scam";
    public static final String SUSPICIOUS = "suspicious";
    public static final String SAFE = "safe";

    private static final Pattern URL = Pattern.compile(
        "(?i)\\b((?:https?://)?(?:[a-z0-9-]+\\.)+[a-z]{2,24}(?::\\d+)?(?:/[^\\s]*)?)");
    private static final Pattern IP_URL = Pattern.compile("(?i)https?://\\d{1,3}(?:\\.\\d{1,3}){3}");

    private static final Set<String> SHORTENERS = new HashSet<>(Arrays.asList(
        "bit.ly", "tinyurl.com", "t.co", "cutt.ly", "is.gd", "shorturl.at", "rebrand.ly", "t.ly",
        "s.id", "ow.ly", "goo.su", "rb.gy", "tiny.cc", "shorturl.gg", "v.gd", "qrco.de", "short.gy"));
    private static final Set<String> RISKY_TLDS = new HashSet<>(Arrays.asList(
        "top", "xyz", "click", "live", "icu", "buzz", "cfd", "sbs", "shop", "online", "site", "rest",
        "cyou", "monster", "lol", "quest", "bond", "vip", "work", "support", "info"));
    /** Marca → dominios oficiales. Un enlace que menciona la marca en otro dominio es sospechoso. */
    private static final String[][] BRANDS = {
        {"correos", "correos.es", "correos.com"}, {"dhl", "dhl.com", "dhl.es"}, {"seur", "seur.com"},
        {"santander", "bancosantander.es", "santander.com"}, {"bbva", "bbva.es", "bbva.com"},
        {"caixabank", "caixabank.es", "caixabank.com"}, {"sabadell", "bancsabadell.com"},
        {"bankinter", "bankinter.com"}, {"ing", "ing.es"}, {"paypal", "paypal.com"},
        {"amazon", "amazon.es", "amazon.com"}, {"netflix", "netflix.com"}, {"apple", "apple.com"},
        {"agenciatributaria", "agenciatributaria.gob.es", "agenciatributaria.es"},
        {"dgt", "dgt.es", "sede.dgt.gob.es"}, {"seguridadsocial", "seg-social.es"},
        {"movistar", "movistar.es"}, {"vodafone", "vodafone.es"}, {"orange", "orange.es"},
        {"mercadolibre", "mercadolibre.com"}, {"bancolombia", "bancolombia.com"}, {"bizum", "bizum.es"}};

    private static final String[] URGENCY = {
        "urgente", "inmediatamente", "ultimo aviso", "bloquead", "suspendid", "cancelad", "en 24 horas",
        "en 48 horas", "caduca", "expira", "verifique", "verifica tu", "confirma tus datos", "actualiza tus datos",
        "accion requerida", "evitar la suspension", "final notice", "urgent", "suspended", "locked", "verify your",
        "within 24 hours", "unusual activity", "recargo", "evite", "plazo", "actividad inusual", "acceso no autorizado", "inicio de sesion no reconocido"};
    private static final String[] LURES = {
        "paquete", "envio retenido", "aduana", "tasas", "pago pendiente", "pendiente de pago", "multa", "agencia tributaria",
        "devolucion", "reembolso", "has ganado", "premio", "sorteo", "transferencia", "tarjeta", "cuenta bancaria",
        "regalo", "gratis", "cripto", "inversion", "delivery", "package", "refund", "you won", "prize", "tax"};
    private static final String[] FAMILY_SCAM = {
        "hola mama", "hola papa", "he cambiado de numero", "nuevo numero", "se me ha roto el movil",
        "se me ha caido el movil", "este es mi nuevo", "hi mum", "hi mom", "hi dad", "new number"};
    private static final String[] LEGIT_OTP = {"no compartas", "no lo compartas", "never share", "do not share"};

    private final Set<String> blocklist;
    private final ThreatDb db;

    public ScamTextAnalyzer(Context ctx) {
        this(ThreatDb.blocklist(ctx), ThreatDb.get(ctx));
    }

    ScamTextAnalyzer(Set<String> blocklist, ThreatDb db) {
        this.blocklist = blocklist;
        this.db = db;
    }

    public JSONObject analyze(String text, String sender) throws Exception {
        String norm = normalize(text);
        int score = 0;
        List<String> reasons = new ArrayList<>();
        JSONArray urls = new JSONArray();

        Matcher m = URL.matcher(text);
        boolean anyUrl = false;
        while (m.find()) {
            String url = m.group(1);
            String host = host(url);
            if (host == null || !host.contains(".")) continue;
            if (!url.toLowerCase(Locale.ROOT).startsWith("http") && !looksLikeLinkHost(host)) continue;
            anyUrl = true;
            JSONObject u = new JSONObject().put("url", url).put("host", host);
            String why = null;
            if (ThreatDb.isBlocked(blocklist, host) || db.matchC2(host) != null) {
                score += 60;
                why = "El enlace " + host + " está en la lista de webs de phishing";
            } else if (SHORTENERS.contains(host)) {
                score += 20;
                why = "Usa un acortador de enlaces (" + host + ") para ocultar el destino real";
            } else if (IP_URL.matcher(url).find()) {
                score += 25;
                why = "El enlace apunta a una dirección IP, no a una web";
            } else {
                String brand = impersonatedBrand(host);
                if (brand != null) {
                    score += 35;
                    why = "El enlace usa el nombre de " + brand + " pero no es su web oficial";
                } else if (RISKY_TLDS.contains(tld(host))) {
                    score += 12;
                    why = "Dominio ." + tld(host) + ", muy usado en estafas";
                }
            }
            if (why != null) {
                reasons.add(why);
                u.put("risk", why);
            }
            urls.put(u);
        }
        if (anyUrl) score += 8;

        int urg = countHits(norm, URGENCY);
        if (urg > 0) {
            score += Math.min(30, urg * 15);
            reasons.add("Mete prisa o amenaza con bloqueos/plazos");
        }
        int lure = countHits(norm, LURES);
        if (lure > 0) {
            score += Math.min(25, lure * 12);
            reasons.add("Habla de pagos, paquetes, premios o datos bancarios");
        }
        if (countHits(norm, FAMILY_SCAM) > 0) {
            score += 40;
            reasons.add("Patrón de la estafa del \"hijo en apuros\" (nuevo número, pide dinero)");
        }
        if (countHits(norm, LEGIT_OTP) > 0 && !anyUrl) {
            score -= 25;
        }
        if (anyUrl && urg > 0 && lure > 0) {
            score += 10;
            reasons.add("Combina enlace + urgencia + dinero: patrón clásico de smishing");
        }
        score = Math.max(0, Math.min(100, score));
        String verdict = score >= 50 ? SCAM : score >= 25 ? SUSPICIOUS : SAFE;

        JSONObject r = new JSONObject();
        r.put("verdict", verdict);
        r.put("score", score);
        r.put("reasons", new JSONArray(reasons));
        r.put("urls", urls);
        if (sender != null) r.put("sender", sender);
        return r;
    }

    private static boolean looksLikeLinkHost(String host) {
        // "hola.que" no es un enlace; "correos-envio.top" sí
        String t = tld(host);
        return t.length() >= 2 && (RISKY_TLDS.contains(t) || host.contains("-") || host.split("\\.").length >= 3
            || Arrays.asList("com", "es", "net", "org", "io", "co", "me", "ly", "app").contains(t));
    }

    private static String impersonatedBrand(String host) {
        String h = host.replace("-", "").replace(".", "");
        for (String[] b : BRANDS) {
            if (!h.contains(b[0])) continue;
            if (b[0].length() <= 3 && !host.matches("(?i).*\\b" + b[0] + "\\b.*")) continue;
            boolean official = false;
            for (int i = 1; i < b.length; i++) {
                if (host.equals(b[i]) || host.endsWith("." + b[i])) official = true;
            }
            if (!official) return b[0];
        }
        return null;
    }

    private static String host(String url) {
        String u = url.replaceFirst("(?i)^https?://", "");
        int end = u.length();
        for (char c : new char[]{'/', ':', '?', '#'}) {
            int i = u.indexOf(c);
            if (i >= 0 && i < end) end = i;
        }
        String h = u.substring(0, end).toLowerCase(Locale.ROOT);
        while (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        return h.isEmpty() ? null : h;
    }

    private static String tld(String host) {
        int dot = host.lastIndexOf('.');
        return dot >= 0 ? host.substring(dot + 1) : "";
    }

    private static int countHits(String text, String[] needles) {
        int n = 0;
        for (String s : needles) if (text.contains(s)) n++;
        return n;
    }

    static String normalize(String s) {
        String n = Normalizer.normalize(s.toLowerCase(Locale.ROOT), Normalizer.Form.NFD);
        return n.replaceAll("\\p{M}", "");
    }
}
