package com.shieldx.security.guard;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.VpnService;

import com.shieldx.security.net.ShieldVpnService;

/** Reactiva la protección tras reiniciar el teléfono o actualizar ShieldX. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        String a = intent.getAction();
        if (!Intent.ACTION_BOOT_COMPLETED.equals(a) && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) return;
        DailyScanJob.schedule(ctx);
        try {
            if (GuardService.isEnabled(ctx)) GuardService.start(ctx);
        } catch (Exception ignored) {
            // Android puede negar el arranque en primer plano; se reactivará al abrir la app
        }
        try {
            if (ShieldVpnService.isEnabled(ctx) && VpnService.prepare(ctx) == null) ShieldVpnService.start(ctx);
        } catch (Exception ignored) {}
    }
}
