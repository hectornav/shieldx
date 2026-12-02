/* ═══════════════════════════════════════════════════════════════
   ShieldX — Settings Page
   ═══════════════════════════════════════════════════════════════ */

import { icons } from '../components/icons.js';
import { StorageService } from '../services/storage-service.js';

export function renderSettings() {
  const page = document.createElement('div');
  page.className = 'page page-content';
  page.id = 'page-settings';

  const settings = StorageService.getSettings();

  page.innerHTML = `
    <div class="settings-header">
      <h1 style="display:flex;align-items:center;gap:10px;"><span style="display:inline-flex;width:28px;height:28px;color:var(--brand)">${icons.settings}</span> Configuración</h1>
      <p>Personaliza ShieldX a tu medida</p>
    </div>

    <!-- Protection Settings -->
    <div class="settings-group">
      <div class="settings-group-title">Análisis de Apps</div>

      <div class="settings-item">
        <div class="settings-item-icon" style="background:var(--neon-cyan-dim);color:var(--neon-cyan);display:flex;align-items:center;justify-content:center;">${icons.shieldCheck}</div>
        <div class="settings-item-info">
          <div class="settings-item-title">Revisión Automática</div>
          <div class="settings-item-desc">Revisar origen de apps al instalar</div>
        </div>
        <div class="settings-item-action">
          <button class="toggle ${settings.autoScan ? 'active' : ''}" data-setting="autoScan" id="toggle-autoscan" role="switch" aria-checked="${settings.autoScan ? 'true' : 'false'}" aria-label="Revisión automática"></button>
        </div>
      </div>

      <div class="settings-item">
        <div class="settings-item-icon" style="background:var(--neon-green-dim);color:var(--neon-green);display:flex;align-items:center;justify-content:center;">${icons.info}</div>
        <div class="settings-item-info">
          <div class="settings-item-title">Notificaciones</div>
          <div class="settings-item-desc">Avisos de apps y actualizaciones</div>
        </div>
        <div class="settings-item-action">
          <button class="toggle ${settings.notifications ? 'active' : ''}" data-setting="notifications" id="toggle-notifications" role="switch" aria-checked="${settings.notifications ? 'true' : 'false'}" aria-label="Notificaciones"></button>
        </div>
      </div>

      <div class="settings-item">
        <div class="settings-item-icon" style="background:var(--neon-violet-dim);color:var(--neon-violet);display:flex;align-items:center;justify-content:center;">${icons.radar}</div>
        <div class="settings-item-info">
          <div class="settings-item-title">Revisión Detallada</div>
          <div class="settings-item-desc">Revisión completa de permisos de todas las apps (más lento)</div>
        </div>
        <div class="settings-item-action">
          <button class="toggle ${settings.deepScan ? 'active' : ''}" data-setting="deepScan" id="toggle-deepscan" role="switch" aria-checked="${settings.deepScan ? 'true' : 'false'}" aria-label="Revisión detallada"></button>
        </div>
      </div>
    </div>

    <!-- Scan Frequency -->
    <div class="settings-group">
      <div class="settings-group-title">Frecuencia de Análisis</div>

      <div class="settings-item" style="flex-direction:column;align-items:stretch;gap:12px;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${['manual', 'daily', 'weekly'].map(freq => {
            const labels = { manual: 'Manual', daily: 'Diario', weekly: 'Semanal' };
            const isActive = settings.scanFrequency === freq;
            return `
              <button class="freq-btn ${isActive ? 'active' : ''}" data-freq="${freq}" id="freq-${freq}" style="
                flex:1;
                padding:10px 16px;
                border-radius:var(--radius-full);
                border:1px solid ${isActive ? 'var(--neon-cyan)' : 'var(--border-subtle)'};
                background:${isActive ? 'var(--neon-cyan-dim)' : 'var(--bg-glass)'};
                color:${isActive ? 'var(--neon-cyan)' : 'var(--text-secondary)'};
                font-size:13px;
                font-weight:600;
                cursor:pointer;
                transition:var(--transition-smooth);
                font-family:var(--font-primary);
              ">${labels[freq]}</button>
            `;
          }).join('')}
        </div>
      </div>
    </div>

    <!-- Info -->
    <div class="settings-group">
      <div class="settings-group-title">Información</div>

      <div class="settings-item">
        <div class="settings-item-icon" style="background:var(--bg-glass);color:var(--neon-cyan);display:flex;align-items:center;justify-content:center;">${icons.barChart}</div>
        <div class="settings-item-info">
          <div class="settings-item-title">Estadísticas</div>
          <div class="settings-item-desc">${StorageService.getScanHistory().length} análisis realizados</div>
        </div>
      </div>

      <div class="settings-item">
        <div class="settings-item-icon" style="background:var(--bg-glass);color:var(--neon-amber);display:flex;align-items:center;justify-content:center;">${icons.info}</div>
        <div class="settings-item-info">
          <div class="settings-item-title">Versión del Analizador</div>
          <div class="settings-item-desc">v2026.05 · Origen y permisos</div>
        </div>
        <div class="settings-item-action">
          <span class="badge badge-safe">Actualizada</span>
        </div>
      </div>
    </div>

    <!-- Danger Zone -->
    <div class="danger-zone">
      <div class="danger-zone-title">Zona Avanzada</div>
      <div class="settings-item" style="background:transparent;border-color:var(--neon-red-dim);">
        <div class="settings-item-icon" style="background:var(--neon-red-dim);color:var(--neon-red);display:flex;align-items:center;justify-content:center;">${icons.trash}</div>
        <div class="settings-item-info">
          <div class="settings-item-title" style="color:var(--neon-red);">Borrar Todos los Datos</div>
          <div class="settings-item-desc">Eliminar historial, configuración y huellas</div>
        </div>
        <div class="settings-item-action">
          <button class="btn btn-danger btn-sm" id="btn-clear-data" style="padding:8px 14px;font-size:12px;">Borrar</button>
        </div>
      </div>
    </div>

    <!-- About / Acerca de -->
    <div class="settings-group" style="margin-top:24px;">
      <div class="settings-group-title">Acerca de</div>

      <div style="text-align:center;padding:28px 20px;background:var(--bg-surface);border:1px solid var(--border-subtle);border-radius:var(--radius-lg);">
        <div style="display:inline-flex;align-items:center;justify-content:center;width:72px;height:72px;border-radius:20px;background:var(--brand-soft);margin-bottom:16px;">
          <span style="display:inline-flex;width:40px;height:40px;color:var(--neon-cyan);">${icons.shield}</span>
        </div>
        <div class="app-name" style="font-family:var(--font-display);font-size:22px;font-weight:800;">Shield<span class="text-cyan">X</span></div>
        <div style="font-size:13px;color:var(--text-secondary);margin-top:4px;">Seguridad y cuidado de tu Android</div>
        <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">v1.0.0</div>

        <div style="width:60px;height:1px;background:var(--border-subtle);margin:20px auto;"></div>

        <div style="font-size:13px;font-weight:600;color:var(--text-primary);">Desarrollado por</div>
        <div style="font-family:var(--font-display);font-size:16px;font-weight:700;color:var(--neon-cyan);margin-top:6px;">Héctor Navarro Barboza</div>


        <div style="margin-top:16px;font-size:12px;color:var(--text-muted);">
          © 2025 Héctor Navarro Barboza. Todos los derechos reservados.
        </div>
      </div>
    </div>
  `;

  requestAnimationFrame(() => {
    // Toggle handlers
    page.querySelectorAll('.toggle').forEach(toggle => {
      toggle.addEventListener('click', () => {
        toggle.classList.toggle('active');
        toggle.setAttribute('aria-checked', String(toggle.classList.contains('active')));
        const key = toggle.dataset.setting;
        StorageService.updateSettings({ [key]: toggle.classList.contains('active') });
      });
    });

    // Frequency buttons
    page.querySelectorAll('.freq-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        page.querySelectorAll('.freq-btn').forEach(b => {
          b.classList.remove('active');
          b.style.borderColor = 'var(--border-subtle)';
          b.style.background = 'var(--bg-glass)';
          b.style.color = 'var(--text-secondary)';
        });
        btn.classList.add('active');
        btn.style.borderColor = 'var(--neon-cyan)';
        btn.style.background = 'var(--neon-cyan-dim)';
        btn.style.color = 'var(--neon-cyan)';
        StorageService.updateSettings({ scanFrequency: btn.dataset.freq });
      });
    });

    // Clear data
    page.querySelector('#btn-clear-data').addEventListener('click', () => {
      if (confirm('¿Estás seguro? Se eliminarán todos los datos de ShieldX.')) {
        localStorage.clear();
        location.reload();
      }
    });
  });

  return page;
}
