/* ═══════════════════════════════════════════════════════════════
   ShieldX — Device Verification Page
   Shows REAL device configuration checks and network status.
   ═══════════════════════════════════════════════════════════════ */

import { icons } from '../components/icons.js';
import { esc } from '../services/engine-service.js';
import { ShieldService } from '../services/shield-service.js';

export function renderShield() {
  const page = document.createElement('div');
  page.className = 'page page-content';
  page.id = 'page-shield';

  page.innerHTML = `
    <div class="shield-header">
      <h1 style="display:flex;align-items:center;justify-content:flex-start;gap:10px;"><span style="display:inline-flex;width:28px;height:28px;color:var(--brand)">${icons.settings}</span> Verificar dispositivo</h1>
      <p>Comprueba la configuración del sistema de tu Android</p>
    </div>

    <!-- Shield Visual -->
    <div class="shield-visual">
      <div class="shield-icon-large">
        ${icons.settings}
      </div>
      <div class="shield-status-text" id="shield-status">Listo para verificar</div>
      <div class="shield-status-desc" id="shield-desc">Revisaremos ajustes reales de tu dispositivo</div>
    </div>

    <!-- Scan Button -->
    <div id="shield-btn-area">
      <button class="btn btn-primary btn-full" id="btn-shield-scan" style="height:56px;font-size:15px;">
        <span style="display:inline-flex;width:22px;height:22px;">${icons.scan}</span>
        Verificar Configuración
      </button>
    </div>

    <!-- Security Checks -->
    <div class="check-section" id="check-section" style="display:none;"></div>

    <!-- Device Fingerprint -->
    <div class="fingerprint-section" id="fp-section" style="display:none;"></div>

    <!-- Network -->
    <div class="network-section" id="network-section" style="display:none;"></div>

    <!-- Disclaimer -->
    <div class="info-disclaimer" id="shield-disclaimer" style="display:none;">
      Esta verificación lee la <strong>configuración del sistema</strong> de tu dispositivo Android
      (bloqueo de pantalla, opciones de desarrollador, cifrado, parches del sistema)
      mediante APIs nativas. Los datos se procesan localmente.
    </div>
  `;

  requestAnimationFrame(() => {
    const btn = page.querySelector('#btn-shield-scan');
    btn.addEventListener('click', () => runShieldScan(page));
  });

  return page;
}

async function runShieldScan(page) {
  const btnArea = page.querySelector('#shield-btn-area');
  const statusEl = page.querySelector('#shield-status');
  const descEl = page.querySelector('#shield-desc');
  const checkSection = page.querySelector('#check-section');
  const fpSection = page.querySelector('#fp-section');
  const networkSection = page.querySelector('#network-section');
  const disclaimer = page.querySelector('#shield-disclaimer');

  btnArea.style.display = 'none';
  statusEl.textContent = 'Verificando...';
  statusEl.style.color = 'var(--neon-cyan)';
  descEl.textContent = 'Leyendo configuración del dispositivo...';

  // 1. Device Checks (all REAL via native Android APIs)
  checkSection.style.display = 'block';
  checkSection.innerHTML = `
    <div class="section-header">
      <h2 class="section-title" style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;width:20px;height:20px">${icons.lock}</span> Configuración del Sistema</h2>
      <p style="font-size:12px;color:var(--text-muted);margin-top:4px;">Ajustes de seguridad de tu dispositivo</p>
    </div>
    <div id="checks-list"></div>
  `;

  const checksList = page.querySelector('#checks-list');
  const secResults = await ShieldService.runDeviceChecks();

  // Render checks one by one with animation
  for (const check of secResults.checks) {
    const statusClass = check.status === 'safe' ? 'safe' : check.status === 'warning' ? 'warning' : check.status === 'danger' ? 'danger' : 'info';
    const svgTick = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:10px;height:10px;display:inline-block;vertical-align:-1px;"><polyline points="20 6 9 17 4 12"/></svg>`;
    const svgWarn = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:10px;height:10px;display:inline-block;vertical-align:-1px;"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><circle cx="12" cy="17" r="0.5" fill="currentColor"/></svg>`;
    const svgX = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:10px;height:10px;display:inline-block;vertical-align:-1px;"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
    const statusLabel = check.status === 'safe' ? `${svgTick} OK` : check.status === 'warning' ? `${svgWarn} Aviso` : check.status === 'danger' ? `${svgX} Riesgo` : 'Info';

    const el = document.createElement('div');
    el.className = 'check-item';
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';

    const checkIconMap = {
      lock_screen: icons.lock,
      developer: icons.settings,
      usb_debug: icons.cpu,
      unknown_sources: icons.download,
      encryption: icons.shield,
      patch: icons.refresh,
      emulator: icons.phone,
      native: icons.info,
      network: icons.wifi,
      secure_context: icons.shieldCheck,
    };
    const statusColors = {
      safe: 'var(--neon-green)',
      warning: 'var(--neon-amber)',
      danger: 'var(--neon-red)',
      info: 'var(--neon-cyan)',
    };
    const iconColor = statusColors[check.status] || 'var(--neon-cyan)';
    const svgIcon = checkIconMap[check.id] || icons.info;

    el.innerHTML = `
      <div class="check-icon" style="background:var(--bg-surface-2);color:${iconColor};">
        <span style="display:inline-flex;width:20px;height:20px;">${svgIcon}</span>
      </div>
      <div class="check-info">
        <div class="check-name">${esc(check.name)}</div>
        <div class="check-desc">${esc(check.detail)}</div>
      </div>
      <div class="check-status" style="display:flex;align-items:center;gap:6px;">
        ${check.actionable ? `<button class="btn btn-outline btn-sm check-action-btn" data-action="${check.action}" style="padding:4px 10px;font-size:12px;">${check.actionLabel}</button>` : ''}
        <span class="check-badge ${statusClass}">${statusLabel}</span>
      </div>
    `;
    checksList.appendChild(el);

    requestAnimationFrame(() => {
      el.style.transition = 'all 0.3s ease';
      el.style.opacity = '1';
      el.style.transform = 'translateY(0)';
    });

    await new Promise(r => setTimeout(r, 100));
  }

  // Wire up action buttons (open real Android settings)
  checksList.querySelectorAll('.check-action-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const action = btn.dataset.action;
      if (action === 'openDeveloperSettings') await ShieldService.openDeveloperSettings();
      else if (action === 'openSystemSettings') await ShieldService.openSystemSettings();
    });
  });

  // 2. Device Fingerprint (REAL — compares hardware identity)
  descEl.textContent = 'Verificando identidad del dispositivo...';
  const fp = await ShieldService.getDeviceFingerprint();

  fpSection.style.display = 'block';
  fpSection.innerHTML = `
    <div class="section-header" style="margin-bottom:16px;">
      <h2 class="section-title" style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;width:20px;height:20px">${icons.fingerprint}</span> Identidad del Dispositivo</h2>
      ${fp.changed.length > 0 ? '<span class="badge badge-danger">Cambios detectados</span>' : fp.stored ? `<span class="badge badge-safe"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:10px;height:10px;display:inline-block;vertical-align:-1px;"><polyline points="20 6 9 17 4 12"/></svg> Consistente</span>` : '<span class="badge badge-info">Primera verificación</span>'}
    </div>
    <p style="font-size:12px;color:var(--text-muted);margin-bottom:12px;">
      ${fp.stored
        ? 'Comparamos el hardware actual con la primera verificación para detectar si la app fue movida a otro dispositivo.'
        : 'Esta es la primera vez que verificamos este dispositivo. Los datos se guardan localmente para futuras comparaciones.'}
    </p>
    <div class="fp-grid">
      ${Object.entries(fp.current).filter(([k]) => !['timestamp', 'userAgent'].includes(k)).map(([key, value]) => {
        const labels = {
          model: 'Modelo', manufacturer: 'Fabricante', androidVersion: 'Android',
          buildId: 'ID Dispositivo', screenRes: 'Resolución', pixelRatio: 'Pixel Ratio',
          timezone: 'Zona Horaria', language: 'Idioma', cores: 'Núcleos CPU', memory: 'RAM',
          platform: 'Plataforma', isVirtual: 'Virtual', operatingSystem: 'Sistema',
        };
        const changed = fp.changed.some(c => c.key === key);
        return `
          <div class="fp-item" ${changed ? 'style="border-color:var(--neon-red-dim);"' : ''}>
            <div class="fp-label">${labels[key] || key}</div>
            <div class="fp-value" ${changed ? 'style="color:var(--neon-red);"' : ''}>${esc(value)}</div>
            ${changed ? '<div style="font-size:12px;color:var(--neon-red);margin-top:2px;">Cambió desde la última verificación</div>' : ''}
          </div>
        `;
      }).join('')}
    </div>
  `;

  // 3. Network (REAL — public IP + DNS)
  descEl.textContent = 'Verificando red...';
  const network = await ShieldService.checkNetwork();
  networkSection.style.display = 'block';
  networkSection.innerHTML = `
    <div class="section-header" style="margin-bottom:16px;">
      <h2 class="section-title" style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;width:20px;height:20px">${icons.globe}</span> Red</h2>
    </div>
    <div class="network-grid">
      <div class="fp-item">
        <div class="fp-label">Conexión</div>
        <div class="fp-value">${network.connectionType}</div>
      </div>
      <div class="fp-item">
        <div class="fp-label">Contexto Seguro</div>
        <div class="fp-value ${network.isSecure ? 'text-green' : 'text-red'}">${network.isSecure ? 'Sí (HTTPS)' : 'No'}</div>
      </div>
      <div class="fp-item">
        <div class="fp-label">IP Pública</div>
        <div class="fp-value" style="font-family:var(--font-mono);font-size:12px;">${esc(network.publicIP)}</div>
      </div>
      <div class="fp-item">
        <div class="fp-label">DNS</div>
        <div class="fp-value" style="font-size:12px;">${esc(network.dns)}</div>
      </div>
    </div>
  `;

  // Show disclaimer
  disclaimer.style.display = 'block';

  // Final status
  const totalWarnings = secResults.warnings + secResults.dangers + (fp.changed.length > 0 ? 1 : 0);
  if (totalWarnings === 0) {
    statusEl.textContent = 'Configuración Verificada';
    statusEl.style.color = 'var(--neon-green)';
    descEl.textContent = 'Los ajustes de tu dispositivo están correctos';
  } else if (secResults.dangers > 0) {
    statusEl.textContent = `${totalWarnings} punto(s) a corregir`;
    statusEl.style.color = 'var(--neon-red)';
    descEl.textContent = 'Hay ajustes del dispositivo que deberías revisar';
  } else {
    statusEl.textContent = `${totalWarnings} sugerencia(s)`;
    statusEl.style.color = 'var(--neon-amber)';
    descEl.textContent = 'Algunos ajustes podrían mejorarse';
  }
}
