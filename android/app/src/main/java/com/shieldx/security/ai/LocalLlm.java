package com.shieldx.security.ai;

import android.app.ActivityManager;
import android.app.DownloadManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.StatFs;

import com.google.mediapipe.tasks.genai.llminference.LlmInference;
import com.google.mediapipe.tasks.genai.llminference.ProgressListener;
import com.shieldx.security.engine.ThreatDb;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * LLM local opcional (MediaPipe LLM Inference). Se usa para EXPLICAR en
 * lenguaje claro los resultados del escáner y del detector de estafas; la
 * detección en sí no depende de él. El modelo (~0,5–1,6 GB) se descarga sólo
 * si el usuario lo pide y todo se ejecuta en el teléfono.
 */
public final class LocalLlm {

    public interface Listener {
        void onPartial(String text, boolean done);
    }

    public static final class ModelInfo {
        final String id, name, url, license;
        final long sizeBytes;

        ModelInfo(String id, String name, String url, long sizeBytes, String license) {
            this.id = id;
            this.name = name;
            this.url = url;
            this.sizeBytes = sizeBytes;
            this.license = license;
        }
    }

    private static final String HF = "https://huggingface.co/litert-community/";
    public static final ModelInfo[] MODELS = {
        new ModelInfo("qwen2.5-0.5b", "Qwen2.5 0.5B · rápido",
            HF + "Qwen2.5-0.5B-Instruct/resolve/main/Qwen2.5-0.5B-Instruct_multi-prefill-seq_q8_ekv1280.task",
            547_000_000L, "Apache-2.0"),
        new ModelInfo("qwen2.5-1.5b", "Qwen2.5 1.5B · mejor calidad",
            HF + "Qwen2.5-1.5B-Instruct/resolve/main/Qwen2.5-1.5B-Instruct_multi-prefill-seq_q8_ekv1280.task",
            1_598_000_000L, "Apache-2.0"),
    };

    private static final String SYSTEM_PROMPT =
        "Eres el asistente de seguridad de ShieldX, un antivirus para Android. Respondes SIEMPRE en español, "
        + "con frases cortas y claras para alguien sin conocimientos técnicos. No inventes datos: usa sólo la "
        + "información que te dan. Si algo es peligroso dilo claramente y explica qué hacer paso a paso.";

    private static LocalLlm instance;

    private final Context ctx;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Handler idle = new Handler(Looper.getMainLooper());
    private LlmInference engine;
    private String loadedPath;

    public static synchronized LocalLlm get(Context ctx) {
        if (instance == null) instance = new LocalLlm(ctx.getApplicationContext());
        return instance;
    }

    private LocalLlm(Context ctx) {
        this.ctx = ctx;
    }

    private SharedPreferences prefs() {
        return ctx.getSharedPreferences(ThreatDb.PREFS, Context.MODE_PRIVATE);
    }

    private File dir() {
        File base = ctx.getExternalFilesDir(null);
        return new File(base != null ? base : ctx.getFilesDir(), "llm");
    }

    private File modelFile(String id) {
        return new File(dir(), id + ".task");
    }

    private static ModelInfo find(String id) {
        for (ModelInfo m : MODELS) if (m.id.equals(id)) return m;
        return null;
    }

    // ══════════════════════════════════════
    //  Estado y descarga
    // ══════════════════════════════════════
    public JSONObject status() throws Exception {
        JSONObject o = new JSONObject();
        String active = prefs().getString("llm_model", null);
        JSONArray list = new JSONArray();
        for (ModelInfo m : MODELS) {
            File f = modelFile(m.id);
            list.put(new JSONObject().put("id", m.id).put("name", m.name).put("sizeBytes", m.sizeBytes)
                .put("license", m.license).put("installed", f.exists() && f.length() > 0));
        }
        o.put("models", list);
        o.put("active", active != null && modelFile(active).exists() ? active : JSONObject.NULL);
        o.put("download", downloadProgress());
        ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
        ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
        am.getMemoryInfo(mi);
        o.put("deviceRamBytes", mi.totalMem);
        o.put("lowRam", mi.totalMem < 3_500_000_000L);
        File d = dir();
        //noinspection ResultOfMethodCallIgnored
        d.mkdirs();
        o.put("freeBytes", new StatFs(d.getPath()).getAvailableBytes());
        return o;
    }

    /** Descarga con DownloadManager: sigue aunque se cierre la app y muestra su propia notificación. */
    public long download(String id) {
        ModelInfo m = find(id);
        if (m == null) throw new IllegalArgumentException("Modelo desconocido: " + id);
        File d = dir();
        //noinspection ResultOfMethodCallIgnored
        d.mkdirs();
        if (new StatFs(d.getPath()).getAvailableBytes() < m.sizeBytes + 200_000_000L) {
            throw new IllegalStateException("No hay espacio suficiente (" + (m.sizeBytes / 1_000_000) + " MB necesarios)");
        }
        File target = modelFile(id);
        //noinspection ResultOfMethodCallIgnored
        target.delete();
        DownloadManager dm = (DownloadManager) ctx.getSystemService(Context.DOWNLOAD_SERVICE);
        DownloadManager.Request r = new DownloadManager.Request(Uri.parse(m.url))
            .setTitle("ShieldX · modelo de IA")
            .setDescription(m.name)
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            .setDestinationUri(Uri.fromFile(target))
            .setAllowedOverMetered(false);
        long dlId = dm.enqueue(r);
        prefs().edit().putLong("llm_download_id", dlId).putString("llm_download_model", id).apply();
        return dlId;
    }

    private JSONObject downloadProgress() throws Exception {
        long dlId = prefs().getLong("llm_download_id", -1);
        if (dlId < 0) return null;
        DownloadManager dm = (DownloadManager) ctx.getSystemService(Context.DOWNLOAD_SERVICE);
        try (Cursor c = dm.query(new DownloadManager.Query().setFilterById(dlId))) {
            if (c == null || !c.moveToFirst()) {
                prefs().edit().remove("llm_download_id").apply();
                return null;
            }
            int status = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            long done = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
            long total = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
            String model = prefs().getString("llm_download_model", null);
            JSONObject o = new JSONObject().put("model", model).put("downloaded", done).put("total", total);
            switch (status) {
                case DownloadManager.STATUS_SUCCESSFUL:
                    prefs().edit().remove("llm_download_id").putString("llm_model", model).apply();
                    return o.put("state", "done");
                case DownloadManager.STATUS_FAILED:
                    prefs().edit().remove("llm_download_id").apply();
                    return o.put("state", "failed");
                case DownloadManager.STATUS_PAUSED:
                    return o.put("state", "paused");
                default:
                    return o.put("state", "running");
            }
        }
    }

    public void cancelDownload() {
        long dlId = prefs().getLong("llm_download_id", -1);
        if (dlId >= 0) {
            ((DownloadManager) ctx.getSystemService(Context.DOWNLOAD_SERVICE)).remove(dlId);
            prefs().edit().remove("llm_download_id").apply();
        }
    }

    public synchronized void delete(String id) {
        if (modelFile(id).getPath().equals(loadedPath)) unload();
        //noinspection ResultOfMethodCallIgnored
        modelFile(id).delete();
        if (id.equals(prefs().getString("llm_model", null))) prefs().edit().remove("llm_model").apply();
    }

    public void setActive(String id) {
        if (!modelFile(id).exists()) throw new IllegalStateException("Modelo no descargado");
        prefs().edit().putString("llm_model", id).apply();
    }

    public boolean isReady() {
        String id = prefs().getString("llm_model", null);
        return id != null && modelFile(id).exists();
    }

    // ══════════════════════════════════════
    //  Generación
    // ══════════════════════════════════════
    public void generate(String userPrompt, Listener listener) {
        executor.execute(() -> {
            try {
                LlmInference llm = engine();
                StringBuilder acc = new StringBuilder();
                ProgressListener<String> pl = (partial, done) -> {
                    if (partial != null) acc.append(partial);
                    listener.onPartial(clean(acc.toString()), done);
                    if (done) scheduleUnload();
                };
                llm.generateResponseAsync(chatTemplate(userPrompt), pl).get();
            } catch (Throwable e) {
                listener.onPartial("No se pudo generar la respuesta: " + e.getMessage(), true);
            }
        });
    }

    private synchronized LlmInference engine() {
        String id = prefs().getString("llm_model", null);
        if (id == null) throw new IllegalStateException("No hay ningún modelo de IA descargado");
        File f = modelFile(id);
        if (!f.exists()) throw new IllegalStateException("El modelo no está en el dispositivo");
        idle.removeCallbacksAndMessages(null);
        if (engine != null && f.getPath().equals(loadedPath)) return engine;
        unload();
        LlmInference.LlmInferenceOptions opts = LlmInference.LlmInferenceOptions.builder()
            .setModelPath(f.getPath())
            .setMaxTokens(1024)
            .setMaxTopK(40)
            .setPreferredBackend(LlmInference.Backend.CPU)
            .build();
        engine = LlmInference.createFromOptions(ctx, opts);
        loadedPath = f.getPath();
        return engine;
    }

    /** Libera ~1 GB de RAM si no se usa en 2 minutos. */
    private void scheduleUnload() {
        idle.removeCallbacksAndMessages(null);
        idle.postDelayed(() -> executor.execute(this::unload), 120_000);
    }

    private synchronized void unload() {
        if (engine != null) {
            try { engine.close(); } catch (Exception ignored) {}
        }
        engine = null;
        loadedPath = null;
    }

    private static String chatTemplate(String user) {
        return "<|im_start|>system\n" + SYSTEM_PROMPT + "<|im_end|>\n"
            + "<|im_start|>user\n" + user + "<|im_end|>\n"
            + "<|im_start|>assistant\n";
    }

    private static String clean(String s) {
        return s.replace("<|im_end|>", "").replace("<|endoftext|>", "").trim();
    }

    // ══════════════════════════════════════
    //  Prompts
    // ══════════════════════════════════════
    public static String appPrompt(JSONObject app) {
        StringBuilder sb = new StringBuilder();
        sb.append("Analiza esta app instalada y explica en menos de 120 palabras si es peligrosa y qué debo hacer.\n\n");
        sb.append("App: ").append(app.optString("appName")).append(" (").append(app.optString("packageName")).append(")\n");
        sb.append("Veredicto del escáner: ").append(app.optString("verdict"))
            .append(", riesgo ").append(app.optInt("riskScore")).append("/100\n");
        JSONObject threat = app.optJSONObject("threat");
        if (threat != null) sb.append("Coincide con amenaza conocida: ").append(threat.optString("family")).append('\n');
        JSONArray reasons = app.optJSONArray("reasons");
        if (reasons != null && reasons.length() > 0) {
            sb.append("Motivos detectados:\n");
            for (int i = 0; i < reasons.length(); i++) sb.append("- ").append(reasons.optJSONObject(i).optString("text")).append('\n');
        }
        JSONObject ml = app.optJSONObject("ml");
        if (ml != null) {
            sb.append("Probabilidad de malware según el modelo: ").append(Math.round(ml.optDouble("probability") * 100)).append("%\n");
            JSONArray sig = ml.optJSONArray("signals");
            if (sig != null && sig.length() > 0) {
                StringBuilder s = new StringBuilder();
                for (int i = 0; i < sig.length(); i++) s.append(i > 0 ? ", " : "").append(sig.optString(i));
                sb.append("Rasgos del código más sospechosos: ").append(s).append('\n');
            }
        }
        sb.append(app.optBoolean("fromStore") ? "Instalada desde una tienda oficial.\n" : "Instalada fuera de una tienda oficial.\n");
        return sb.toString();
    }

    public static String messagePrompt(String text, JSONObject analysis) {
        StringBuilder sb = new StringBuilder();
        sb.append("Este mensaje ha llegado al móvil. Dime si es una estafa, por qué, y qué hacer. Máximo 100 palabras.\n\n");
        sb.append("Mensaje:\n\"\"\"\n").append(text.length() > 1200 ? text.substring(0, 1200) : text).append("\n\"\"\"\n\n");
        sb.append("Análisis automático: ").append(analysis.optString("verdict"))
            .append(" (").append(analysis.optInt("score")).append("/100)\n");
        JSONArray reasons = analysis.optJSONArray("reasons");
        if (reasons != null) for (int i = 0; i < reasons.length(); i++) sb.append("- ").append(reasons.optString(i)).append('\n');
        return sb.toString();
    }

    public static String questionPrompt(String question, String context) {
        return (context != null && !context.isEmpty() ? "Contexto del dispositivo:\n" + context + "\n\n" : "")
            + "Pregunta: " + question;
    }
}
