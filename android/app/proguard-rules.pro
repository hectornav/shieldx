# ── ShieldX ProGuard Rules ──

# Keep line numbers for crash reports
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# ── Capacitor Core ──
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod public *;
}

# ── ShieldX Native Plugin ──
-keep class com.shieldx.security.** { *; }

# ── WebView JavaScript Interface ──
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# ── AndroidX / AppCompat ──
-keep class androidx.** { *; }
-dontwarn androidx.**

# ── Cordova plugins ──
-keep class org.apache.cordova.** { *; }

# ── Keep R8 mapping for crash analytics ──
-printmapping build/outputs/mapping/release/mapping.txt

# ── JSON serialization safety ──
-keepclassmembers class * {
    public <init>(org.json.JSONObject);
}

# ── Enum safety ──
-keepclassmembers enum * {
    public static **[] values();
    public static ** valueOf(java.lang.String);
}

# ── MediaPipe LLM Inference (LLM local) ──
-keep class com.google.mediapipe.** { *; }
-dontwarn com.google.mediapipe.**
-keep class com.google.protobuf.** { *; }
-dontwarn com.google.protobuf.**
-dontwarn com.google.common.**
-dontwarn javax.lang.model.**
-dontwarn com.google.auto.value.**
-dontwarn com.google.errorprone.annotations.**
