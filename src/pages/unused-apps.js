/* ═══════════════════════════════════════════════════════════════
   ShieldX — Unused Apps Page
   Shows apps not opened in 30/60/90 days using REAL UsageStatsManager data.
   Requires PACKAGE_USAGE_STATS permission (user must enable in Settings).
   ═══════════════════════════════════════════════════════════════ */

import { icons } from '../components/icons.js';
import { esc } from '../services/engine-service.js';
import { registerPlugin } from '@capacitor/core';
import { ScannerService } from '../services/scanner-service.js';

const ShieldXNative = registerPlugin('ShieldXNative');

export function renderUnused() {
  const page = document.createElement('div');
  page.className = 'page page-content';
  page.id = 'page-unused';

  page.innerHTML = `
    <button class="back-btn" id="btn-back">
      <span class="icon">${icons.arrowLeft}</span> Volver al inicio
    </button>

    <div class="unused-header">
      <h1 style="display:flex;align-items:center;justify-content:flex-start;gap:10px;"><span style="display:inline-flex;width:28px;height:28px;color:var(--brand)">${icons.trash}</span> Apps sin usar</h1>
      <p>Detecta apps que no has abierto recientemente</p>
    </div>

    <div class="filter-tabs" id="filter-tabs">
      <button class="filter-tab active" data-days="30">30 días</button>
      <button class="filter-tab" data-days="60">60 días</button>
      <button class="filter-tab" data-days="90">90 días</button>
    </div>

    <div id="unused-content">
      <div class="loading-area" role="status">
        <div class="spinner-small" style="width:32px;height:32px;border-width:3px;margin:0 auto;"></div>
        <p style="margin-top:12px;color:var(--text-secondary);font-size:13px;">Analizando uso de apps...</p>
      </div>
    </div>

    <div style="margin-top:20px;padding:14px 16px;background:var(--neon-cyan-dim);border-radius:var(--radius-md);font-size:12px;color:var(--neon-cyan);line-height:1.5;">
      El uso de tus apps se consulta en el dispositivo. Puedes gestionar el permiso en los ajustes de Android.
    </div>
  `;

  requestAnimationFrame(() => {
    // Back button — dispatch custom event to navigate
    page.querySelector('#btn-back').addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('shieldx-navigate', { detail: 'dashboard' }));
    });

    // Filter tabs
    page.querySelectorAll('.filter-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        page.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        loadUnusedApps(page, parseInt(tab.dataset.days));
      });
    });

    // Initial load
    loadUnusedApps(page, 30);
  });

  return page;
}

async function loadUnusedApps(page, days) {
  const content = page.querySelector('#unused-content');
  content.innerHTML = `
    <div class="loading-area" role="status">
      <div class="spinner-small" style="width:32px;height:32px;border-width:3px;margin:0 auto;animation:spin 0.8s linear infinite;"></div>
      <p style="margin-top:12px;color:var(--text-secondary);font-size:13px;">Analizando uso de apps...</p>
    </div>
  `;

  try {
    const result = await ShieldXNative.getUnusedApps({ days });

    if (!result.hasPermission) {
      content.innerHTML = `
        <div class="perm-needed">
          <div class="perm-needed-icon" style="display:flex;justify-content:center;"><span style="display:inline-flex;width:64px;height:64px;color:var(--neon-amber);">${icons.lock}</span></div>
          <div class="perm-needed-title">Permiso requerido</div>
          <div class="perm-needed-desc">
            Para detectar apps sin usar, ShieldX necesita acceso a las <strong>estadísticas de uso</strong> de tu dispositivo.
            <br><br>
            Este permiso solo permite <em>leer</em> cuándo fue la última vez que abriste cada app. No accedemos a datos personales.
          </div>
          <button class="btn btn-primary" id="btn-grant-perm" style="height:48px;font-size:14px;width:100%;">
            Abrir Ajustes de Acceso de Uso
          </button>
          <p style="font-size:12px;color:var(--text-muted);margin-top:12px;">
            Busca "ShieldX" en la lista y activa el acceso.
          </p>
        </div>
      `;
      content.querySelector('#btn-grant-perm').addEventListener('click', async () => {
        await ShieldXNative.openUsageAccessSettings();
      });
      return;
    }

    const apps = result.apps || [];

    if (apps.length === 0) {
      content.innerHTML = `
        <div class="unused-summary">
          <div class="count" style="color:var(--neon-green);">0</div>
          <div class="label">Todas las apps han sido usadas en los últimos ${days} días</div>
        </div>
          <div style="text-align:center;padding:24px;"><span style="display:inline-flex;width:40px;height:40px;color:var(--neon-green);">${icons.checkCircle}</span></div>
      `;
      return;
    }

    // Sort by size (largest first)
    apps.sort((a, b) => (b.sizeBytes || 0) - (a.sizeBytes || 0));

    let html = `
      <div class="unused-summary">
        <div class="count">${apps.length}</div>
        <div class="label">apps sin abrir en ${days} días</div>
        <div class="size">Ocupan ~${result.totalSizeMB} MB</div>
      </div>
    `;

    apps.forEach(app => {
      const lastUsedStr = app.lastUsed > 0
        ? new Date(app.lastUsed).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
        : 'Nunca abierta';
      const sizeStr = app.sizeMB && app.sizeMB !== 'N/A' ? `${app.sizeMB} MB` : '';
      const originBadge = app.isSystem
        ? '<span style="font-size:12px;padding:2px 6px;background:var(--bg-surface-2);border-radius:var(--radius-full);color:var(--text-muted);">SISTEMA</span>'
        : '';

      html += `
        <div class="unused-app" data-pkg="${esc(app.packageName)}">
          <div class="unused-app-icon"><span style="display:inline-flex;width:24px;height:24px;color:var(--text-secondary);">${icons.app}</span></div>
          <div class="unused-app-info">
            <div class="unused-app-name">${esc(app.appName)} ${originBadge}</div>
            <div class="unused-app-meta">Última vez: ${lastUsedStr}</div>
          </div>
          <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;">
            <div class="unused-app-size">${esc(sizeStr)}</div>
            ${!app.isSystem ? `<button class="btn btn-outline btn-sm btn-uninstall-unused" data-pkg="${esc(app.packageName)}" style="padding:4px 10px;font-size:12px;color:var(--neon-red);border-color:var(--neon-red-dim);">Desinstalar</button>` : ''}
          </div>
        </div>
      `;
    });

    content.innerHTML = html;

    // Wire up uninstall buttons
    content.querySelectorAll('.btn-uninstall-unused').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const pkg = btn.dataset.pkg;
        btn.textContent = 'Abriendo...';
        btn.disabled = true;
        const success = await ScannerService.uninstallApp(pkg);
        if (success) {
          const item = btn.closest('.unused-app');
          item.style.opacity = '0.4';
          btn.textContent = 'Desinstalando...';
        } else {
          btn.textContent = 'Error';
          setTimeout(() => { btn.textContent = 'Desinstalar'; btn.disabled = false; }, 2000);
        }
      });
    });

  } catch (e) {
    content.innerHTML = `
      <div class="state-panel error" role="alert">
        <div style="display:flex;justify-content:center;"><span style="display:inline-flex;width:32px;height:32px;color:var(--neon-red);">${icons.warning}</span></div>
        <p style="margin-top:8px;">Error al detectar apps sin usar</p>
        <p style="font-size:12px;color:var(--text-muted);margin-top:4px;">${esc(e.message)}</p>
      </div>
    `;
  }
}
