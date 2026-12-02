package com.shieldx.security;

import android.app.ActivityManager;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.BatteryManager;
import android.os.Environment;
import android.os.StatFs;
import android.widget.RemoteViews;

/**
 * ShieldX Widget — Shows REAL RAM, Battery, and Storage stats.
 * Uses native Android APIs: ActivityManager, BatteryManager, StatFs.
 * Updates every 30 minutes automatically.
 */
public class ShieldXWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId);
        }
    }

    static void updateWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.shieldx_widget);

        // ── RAM (ActivityManager) ──
        try {
            ActivityManager am = (ActivityManager) context.getSystemService(Context.ACTIVITY_SERVICE);
            ActivityManager.MemoryInfo memInfo = new ActivityManager.MemoryInfo();
            am.getMemoryInfo(memInfo);
            long usedRAM = memInfo.totalMem - memInfo.availMem;
            int ramPercent = Math.round((usedRAM * 100f) / memInfo.totalMem);
            String ramUsed = String.format("%.1f", usedRAM / (1024.0 * 1024.0 * 1024.0));
            String ramTotal = String.format("%.1f", memInfo.totalMem / (1024.0 * 1024.0 * 1024.0));
            views.setTextViewText(R.id.widget_ram_percent, ramPercent + "%");
            views.setTextViewText(R.id.widget_ram_detail, ramUsed + "/" + ramTotal + " GB");
        } catch (Exception e) {
            views.setTextViewText(R.id.widget_ram_percent, "--");
            views.setTextViewText(R.id.widget_ram_detail, "N/A");
        }

        // ── Battery (BatteryManager) ──
        try {
            IntentFilter ifilter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
            Intent batteryStatus = context.registerReceiver(null, ifilter);
            if (batteryStatus != null) {
                int level = batteryStatus.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = batteryStatus.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                int batteryPct = Math.round(level * 100f / scale);
                int status = batteryStatus.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
                boolean isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING
                    || status == BatteryManager.BATTERY_STATUS_FULL;
                views.setTextViewText(R.id.widget_battery_percent, batteryPct + "%");
                views.setTextViewText(R.id.widget_battery_detail, isCharging ? "⚡ Cargando" : "Batería");
            }
        } catch (Exception e) {
            views.setTextViewText(R.id.widget_battery_percent, "--");
            views.setTextViewText(R.id.widget_battery_detail, "N/A");
        }

        // ── Storage (StatFs) ──
        try {
            StatFs stat = new StatFs(Environment.getDataDirectory().getPath());
            long totalBytes = stat.getTotalBytes();
            long freeBytes = stat.getAvailableBytes();
            long usedBytes = totalBytes - freeBytes;
            int storagePercent = Math.round((usedBytes * 100f) / totalBytes);
            String freeGB = String.format("%.1f", freeBytes / (1024.0 * 1024.0 * 1024.0));
            views.setTextViewText(R.id.widget_storage_percent, storagePercent + "%");
            views.setTextViewText(R.id.widget_storage_detail, freeGB + " GB libres");
        } catch (Exception e) {
            views.setTextViewText(R.id.widget_storage_percent, "--");
            views.setTextViewText(R.id.widget_storage_detail, "N/A");
        }

        // Click opens the app
        Intent intent = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (intent != null) {
            android.app.PendingIntent pendingIntent = android.app.PendingIntent.getActivity(
                context, 0, intent,
                android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE
            );
            views.setOnClickPendingIntent(R.id.widget_root, pendingIntent);
        }

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
