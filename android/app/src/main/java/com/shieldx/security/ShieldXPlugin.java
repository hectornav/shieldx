package com.shieldx.security;

import android.app.ActivityManager;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Environment;
import android.os.StatFs;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.util.Calendar;
import java.util.List;
import java.util.Map;

@CapacitorPlugin(name = "ShieldXNative")
public class ShieldXPlugin extends Plugin {

    // ══════════════════════════════════════
    //  REAL: List all installed apps
    // ══════════════════════════════════════
    @PluginMethod()
    public void getInstalledApps(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager();
            List<PackageInfo> packages = pm.getInstalledPackages(PackageManager.GET_PERMISSIONS);
            JSArray appsArray = new JSArray();

            for (PackageInfo pkg : packages) {
                boolean isSystem = (pkg.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM) != 0;
                boolean hasLauncher = pm.getLaunchIntentForPackage(pkg.packageName) != null;

                JSObject appObj = new JSObject();
                appObj.put("packageName", pkg.packageName);
                appObj.put("appName", pm.getApplicationLabel(pkg.applicationInfo).toString());
                appObj.put("isSystem", isSystem);
                appObj.put("hasLauncher", hasLauncher);
                appObj.put("versionName", pkg.versionName != null ? pkg.versionName : "N/A");
                appObj.put("installTime", pkg.firstInstallTime);
                appObj.put("updateTime", pkg.lastUpdateTime);

                boolean fromPlayStore = false;
                try {
                    String installer = pm.getInstallerPackageName(pkg.packageName);
                    fromPlayStore = installer != null &&
                        (installer.equals("com.android.vending") || installer.contains("google"));
                } catch (Exception ignored) {}
                appObj.put("fromPlayStore", fromPlayStore);

                JSArray permsArray = new JSArray();
                if (pkg.requestedPermissions != null) {
                    for (String perm : pkg.requestedPermissions) {
                        permsArray.put(perm);
                    }
                }
                appObj.put("permissions", permsArray);
                appObj.put("permissionCount", pkg.requestedPermissions != null ? pkg.requestedPermissions.length : 0);

                appsArray.put(appObj);
            }

            JSObject result = new JSObject();
            result.put("apps", appsArray);
            result.put("totalApps", packages.size());
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Error reading installed apps: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Uninstall an app
    // ══════════════════════════════════════
    @PluginMethod()
    public void uninstallApp(PluginCall call) {
        String packageName = call.getString("packageName");
        if (packageName == null || packageName.isEmpty()) {
            call.reject("packageName is required");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_DELETE);
            intent.setData(Uri.parse("package:" + packageName));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve(new JSObject().put("success", true));
        } catch (Exception e) {
            call.reject("Cannot uninstall: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Open app settings
    // ══════════════════════════════════════
    @PluginMethod()
    public void openAppSettings(PluginCall call) {
        String packageName = call.getString("packageName");
        if (packageName == null) packageName = getContext().getPackageName();
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.parse("package:" + packageName));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve(new JSObject().put("success", true));
        } catch (Exception e) {
            call.reject("Cannot open settings: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Open system storage management
    // ══════════════════════════════════════
    @PluginMethod()
    public void openStorageSettings(PluginCall call) {
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N_MR1) {
                intent = new Intent(Settings.ACTION_INTERNAL_STORAGE_SETTINGS);
            } else {
                intent = new Intent(Settings.ACTION_INTERNAL_STORAGE_SETTINGS);
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve(new JSObject().put("success", true));
        } catch (Exception e) {
            call.reject("Cannot open storage settings: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Open security settings
    // ══════════════════════════════════════
    @PluginMethod()
    public void openSecuritySettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_SECURITY_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve(new JSObject().put("success", true));
        } catch (Exception e) {
            call.reject("Cannot open security settings: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Open developer options settings
    // ══════════════════════════════════════
    @PluginMethod()
    public void openDeveloperSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve(new JSObject().put("success", true));
        } catch (Exception e) {
            call.reject("Cannot open developer settings: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Check security settings
    // ══════════════════════════════════════
    @PluginMethod()
    public void getSecurityStatus(PluginCall call) {
        try {
            Context ctx = getContext();
            JSObject result = new JSObject();

            // Developer options enabled?
            int devOptions = Settings.Secure.getInt(
                ctx.getContentResolver(),
                Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0
            );
            result.put("developerOptionsEnabled", devOptions == 1);

            // USB debugging enabled?
            int adbEnabled = Settings.Secure.getInt(
                ctx.getContentResolver(),
                Settings.Global.ADB_ENABLED, 0
            );
            result.put("usbDebuggingEnabled", adbEnabled == 1);

            // Unknown sources (pre-Oreo)
            int unknownSources = 0;
            try {
                unknownSources = Settings.Secure.getInt(
                    ctx.getContentResolver(),
                    Settings.Secure.INSTALL_NON_MARKET_APPS, 0
                );
            } catch (Exception ignored) {}
            result.put("unknownSourcesEnabled", unknownSources == 1);

            // Lock screen type
            boolean hasLockScreen = false;
            try {
                android.app.KeyguardManager km = 
                    (android.app.KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
                hasLockScreen = km.isDeviceSecure();
            } catch (Exception ignored) {}
            result.put("lockScreenEnabled", hasLockScreen);

            // Device encrypted
            result.put("deviceEncrypted", Build.VERSION.SDK_INT >= 24); // Android 7+ encrypts by default

            // Android version
            result.put("androidVersion", Build.VERSION.SDK_INT);
            result.put("securityPatch", Build.VERSION.SECURITY_PATCH);
            result.put("buildModel", Build.MODEL);
            result.put("buildManufacturer", Build.MANUFACTURER);

            call.resolve(result);
        } catch (Exception e) {
            call.reject("Error checking security: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Get storage stats via StatFs
    // ══════════════════════════════════════
    @PluginMethod()
    public void getStorageStats(PluginCall call) {
        try {
            StatFs stat = new StatFs(Environment.getDataDirectory().getPath());
            long totalBytes = stat.getTotalBytes();
            long freeBytes = stat.getAvailableBytes();
            long usedBytes = totalBytes - freeBytes;

            JSObject result = new JSObject();
            result.put("totalBytes", totalBytes);
            result.put("freeBytes", freeBytes);
            result.put("usedBytes", usedBytes);
            result.put("totalMB", totalBytes / (1024 * 1024));
            result.put("freeMB", freeBytes / (1024 * 1024));
            result.put("usedMB", usedBytes / (1024 * 1024));
            result.put("totalGB", String.format("%.1f", totalBytes / (1024.0 * 1024.0 * 1024.0)));
            result.put("freeGB", String.format("%.1f", freeBytes / (1024.0 * 1024.0 * 1024.0)));
            result.put("usedGB", String.format("%.1f", usedBytes / (1024.0 * 1024.0 * 1024.0)));
            result.put("usedPercent", Math.round((usedBytes * 100.0) / totalBytes));
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Error getting storage stats: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Get own cache info
    // ══════════════════════════════════════
    @PluginMethod()
    public void getCacheInfo(PluginCall call) {
        try {
            long ownCacheSize = getDirSize(getContext().getCacheDir());
            File externalCache = getContext().getExternalCacheDir();
            if (externalCache != null) ownCacheSize += getDirSize(externalCache);

            JSObject result = new JSObject();
            result.put("ownCacheBytes", ownCacheSize);
            result.put("ownCacheMB", ownCacheSize / (1024 * 1024));
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Error getting cache info: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Clear own cache
    // ══════════════════════════════════════
    @PluginMethod()
    public void clearOwnCache(PluginCall call) {
        try {
            deleteDir(getContext().getCacheDir());
            File externalCache = getContext().getExternalCacheDir();
            if (externalCache != null) deleteDir(externalCache);
            call.resolve(new JSObject().put("success", true));
        } catch (Exception e) {
            call.reject("Error clearing cache: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Scan Downloads for APK files
    // ══════════════════════════════════════
    @PluginMethod()
    public void scanDownloadsForApks(PluginCall call) {
        try {
            File downloadDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            JSArray apks = new JSArray();
            long totalSize = 0;

            if (downloadDir != null && downloadDir.exists()) {
                File[] files = downloadDir.listFiles();
                if (files != null) {
                    for (File f : files) {
                        if (f.isFile() && f.getName().toLowerCase().endsWith(".apk")) {
                            JSObject apk = new JSObject();
                            apk.put("name", f.getName());
                            apk.put("path", f.getAbsolutePath());
                            apk.put("sizeBytes", f.length());
                            apk.put("sizeMB", String.format("%.1f", f.length() / (1024.0 * 1024.0)));
                            apk.put("lastModified", f.lastModified());
                            apks.put(apk);
                            totalSize += f.length();
                        }
                    }
                }
            }

            JSObject result = new JSObject();
            result.put("apks", apks);
            result.put("count", apks.length());
            result.put("totalSizeBytes", totalSize);
            result.put("totalSizeMB", String.format("%.1f", totalSize / (1024.0 * 1024.0)));
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Error scanning downloads: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Delete a file
    // ══════════════════════════════════════
    @PluginMethod()
    public void deleteFile(PluginCall call) {
        String path = call.getString("path");
        if (path == null || path.isEmpty()) {
            call.reject("path is required");
            return;
        }
        try {
            File file = new File(path);
            if (file.exists() && file.delete()) {
                call.resolve(new JSObject().put("success", true));
            } else {
                call.reject("Could not delete file");
            }
        } catch (Exception e) {
            call.reject("Error deleting file: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: RAM info from ActivityManager
    // ══════════════════════════════════════
    @PluginMethod()
    public void getMemoryInfo(PluginCall call) {
        try {
            ActivityManager am = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
            ActivityManager.MemoryInfo memInfo = new ActivityManager.MemoryInfo();
            am.getMemoryInfo(memInfo);

            JSObject result = new JSObject();
            result.put("totalRAM", memInfo.totalMem);
            result.put("availableRAM", memInfo.availMem);
            result.put("usedRAM", memInfo.totalMem - memInfo.availMem);
            result.put("lowMemory", memInfo.lowMemory);
            result.put("threshold", memInfo.threshold);
            result.put("totalMB", memInfo.totalMem / (1024 * 1024));
            result.put("usedMB", (memInfo.totalMem - memInfo.availMem) / (1024 * 1024));
            result.put("freeMB", memInfo.availMem / (1024 * 1024));
            result.put("usedPercent", Math.round(((memInfo.totalMem - memInfo.availMem) * 100.0) / memInfo.totalMem));
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Error getting memory info: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Kill background processes (RAM optimization)
    // ══════════════════════════════════════
    @PluginMethod()
    public void killBackgroundProcesses(PluginCall call) {
        try {
            ActivityManager am = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
            PackageManager pm = getContext().getPackageManager();
            List<PackageInfo> packages = pm.getInstalledPackages(0);
            int killed = 0;
            String ownPkg = getContext().getPackageName();

            for (PackageInfo pkg : packages) {
                String pkgName = pkg.packageName;
                // Don't kill ourselves or critical system processes
                if (pkgName.equals(ownPkg)) continue;
                if (pkgName.startsWith("com.android.systemui")) continue;
                if (pkgName.startsWith("com.android.launcher")) continue;
                if (pkgName.equals("android")) continue;

                boolean isSystem = (pkg.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM) != 0;
                boolean hasLauncher = pm.getLaunchIntentForPackage(pkgName) != null;

                // Kill non-system background apps and system apps that have launchers (bloatware)
                if (!isSystem || hasLauncher) {
                    am.killBackgroundProcesses(pkgName);
                    killed++;
                }
            }

            // Get RAM after killing
            ActivityManager.MemoryInfo memInfo = new ActivityManager.MemoryInfo();
            am.getMemoryInfo(memInfo);

            JSObject result = new JSObject();
            result.put("killed", killed);
            result.put("freeMB", memInfo.availMem / (1024 * 1024));
            result.put("usedPercent", Math.round(((memInfo.totalMem - memInfo.availMem) * 100.0) / memInfo.totalMem));
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Error killing processes: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Open battery saver settings
    // ══════════════════════════════════════
    @PluginMethod()
    public void openBatterySaver(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve(new JSObject().put("success", true));
        } catch (Exception e) {
            // Fallback to general battery settings
            try {
                Intent intent = new Intent(Intent.ACTION_POWER_USAGE_SUMMARY);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
                call.resolve(new JSObject().put("success", true));
            } catch (Exception e2) {
                call.reject("Cannot open battery settings: " + e2.getMessage());
            }
        }
    }

    // ══════════════════════════════════════
    //  REAL: Identify bloatware / disableable apps
    // ══════════════════════════════════════
    @PluginMethod()
    public void getBloatwareApps(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager();
            List<PackageInfo> packages = pm.getInstalledPackages(0);
            JSArray bloatware = new JSArray();

            // Known bloatware patterns (pre-installed junk)
            String[] bloatPatterns = {
                "facebook.system", "facebook.appmanager", "facebook.services",
                "samsung.android.game", "samsung.android.app.tips",
                "samsung.android.voc", "samsung.android.ardrawing",
                "samsung.android.app.spage", "samsung.android.mateagent",
                "samsung.android.app.watchmanagerstub",
                "microsoft.skydrive", "microsoft.appmanager",
                "google.android.apps.magazines", "google.android.videos",
                "google.android.music", "google.android.apps.tachyon",
                "google.android.apps.youtube.music",
                "netflix", "spotify",
                "amazon.appmanager", "amazon.mShop",
                "sec.android.app.popupcalculator",
                "tencent", "baidu",
                "oppo.market", "oppo.community",
                "coloros.gamespace", "coloros.shortcuts",
                "heytap.browser", "heytap.market",
                "nearme.gamecenter",
                "xiaomi.mipicks", "xiaomi.midrop",
                "miui.yellowpage", "miui.weather",
                "miui.bugreport", "miui.analytics",
            };

            for (PackageInfo pkg : packages) {
                boolean isSystem = (pkg.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM) != 0;
                if (!isSystem) continue; // Only care about pre-installed

                boolean hasLauncher = pm.getLaunchIntentForPackage(pkg.packageName) != null;
                if (!hasLauncher) continue; // Only user-visible apps

                String pkgLower = pkg.packageName.toLowerCase();
                boolean isBloat = false;
                for (String pattern : bloatPatterns) {
                    if (pkgLower.contains(pattern.toLowerCase())) {
                        isBloat = true;
                        break;
                    }
                }

                // Also check if it's a system app that's not essential
                boolean isEssential = pkgLower.contains("launcher") || pkgLower.contains("systemui") 
                    || pkgLower.contains("settings") || pkgLower.contains("phone") 
                    || pkgLower.contains("contacts") || pkgLower.contains("messaging")
                    || pkgLower.contains("camera") || pkgLower.contains("gallery")
                    || pkgLower.contains("dialer") || pkgLower.contains("calculator")
                    || pkgLower.contains("clock") || pkgLower.contains("calendar")
                    || pkgLower.contains("keyboard") || pkgLower.contains("inputmethod");

                boolean enabled = pkg.applicationInfo.enabled;

                if (isBloat || (!isEssential && hasLauncher)) {
                    JSObject app = new JSObject();
                    app.put("packageName", pkg.packageName);
                    app.put("appName", pm.getApplicationLabel(pkg.applicationInfo).toString());
                    app.put("isBloat", isBloat);
                    app.put("enabled", enabled);
                    app.put("isSystem", true);
                    bloatware.put(app);
                }
            }

            JSObject result = new JSObject();
            result.put("apps", bloatware);
            result.put("count", bloatware.length());
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Error getting bloatware: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Battery temperature, voltage, health from BatteryManager
    // ══════════════════════════════════════
    @PluginMethod()
    public void getBatteryDetails(PluginCall call) {
        try {
            IntentFilter ifilter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
            Intent batteryStatus = getContext().registerReceiver(null, ifilter);

            JSObject result = new JSObject();

            if (batteryStatus != null) {
                // Temperature in tenths of a degree Celsius → convert to °C
                int tempTenths = batteryStatus.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1);
                double tempC = tempTenths != -1 ? tempTenths / 10.0 : -1;
                result.put("temperature", tempC);

                // Voltage in millivolts → convert to V
                int millivolts = batteryStatus.getIntExtra(BatteryManager.EXTRA_VOLTAGE, -1);
                double volts = millivolts != -1 ? millivolts / 1000.0 : -1;
                result.put("voltage", String.format("%.2f", volts));

                // Health
                int health = batteryStatus.getIntExtra(BatteryManager.EXTRA_HEALTH, BatteryManager.BATTERY_HEALTH_UNKNOWN);
                String healthStr;
                switch (health) {
                    case BatteryManager.BATTERY_HEALTH_GOOD: healthStr = "Buena"; break;
                    case BatteryManager.BATTERY_HEALTH_OVERHEAT: healthStr = "Sobrecalentada"; break;
                    case BatteryManager.BATTERY_HEALTH_DEAD: healthStr = "Agotada"; break;
                    case BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE: healthStr = "Sobretensión"; break;
                    case BatteryManager.BATTERY_HEALTH_COLD: healthStr = "Fría"; break;
                    default: healthStr = "Desconocida";
                }
                result.put("health", healthStr);

                // Charging status
                int status = batteryStatus.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
                boolean isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING
                    || status == BatteryManager.BATTERY_STATUS_FULL;
                result.put("isCharging", isCharging);

                // Charge source
                int chargePlug = batteryStatus.getIntExtra(BatteryManager.EXTRA_PLUGGED, -1);
                String chargeSource;
                if (chargePlug == BatteryManager.BATTERY_PLUGGED_USB) chargeSource = "USB";
                else if (chargePlug == BatteryManager.BATTERY_PLUGGED_AC) chargeSource = "Corriente AC";
                else if (chargePlug == BatteryManager.BATTERY_PLUGGED_WIRELESS) chargeSource = "Inalámbrica";
                else chargeSource = "Desconectado";
                result.put("chargeSource", chargeSource);

                // Level
                int level = batteryStatus.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = batteryStatus.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                int batteryPct = (level != -1 && scale != -1) ? Math.round(level * 100f / scale) : -1;
                result.put("level", batteryPct);

                // Charge counter (capacity in µAh) — not all devices support this
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    try {
                        BatteryManager bm = (BatteryManager) getContext().getSystemService(Context.BATTERY_SERVICE);
                        long chargeCounterUAh = bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER);
                        long designCapacityUAh = bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
                        result.put("chargeCounterMAh", chargeCounterUAh != Long.MIN_VALUE ? chargeCounterUAh / 1000 : -1);
                        result.put("capacityPercent", designCapacityUAh != Long.MIN_VALUE ? designCapacityUAh : -1);

                        // Current now in µA (negative = discharging, positive = charging)
                        long currentNowUa = bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW);
                        result.put("currentNowMA", currentNowUa != Long.MIN_VALUE ? currentNowUa / 1000 : -1);
                    } catch (Exception ignored) {}
                }
            } else {
                result.put("temperature", -1);
                result.put("voltage", "--");
                result.put("health", "Desconocida");
                result.put("isCharging", false);
                result.put("level", -1);
            }

            call.resolve(result);
        } catch (Exception e) {
            call.reject("Error getting battery details: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Network connection info
    // ══════════════════════════════════════
    @PluginMethod()
    public void getNetworkInfo(PluginCall call) {
        try {
            ConnectivityManager cm = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
            JSObject result = new JSObject();

            if (cm != null) {
                NetworkInfo activeNetwork = cm.getActiveNetworkInfo();
                boolean connected = activeNetwork != null && activeNetwork.isConnectedOrConnecting();
                result.put("connected", connected);

                if (connected) {
                    int type = activeNetwork.getType();
                    String typeName;
                    if (type == ConnectivityManager.TYPE_WIFI) typeName = "WiFi";
                    else if (type == ConnectivityManager.TYPE_MOBILE) typeName = "Móvil";
                    else if (type == ConnectivityManager.TYPE_ETHERNET) typeName = "Ethernet";
                    else typeName = activeNetwork.getTypeName();
                    result.put("connectionType", typeName);
                    result.put("subtype", activeNetwork.getSubtypeName());
                    result.put("roaming", activeNetwork.isRoaming());
                } else {
                    result.put("connectionType", "Sin conexión");
                    result.put("roaming", false);
                }
            } else {
                result.put("connected", false);
                result.put("connectionType", "Desconocido");
            }

            call.resolve(result);
        } catch (Exception e) {
            call.reject("Error getting network info: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Get apps not used in X days
    //  Uses UsageStatsManager (requires PACKAGE_USAGE_STATS)
    // ══════════════════════════════════════
    @PluginMethod()
    public void getUnusedApps(PluginCall call) {
        int days = call.getInt("days", 30);
        try {
            Context ctx = getContext();
            UsageStatsManager usm = (UsageStatsManager) ctx.getSystemService(Context.USAGE_STATS_SERVICE);
            PackageManager pm = ctx.getPackageManager();

            // Check if we have usage stats permission
            Calendar cal = Calendar.getInstance();
            cal.add(Calendar.DAY_OF_YEAR, -1);
            List<UsageStats> testStats = usm.queryUsageStats(
                UsageStatsManager.INTERVAL_DAILY, cal.getTimeInMillis(), System.currentTimeMillis()
            );

            if (testStats == null || testStats.isEmpty()) {
                // No permission granted
                JSObject result = new JSObject();
                result.put("hasPermission", false);
                result.put("apps", new JSArray());
                result.put("count", 0);
                call.resolve(result);
                return;
            }

            // Get usage stats for the specified period
            Calendar startCal = Calendar.getInstance();
            startCal.add(Calendar.DAY_OF_YEAR, -days);
            long startTime = startCal.getTimeInMillis();
            long endTime = System.currentTimeMillis();

            List<UsageStats> stats = usm.queryUsageStats(
                UsageStatsManager.INTERVAL_DAILY, startTime, endTime
            );

            // Build map of last used times
            java.util.HashMap<String, Long> lastUsedMap = new java.util.HashMap<>();
            if (stats != null) {
                for (UsageStats stat : stats) {
                    long lastUsed = stat.getLastTimeUsed();
                    String pkg = stat.getPackageName();
                    Long existing = lastUsedMap.get(pkg);
                    if (existing == null || lastUsed > existing) {
                        lastUsedMap.put(pkg, lastUsed);
                    }
                }
            }

            // Get all installed apps with launcher
            List<PackageInfo> packages = pm.getInstalledPackages(0);
            JSArray unusedApps = new JSArray();
            long totalSize = 0;

            for (PackageInfo pkg : packages) {
                boolean hasLauncher = pm.getLaunchIntentForPackage(pkg.packageName) != null;
                if (!hasLauncher) continue;

                // Skip our own app
                if (pkg.packageName.equals(ctx.getPackageName())) continue;

                Long lastUsed = lastUsedMap.get(pkg.packageName);
                boolean isUnused = (lastUsed == null || lastUsed < startTime);

                if (isUnused) {
                    JSObject app = new JSObject();
                    app.put("packageName", pkg.packageName);
                    app.put("appName", pm.getApplicationLabel(pkg.applicationInfo).toString());
                    app.put("lastUsed", lastUsed != null ? lastUsed : 0);
                    app.put("installTime", pkg.firstInstallTime);

                    // Get app size (approximate from APK + data)
                    try {
                        String sourceDir = pkg.applicationInfo.sourceDir;
                        long appSize = new File(sourceDir).length();
                        app.put("sizeBytes", appSize);
                        app.put("sizeMB", String.format("%.1f", appSize / (1024.0 * 1024.0)));
                        totalSize += appSize;
                    } catch (Exception e) {
                        app.put("sizeBytes", 0);
                        app.put("sizeMB", "N/A");
                    }

                    boolean isSystem = (pkg.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM) != 0;
                    app.put("isSystem", isSystem);
                    app.put("fromPlayStore", false);
                    try {
                        String installer = pm.getInstallerPackageName(pkg.packageName);
                        app.put("fromPlayStore", installer != null &&
                            (installer.equals("com.android.vending") || installer.contains("google")));
                    } catch (Exception ignored) {}

                    unusedApps.put(app);
                }
            }

            JSObject result = new JSObject();
            result.put("hasPermission", true);
            result.put("apps", unusedApps);
            result.put("count", unusedApps.length());
            result.put("days", days);
            result.put("totalSizeBytes", totalSize);
            result.put("totalSizeMB", String.format("%.1f", totalSize / (1024.0 * 1024.0)));
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Error getting unused apps: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Share text via Android share sheet
    // ══════════════════════════════════════
    @PluginMethod()
    public void shareText(PluginCall call) {
        String text = call.getString("text", "");
        String title = call.getString("title", "Compartir");
        try {
            Intent sendIntent = new Intent(Intent.ACTION_SEND);
            sendIntent.putExtra(Intent.EXTRA_TEXT, text);
            sendIntent.setType("text/plain");
            Intent shareIntent = Intent.createChooser(sendIntent, title);
            shareIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(shareIntent);
            call.resolve(new JSObject().put("success", true));
        } catch (Exception e) {
            call.reject("Cannot share: " + e.getMessage());
        }
    }

    // ══════════════════════════════════════
    //  REAL: Open Usage Access settings
    // ══════════════════════════════════════
    @PluginMethod()
    public void openUsageAccessSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve(new JSObject().put("success", true));
        } catch (Exception e) {
            call.reject("Cannot open usage settings: " + e.getMessage());
        }
    }

    // ── Helpers ──
    private long getDirSize(File dir) {
        if (dir == null || !dir.exists()) return 0;
        long size = 0;
        File[] files = dir.listFiles();
        if (files != null) {
            for (File f : files) {
                if (f.isDirectory()) size += getDirSize(f);
                else size += f.length();
            }
        }
        return size;
    }

    private boolean deleteDir(File dir) {
        if (dir == null || !dir.exists()) return false;
        File[] files = dir.listFiles();
        if (files != null) {
            for (File f : files) {
                if (f.isDirectory()) deleteDir(f);
                else f.delete();
            }
        }
        return true;
    }
}
