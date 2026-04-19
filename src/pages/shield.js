/* ═══════════════════════════════════════════════════════════════
   ShieldX — Shield (Anti-Clone Detection) Page
   ═══════════════════════════════════════════════════════════════ */

import { icons } from '../components/icons.js';
import { ShieldService } from '../services/shield-service.js';

export function renderShield() {
  const page = document.createElement('div');
  page.className = 'page page-content';
  page.id = 'page-shield';

  page.innerHTML = `
    <style>
      .shield-header {
        text-align: center;
        margin-bottom: 24px;
      }
      .shield-header h1 {
        font-family: var(--font-display);
        font-size: 24px;
        font-weight: 800;
      }
      .shield-header p {
        color: var(--text-secondary);
        font-size: 13px;
        margin-top: 4px;
      }
      .shield-visual {
        display: flex;
        flex-direction: column;
        align-items: center;
        margin: 24px 0;
      }
      .shield-icon-large {
        width: 100px;
        height: 100px;
        background: var(--neon-violet-dim);
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
      }
      .shield-icon-large svg {
        width: 48px;
        height: 48px;
        color: var(--neon-violet);
        filter: drop-shadow(0 0 12px var(--neon-violet-glow));
      }
      .shield-icon-large::before {
        content: '';
        position: absolute;
        inset: -6px;
        border: 2px solid var(--neon-violet-dim);
        border-radius: 50%;
        animation: shieldPulse 3s ease-in-out infinite;
      }
      @keyframes shieldPulse {
        0%, 100% { opacity: 0.3; transform: scale(1); }
        50% { opacity: 0.7; transform: scale(1.05); }
      }
      .shield-status-text {
        font-family: var(--font-display);
        font-size: 18px;
        font-weight: 700;
        margin-top: 16px;
        color: var(--neon-green);
      }
      .shield-status-desc {
        font-size: 13px;
        color: var(--text-secondary);
        margin-top: 4px;
        text-align: center;
      }
      .check-section {
        margin-top: 24px;
      }
      .check-item {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 16px;
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: var(--radius-md);
        margin-bottom: 10px;
        transition: var(--transition-smooth);
      }
      .check-item.running {
        border-color: var(--neon-cyan-dim);
      }
      .check-icon {
        width: 40px;
        height: 40px;
        border-radius: var(--radius-md);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 20px;
        flex-shrink: 0;
      }
      .check-info {
        flex: 1;
        min-width: 0;
      }
      .check-name {
        font-weight: 700;
        font-size: 14px;
      }
      .check-desc {
        font-size: 12px;
        color: var(--text-secondary);
        margin-top: 2px;
      }
      .check-status {
        flex-shrink: 0;
      }
      .check-badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 4px 10px;
        border-radius: var(--radius-full);
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
      }
      .check-badge.safe {
        background: var(--neon-green-dim);
        color: var(--neon-green);
      }
      .check-badge.warning {
        background: var(--neon-amber-dim);
        color: var(--neon-amber);
      }
      .check-badge.danger {
        background: var(--neon-red-dim);
        color: var(--neon-red);
      }
      .check-badge.info {
        background: var(--neon-cyan-dim);
        color: var(--neon-cyan);
      }
      .check-badge.pending {
        background: var(--bg-surface-2);
        color: var(--text-muted);
      }
      .fingerprint-section {
        margin-top: 28px;
      }
      .fp-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }
      .fp-item {
        padding: 14px;
        background: var(--bg-glass);
        border: 1px solid var(--border-subtle);
        border-radius: var(--radius-md);
      }
      .fp-label {
        font-size: 10px;
        font-weight: 600;
        color: var(--text-muted);
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      .fp-value {
        font-size: 13px;
        font-weight: 600;
        color: var(--text-primary);
        margin-top: 4px;
        word-break: break-all;
      }
      .sim-section {
        margin-top: 28px;
      }
      .sim-card {
        padding: 20px;
        background: linear-gradient(135deg, #1a1a2e, #16213e);
        border: 1px solid var(--neon-violet-dim);
        border-radius: var(--radius-lg);
        position: relative;
        overflow: hidden;
      }
      .sim-card::before {
        content: '';
        position: absolute;
        top: -50%;
        right: -50%;
        width: 100%;
        height: 100%;
        background: radial-gradient(circle, var(--neon-violet-dim) 0%, transparent 70%);
        opacity: 0.3;
      }
      .sim-card-content {
        position: relative;
        z-index: 1;
      }
      .sim-header {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 16px;
      }
      .sim-header-icon {
        font-size: 24px;
      }
      .sim-header-text {
        font-family: var(--font-display);
        font-size: 16px;
        font-weight: 700;
      }
      .sim-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
      }
      .sim-field {
        padding: 0;
      }
      .sim-field-label {
        font-size: 10px;
        color: var(--text-muted);
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      .sim-field-value {
        font-size: 13px;
        font-weight: 600;
        margin-top: 2px;
      }
      .network-section {
        margin-top: 28px;
      }
      .network-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }
      .spinner-small {
        width: 16px;
        height: 16px;
        border: 2px solid var(--bg-surface-2);
        border-top-color: var(--neon-cyan);
        border-radius: 50%;
        animation: spin 0.8s linear infinite;
        display: inline-block;
      }
    </style>

    <div class="shield-header">
      <h1>📱 Anti-Clonación</h1>
      <p>Protege tu identidad y detecta intentos de clonación</p>
    </div>

    <!-- Shield Visual -->
    <div class="shield-visual">
      <div class="shield-icon-large">
        ${icons.fingerprint}
      </div>
      <div class="shield-status-text" id="shield-status">Verificando...</div>
      <div class="shield-status-desc" id="shield-desc">Analizando seguridad del dispositivo</div>
    </div>

    <!-- Scan Button -->
    <div id="shield-btn-area">
      <button class="btn btn-primary btn-full" id="btn-shield-scan" style="height:56px;font-size:15px;background:linear-gradient(135deg, var(--neon-violet), #7C4DFF);">
        <span style="display:inline-flex;width:22px;height:22px;">${icons.scan}</span>
        Verificación Completa
      </button>
    </div>

    <!-- Security Checks -->
    <div class="check-section" id="check-section" style="display:none;"></div>

    <!-- SIM Info -->
    <div class="sim-section" id="sim-section" style="display:none;"></div>

    <!-- Device Fingerprint -->
    <div class="fingerprint-section" id="fp-section" style="display:none;"></div>

    <!-- Network -->
    <div class="network-section" id="network-section" style="display:none;"></div>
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
  const simSection = page.querySelector('#sim-section');
  const fpSection = page.querySelector('#fp-section');
  const networkSection = page.querySelector('#network-section');

  btnArea.style.display = 'none';
  statusEl.textContent = '🔍 Verificando...';
  statusEl.style.color = 'var(--neon-cyan)';
  descEl.textContent = 'Realizando comprobaciones de seguridad...';

  // 1. Security Checks
  checkSection.style.display = 'block';
  checkSection.innerHTML = `
    <div class="section-header">
      <h2 class="section-title">🔒 Comprobaciones de Seguridad</h2>
    </div>
    <div id="checks-list"></div>
  `;

  const checksList = page.querySelector('#checks-list');
  const secResults = await ShieldService.runSecurityChecks();

  // Render checks one by one with animation
  for (const check of secResults.checks) {
    const statusClass = check.status === 'safe' ? 'safe' : check.status === 'warning' ? 'warning' : check.status === 'danger' ? 'danger' : 'info';
    const statusLabel = check.status === 'safe' ? '✓ OK' : check.status === 'warning' ? '⚠ Aviso' : check.status === 'danger' ? '✗ Riesgo' : 'ℹ Info';

    const el = document.createElement('div');
    el.className = 'check-item';
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    // Map check IDs to clean SVG icons from our library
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
      <div class="check-icon" style="background:${iconColor}12;color:${iconColor};">
        <span style="display:inline-flex;width:20px;height:20px;">${svgIcon}</span>
      </div>
      <div class="check-info">
        <div class="check-name">${check.name}</div>
        <div class="check-desc">${check.detail}</div>
      </div>
      <div class="check-status" style="display:flex;align-items:center;gap:6px;">
        ${check.actionable ? `<button class="btn btn-outline btn-sm check-action-btn" data-action="${check.action}" style="padding:4px 10px;font-size:10px;">${check.actionLabel}</button>` : ''}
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

  // Wire up action buttons
  checksList.querySelectorAll('.check-action-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const action = btn.dataset.action;
      if (action === 'openDeveloperSettings') await ShieldService.openDeveloperSettings();
      else if (action === 'openSecuritySettings') await ShieldService.openSecuritySettings();
    });
  });

  // 2. SIM Info
  descEl.textContent = 'Verificando información SIM...';
  const simInfo = await ShieldService.checkSIM();
  
  simSection.style.display = 'block';
  simSection.innerHTML = `
    <div class="section-header" style="margin-bottom:16px;">
      <h2 class="section-title">📶 Información SIM</h2>
      ${simInfo.simChanged ? '<span class="badge badge-danger">⚠ Cambio detectado</span>' : '<span class="badge badge-safe">✓ Sin cambios</span>'}
    </div>
    <div class="sim-card">
      <div class="sim-card-content">
        <div class="sim-header">
          <div class="sim-header-icon">📱</div>
          <div class="sim-header-text">${simInfo.carrier}</div>
          <span class="badge badge-info" style="margin-left:auto;">${simInfo.networkType}</span>
        </div>
        <div class="sim-grid">
          <div class="sim-field">
            <div class="sim-field-label">Estado</div>
            <div class="sim-field-value text-green">${simInfo.simState}</div>
          </div>
          <div class="sim-field">
            <div class="sim-field-label">Tipo</div>
            <div class="sim-field-value">${simInfo.phoneType}</div>
          </div>
          <div class="sim-field">
            <div class="sim-field-label">País</div>
            <div class="sim-field-value">${simInfo.countryCode}</div>
          </div>
          <div class="sim-field">
            <div class="sim-field-label">Roaming</div>
            <div class="sim-field-value ${simInfo.isRoaming ? 'text-amber' : 'text-green'}">${simInfo.isRoaming ? 'Sí' : 'No'}</div>
          </div>
          <div class="sim-field">
            <div class="sim-field-label">Serial SIM</div>
            <div class="sim-field-value" style="font-family:var(--font-mono);font-size:11px;">${simInfo.simSerial}</div>
          </div>
          <div class="sim-field">
            <div class="sim-field-label">Subscriber ID</div>
            <div class="sim-field-value" style="font-family:var(--font-mono);font-size:11px;">${simInfo.subscriberId}</div>
          </div>
        </div>
      </div>
    </div>
  `;

  // 3. Device Fingerprint
  descEl.textContent = 'Generando huella del dispositivo...';
  const fp = await ShieldService.getDeviceFingerprint();

  fpSection.style.display = 'block';
  fpSection.innerHTML = `
    <div class="section-header" style="margin-bottom:16px;">
      <h2 class="section-title">🔑 Huella del Dispositivo</h2>
      ${fp.changed.length > 0 ? '<span class="badge badge-danger">⚠ Cambios</span>' : '<span class="badge badge-safe">✓ Consistente</span>'}
    </div>
    <div class="fp-grid">
      ${Object.entries(fp.current).filter(([k]) => !['timestamp', 'userAgent'].includes(k)).map(([key, value]) => {
        const labels = {
          model: 'Modelo', manufacturer: 'Fabricante', androidVersion: 'Android',
          buildId: 'ID Dispositivo', screenRes: 'Resolución', pixelRatio: 'Pixel Ratio',
          timezone: 'Zona Horaria', language: 'Idioma', cores: 'Núcleos CPU', memory: 'RAM (GB)',
          platform: 'Plataforma', isVirtual: 'Virtual', operatingSystem: 'Sistema',
        };
        const changed = fp.changed.some(c => c.key === key);
        return `
          <div class="fp-item" ${changed ? 'style="border-color:var(--neon-red-dim);"' : ''}>
            <div class="fp-label">${labels[key] || key}</div>
            <div class="fp-value" ${changed ? 'style="color:var(--neon-red);"' : ''}>${value}</div>
            ${changed ? '<div style="font-size:10px;color:var(--neon-red);margin-top:2px;">⚠ Cambió</div>' : ''}
          </div>
        `;
      }).join('')}
    </div>
  `;

  // 4. Network
  const network = await ShieldService.checkNetwork();
  networkSection.style.display = 'block';
  networkSection.innerHTML = `
    <div class="section-header" style="margin-bottom:16px;">
      <h2 class="section-title">🌐 Red</h2>
    </div>
    <div class="network-grid">
      <div class="fp-item">
        <div class="fp-label">Conexión</div>
        <div class="fp-value">${network.connectionType}</div>
      </div>
      <div class="fp-item">
        <div class="fp-label">Segura</div>
        <div class="fp-value ${network.isSecure ? 'text-green' : 'text-red'}">${network.isSecure ? 'Sí (HTTPS)' : 'No'}</div>
      </div>
      <div class="fp-item">
        <div class="fp-label">IP Pública</div>
        <div class="fp-value" style="font-family:var(--font-mono);font-size:11px;">${network.publicIP}</div>
      </div>
      <div class="fp-item">
        <div class="fp-label">DNS</div>
        <div class="fp-value" style="font-size:11px;">${network.dns}</div>
      </div>
      <div class="fp-item">
        <div class="fp-label">Proxy</div>
        <div class="fp-value text-green">${network.proxy ? 'Detectado ⚠' : 'No detectado'}</div>
      </div>
      <div class="fp-item">
        <div class="fp-label">VPN</div>
        <div class="fp-value">${network.vpn ? 'Activa' : 'No activa'}</div>
      </div>
    </div>
  `;

  // Final status
  const totalWarnings = secResults.warnings + (simInfo.simChanged ? 1 : 0) + fp.changed.length;
  if (totalWarnings === 0) {
    statusEl.textContent = '✅ Dispositivo Seguro';
    statusEl.style.color = 'var(--neon-green)';
    descEl.textContent = 'No se detectaron intentos de clonación ni amenazas';
  } else {
    statusEl.textContent = `⚠️ ${totalWarnings} Aviso(s)`;
    statusEl.style.color = 'var(--neon-amber)';
    descEl.textContent = 'Se encontraron algunos puntos a revisar';
  }
}
