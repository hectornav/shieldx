/* ═══════════════════════════════════════════════════════════════
   ShieldX — Protección
   Tiempo real, filtro de red, detector de estafas, accesos
   especiales, asistente IA local, base de amenazas y registro.
   ═══════════════════════════════════════════════════════════════ */

import { icons } from '../components/icons.js';
import { EngineService, esc, isNative } from '../services/engine-service.js';

const fmtTime = ts => new Date(ts).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const fmtMB = b => b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`;
const SEVERITY = {
  danger: { color: 'var(--neon-red)', bg: 'var(--neon-red-dim)' },
  warning: { color: 'var(--neon-amber)', bg: 'var(--neon-amber-dim)' },
  info: { color: 'var(--neon-cyan)', bg: 'var(--neon-cyan-dim)' },
};

export function renderProtection() {
  const page = document.createElement('div');
  page.className = 'page page-content';
  page.id = 'page-protection';
  page.innerHTML = `
    <div class="pr-header">
      <h1 style="display:flex;align-items:center;justify-content:flex-start;gap:10px;"><span style="display:inline-flex;width:28px;height:28px;color:var(--brand)">${icons.shield}</span> Protección</h1>
      <p>Vigilancia continua, todo procesado en tu móvil</p>
    </div>
    <div id="pr-body"><div class="state-panel" role="status"><div class="loading-spinner" aria-hidden="true"></div><h2>Preparando la protección</h2><p>Consultando el estado y los permisos del dispositivo…</p></div></div>
  `;

  if (!isNative()) {
    page.querySelector('#pr-body').innerHTML = `<div class="state-panel"><span class="state-icon">${icons.phone}</span><h2>Protección en tu Android</h2><p>Instala y abre ShieldX en tu móvil para configurar la vigilancia de apps, el filtro de red y la detección de estafas.</p></div>`;
    return page;
  }

  const state = { status: null, timer: null };
  requestAnimationFrame(() => load(page, state));
  return page;
}

async function load(page, state) {
  const body = page.querySelector('#pr-body');
  try {
    const [status, access, engine, llm] = await Promise.all([
      EngineService.getProtectionStatus(),
      EngineService.getSpecialAccess(),
      EngineService.getEngineInfo(),
      EngineService.llmStatus(),
    ]);
    state.status = status;
    body.innerHTML = renderBody(status, access, engine, llm);
    wire(page, state);
    refreshEvents(page);
    refreshNetwork(page);
    clearInterval(state.timer);
    state.timer = setInterval(() => {
      if (!document.body.contains(page)) { clearInterval(state.timer); return; }
      refreshNetwork(page);
      refreshLlm(page);
    }, 3000);
  } catch (e) {
    body.innerHTML = `<div class="state-panel error" role="alert"><span class="state-icon">${icons.warning}</span><h2>No se pudo cargar la protección</h2><p>${esc(e.message)}</p><p>Vuelve a abrir esta pantalla para intentarlo de nuevo.</p></div>`;
  }
}

function toggleRow({ id, icon, color, title, desc, active, extra = '' }) {
  return `
    <div class="pr-row">
      <div class="pr-icon" style="background:var(--neon-${color}-dim);color:var(--neon-${color});"><span>${icon}</span></div>
      <div class="pr-info">
        <div class="pr-title">${title}</div>
        <div class="pr-desc">${desc}</div>
        ${extra}
      </div>
      <button class="toggle ${active ? 'active' : ''}" id="${id}" role="switch" aria-checked="${active ? 'true' : 'false'}" aria-label="${title}"></button>
    </div>`;
}

function renderBody(status, access, engine, llm) {
  const guardExtra = [
    !status.usageAccess ? `<div class="pr-warn">Sin «Acceso de uso» no se puede saber qué app usa la cámara/micrófono.</div><button class="pr-link" data-screen="usageAccess">Conceder acceso de uso →</button>` : '',
    !status.notificationsAllowed ? `<div class="pr-warn">Las notificaciones están desactivadas: no verás las alertas.</div><button class="pr-link" id="pr-notif-perm">Permitir notificaciones →</button>` : '',
  ].join('');
  const vpnExtra = status.privateDnsBypass
    ? `<div class="pr-warn">Tienes «DNS privado» con un proveedor fijo: Android lo usa en lugar de este filtro. Ponlo en «Automático» para activarlo.</div><button class="pr-link" data-screen="privateDns">Abrir ajustes de red →</button>`
    : '';

  return `
    <div class="pr-section">
      <div class="section-header"><h2 class="section-title">En tiempo real</h2></div>
      ${toggleRow({ id: 'tg-guard', icon: icons.radar, color: 'green', title: 'Protección en tiempo real',
        desc: 'Analiza cada app al instalarse y avisa si se usa la cámara o el micrófono con la pantalla apagada o si una app obtiene accesibilidad.',
        active: status.guardEnabled, extra: guardExtra })}
      ${toggleRow({ id: 'tg-vpn', icon: icons.globe, color: 'cyan', title: 'Filtro de red',
        desc: 'VPN local que sólo revisa las consultas DNS: bloquea webs de phishing y servidores espía y te muestra a qué se conecta cada app. No envía tu tráfico a ningún servidor.',
        active: status.vpnEnabled, extra: vpnExtra })}
      ${toggleRow({ id: 'tg-scam', icon: icons.warning, color: 'amber', title: 'Detector de estafas',
        desc: 'Revisa los SMS y mensajes que llegan como notificación y avisa de smishing y timos. El texto no se guarda ni sale del móvil.',
        active: status.scamFilterEnabled })}
    </div>

    <div class="pr-section" id="pr-net-section" style="${status.vpnEnabled ? '' : 'display:none'}">
      <div class="section-header"><h2 class="section-title">Actividad de red</h2></div>
      <div class="pr-stats">
        <div class="pr-stat"><b id="net-total">0</b><span>Consultas</span></div>
        <div class="pr-stat"><b id="net-blocked" class="text-red">0</b><span>Bloqueadas</span></div>
        <div class="pr-stat"><b id="net-apps">0</b><span>Apps</span></div>
      </div>
      <div class="card pr-list" id="net-apps-list"><div class="text-muted">Aún no hay actividad de red. Las consultas aparecerán aquí cuando tus apps se conecten.</div></div>
    </div>

    <div class="pr-section">
      <div class="section-header"><h2 class="section-title">Comprobar un mensaje</h2></div>
      <div class="card">
        <label class="field-label" for="msg-input">Mensaje sospechoso</label>
        <textarea class="pr-textarea" id="msg-input" aria-describedby="msg-privacy" placeholder="Pega aquí un SMS, WhatsApp o email sospechoso…"></textarea>
        <p class="field-hint" id="msg-privacy">El análisis se realiza en tu móvil. El texto no se guarda.</p>
        <div class="pr-btns">
          <button class="btn btn-primary" id="btn-msg-check">Analizar</button>
          <button class="btn btn-outline" id="btn-msg-ai" ${llm.active ? '' : 'disabled'}>Explicar con IA</button>
        </div>
        <div class="pr-result" id="msg-result" role="status"></div>
        <div class="pr-ai" id="msg-ai"></div>
      </div>
    </div>

    <div class="pr-section">
      <div class="section-header"><h2 class="section-title">Accesos especiales activos</h2></div>
      <p class="text-sm text-muted mb-sm">Estos permisos dan control total. Si no reconoces alguna app, quítaselo.</p>
      ${accessGroup('Accesibilidad (lee la pantalla y pulsa por ti)', access.accessibility, 'accessibility')}
      ${accessGroup('Administradores del dispositivo (impiden desinstalar)', access.deviceAdmins, 'deviceAdmin')}
      ${accessGroup('Leen tus notificaciones', access.notificationListeners, 'notificationListeners')}
    </div>

    <div class="pr-section">
      <div class="section-header"><h2 class="section-title">Asistente IA local</h2></div>
      <div class="card" id="llm-card">${renderLlm(llm)}</div>
    </div>

    <div class="pr-section">
      <div class="section-header"><h2 class="section-title">Base de amenazas</h2></div>
      <div class="card pr-list">
        <div class="pr-list-item"><span>Versión</span><span class="pr-mono" id="db-version">${esc(engine.dbVersion)}</span></div>
        <div class="pr-list-item"><span>Paquetes y certificados maliciosos</span><span>${engine.knownPackages} · ${engine.knownCertificates}</span></div>
        <div class="pr-list-item"><span>Hashes de APK</span><span>${engine.knownApkHashes}</span></div>
        <div class="pr-list-item"><span>Modelo de IA</span><span class="pr-mono">${esc(engine.modelVersion)}</span></div>
        <div class="pr-list-item"><span>Última comprobación</span><span>${engine.dbCheckedAt ? fmtTime(engine.dbCheckedAt) : 'Nunca'}</span></div>
        <div class="pr-btns"><button class="btn btn-outline" id="btn-db-update">Buscar actualización</button></div>
        <div class="pr-desc" id="db-update-result" role="status"></div>
      </div>
    </div>

    <div class="pr-section">
      <div class="section-header" style="display:flex;justify-content:space-between;align-items:center;">
        <h2 class="section-title">Registro</h2>
        <button class="pr-link" id="btn-events-clear" style="margin:0;">Borrar</button>
      </div>
      <div class="card" id="events-list"><div class="text-muted text-sm" role="status">Cargando el registro de protección…</div></div>
    </div>
  `;
}

function accessGroup(title, apps, screen) {
  const user = apps.filter(a => !a.isSystem);
  return `
    <div class="card" style="margin-bottom:8px;">
      <div class="pr-title" style="font-size:13px;">${title}</div>
      ${user.length === 0
        ? `<div class="pr-desc">Ninguna app de terceros</div>`
        : user.map(a => `<div class="pr-list-item"><div style="min-width:0"><div>${esc(a.appName)}</div><div class="pr-mono">${esc(a.packageName)}</div></div>
            <button class="btn btn-outline btn-sm" data-screen="${screen}" data-pkg="${esc(a.packageName)}" style="padding:6px 10px;font-size:12px;">Quitar</button></div>`).join('')}
    </div>`;
}

function renderLlm(llm) {
  const dl = llm.download;
  const downloading = dl && (dl.state === 'running' || dl.state === 'paused');
  const models = llm.models.map(m => {
    const isActive = llm.active === m.id;
    let action;
    if (downloading && dl.model === m.id) {
      const pct = dl.total > 0 ? Math.round(dl.downloaded * 100 / dl.total) : 0;
      action = `<div class="progress-bar progress-cyan" style="margin-top:8px;"><div class="progress-fill" style="width:${pct}%"></div></div>
        <div class="pr-desc">${dl.state === 'paused' ? 'En pausa (esperando Wi-Fi)' : `Descargando… ${pct}%`} · <button class="pr-link" id="btn-llm-cancel" style="margin:0">Cancelar</button></div>`;
    } else if (m.installed) {
      action = `<div class="pr-btns">
        ${isActive ? `<span class="badge badge-safe">En uso</span>` : `<button class="btn btn-outline btn-sm" data-llm-use="${m.id}">Usar</button>`}
        <button class="btn btn-outline btn-sm" data-llm-del="${m.id}" style="color:var(--neon-red)">Borrar</button></div>`;
    } else {
      action = `<div class="pr-btns"><button class="btn btn-outline btn-sm" data-llm-dl="${m.id}" ${downloading ? 'disabled' : ''}>Descargar ${fmtMB(m.sizeBytes)}</button></div>`;
    }
    return `<div class="pr-model"><div class="pr-title" style="font-size:13px;">${esc(m.name)}</div>
      <div class="pr-desc">${fmtMB(m.sizeBytes)} · licencia ${esc(m.license)}</div>${action}</div>`;
  }).join('');

  return `
    <div class="pr-desc" style="margin-bottom:10px;">Un modelo de lenguaje que funciona sin internet en tu móvil. Explica por qué una app o un mensaje es peligroso y responde dudas de seguridad. La detección no depende de él.</div>
    ${llm.lowRam ? `<div class="pr-warn" style="margin-bottom:8px;">Tu móvil tiene ${fmtMB(llm.deviceRamBytes)} de RAM: usa el modelo pequeño.</div>` : ''}
    ${dl?.state === 'failed' ? `<div class="pr-warn" style="margin-bottom:8px;">La última descarga falló. Inténtalo de nuevo con Wi-Fi.</div>` : ''}
    ${models}
    <div class="pr-desc">La descarga sólo se hace con Wi-Fi. Espacio libre: ${fmtMB(llm.freeBytes)}</div>
    ${llm.active ? `
      <label class="field-label" for="ask-input">Tu pregunta</label>
      <textarea class="pr-textarea" id="ask-input" style="margin-top:12px;min-height:64px;" placeholder="Pregunta algo: «¿Es seguro instalar APKs de Telegram?»"></textarea>
      <div class="pr-btns"><button class="btn btn-primary" id="btn-ask">Preguntar</button></div>
      <div class="pr-ai" id="ask-answer"></div>` : ''}
  `;
}

// ══════════════════════════════════════
//  Eventos
// ══════════════════════════════════════
function wire(page, state) {
  page.querySelectorAll('[data-screen]').forEach(b => b.addEventListener('click', () =>
    EngineService.openSystemScreen(b.dataset.screen, b.dataset.pkg)));

  page.querySelector('#pr-notif-perm')?.addEventListener('click', async () => {
    await EngineService.requestNotificationPermission();
    load(page, state);
  });

  page.querySelector('#tg-guard').addEventListener('click', async e => {
    const btn = e.currentTarget;
    const on = !btn.classList.contains('active');
    try {
      if (on) await EngineService.requestNotificationPermission();
      await EngineService.setGuardEnabled(on);
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-checked', String(on));
    } catch (err) {
      alert(err.message);
    }
  });

  page.querySelector('#tg-vpn').addEventListener('click', async e => {
    const btn = e.currentTarget;
    const on = !btn.classList.contains('active');
    if (on) {
      const ok = confirm('ShieldX creará una VPN LOCAL en tu móvil.\n\n'
        + '• Sólo revisa los nombres de las webs a las que se conectan tus apps (consultas DNS) para bloquear phishing y servidores espía.\n'
        + '• Tu tráfico NO se envía a ningún servidor de ShieldX y no se guarda el historial.\n'
        + '• Android mostrará una llave en la barra de estado.\n\n¿Activar el filtro de red?');
      if (!ok) return;
      const r = await EngineService.startVpn();
      if (!r.started) return;
    } else {
      await EngineService.stopVpn();
    }
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-checked', String(on));
    page.querySelector('#pr-net-section').style.display = on ? '' : 'none';
  });

  // El acceso a notificaciones sólo lo puede conceder el usuario en Ajustes
  page.querySelector('#tg-scam').addEventListener('click', () => {
    const on = !page.querySelector('#tg-scam').classList.contains('active');
    if (on && !confirm('Para detectar estafas, ShieldX necesita leer el texto de las notificaciones de tus apps de mensajería.\n\n'
      + '• El análisis se hace en el móvil; el texto no se guarda ni se envía a ningún sitio.\n'
      + '• Sólo se registra el veredicto (estafa / sospechoso) y el remitente.\n\n'
      + 'En la siguiente pantalla activa «ShieldX · detector de estafas».')) return;
    EngineService.openSystemScreen('notificationListeners');
    const onBack = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', onBack);
      if (document.body.contains(page)) load(page, state);
    };
    document.addEventListener('visibilitychange', onBack);
  });

  // Comprobar mensaje
  let lastAnalysis = null;
  page.querySelector('#btn-msg-check').addEventListener('click', async () => {
    const text = page.querySelector('#msg-input').value.trim();
    const out = page.querySelector('#msg-result');
    if (!text) return;
    lastAnalysis = await EngineService.analyzeMessage(text);
    const v = {
      scam: { t: 'Es muy probable que sea una ESTAFA', c: 'danger' },
      suspicious: { t: 'Mensaje sospechoso', c: 'warning' },
      safe: { t: 'No se ven señales de estafa', c: 'info' },
    }[lastAnalysis.verdict];
    const sev = SEVERITY[v.c];
    out.style.background = sev.bg;
    out.innerHTML = `<div style="font-weight:800;color:${sev.color}">${v.t} · ${lastAnalysis.score}/100</div>
      ${lastAnalysis.reasons.length ? `<ul style="margin:6px 0 0;padding-left:18px;">${lastAnalysis.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
      ${lastAnalysis.verdict !== 'safe' ? `<div style="margin-top:6px;">No pulses los enlaces, no llames a números del mensaje y no compartas códigos.</div>` : ''}`;
    out.classList.add('visible');
  });
  page.querySelector('#btn-msg-ai').addEventListener('click', async e => {
    const text = page.querySelector('#msg-input').value.trim();
    if (!text) return;
    if (!lastAnalysis) lastAnalysis = await EngineService.analyzeMessage(text);
    streamInto(page.querySelector('#msg-ai'), e.currentTarget, { kind: 'message', text, analysis: lastAnalysis });
  });

  wireLlm(page, state);

  page.querySelector('#btn-db-update').addEventListener('click', async e => {
    const btn = e.currentTarget;
    const out = page.querySelector('#db-update-result');
    btn.disabled = true;
    btn.textContent = 'Comprobando…';
    const r = await EngineService.updateThreatDb();
    out.textContent = r.error ? `Error: ${r.error}` : r.updated ? `Actualizada a ${r.version}` : 'Ya tienes la última versión';
    if (r.updated) page.querySelector('#db-version').textContent = r.version;
    btn.disabled = false;
    btn.textContent = 'Buscar actualización';
  });

  page.querySelector('#btn-events-clear').addEventListener('click', async () => {
    await EngineService.clearEvents();
    refreshEvents(page);
  });
}

function wireLlm(page, state) {
  const card = page.querySelector('#llm-card');
  card.querySelectorAll('[data-llm-dl]').forEach(b => b.addEventListener('click', async () => {
    try {
      await EngineService.llmDownload(b.dataset.llmDl);
      refreshLlm(page, true);
    } catch (e) {
      alert(e.message);
    }
  }));
  card.querySelectorAll('[data-llm-use]').forEach(b => b.addEventListener('click', async () => {
    await EngineService.llmSetActive(b.dataset.llmUse);
    refreshLlm(page, true);
  }));
  card.querySelectorAll('[data-llm-del]').forEach(b => b.addEventListener('click', async () => {
    if (!confirm('¿Borrar este modelo del dispositivo?')) return;
    await EngineService.llmDelete(b.dataset.llmDel);
    refreshLlm(page, true);
  }));
  card.querySelector('#btn-llm-cancel')?.addEventListener('click', async () => {
    await EngineService.llmCancelDownload();
    refreshLlm(page, true);
  });
  card.querySelector('#btn-ask')?.addEventListener('click', e => {
    const q = card.querySelector('#ask-input').value.trim();
    if (q) streamInto(card.querySelector('#ask-answer'), e.currentTarget, { kind: 'ask', question: q });
  });
  state.llmKey = null;
}

async function streamInto(box, btn, req) {
  box.classList.add('visible');
  box.textContent = 'Pensando… (la primera vez tarda unos segundos en cargar el modelo)';
  btn.disabled = true;
  try {
    await EngineService.llmGenerate(req, text => { if (text) box.textContent = text; });
  } catch (e) {
    box.textContent = e.message;
  } finally {
    btn.disabled = false;
  }
}

// ══════════════════════════════════════
//  Refrescos periódicos
// ══════════════════════════════════════
let lastLlmKey = '';

async function refreshLlm(page, force = false) {
  const card = page.querySelector('#llm-card');
  if (!card) return;
  // No repintar mientras se escribe o se genera una respuesta
  if (!force && (card.contains(document.activeElement) || card.querySelector('#btn-ask:disabled'))) return;
  const llm = await EngineService.llmStatus().catch(() => null);
  if (!llm) return;
  const key = JSON.stringify([llm.active, llm.download, llm.models.map(m => m.installed)]);
  if (!force && key === lastLlmKey) return;
  lastLlmKey = key;
  card.innerHTML = renderLlm(llm);
  wireLlm(page, {});
  page.querySelector('#btn-msg-ai').disabled = !llm.active;
}

async function refreshNetwork(page) {
  const section = page.querySelector('#pr-net-section');
  if (!section || section.style.display === 'none') return;
  const net = await EngineService.getNetworkActivity(40).catch(() => null);
  if (!net) return;
  page.querySelector('#net-total').textContent = net.total;
  page.querySelector('#net-blocked').textContent = net.blocked;
  page.querySelector('#net-apps').textContent = net.apps.length;
  const blocked = net.recent.filter(r => r.blocked).slice(0, 5);
  page.querySelector('#net-apps-list').innerHTML = (net.apps.length === 0 && blocked.length === 0)
    ? `<div class="text-muted">Aún no hay actividad de red. Las consultas aparecerán aquí cuando tus apps se conecten.</div>`
    : `${blocked.map(r => `<div class="pr-list-item"><div style="min-width:0"><div class="text-red" style="font-weight:700">Bloqueado: ${esc(r.domain)}</div><div class="pr-mono">${esc(r.app)} · ${r.blocked === 'c2' ? 'servidor espía' : 'phishing'}</div></div></div>`).join('')}
       ${net.apps.slice(0, 8).map(a => `<div class="pr-list-item"><span>${esc(a.app)}</span><span class="pr-mono">${a.queries} consultas · ${a.domains} dominios${a.blocked ? ` · <span class="text-red">${a.blocked} bloq.</span>` : ''}</span></div>`).join('')}`;
}

async function refreshEvents(page) {
  const list = page.querySelector('#events-list');
  if (!list) return;
  const { events } = await EngineService.getEvents(50).catch(() => ({ events: [] }));
  list.innerHTML = events.length === 0
    ? `<div class="text-muted text-sm">Sin eventos. Activa la protección en tiempo real para empezar a registrar.</div>`
    : events.map(ev => {
      const sev = SEVERITY[ev.severity] || SEVERITY.info;
      return `<div class="pr-event"><div class="pr-dot" style="background:${sev.color}"></div>
        <div style="min-width:0;flex:1"><div style="font-size:13px;font-weight:600">${esc(ev.title)}</div>
        ${ev.detail ? `<div class="pr-desc">${esc(ev.detail)}</div>` : ''}
        <div class="pr-mono" style="margin-top:2px">${fmtTime(ev.ts)}</div></div></div>`;
    }).join('');
}
