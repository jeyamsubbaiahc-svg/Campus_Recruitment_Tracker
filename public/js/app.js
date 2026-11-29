/**
 * Main Application Module
 * Handles routing, state management, and view orchestration
 */

import { authApi, initApi } from './api.js';
import { showToast } from './toast.js';
import { renderDashboard } from './views/dashboard.js';
import { renderFunnel } from './views/funnel.js';
import { renderCandidates } from './views/candidates.js';
import { renderKanban } from './views/kanban.js';
import { renderColleges } from './views/colleges.js';
import { renderRoles } from './views/roles.js';
import { renderSettings } from './views/settings.js';
import { openModal, closeModal } from './modal.js';

// Application state
const state = {
  user: null,
  currentView: 'dashboard',
  sidebarOpen: false,
  views: new Map(),
};

// DOM Elements
let elements = {};

// View renderers
const viewRenderers = {
  dashboard: renderDashboard,
  funnel: renderFunnel,
  candidates: renderCandidates,
  kanban: renderKanban,
  colleges: renderColleges,
  roles: renderRoles,
  settings: renderSettings,
};

/**
 * Initialize the application
 */
export async function initApp() {
  cacheElements();
  bindEvents();
  await initApi();
  await checkAuth();
}

/**
 * Cache DOM elements
 */
function cacheElements() {
  elements = {
    app: document.getElementById('app'),
    loginScreen: document.getElementById('login-screen'),
    mainScreen: document.getElementById('main-screen'),
    loginForm: document.getElementById('login-form'),
    loginError: document.getElementById('login-error'),
    loginBtn: document.getElementById('login-btn'),
    sidebar: document.getElementById('sidebar'),
    sidebarToggle: document.getElementById('sidebar-toggle'),
    sidebarOverlay: document.querySelector('.sidebar-overlay'),
    mainContent: document.getElementById('main-content'),
    navItems: document.querySelectorAll('.nav-item[data-view]'),
    userMenuTrigger: document.getElementById('user-menu-trigger'),
    userDropdown: document.getElementById('user-dropdown'),
    userAvatar: document.getElementById('user-avatar'),
    userName: document.getElementById('user-name'),
    dropdownUserName: document.getElementById('dropdown-user-name'),
    dropdownUserRole: document.getElementById('dropdown-user-role'),
    logoutBtn: document.getElementById('logout-btn'),
    settingsBtn: document.getElementById('settings-btn'),
    globalSearch: document.getElementById('global-search'),
    exportBtn: document.getElementById('export-btn'),
    modalOverlay: document.getElementById('modal-overlay'),
    modalClose: document.getElementById('modal-close'),
    modalTitle: document.getElementById('modal-title'),
    modalBody: document.getElementById('modal-body'),
    modalFooter: document.getElementById('modal-footer'),
  };

  // Create sidebar overlay for mobile
  if (!elements.sidebarOverlay) {
    const overlay = document.createElement('div');
    overlay.className = 'sidebar-overlay';
    overlay.id = 'sidebar-overlay';
    document.body.appendChild(overlay);
    elements.sidebarOverlay = overlay;
  }
}

/**
 * Bind event listeners
 */
function bindEvents() {
  // Login form
  elements.loginForm?.addEventListener('submit', handleLogin);

  // Sidebar toggle
  elements.sidebarToggle?.addEventListener('click', toggleSidebar);
  elements.sidebarOverlay?.addEventListener('click', closeSidebar);

  // Navigation
  elements.navItems.forEach(item => {
    item.addEventListener('click', e => {
      e.preventDefault();
      const view = item.dataset.view;
      if (view) switchView(view);
    });
  });

  // User menu
  elements.userMenuTrigger?.addEventListener('click', toggleUserMenu);
  elements.logoutBtn?.addEventListener('click', handleLogout);
  elements.settingsBtn?.addEventListener('click', () => {
    closeUserMenu();
    switchView('settings');
  });

  // Global search
  let searchDebounce;
  elements.globalSearch?.addEventListener('input', e => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      const view = state.views.get(state.currentView);
      if (view?.onSearch) view.onSearch(e.target.value);
    }, 300);
  });

  // Export
  elements.exportBtn?.addEventListener('click', handleExport);

  // Modal
  elements.modalClose?.addEventListener('click', closeModal);
  elements.modalOverlay?.addEventListener('click', e => {
    if (e.target === elements.modalOverlay) closeModal();
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', handleKeydown);

  // Auth expired event
  window.addEventListener('auth:expired', handleAuthExpired);
}

/**
 * Check authentication status
 */
async function checkAuth() {
  try {
    const data = await authApi.me();
    if (data.ok && data.user) {
      state.user = data.user;
      showMainApp();
    } else {
      showLoginScreen();
    }
  } catch {
    showLoginScreen();
  }
}

/**
 * Handle login form submission
 */
async function handleLogin(e) {
  e.preventDefault();
  const formData = new FormData(elements.loginForm);
  const email = formData.get('email');
  const password = formData.get('password');

  setButtonLoading(elements.loginBtn, true);
  elements.loginError.textContent = '';
  elements.loginError.classList.remove('visible');

  try {
    const data = await authApi.login(email, password);
    if (data.ok && data.user) {
      state.user = data.user;
      showMainApp();
      showToast('Welcome back!', 'success');
    } else {
      throw new Error(data.error || 'Login failed');
    }
  } catch (err) {
    elements.loginError.textContent = err.message;
    elements.loginError.classList.add('visible');
    showToast(err.message, 'error');
  } finally {
    setButtonLoading(elements.loginBtn, false);
  }
}

/**
 * Handle logout
 */
async function handleLogout() {
  closeUserMenu();
  try {
    await authApi.logout();
  } catch {
    // Ignore logout errors
  }
  state.user = null;
  state.views.clear();
  showLoginScreen();
  showToast('Signed out successfully', 'info');
}

/**
 * Handle auth expired
 */
function handleAuthExpired() {
  state.user = null;
  state.views.clear();
  showLoginScreen();
  showToast('Your session has expired. Please sign in again.', 'warning');
}

/**
 * Show main application screen
 */
function showMainApp() {
  elements.loginScreen.classList.remove('active');
  elements.mainScreen.classList.add('active');
  updateUserUI();
  switchView('dashboard');
}

/**
 * Show login screen
 */
function showLoginScreen() {
  elements.mainScreen.classList.remove('active');
  elements.loginScreen.classList.add('active');
  elements.loginForm.reset();
}

/**
 * Update user UI elements
 */
function updateUserUI() {
  if (!state.user) return;

  const name = state.user.name || state.user.email;
  const initials = name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

  elements.userAvatar.textContent = initials;
  elements.userName.textContent = name;
  elements.dropdownUserName.textContent = name;
  elements.dropdownUserRole.textContent = state.user.role || 'User';
}

/**
 * Switch view
 */
function switchView(viewName) {
  if (!viewRenderers[viewName]) {
    console.warn(`Unknown view: ${viewName}`);
    return;
  }

  // Update nav items
  elements.navItems.forEach(item => {
    const isActive = item.dataset.view === viewName;
    item.classList.toggle('active', isActive);
    item.setAttribute('aria-current', isActive ? 'page' : 'false');
  });

  // Update state
  state.currentView = viewName;
  closeSidebar();

  // Render view
  const container = elements.mainContent;
  container.innerHTML = '<div class="view-loading"><div class="spinner"></div></div>';

  try {
    const renderer = viewRenderers[viewName];
    const viewInstance = renderer(container, state);
    state.views.set(viewName, viewInstance);
  } catch (err) {
    console.error(`Failed to render view ${viewName}:`, err);
    container.innerHTML = `
      <div class="card">
        <div class="card-body" style="text-align: center; padding: var(--space-12);">
          <svg class="empty-state-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="8" x2="12" y2="12"/>
            <line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
          <h3 class="empty-state-title">Failed to load view</h3>
          <p class="empty-state-message">${err.message}</p>
          <button class="btn btn-primary mt-4" onclick="location.reload()">Reload Page</button>
        </div>
      </div>
    `;
  }
}

/**
 * Toggle sidebar
 */
function toggleSidebar() {
  const isOpen = elements.sidebar.classList.toggle('open');
  elements.sidebarOverlay.classList.toggle('open', isOpen);
  elements.sidebarToggle.setAttribute('aria-expanded', isOpen);
  state.sidebarOpen = isOpen;
}

/**
 * Close sidebar
 */
function closeSidebar() {
  elements.sidebar.classList.remove('open');
  elements.sidebarOverlay.classList.remove('open');
  elements.sidebarToggle.setAttribute('aria-expanded', 'false');
  state.sidebarOpen = false;
}

/**
 * Toggle user menu
 */
function toggleUserMenu() {
  const isOpen = elements.userDropdown.classList.toggle('open');
  elements.userMenuTrigger.setAttribute('aria-expanded', isOpen);
}

/**
 * Close user menu
 */
function closeUserMenu() {
  elements.userDropdown.classList.remove('open');
  elements.userMenuTrigger.setAttribute('aria-expanded', 'false');
}

/**
 * Handle export
 */
async function handleExport() {
  try {
    setButtonLoading(elements.exportBtn, true);
    const blob = await import('./excel.js').then(m => m.exportDashboard());
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ims-dashboard-${new Date().toISOString().split('T')[0]}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Dashboard exported successfully', 'success');
  } catch (err) {
    console.error('Export failed:', err);
    showToast('Export failed: ' + err.message, 'error');
  } finally {
    setButtonLoading(elements.exportBtn, false);
  }
}

/**
 * Handle keyboard shortcuts
 */
function handleKeydown(e) {
  // Escape to close modals/menus
  if (e.key === 'Escape') {
    closeModal();
    closeUserMenu();
    closeSidebar();
  }

  // Ctrl/Cmd + K for search
  if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
    e.preventDefault();
    elements.globalSearch?.focus();
  }

  // Ctrl/Cmd + / for help (future)
}

/**
 * Set button loading state
 */
export function setButtonLoading(btn, loading) {
  if (!btn) return;
  btn.classList.toggle('loading', loading);
  btn.disabled = loading;
  const text = btn.querySelector('.btn-text');
  if (text) text.style.display = loading ? 'none' : 'inline';
}

// Make functions available globally for inline handlers
window.switchView = switchView;
window.closeModal = closeModal;
window.showToast = showToast;