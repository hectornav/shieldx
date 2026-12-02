/* ═══════════════════════════════════════════════════════════════
   ShieldX — Bottom Navigation Component
   ═══════════════════════════════════════════════════════════════ */

import { icons } from './icons.js';
import { navigateTo } from '../main.js';

const navItems = [
  {
    id: 'dashboard',
    label: 'Inicio',
    icon: icons.home
  },
  {
    id: 'scanner',
    label: 'Apps',
    icon: icons.scan
  },
  {
    id: 'protection',
    label: 'Escudo',
    icon: icons.shield
  },
  {
    id: 'cleaner',
    label: 'Limpieza',
    icon: icons.broom
  },
  {
    id: 'shield',
    label: 'Sistema',
    icon: icons.settings
  },
  {
    id: 'optimizer',
    label: 'Optim.',
    icon: icons.speedometer
  }
];

export function renderNav(activePage) {
  const nav = document.getElementById('bottom-nav');
  nav.innerHTML = navItems.map(item => `
    <button class="nav-item ${item.id === activePage ? 'active' : ''}" data-page="${item.id}" id="nav-${item.id}" aria-current="${item.id === activePage ? 'page' : 'false'}" aria-label="${item.id === 'optimizer' ? 'Optimización' : item.label}">
      ${item.icon}
      <span>${item.label}</span>
    </button>
  `).join('');

  nav.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      navigateTo(btn.dataset.page);
    });
  });
}
