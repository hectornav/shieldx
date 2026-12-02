package com.shieldx.security.guard;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ChangedPackages;
import android.content.pm.PackageManager;
import android.os.Build;

import com.shieldx.security.engine.AppScanner;
import com.shieldx.security.engine.ThreatDb;
import com.shieldx.security.engine.ThreatDbUpdater;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Tarea diaria (con red): actualiza la base de amenazas y el modelo, y
 * re-analiza las apps. Cubre los huecos en los que la protección en tiempo
 * real no estaba activa (p. ej. instalaciones con el servicio parado).
 */
public class DailyScanJob extends JobService {

    private static final int JOB_ID = 4201;
    private volatile Thread worker;

    public static void schedule(Context ctx) {
        JobScheduler js = (JobScheduler) ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        if (js.getPendingJob(JOB_ID) != null) return;
        JobInfo job = new JobInfo.Builder(JOB_ID, new ComponentName(ctx, DailyScanJob.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPeriodic(24L * 60 * 60 * 1000)
            .setRequiresBatteryNotLow(true)
            .setPersisted(true)
            .build();
        js.schedule(job);
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        worker = new Thread(() -> {
            run(getApplicationContext());
            jobFinished(params, false);
        }, "shieldx-daily");
        worker.start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        Thread t = worker;
        if (t != null) t.interrupt();
        return true;
    }

    static void run(Context ctx) {
        ThreatDbUpdater.Outcome o = ThreatDbUpdater.update(ctx);
        if (o.updated) {
            EventLog.add(ctx, "update", EventLog.INFO, "Base de amenazas actualizada", "Versión " + o.version, null);
        }
        try {
            SharedPreferences prefs = ctx.getSharedPreferences(ThreatDb.PREFS, Context.MODE_PRIVATE);
            AppScanner scanner = new AppScanner(ctx);
            // Si la base cambió, re-analizar todo; si no, sólo lo instalado/actualizado desde la última vez
            boolean fullScan = o.updated;
            if (Build.VERSION.SDK_INT < 26) fullScan = true;
            if (fullScan) {
                JSONArray all = scanner.scanAll(false, null);
                for (int i = 0; i < all.length(); i++) {
                    JSONObject r = all.optJSONObject(i);
                    if (r != null && !AppScanner.CLEAN.equals(r.optString("verdict"))) GuardService.reportScan(ctx, r, true);
                }
            }
            if (Build.VERSION.SDK_INT >= 26) {
                int seq = prefs.getInt("pkg_seq", 0);
                ChangedPackages changed = ctx.getPackageManager().getChangedPackages(seq);
                if (changed != null) {
                    for (String pkg : changed.getPackageNames()) {
                        if (fullScan) break; // ya analizadas arriba
                        try {
                            JSONObject r = scanner.scanPackage(pkg);
                            if (!AppScanner.CLEAN.equals(r.optString("verdict"))) GuardService.reportScan(ctx, r, true);
                        } catch (PackageManager.NameNotFoundException ignored) {
                            // desinstalada
                        }
                    }
                    prefs.edit().putInt("pkg_seq", changed.getSequenceNumber()).apply();
                }
            }
            scanner.saveCache();
            prefs.edit().putLong("last_background_scan", System.currentTimeMillis()).apply();
        } catch (Exception e) {
            EventLog.add(ctx, "update", EventLog.INFO, "Análisis diario fallido", e.getMessage(), null);
        }
    }
}
