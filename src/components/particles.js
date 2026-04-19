/* ═══════════════════════════════════════════════════════════════
   ShieldX — Floating Particles Background
   ═══════════════════════════════════════════════════════════════ */

export function createParticles() {
  const container = document.createElement('div');
  container.className = 'particles';
  container.setAttribute('aria-hidden', 'true');

  const colors = [
    'var(--neon-cyan)',
    'var(--neon-violet)',
    'var(--neon-green)',
    'var(--neon-blue)',
  ];

  for (let i = 0; i < 20; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.style.left = `${Math.random() * 100}%`;
    p.style.animationDuration = `${15 + Math.random() * 25}s`;
    p.style.animationDelay = `${Math.random() * 15}s`;
    p.style.width = `${1 + Math.random() * 3}px`;
    p.style.height = p.style.width;
    p.style.background = colors[Math.floor(Math.random() * colors.length)];
    p.style.opacity = `${0.15 + Math.random() * 0.25}`;
    container.appendChild(p);
  }

  document.getElementById('app').prepend(container);
}
