/* ═══════════════════════════════════════════════════════════════
   ShieldX — Threat Database (Local Signatures)
   ═══════════════════════════════════════════════════════════════ */

export const threatDB = [
  { pattern: 'hack', type: 'malware', severity: 'critical', desc: 'Herramienta de hackeo detectada' },
  { pattern: 'crack', type: 'malware', severity: 'critical', desc: 'Software de cracking' },
  { pattern: 'spy', type: 'spyware', severity: 'critical', desc: 'Software espía detectado' },
  { pattern: 'keylog', type: 'spyware', severity: 'critical', desc: 'Keylogger potencial' },
  { pattern: 'fake.battery', type: 'adware', severity: 'high', desc: 'App falsa de batería con adware' },
  { pattern: 'fake.clean', type: 'adware', severity: 'high', desc: 'Limpiador falso con publicidad intrusiva' },
  { pattern: 'fake.vpn', type: 'spyware', severity: 'high', desc: 'VPN fraudulenta que roba datos' },
  { pattern: 'free.vpn', type: 'spyware', severity: 'medium', desc: 'VPN gratuita sospechosa' },
  { pattern: 'stealth', type: 'trojan', severity: 'critical', desc: 'App con comportamiento oculto' },
  { pattern: 'hidden.app', type: 'trojan', severity: 'critical', desc: 'Aplicación oculta del launcher' },
  { pattern: 'phish', type: 'phishing', severity: 'critical', desc: 'App de phishing' },
  { pattern: 'lucky.patch', type: 'malware', severity: 'critical', desc: 'Parchador de apps (riesgo de seguridad)' },
  { pattern: 'game.hack', type: 'malware', severity: 'high', desc: 'Hack de juegos' },
  { pattern: 'root.master', type: 'rootkit', severity: 'critical', desc: 'Herramienta de root no autorizada' },
  { pattern: 'xposed', type: 'rootkit', severity: 'high', desc: 'Framework de modificación del sistema' },
];

export const threatTypes = {
  malware: { label: 'Malware', color: 'var(--neon-red)', icon: '🦠' },
  spyware: { label: 'Spyware', color: 'var(--neon-red)', icon: '👁️' },
  adware: { label: 'Adware', color: 'var(--neon-amber)', icon: '📢' },
  trojan: { label: 'Troyano', color: 'var(--neon-red)', icon: '🐴' },
  phishing: { label: 'Phishing', color: 'var(--neon-red)', icon: '🎣' },
  rootkit: { label: 'Rootkit', color: 'var(--neon-red)', icon: '🔓' },
  suspicious: { label: 'Sospechoso', color: 'var(--neon-amber)', icon: '⚠️' },
};
