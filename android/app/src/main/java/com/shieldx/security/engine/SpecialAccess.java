package com.shieldx.security.engine;

import android.accessibilityservice.AccessibilityServiceInfo;
import android.app.AppOpsManager;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import android.provider.Settings;
import android.provider.Telephony;
import android.view.accessibility.AccessibilityManager;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Accesos especiales ACTIVOS en el dispositivo. Son los vectores que usan
 * troyanos bancarios y stalkerware: no basta con pedir el permiso, el usuario
 * tiene que haberlo concedido en Ajustes, y eso es lo que se comprueba aquí.
 */
public final class SpecialAccess {

    public final Set<String> accessibility = new HashSet<>();
    public final Set<String> deviceAdmins = new HashSet<>();
    public final Set<String> notificationListeners = new HashSet<>();
    public String defaultIme;
    public String defaultSms;

    private final Context ctx;
    private final AppOpsManager appOps;

    private SpecialAccess(Context ctx) {
        this.ctx = ctx;
        this.appOps = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
    }

    public static SpecialAccess snapshot(Context ctx) {
        SpecialAccess s = new SpecialAccess(ctx);
        try {
            AccessibilityManager am = (AccessibilityManager) ctx.getSystemService(Context.ACCESSIBILITY_SERVICE);
            List<AccessibilityServiceInfo> list = am.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK);
            for (AccessibilityServiceInfo i : list) {
                if (i.getResolveInfo() != null && i.getResolveInfo().serviceInfo != null) {
                    s.accessibility.add(i.getResolveInfo().serviceInfo.packageName);
                }
            }
        } catch (Exception ignored) {}
        addComponents(s.accessibility, secure(ctx, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES));
        try {
            DevicePolicyManager dpm = (DevicePolicyManager) ctx.getSystemService(Context.DEVICE_POLICY_SERVICE);
            List<ComponentName> admins = dpm.getActiveAdmins();
            if (admins != null) for (ComponentName c : admins) s.deviceAdmins.add(c.getPackageName());
        } catch (Exception ignored) {}
        addComponents(s.notificationListeners, secure(ctx, "enabled_notification_listeners"));
        String ime = secure(ctx, Settings.Secure.DEFAULT_INPUT_METHOD);
        if (ime != null && ime.contains("/")) s.defaultIme = ime.substring(0, ime.indexOf('/'));
        try {
            s.defaultSms = Telephony.Sms.getDefaultSmsPackage(ctx);
        } catch (Exception ignored) {}
        return s;
    }

    /** ¿Tiene concedido "mostrar sobre otras apps"? */
    @SuppressWarnings("deprecation")
    public boolean canDrawOverlays(String pkg, int uid) {
        try {
            int mode;
            if (Build.VERSION.SDK_INT >= 29) {
                mode = appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_SYSTEM_ALERT_WINDOW, uid, pkg);
            } else {
                mode = appOps.checkOpNoThrow(AppOpsManager.OPSTR_SYSTEM_ALERT_WINDOW, uid, pkg);
            }
            if (mode == AppOpsManager.MODE_ALLOWED) return true;
            if (mode == AppOpsManager.MODE_DEFAULT) {
                return ctx.getPackageManager().checkPermission(
                    "android.permission.SYSTEM_ALERT_WINDOW", pkg) == PackageManager.PERMISSION_GRANTED;
            }
        } catch (Exception ignored) {}
        return false;
    }

    private static String secure(Context ctx, String key) {
        try {
            return Settings.Secure.getString(ctx.getContentResolver(), key);
        } catch (Exception e) {
            return null;
        }
    }

    private static void addComponents(Set<String> into, String colonList) {
        if (colonList == null || colonList.isEmpty()) return;
        for (String part : colonList.split(":")) {
            int slash = part.indexOf('/');
            if (slash > 0) into.add(part.substring(0, slash));
        }
    }
}
