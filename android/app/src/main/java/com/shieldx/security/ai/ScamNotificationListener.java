package com.shieldx.security.ai;

import android.app.Notification;
import android.os.Bundle;
import android.provider.Telephony;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import com.shieldx.security.guard.EventLog;
import com.shieldx.security.guard.Notifier;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Analiza en el dispositivo los mensajes que llegan como notificación (SMS,
 * WhatsApp, Telegram…) y avisa si parecen una estafa. El texto no se guarda
 * ni se envía a ningún sitio; sólo se registra el veredicto y el remitente.
 * Requiere que el usuario active "Acceso a notificaciones" para ShieldX.
 */
public class ScamNotificationListener extends NotificationListenerService {

    private static final Set<String> MESSAGING = new HashSet<>(Arrays.asList(
        "com.google.android.apps.messaging", "com.samsung.android.messaging", "com.android.mms",
        "com.android.messaging", "com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger",
        "org.telegram.messenger.web", "com.facebook.orca", "org.thoughtcrime.securesms", "com.viber.voip",
        "com.miui.mms", "com.oneplus.mms", "com.coloros.mms", "com.huawei.message", "com.instagram.android"));

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    /** Evita analizar dos veces el mismo mensaje (las notificaciones se re-publican). */
    private final Map<String, Boolean> seen = new LinkedHashMap<String, Boolean>(64, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Boolean> e) {
            return size() > 200;
        }
    };

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        String pkg = sbn.getPackageName();
        if (pkg.equals(getPackageName())) return;
        Notification n = sbn.getNotification();
        boolean messaging = MESSAGING.contains(pkg) || pkg.equals(defaultSms())
            || Notification.CATEGORY_MESSAGE.equals(n.category);
        if (!messaging) return;
        if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        Bundle extras = n.extras;
        CharSequence title = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence text = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        if (text == null) text = extras.getCharSequence(Notification.EXTRA_TEXT);
        if (text == null || text.length() < 12) return;
        String body = text.toString();
        String sender = title != null ? title.toString() : pkg;
        String key = sender + "|" + body.hashCode();
        synchronized (seen) {
            if (seen.put(key, Boolean.TRUE) != null) return;
        }
        executor.execute(() -> check(pkg, sender, body));
    }

    private void check(String pkg, String sender, String body) {
        try {
            JSONObject r = new ScamTextAnalyzer(this).analyze(body, sender);
            String verdict = r.optString("verdict");
            if (ScamTextAnalyzer.SAFE.equals(verdict)) return;
            JSONArray reasons = r.optJSONArray("reasons");
            String why = reasons != null && reasons.length() > 0 ? reasons.optString(0) : "";
            boolean scam = ScamTextAnalyzer.SCAM.equals(verdict);
            EventLog.add(this, "scam", scam ? EventLog.DANGER : EventLog.WARNING,
                (scam ? "Posible estafa de " : "Mensaje sospechoso de ") + sender, why, pkg);
            if (scam) {
                Notifier.alert(this, "⚠ Posible estafa: " + sender,
                    why + ". No pulses enlaces ni compartas códigos.", "protection");
            }
        } catch (Exception ignored) {}
    }

    private String defaultSms() {
        try {
            return Telephony.Sms.getDefaultSmsPackage(this);
        } catch (Exception e) {
            return null;
        }
    }

    @Override
    public void onDestroy() {
        executor.shutdownNow();
        super.onDestroy();
    }
}
