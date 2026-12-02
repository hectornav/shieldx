package com.shieldx.security.engine;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Enumeration;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/**
 * Lee la tabla de strings de los classes*.dex de un APK sin cargar el código.
 * En esa tabla están los nombres de clases, métodos y literales que usa la app,
 * que es lo que necesitan el clasificador y la búsqueda de URLs maliciosas.
 */
public final class DexStringScanner {

    public interface Visitor {
        void onString(String s);

        /** Referencia a método en formato "Lpaquete/Clase;.metodo". Por defecto se ignora. */
        default void onMethodRef(String ref) {}
    }

    /** Límite total de DEX a leer por app, para no bloquear el escaneo con apps enormes. */
    public static final long MAX_DEX_BYTES = 96L * 1024 * 1024;

    /** @return número de bytes de DEX procesados; -1 si se superó el límite y se paró. */
    public static long scan(String apkPath, Visitor visitor) throws IOException {
        long total = 0;
        try (ZipFile zip = new ZipFile(apkPath)) {
            Enumeration<? extends ZipEntry> entries = zip.entries();
            while (entries.hasMoreElements()) {
                ZipEntry e = entries.nextElement();
                String name = e.getName();
                if (!name.startsWith("classes") || !name.endsWith(".dex") || name.contains("/")) continue;
                long size = e.getSize();
                if (size <= 0 || size > Integer.MAX_VALUE) continue;
                if (total + size > MAX_DEX_BYTES) return -1;
                total += size;
                byte[] dex;
                try (InputStream in = zip.getInputStream(e)) {
                    dex = readFully(in, (int) size);
                }
                parseStrings(dex, visitor);
            }
        }
        return total;
    }

    static void parseStrings(byte[] dex, Visitor visitor) {
        if (dex.length < 0x70 || dex[0] != 'd' || dex[1] != 'e' || dex[2] != 'x') return;
        int count = readInt(dex, 0x38);
        int idsOff = readInt(dex, 0x3C);
        if (count <= 0 || idsOff <= 0 || (long) idsOff + 4L * count > dex.length) return;
        String[] strings = new String[count];
        for (int i = 0; i < count; i++) {
            int off = readInt(dex, idsOff + 4 * i);
            if (off <= 0 || off >= dex.length) continue;
            // uleb128 con la longitud en UTF-16 (no la necesitamos)
            int p = off;
            while (p < dex.length && (dex[p] & 0x80) != 0) p++;
            p++;
            int end = p;
            while (end < dex.length && dex[end] != 0) end++;
            if (end < p) continue;
            // MUTF-8 ≈ UTF-8 para todo lo que buscamos (ASCII)
            strings[i] = new String(dex, p, end - p, StandardCharsets.UTF_8);
            if (!strings[i].isEmpty()) visitor.onString(strings[i]);
        }
        parseMethodRefs(dex, strings, visitor);
    }

    /** method_ids: (clase, prototipo, nombre) → "Lclase;.nombre" */
    private static void parseMethodRefs(byte[] dex, String[] strings, Visitor visitor) {
        int typeCount = readInt(dex, 0x40);
        int typeOff = readInt(dex, 0x44);
        int methodCount = readInt(dex, 0x58);
        int methodOff = readInt(dex, 0x5C);
        if (typeCount <= 0 || methodCount <= 0) return;
        if ((long) typeOff + 4L * typeCount > dex.length || (long) methodOff + 8L * methodCount > dex.length) return;
        String[] types = new String[typeCount];
        for (int i = 0; i < typeCount; i++) {
            int si = readInt(dex, typeOff + 4 * i);
            if (si >= 0 && si < strings.length) types[i] = strings[si];
        }
        for (int i = 0; i < methodCount; i++) {
            int base = methodOff + 8 * i;
            int classIdx = (dex[base] & 0xFF) | (dex[base + 1] & 0xFF) << 8;
            int nameIdx = readInt(dex, base + 4);
            if (classIdx >= typeCount || nameIdx < 0 || nameIdx >= strings.length) continue;
            String cls = types[classIdx];
            String name = strings[nameIdx];
            if (cls != null && name != null) visitor.onMethodRef(cls + "." + name);
        }
    }

    private static int readInt(byte[] b, int off) {
        return (b[off] & 0xFF) | (b[off + 1] & 0xFF) << 8 | (b[off + 2] & 0xFF) << 16 | (b[off + 3] & 0xFF) << 24;
    }

    private static byte[] readFully(InputStream in, int size) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream(size);
        byte[] buf = new byte[64 * 1024];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        return out.toByteArray();
    }

    private DexStringScanner() {}
}
