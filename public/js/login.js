/**
 * Login Page Module
 * Handles authentication, password reset, and session management
 */

import { authApi } from './api.js';
import { showToast } from './toast.js';
import { openModal } from './modal.js';

let destroyCallbacks = [];

/**
 * Initialize login page
 */
export function initLoginPage() {
  destroyCallbacks = [];

  // Check if already logged in
  checkAuthStatus();

  // Bind events
  bindLoginForm();
  bindForgotPassword();
  bindTogglePassword();

  // Handle URL parameters
  handleUrlParams();
}

function checkAuthStatus() {
  const token = localStorage.getItem('auth_token');
  const user = localStorage.getItem('auth_user');

  if (token && user) {
    // Validate token with API
    authApi.validateToken(token)
      .then(data => {
        if (data.ok) {
          // Redirect to dashboard
          window.location.href = '/';
        } else {
          // Token invalid, clear storage
          clearAuth();
        }
      })
      .catch(() => clearAuth());
  }
}

function clearAuth() {
  localStorage.removeItem('auth_token');
  localStorage.removeItem('auth_user');
  sessionStorage.removeItem('csrf_token');
}

function bindLoginForm() {
  const form = document.getElementById('login-form');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const submitBtn = form.querySelector('button[type="submit"]');
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const remember = document.getElementById('remember').checked;

    if (!email || !password) {
      showToast('Please enter email and password', 'error');
      return;
    }

    setLoading(submitBtn, true);

    try {
      const result = await authApi.login({ email, password, remember });

      if (result.ok) {
        // Store auth data
        localStorage.setItem('auth_token', result.token);
        localStorage.setItem('auth_user', JSON.stringify(result.user));

        if (result.csrf_token) {
          sessionStorage.setItem('csrf_token', result.csrf_token);
        }

        showToast('Welcome back, ' + result.user.name, 'success');

        // Redirect to intended page or dashboard
        const redirect = new URLSearchParams(window.location.search).get('redirect') || '/';
        window.location.href = redirect;
      } else {
        throw new Error(result.error || 'Login failed');
      }
    } catch (err) {
      showToast(err.message, 'error');

      // Check for rate limiting
      if (err.message.includes('rate limit') || err.message.includes('Too many')) {
        showRateLimitModal();
      }
    } finally {
      setLoading(submitBtn, false);
    }
  });
}

function bindForgotPassword() {
  const link = document.getElementById('forgot-password-link');
  if (!link) return;

  link.addEventListener('click', async (e) => {
    e.preventDefault();

    const email = await promptDialog(
      'Enter your email address to receive a password reset link:',
      'Forgot Password',
      { inputType: 'email', placeholder: 'your@email.com' }
    );

    if (!email) return;

    try {
      const result = await authApi.forgotPassword(email);
      if (result.ok) {
        showToast('If the email exists, a reset link has been sent', 'success');
      } else {
        // Don't reveal if email exists
        showToast('If the email exists, a reset link has been sent', 'success');
      }
    } catch (err) {
      showToast('Failed to send reset link', 'error');
    }
  });
}

function bindTogglePassword() {
  document.querySelectorAll('[data-toggle-password]').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.togglePassword;
      const input = document.getElementById(targetId);
      if (!input) return;

      const type = input.type === 'password' ? 'text' : 'password';
      input.type = type;

      const icon = btn.querySelector('svg');
      if (icon) {
        icon.innerHTML = type === 'password'
          ? '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>'
          : '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>';
      }
    });
  });
}

function handleUrlParams() {
  const params = new URLSearchParams(window.location.search);

  // Handle reset password token
  const resetToken = params.get('reset');
  if (resetToken) {
    showResetPasswordForm(resetToken);
  }

  // Handle email verification
  const verifyToken = params.get('verify');
  if (verifyToken) {
    verifyEmail(verifyToken);
  }

  // Show message if redirected from logout
  if (params.get('logout') === '1') {
    showToast('You have been logged out', 'info');
  }

  // Show message if session expired
  if (params.get('expired') === '1') {
    showToast('Your session has expired. Please log in again.', 'warning');
  }
}

async function showResetPasswordForm(token) {
  const content = `
    <div style="text-align: center; margin-bottom: var(--space-4);">
      <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="color: var(--color-primary); margin-bottom: var(--space-3);" aria-hidden="true">
        <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
      </svg>
      <h3 style="margin: 0;">Set New Password</h3>
      <p style="color: var(--color-gray-500); margin-top: var(--space-2);">Your password must be at least 10 characters</p>
    </div>
    <form id="reset-password-form">
      <div class="form-group">
        <label for="new-password">New Password <span class="required">*</span></label>
        <div style="position: relative;">
          <input type="password" id="new-password" class="form-control" required minlength="10" autocomplete="new-password" placeholder="Enter new password">
          <button type="button" class="btn-icon" data-toggle-password="new-password" style="position: absolute; right: 8px; top: 38px;" aria-label="Toggle password visibility">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
            </svg>
          </button>
        </div>
        <div id="password-strength" style="margin-top: var(--space-2); height: 4px; background: var(--color-gray-200); border-radius: 2px; overflow: hidden;">
          <div id="password-strength-bar" style="width: 0%; height: 100%; background: var(--color-danger); transition: width 0.3s, background 0.3s;"></div>
        </div>
        <small id="password-hint" style="color: var(--color-gray-500);">At least 10 characters</small>
      </div>
      <div class="form-group">
        <label for="confirm-password">Confirm Password <span class="required">*</span></label>
        <div style="position: relative;">
          <input type="password" id="confirm-password" class="form-control" required autocomplete="new-password" placeholder="Confirm new password">
          <button type="button" class="btn-icon" data-toggle-password="confirm-password" style="position: absolute; right: 8px; top: 38px;" aria-label="Toggle password visibility">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
            </svg>
          </button>
        </div>
        <small id="match-hint" style="color: var(--color-gray-500);"></small>
      </div>
    </form>
  `;

  const confirmed = await new Promise(resolve => {
    openModal({
      title: 'Reset Password',
      content,
      actions: [
        { label: 'Cancel', className: 'btn-secondary', onClick: () => { window.history.replaceState({}, '', '/login'); resolve(false); } },
        { label: 'Reset Password', className: 'btn-primary', primary: true, onClick: () => resolve(true) },
      ],
      onClose: () => { window.history.replaceState({}, '', '/login'); },
    });
  });

  if (!confirmed) return;

  const newPassword = document.getElementById('new-password').value;
  const confirmPassword = document.getElementById('confirm-password').value;

  if (newPassword !== confirmPassword) {
    showToast('Passwords do not match', 'error');
    return showResetPasswordForm(token);
  }

  if (newPassword.length < 10) {
    showToast('Password must be at least 10 characters', 'error');
    return showResetPasswordForm(token);
  }

  try {
    const result = await authApi.resetPassword(token, newPassword);
    if (result.ok) {
      showToast('Password reset successful. Please log in.', 'success');
      window.history.replaceState({}, '', '/login');
    } else {
      throw new Error(result.error || 'Reset failed');
    }
  } catch (err) {
    showToast(err.message, 'error');
    showResetPasswordForm(token);
  }
}

async function verifyEmail(token) {
  try {
    const result = await authApi.verifyEmail(token);
    if (result.ok) {
      showToast('Email verified successfully. You can now log in.', 'success');
    } else {
      showToast('Verification failed: ' + (result.error || 'Invalid link'), 'error');
    }
  } catch (err) {
    showToast('Verification failed', 'error');
  }
  window.history.replaceState({}, '', '/login');
}

function showRateLimitModal() {
  openModal({
    title: 'Too Many Attempts',
    content: `
      <div style="text-align: center;">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="color: var(--color-warning); margin-bottom: var(--space-3);" aria-hidden="true">
          <circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>
        </svg>
        <h3 style="margin: 0 0 var(--space-2);">Too Many Login Attempts</h3>
        <p style="color: var(--color-gray-600);">You have exceeded the maximum number of login attempts. Please wait 15 minutes before trying again, or use the "Forgot Password" link.</p>
      </div>
    `,
    actions: [
      { label: 'OK', className: 'btn-primary', primary: true },
    ],
  });
}

function setLoading(btn, loading) {
  if (!btn) return;

  if (loading) {
    btn.disabled = true;
    btn.dataset.originalText = btn.innerHTML;
    btn.innerHTML = `
      <svg class="spinner" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <circle cx="12" cy="12" r="10" stroke-opacity="0.25"/>
        <path d="M12 2a10 10 0 0 1 10 10" stroke-opacity="1" stroke-linecap="round"/>
      </svg>
      <span>Signing in...</span>
    `;
  } else {
    btn.disabled = false;
    btn.innerHTML = btn.dataset.originalText || 'Sign In';
  }
}

// Password strength meter
function initPasswordStrength() {
  const passwordInput = document.getElementById('new-password');
  const strengthBar = document.getElementById('password-strength-bar');
  const hint = document.getElementById('password-hint');

  if (!passwordInput || !strengthBar) return;

  passwordInput.addEventListener('input', () => {
    const password = passwordInput.value;
    const strength = calculatePasswordStrength(password);

    strengthBar.style.width = strength.percent + '%';
    strengthBar.style.background = strength.color;
    hint.textContent = strength.text;
    hint.style.color = strength.color;
  });

  const confirmInput = document.getElementById('confirm-password');
  const matchHint = document.getElementById('match-hint');

  if (confirmInput && matchHint) {
    confirmInput.addEventListener('input', () => {
      const password = passwordInput.value;
      const confirm = confirmInput.value;

      if (!confirm) {
        matchHint.textContent = '';
        return;
      }

      if (password === confirm) {
        matchHint.textContent = 'Passwords match ✓';
        matchHint.style.color = 'var(--color-success)';
      } else {
        matchHint.textContent = 'Passwords do not match';
        matchHint.style.color = 'var(--color-danger)';
      }
    });
  }
}

function calculatePasswordStrength(password) {
  let score = 0;
  let checks = 0;

  if (password.length >= 10) { score += 20; checks++; }
  if (password.length >= 14) { score += 10; }
  if (/[a-z]/.test(password)) { score += 15; checks++; }
  if (/[A-Z]/.test(password)) { score += 15; checks++; }
  if (/[0-9]/.test(password)) { score += 15; checks++; }
  if (/[^a-zA-Z0-9]/.test(password)) { score += 15; checks++; }
  if (password.length >= 20) { score += 10; }

  // Penalize common patterns
  if (/(.)\1{2,}/.test(password)) score -= 10; // Repeated chars
  if (/123|abc|qwe/i.test(password)) score -= 10; // Sequences

  score = Math.max(0, Math.min(100, score));

  if (score < 30) return { percent: score, color: 'var(--color-danger)', text: 'Weak password' };
  if (score < 60) return { percent: score, color: 'var(--color-warning)', text: 'Fair password' };
  if (score < 80) return { percent: score, color: 'var(--color-primary)', text: 'Good password' };
  return { percent: score, color: 'var(--color-success)', text: 'Strong password' };
}

// Initialize password strength when reset modal opens
const originalOpenModal = openModal;
openModal = function(options) {
  const result = originalOpenModal(options);
  setTimeout(initPasswordStrength, 100);
  return result;
};

export function logout() {
  const token = localStorage.getItem('auth_token');

  if (token) {
    authApi.logout(token).catch(() => {});
  }

  clearAuth();
  window.location.href = '/login?logout=1';
}

export function getAuthToken() {
  return localStorage.getItem('auth_token');
}

export function getAuthUser() {
  const user = localStorage.getItem('auth_user');
  return user ? JSON.parse(user) : null;
}

export function isAuthenticated() {
  return !!getAuthToken();
}

export function requireAuth() {
  if (!isAuthenticated()) {
    window.location.href = '/login?redirect=' + encodeURIComponent(window.location.pathname);
    return false;
  }
  return true;
}

// Initialize on load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initLoginPage);
} else {
  initLoginPage();
}

// Export for global access
window.auth = {
  logout,
  getAuthToken,
  getAuthUser,
  isAuthenticated,
  requireAuth,
};