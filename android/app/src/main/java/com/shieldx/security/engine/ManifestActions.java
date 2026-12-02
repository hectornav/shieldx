package com.shieldx.security.engine;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/**
 * Lee las acciones de intent-filter (&lt;action android:name="…"/&gt;) del
 * AndroidManifest.xml binario (AXML) de un APK, sin instalarlo.
 */
public final class ManifestActions {

    private static final int RES_STRING_POOL = 0x0001;
    private static final int RES_XML = 0x0003;
    private static final int RES_XML_START_ELEMENT = 0x0102;
    private static final int RES_XML_RESOURCE_MAP = 0x0180;
    private static final int ATTR_NAME_RES_ID = 0x01010003; // android:name
    private static final int TYPE_STRING = 0x03;

    /** Acciones completas declaradas (p. ej. "android.intent.action.BOOT_COMPLETED"). */
    public static Set<String> read(String apkPath) throws IOException {
        try (ZipFile zip = new ZipFile(apkPath)) {
            ZipEntry e = zip.getEntry("AndroidManifest.xml");
            if (e == null) return new HashSet<>();
            try (InputStream in = zip.getInputStream(e)) {
                return parse(Io.readBytes(in));
            }
        }
    }

    /** Último segmento de cada acción: "BOOT_COMPLETED", "SMS_RECEIVED"… (formato de MH-100K). */
    public static Set<String> shortNames(Set<String> actions) {
        Set<String> out = new HashSet<>();
        for (String a : actions) {
            int dot = a.lastIndexOf('.');
            out.add(dot >= 0 ? a.substring(dot + 1) : a);
        }
        return out;
    }

    static Set<String> parse(byte[] b) {
        Set<String> actions = new HashSet<>();
        if (b.length < 8 || u16(b, 0) != RES_XML) return actions;
        String[] strings = new String[0];
        int[] resIds = new int[0];
        int pos = u16(b, 2);
        while (pos + 8 <= b.length) {
            int type = u16(b, pos);
            int headerSize = u16(b, pos + 2);
            int size = i32(b, pos + 4);
            if (size < 8 || pos + size > b.length) break;
            if (type == RES_STRING_POOL) {
                strings = stringPool(b, pos);
            } else if (type == RES_XML_RESOURCE_MAP) {
                int n = (size - headerSize) / 4;
                resIds = new int[n];
                for (int i = 0; i < n; i++) resIds[i] = i32(b, pos + headerSize + 4 * i);
            } else if (type == RES_XML_START_ELEMENT) {
                int ext = pos + headerSize;
                int nameIdx = i32(b, ext + 4);
                if ("action".equals(str(strings, nameIdx))) {
                    int attrStart = u16(b, ext + 8);
                    int attrSize = u16(b, ext + 10);
                    int attrCount = u16(b, ext + 12);
                    for (int i = 0; i < attrCount; i++) {
                        int a = ext + attrStart + i * attrSize;
                        if (a + 20 > b.length) break;
                        int an = i32(b, a + 4);
                        boolean isName = "name".equals(str(strings, an))
                            || (an >= 0 && an < resIds.length && resIds[an] == ATTR_NAME_RES_ID);
                        if (!isName) continue;
                        int raw = i32(b, a + 8);
                        int dataType = b[a + 15] & 0xFF;
                        int data = i32(b, a + 16);
                        String v = str(strings, raw);
                        if (v == null && dataType == TYPE_STRING) v = str(strings, data);
                        if (v != null && !v.isEmpty()) actions.add(v);
                    }
                }
            }
            pos += size;
        }
        return actions;
    }

    private static String[] stringPool(byte[] b, int pos) {
        int headerSize = u16(b, pos + 2);
        int count = i32(b, pos + 8);
        int flags = i32(b, pos + 16);
        int stringsStart = i32(b, pos + 20);
        boolean utf8 = (flags & 0x100) != 0;
        if (count < 0 || count > 1_000_000) return new String[0];
        String[] out = new String[count];
        int offsets = pos + headerSize;
        for (int i = 0; i < count; i++) {
            int o = offsets + 4 * i;
            if (o + 4 > b.length) break;
            int p = pos + stringsStart + i32(b, o);
            if (p < 0 || p >= b.length) continue;
            try {
                if (utf8) {
                    p += (b[p] & 0x80) != 0 ? 2 : 1;          // longitud UTF-16
                    int len = b[p] & 0xFF;
                    if ((len & 0x80) != 0) { len = ((len & 0x7F) << 8) | (b[p + 1] & 0xFF); p += 2; } else p += 1;
                    if (p + len <= b.length) out[i] = new String(b, p, len, StandardCharsets.UTF_8);
                } else {
                    int len = u16(b, p);
                    if ((len & 0x8000) != 0) { len = ((len & 0x7FFF) << 16) | u16(b, p + 2); p += 4; } else p += 2;
                    if (p + 2L * len <= b.length) out[i] = new String(b, p, len * 2, StandardCharsets.UTF_16LE);
                }
            } catch (ArrayIndexOutOfBoundsException ignored) {
                // string corrupta (manifests ofuscados a propósito)
            }
        }
        return out;
    }

    private static String str(String[] s, int i) {
        return i >= 0 && i < s.length ? s[i] : null;
    }

    private static int u16(byte[] b, int o) {
        return o + 1 < b.length ? (b[o] & 0xFF) | (b[o + 1] & 0xFF) << 8 : 0;
    }

    private static int i32(byte[] b, int o) {
        return o + 3 < b.length
            ? (b[o] & 0xFF) | (b[o + 1] & 0xFF) << 8 | (b[o + 2] & 0xFF) << 16 | (b[o + 3] & 0xFF) << 24
            : -1;
    }

    private ManifestActions() {}
}
