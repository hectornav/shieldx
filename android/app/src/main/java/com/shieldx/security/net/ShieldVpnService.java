package com.shieldx.security.net;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.VpnService;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import android.os.Process;
import android.provider.Settings;
import android.system.OsConstants;

import com.shieldx.security.engine.ThreatDb;
import com.shieldx.security.guard.EventLog;
import com.shieldx.security.guard.Notifier;

import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Filtro DNS local. La VPN sólo enruta el servidor DNS virtual (10.111.222.2),
 * así que el resto del tráfico sigue por la red normal y no pasa por aquí.
 * Para cada consulta:
 *  - Identifica la app que la hace (Android 10+).
 *  - Bloquea dominios de phishing y servidores C2 conocidos (respuesta NXDOMAIN).
 *  - Marca dominios con aspecto generado por algoritmo (DGA).
 * Ningún dato sale del dispositivo: las consultas permitidas se reenvían al
 * DNS de la red actual, igual que sin la VPN.
 */
public class ShieldVpnService extends VpnService {

    public static final String PREF_ENABLED = "vpn_enabled";
    public static final String ACTION_STOP = "com.shieldx.security.VPN_STOP";
    private static final String VPN_ADDR = "10.111.222.1";
    private static final String VPN_DNS = "10.111.222.2";

    private static volatile boolean running;

    private ParcelFileDescriptor tun;
    private Thread reader;
    private ExecutorService pool;
    private FileOutputStream out;
    private Set<String> blocklist;
    private ThreatDb db;
    private final Map<String, Long> lastAlert = new HashMap<>();
    private volatile List<InetAddress> upstream = new ArrayList<>();
    private volatile long upstreamAt;

    public static boolean isRunning() { return running; }

    public static boolean isEnabled(Context ctx) {
        return ctx.getSharedPreferences(ThreatDb.PREFS, MODE_PRIVATE).getBoolean(PREF_ENABLED, false);
    }

    public static void setEnabled(Context ctx, boolean on) {
        ctx.getSharedPreferences(ThreatDb.PREFS, MODE_PRIVATE).edit().putBoolean(PREF_ENABLED, on).apply();
    }

    public static void start(Context ctx) {
        ctx.startService(new Intent(ctx, ShieldVpnService.class));
    }

    public static void stop(Context ctx) {
        ctx.startService(new Intent(ctx, ShieldVpnService.class).setAction(ACTION_STOP));
    }

    /** Si el DNS privado está en modo "nombre de host", Android salta este filtro. */
    public static boolean privateDnsBypasses(Context ctx) {
        try {
            return "hostname".equals(Settings.Global.getString(ctx.getContentResolver(), "private_dns_mode"));
        } catch (Exception e) {
            return false;
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            shutdown();
            stopSelf();
            return START_NOT_STICKY;
        }
        if (tun == null) {
            try {
                establish();
            } catch (Exception e) {
                EventLog.add(this, "network", EventLog.WARNING, "No se pudo iniciar el filtro de red", e.getMessage(), null);
                stopSelf();
                return START_NOT_STICKY;
            }
        }
        return START_STICKY;
    }

    @Override
    public void onRevoke() {
        // Otra VPN tomó el control o el usuario la desactivó en Ajustes
        setEnabled(this, false);
        EventLog.add(this, "network", EventLog.INFO, "Filtro de red desactivado", "Otra VPN o el sistema lo ha detenido", null);
        shutdown();
        super.onRevoke();
    }

    @Override
    public void onDestroy() {
        shutdown();
        super.onDestroy();
    }

    private void establish() throws Exception {
        db = ThreatDb.get(this);
        blocklist = ThreatDb.blocklist(this);
        refreshUpstream(true);
        Builder b = new Builder()
            .setSession("ShieldX · filtro DNS")
            .addAddress(VPN_ADDR, 32)
            .addRoute(VPN_DNS, 32)
            .addDnsServer(VPN_DNS)
            .setMtu(1500)
            .setBlocking(true)
            .setConfigureIntent(Notifier.openApp(this, "protection"));
        try {
            b.addDisallowedApplication(getPackageName());
        } catch (PackageManager.NameNotFoundException ignored) {}
        if (Build.VERSION.SDK_INT >= 29) b.setMetered(false);
        tun = b.establish();
        if (tun == null) throw new IllegalStateException("Permiso de VPN no concedido");
        out = new FileOutputStream(tun.getFileDescriptor());
        pool = Executors.newFixedThreadPool(4);
        running = true;
        reader = new Thread(this::readLoop, "shieldx-dns");
        reader.start();
        EventLog.add(this, "network", EventLog.INFO, "Filtro de red activado",
            blocklist.size() + " dominios maliciosos bloqueados", null);
    }

    private void shutdown() {
        running = false;
        if (reader != null) reader.interrupt();
        if (pool != null) pool.shutdownNow();
        try { if (tun != null) tun.close(); } catch (Exception ignored) {}
        tun = null;
        reader = null;
        pool = null;
    }

    private void readLoop() {
        byte[] buf = new byte[32767];
        try (FileInputStream in = new FileInputStream(tun.getFileDescriptor())) {
            while (running && !Thread.currentThread().isInterrupted()) {
                int n = in.read(buf);
                if (n <= 0) continue;
                DnsPacket p = DnsPacket.parse(buf, n);
                if (p == null) continue;
                pool.execute(() -> handle(p));
            }
        } catch (Exception e) {
            if (running) EventLog.add(this, "network", EventLog.WARNING, "Filtro de red detenido", e.getMessage(), null);
        }
    }

    private void handle(DnsPacket p) {
        String app = appFor(p);
        String c2 = db.matchC2(p.qname);
        String reason = null;
        if (c2 != null) reason = "c2";
        else if (ThreatDb.isBlocked(blocklist, p.qname)) reason = "phishing";
        NetActivity.record(app, p.qname, reason);
        try {
            if (reason != null) {
                write(p.blockedResponse());
                alertBlocked(app, p.qname, reason, c2);
                return;
            }
            double dga = NetActivity.dgaScore(p.qname);
            if (dga >= 0.75 && throttle("dga:" + p.qname)) {
                EventLog.add(this, "network", EventLog.WARNING, app + " consultó un dominio con aspecto aleatorio",
                    p.qname + " — patrón típico de malware que busca su servidor de control", null);
            }
            byte[] resp = forward(p.dns);
            if (resp != null) write(p.wrap(resp));
        } catch (Exception ignored) {
            // la app reintentará la consulta
        }
    }

    private void alertBlocked(String app, String domain, String reason, String family) {
        if (!throttle("blk:" + app + ":" + domain)) return;
        if ("c2".equals(reason)) {
            EventLog.add(this, "network", EventLog.DANGER, app + " intentó contactar con un servidor espía",
                domain + " pertenece a " + family + ". Conexión bloqueada.", null);
            Notifier.alert(this, "Bloqueado: " + app + " contactaba con " + family,
                "Conexión a " + domain + " bloqueada. Es un servidor de control de stalkerware.", "protection");
        } else {
            EventLog.add(this, "network", EventLog.WARNING, "Web de phishing bloqueada",
                domain + " (desde " + app + ")", null);
            Notifier.alert(this, "Web peligrosa bloqueada", domain + " es una página de phishing conocida.", "protection");
        }
    }

    private boolean throttle(String key) {
        long now = System.currentTimeMillis();
        synchronized (lastAlert) {
            Long t = lastAlert.get(key);
            if (t != null && now - t < 60 * 60 * 1000) return false;
            lastAlert.put(key, now);
            if (lastAlert.size() > 2000) lastAlert.clear();
            return true;
        }
    }

    private void write(byte[] packet) throws Exception {
        synchronized (this) {
            if (out != null) out.write(packet);
        }
    }

    private byte[] forward(byte[] query) throws Exception {
        List<InetAddress> servers = upstream;
        for (int attempt = 0; attempt < 2; attempt++) {
            for (InetAddress server : servers) {
                try (DatagramSocket s = new DatagramSocket()) {
                    protect(s);
                    s.setSoTimeout(4000);
                    s.send(new DatagramPacket(query, query.length, server, 53));
                    byte[] buf = new byte[4096];
                    DatagramPacket resp = new DatagramPacket(buf, buf.length);
                    s.receive(resp);
                    return Arrays.copyOf(buf, resp.getLength());
                } catch (Exception ignored) {
                    // probar el siguiente servidor
                }
            }
            servers = refreshUpstream(true);
        }
        return null;
    }

    /** DNS de la red física actual (no la VPN); 1.1.1.1/8.8.8.8 como reserva. */
    @SuppressWarnings("deprecation")
    private List<InetAddress> refreshUpstream(boolean force) {
        long now = System.currentTimeMillis();
        if (!force && now - upstreamAt < 30_000 && !upstream.isEmpty()) return upstream;
        List<InetAddress> list = new ArrayList<>();
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            for (Network n : cm.getAllNetworks()) {
                NetworkCapabilities caps = cm.getNetworkCapabilities(n);
                if (caps == null || caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)
                    || !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) continue;
                LinkProperties lp = cm.getLinkProperties(n);
                if (lp == null) continue;
                for (InetAddress a : lp.getDnsServers()) {
                    if (a instanceof Inet4Address && !a.getHostAddress().equals(VPN_DNS) && !list.contains(a)) list.add(a);
                }
            }
        } catch (Exception ignored) {}
        try {
            list.add(InetAddress.getByName("1.1.1.1"));
            list.add(InetAddress.getByName("8.8.8.8"));
        } catch (Exception ignored) {}
        upstream = list;
        upstreamAt = now;
        return list;
    }

    // ── Atribución de la consulta a una app ──
    private final Map<Integer, String> uidNames = new HashMap<>();

    private String appFor(DnsPacket p) {
        if (Build.VERSION.SDK_INT < 29) return "Desconocida";
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            int uid = cm.getConnectionOwnerUid(OsConstants.IPPROTO_UDP,
                new InetSocketAddress(InetAddress.getByAddress(p.srcIp), p.srcPort),
                new InetSocketAddress(InetAddress.getByAddress(p.dstIp), p.dstPort));
            if (uid < 0) return "Desconocida";
            if (uid < Process.FIRST_APPLICATION_UID) return "Sistema";
            synchronized (uidNames) {
                String cached = uidNames.get(uid);
                if (cached != null) return cached;
                PackageManager pm = getPackageManager();
                String[] pkgs = pm.getPackagesForUid(uid);
                String name = "UID " + uid;
                if (pkgs != null && pkgs.length > 0) {
                    try {
                        name = pm.getApplicationLabel(pm.getApplicationInfo(pkgs[0], 0)).toString();
                    } catch (Exception e) {
                        name = pkgs[0];
                    }
                }
                uidNames.put(uid, name);
                return name;
            }
        } catch (Exception e) {
            return "Desconocida";
        }
    }
}
