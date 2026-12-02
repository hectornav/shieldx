package com.shieldx.security;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ShieldXPlugin.class);
        registerPlugin(ShieldXEnginePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
