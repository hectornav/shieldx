package com.shieldx.security.guard;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import com.shieldx.security.MainActivity;

/** Canales y notificaciones de ShieldX. */
public final class Notifier {

    public static final String CH_ALERTS = "shieldx_alerts";
    // v2: el canal original era IMPORTANCE_MIN y algunas capas (ColorOS) ocultaban
    // la notificación del servicio en primer plano. La importancia de un canal no
    // se puede subir una vez creado, así que se usa un id nuevo y se borra el viejo.
    public static final String CH_GUARD = "shieldx_guard_v2";
    private static final String CH_GUARD_OLD = "shieldx_guard";
    public static final int ID_GUARD = 1001;
    public static final int ID_VPN = 1002;
    public static final int ID_LLM = 1003;

    public static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        NotificationChannel alerts = new NotificationChannel(CH_ALERTS, "Alertas de seguridad", NotificationManager.IMPORTANCE_HIGH);
        alerts.setDescription("Malware detectado, estafas, uso sospechoso de cámara o micrófono");
        NotificationChannel guard = new NotificationChannel(CH_GUARD, "Protección activa", NotificationManager.IMPORTANCE_LOW);
        guard.setDescription("Aviso permanente mientras la protección en tiempo real está encendida");
        guard.setShowBadge(false);
        nm.createNotificationChannel(alerts);
        nm.createNotificationChannel(guard);
        if (nm.getNotificationChannel(CH_GUARD_OLD) != null) nm.deleteNotificationChannel(CH_GUARD_OLD);
    }

    public static PendingIntent openApp(Context ctx, String page) {
        Intent i = new Intent(ctx, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (page != null) i.putExtra("shieldx_page", page);
        return PendingIntent.getActivity(ctx, page != null ? page.hashCode() : 0, i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    public static Notification.Builder builder(Context ctx, String channel) {
        ensureChannels(ctx);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            b = new Notification.Builder(ctx, channel);
        } else {
            b = new Notification.Builder(ctx);
        }
        return b.setSmallIcon(com.shieldx.security.R.drawable.ic_stat_shield);
    }

    public static void alert(Context ctx, String title, String text, String page) {
        try {
            Notification n = builder(ctx, CH_ALERTS)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setContentIntent(openApp(ctx, page))
                .setAutoCancel(true)
                .build();
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            nm.notify((int) (System.currentTimeMillis() & 0x7fffffff), n);
        } catch (SecurityException ignored) {
            // sin permiso POST_NOTIFICATIONS: el evento queda en el registro igualmente
        }
    }

    private Notifier() {}
}
