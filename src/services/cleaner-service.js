/* ═══════════════════════════════════════════════════════════════
   ShieldX — Cleaner Service
   REAL: StatFs storage, own cache, APK scanner in Downloads
   ═══════════════════════════════════════════════════════════════ */

import { registerPlugin } from '@capacitor/core';

const ShieldXNative = registerPlugin('ShieldXNative');

export const CleanerService = {

  /**
   * Analyze REAL storage — StatFs for totals, real cache, real APK scan
   */
  async analyzeStorage(onProgress) {
    const results = {
      totalStorage: 0, usedStorage: 0, freeStorage: 0, usedPercent: 0,
      categories: [], cleanableSize: 0, ownCacheMB: 0,
      apkFiles: [], apkTotalMB: 0, isReal: false,
    };

    if (onProgress) onProgress(10, 'Leyendo almacenamiento...');

    // Real storage via StatFs
    try {
      const realStorage = await ShieldXNative.getStorageStats();
      results.totalStorage = realStorage.totalMB;
      results.usedStorage = realStorage.usedMB;
      results.freeStorage = realStorage.freeMB;
      results.usedPercent = realStorage.usedPercent;
      results.isReal = true;
    } catch {
      results.totalStorage = 64 * 1024;
      results.usedStorage = Math.round(results.totalStorage * 0.65);
      results.freeStorage = results.totalStorage - results.usedStorage;
      results.usedPercent = 65;
    }

    if (onProgress) onProgress(30, 'Analizando caché...');

    // Real own cache size
    try {
      const cacheInfo = await ShieldXNative.getCacheInfo();
      results.ownCacheMB = cacheInfo.ownCacheMB || 0;
    } catch {}

    if (onProgress) onProgress(55, 'Buscando APKs...');

    // Real APK scan in Downloads folder
    try {
      const apkScan = await ShieldXNative.scanDownloadsForApks();
      results.apkFiles = apkScan.apks || [];
      results.apkTotalMB = parseFloat(apkScan.totalSizeMB) || 0;
    } catch {}

    if (onProgress) onProgress(75, 'Clasificando...');

    const usedMB = results.usedStorage;

    // Build categories — estimated proportions for display, real sizes for what we control
    const categories = [
      {
        id: 'apps',   name: 'Aplicaciones',      color: '#FF6D00', pct: 0.35,
        icon: 'apps',
        note: 'Gestionar en Ajustes > Aplicaciones',
      },
      {
        id: 'media',  name: 'Fotos y Videos',    color: 'var(--neon-cyan)', pct: 0.25,
        icon: 'media',
        note: 'Gestiona en tu Galería',
      },
      {
        id: 'system', name: 'Sistema Android',   color: 'var(--text-muted)', pct: 0.20,
        icon: 'system',
        note: 'Gestionado por Android',
      },
      {
        id: 'apks',   name: 'APKs en Descargas', color: 'var(--neon-red)',
        icon: 'apks',
        realSize: results.apkTotalMB, cleanable: results.apkTotalMB,
        note: results.apkFiles.length > 0 ? `${results.apkFiles.length} APK(s) encontrados` : 'Sin APKs',
        files: results.apkFiles,
      },
      {
        id: 'cache',  name: 'Caché de ShieldX',  color: 'var(--neon-amber)',
        icon: 'cache',
        realSize: results.ownCacheMB, cleanable: results.ownCacheMB,
        note: 'Se puede limpiar ahora',
      },
      {
        id: 'docs',   name: 'Documentos y Otros', color: 'var(--neon-green)', pct: 0.10,
        icon: 'docs',
        note: 'Gestiona en tu gestor de archivos',
      },
    ];

    for (const cat of categories) {
      const size = cat.realSize !== undefined ? cat.realSize : Math.round(usedMB * (cat.pct || 0));
      const cleanable = cat.cleanable || 0;
      results.categories.push({ ...cat, size, cleanable });
      results.cleanableSize += cleanable;
    }

    if (onProgress) onProgress(100, 'Listo');
    return results;
  },

  /**
   * Clean selected categories — only what we can actually delete
   */
  async cleanFiles(categoryIds, apkPaths, onProgress) {
    let beforeFree = 0;
    try { const b = await ShieldXNative.getStorageStats(); beforeFree = b.freeMB; } catch {}

    if (onProgress) onProgress(20);

    // Clear own cache
    if (!categoryIds || categoryIds.includes('cache')) {
      try { await ShieldXNative.clearOwnCache(); } catch {}
    }

    // Delete selected APK files
    if (apkPaths && apkPaths.length > 0) {
      for (const path of apkPaths) {
        try { await ShieldXNative.deleteFile({ path }); } catch {}
      }
    }

    await new Promise(r => setTimeout(r, 600));
    if (onProgress) onProgress(90);

    // Real freed amount = diff in storage
    let afterFree = 0;
    try { const a = await ShieldXNative.getStorageStats(); afterFree = a.freeMB; } catch {}

    if (onProgress) onProgress(100);

    return { freed: Math.max(0, afterFree - beforeFree), isReal: true };
  },

  formatSize(mb) {
    if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
    if (mb < 1) return `${Math.round(mb * 1024)} KB`;
    return `${Math.round(mb)} MB`;
  },
};
