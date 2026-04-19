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
    <style>
      .settings-header {
        margin-bottom: 24px;
      }
      .settings-header h1 {
        font-family: var(--font-display);
        font-size: 24px;
        font-weight: 800;
      }
      .settings-header p {
        color: var(--text-secondary);
        font-size: 13px;
        margin-top: 4px;
      }
      .settings-group {
        margin-bottom: 24px;
      }
      .settings-group-title {
        font-size: 12px;
        font-weight: 700;
        color: var(--neon-cyan);
        text-transform: uppercase;
        letter-spacing: 1px;
        margin-bottom: 12px;
        padding-left: 4px;
      }
      .settings-item {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 16px;
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: var(--radius-md);
        margin-bottom: 8px;
      }
      .settings-item-icon {
        width: 40px;
        height: 40px;
        border-radius: var(--radius-md);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 20px;
        flex-shrink: 0;
      }
      .settings-item-info {
        flex: 1;
        min-width: 0;
      }
      .settings-item-title {
        font-size: 14px;
        font-weight: 600;
      }
      .settings-item-desc {
        font-size: 12px;
        color: var(--text-secondary);
        margin-top: 2px;
      }
      .settings-item-action {
        flex-shrink: 0;
      }
      .app-info {
        text-align: center;
        padding: 32px;
        margin-top: 16px;
      }
      .app-logo {
        font-size: 48px;
        margin-bottom: 12px;
      }
      .app-name {
        font-family: var(--font-display);
        font-size: 20px;
        font-weight: 800;
      }
      .app-version {
        font-size: 12px;
        color: var(--text-muted);
        margin-top: 4px;
      }
      .danger-zone {
        margin-top: 32px;
        padding: 20px;
        border: 1px solid var(--neon-red-dim);
        border-radius: var(--radius-lg);
        background: rgba(255, 23, 68, 0.03);
      }
      .danger-zone-title {
        font-size: 14px;
        font-weight: 700;
        color: var(--neon-red);
        margin-bottom: 12px;
      }
    </style>

    <div class="settings-header">
      <h1>⚙️ Configuración</h1>
      <p>Personaliza ShieldX a tu medida</p>
    </div>

    <!-- Protection Settings -->
    <div class="settings-group">
      <div class="settings-group-title">Protección</div>
      
      <div class="settings-item">
        <div class="settings-item-icon" style="background:var(--neon-cyan-dim);">🛡️</div>
        <div class="settings-item-info">
          <div class="settings-item-title">Escaneo Automático</div>
          <div class="settings-item-desc">Escanear apps al instalar</div>
        </div>
        <div class="settings-item-action">
          <button class="toggle ${settings.autoScan ? 'active' : ''}" data-setting="autoScan" id="toggle-autoscan"></button>
        </div>
      </div>

      <div class="settings-item">
        <div class="settings-item-icon" style="background:var(--neon-green-dim);">🔔</div>
        <div class="settings-item-info">
          <div class="settings-item-title">Notificaciones</div>
          <div class="settings-item-desc">Alertas de amenazas y actualizaciones</div>
        </div>
        <div class="settings-item-action">
          <button class="toggle ${settings.notifications ? 'active' : ''}" data-setting="notifications" id="toggle-notifications"></button>
        </div>
      </div>

      <div class="settings-item">
        <div class="settings-item-icon" style="background:var(--neon-violet-dim);">🔬</div>
        <div class="settings-item-info">
          <div class="settings-item-title">Escaneo Profundo</div>
          <div class="settings-item-desc">Análisis más detallado (más lento)</div>
        </div>
        <div class="settings-item-action">
          <button class="toggle ${settings.deepScan ? 'active' : ''}" data-setting="deepScan" id="toggle-deepscan"></button>
        </div>
      </div>
    </div>

    <!-- Scan Frequency -->
    <div class="settings-group">
      <div class="settings-group-title">Frecuencia de Escaneo</div>
      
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
        <div class="settings-item-icon" style="background:var(--bg-glass);">📊</div>
        <div class="settings-item-info">
          <div class="settings-item-title">Estadísticas</div>
          <div class="settings-item-desc">${StorageService.getScanHistory().length} escaneos realizados</div>
        </div>
      </div>

      <div class="settings-item">
        <div class="settings-item-icon" style="background:var(--bg-glass);">🗃️</div>
        <div class="settings-item-info">
          <div class="settings-item-title">Base de Amenazas</div>
          <div class="settings-item-desc">v2025.04 · 15 firmas locales</div>
        </div>
        <div class="settings-item-action">
          <span class="badge badge-safe">Actualizada</span>
        </div>
      </div>
    </div>

    <!-- Danger Zone -->
    <div class="danger-zone">
      <div class="danger-zone-title">⚠️ Zona de Peligro</div>
      <div class="settings-item" style="background:transparent;border-color:var(--neon-red-dim);">
        <div class="settings-item-icon" style="background:var(--neon-red-dim);">🗑️</div>
        <div class="settings-item-info">
          <div class="settings-item-title" style="color:var(--neon-red);">Borrar Todos los Datos</div>
          <div class="settings-item-desc">Eliminar historial, configuración y huellas</div>
        </div>
        <div class="settings-item-action">
          <button class="btn btn-danger btn-sm" id="btn-clear-data" style="padding:8px 14px;font-size:10px;">Borrar</button>
        </div>
      </div>
    </div>

    <!-- About / Acerca de -->
    <div class="settings-group" style="margin-top:24px;">
      <div class="settings-group-title">Acerca de</div>

      <div style="text-align:center;padding:28px 20px;background:var(--bg-surface);border:1px solid var(--border-subtle);border-radius:var(--radius-lg);">
        <div style="display:inline-flex;align-items:center;justify-content:center;width:72px;height:72px;border-radius:20px;background:linear-gradient(135deg, var(--neon-cyan-dim), var(--neon-green-dim));margin-bottom:16px;">
          <span style="display:inline-flex;width:40px;height:40px;color:var(--neon-cyan);">${icons.shield}</span>
        </div>
        <div class="app-name" style="font-family:var(--font-display);font-size:22px;font-weight:800;">Shield<span class="text-cyan">X</span></div>
        <div style="font-size:13px;color:var(--text-secondary);margin-top:4px;">Seguridad Android</div>
        <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">v1.0.0</div>

        <div style="width:60px;height:1px;background:var(--border-subtle);margin:20px auto;"></div>

        <div style="font-size:13px;font-weight:600;color:var(--text-primary);">Desarrollado por</div>
        <div style="font-family:var(--font-display);font-size:16px;font-weight:700;color:var(--neon-cyan);margin-top:6px;">Héctor Navarro Barboza</div>
        
        <div style="margin-top:20px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
          <span style="padding:4px 12px;background:var(--bg-glass);border:1px solid var(--border-subtle);border-radius:var(--radius-full);font-size:10px;color:var(--text-secondary);">Capacitor 7</span>
          <span style="padding:4px 12px;background:var(--bg-glass);border:1px solid var(--border-subtle);border-radius:var(--radius-full);font-size:10px;color:var(--text-secondary);">Android SDK 35</span>
          <span style="padding:4px 12px;background:var(--bg-glass);border:1px solid var(--border-subtle);border-radius:var(--radius-full);font-size:10px;color:var(--text-secondary);">Vite 8</span>
        </div>

        <div style="margin-top:16px;font-size:11px;color:var(--text-muted);">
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
