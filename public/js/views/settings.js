/**
 * Settings View Renderer
 */

import { settingsApi } from '../api.js';
import { showToast } from '../toast.js';
import { openModal, confirmDialog, promptDialog } from '../modal.js';

const GATES = [
  { key: 'min_percentage', label: 'Minimum Percentage', description: 'Reject candidates below minimum percentage/CGPA' },
  { key: 'min_cgpa', label: 'Minimum CGPA', description: 'Reject candidates below minimum CGPA (10-point scale)' },
  { key: 'allowed_branches', label: 'Allowed Branches', description: 'Reject candidates not in allowed branches list' },
  { key: 'graduation_year', label: 'Graduation Year', description: 'Reject candidates not graduating in allowed years' },
  { key: 'ai_score', label: 'AI Score Threshold', description: 'Reject candidates below AI screening score threshold' },
];

const SETTING_TYPES = {
  string: { input: 'text', attrs: 'type="text" class="form-control"' },
  int: { input: 'number', attrs: 'type="number" class="form-control" step="1"' },
  float: { input: 'number', attrs: 'type="number" class="form-control" step="0.1"' },
  bool: { input: 'checkbox', attrs: 'type="checkbox" style="width: auto;"' },
  json: { input: 'textarea', attrs: 'class="form-control" rows="4"' },
};

let destroyCallbacks = [];
let currentSettings = {};

/**
 * Render settings view
 */
export function renderSettings(container, state) {
  destroyCallbacks = [];

  async function load() {
    container.innerHTML = `
      <div class="settings-header">
        <h1 class="dashboard-title">Settings</h1>
        <p class="dashboard-subtitle">Configure recruitment pipeline settings and AI screening</p>
      </div>

      <div class="settings-tabs" role="tablist" aria-label="Settings categories">
        <button class="settings-tab active" role="tab" data-tab="general" aria-selected="true">General</button>
        <button class="settings-tab" role="tab" data-tab="screening" aria-selected="false">Screening Gates</button>
        <button class="settings-tab" role="tab" data-tab="ai" aria-selected="false">AI Provider</button>
        <button class="settings-tab" role="tab" data-tab="retention" aria-selected="false">Data Retention</button>
        <button class="settings-tab" role="tab" data-tab="security" aria-selected="false">Security</button>
      </div>

      <div class="settings-panels">
        <!-- General Settings -->
        <div class="settings-panel active" id="panel-general" role="tabpanel" aria-labelledby="tab-general">
          <div class="card">
            <div class="card-header"><h3 class="card-title">Application Settings</h3></div>
            <div class="card-body">
              <div class="form-row">
                <div class="form-group">
                  <label for="setting-app-name">Application Name</label>
                  <input type="text" id="setting-app-name" class="form-control" placeholder="IMS Campus Recruitment">
                </div>
                <div class="form-group">
                  <label for="setting-timezone">Timezone</label>
                  <select id="setting-timezone" class="form-control">
                    <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                    <option value="UTC">UTC</option>
                    <option value="America/New_York">America/New_York (EST)</option>
                    <option value="Europe/London">Europe/London (GMT)</option>
                  </select>
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label for="setting-date-format">Date Format</label>
                  <select id="setting-date-format" class="form-control">
                    <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  </select>
                </div>
                <div class="form-group">
                  <label for="setting-currency">Currency</label>
                  <input type="text" id="setting-currency" class="form-control" placeholder="INR" maxlength="10">
                </div>
              </div>
              <div class="form-group">
                <label for="setting-company-name">Company Name</label>
                <input type="text" id="setting-company-name" class="form-control" placeholder="Your Company Name">
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header"><h3 class="card-title">Email & Notifications</h3></div>
            <div class="card-body">
              <div class="form-row">
                <div class="form-group">
                  <label for="setting-smtp-host">SMTP Host</label>
                  <input type="text" id="setting-smtp-host" class="form-control" placeholder="smtp.gmail.com">
                </div>
                <div class="form-group">
                  <label for="setting-smtp-port">SMTP Port</label>
                  <input type="number" id="setting-smtp-port" class="form-control" placeholder="587" step="1">
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label for="setting-smtp-user">SMTP Username</label>
                  <input type="text" id="setting-smtp-user" class="form-control" placeholder="your-email@gmail.com">
                </div>
                <div class="form-group">
                  <label for="setting-smtp-pass">SMTP Password</label>
                  <input type="password" id="setting-smtp-pass" class="form-control" placeholder="••••••••" autocomplete="current-password">
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label for="setting-from-email">From Email</label>
                  <input type="email" id="setting-from-email" class="form-control" placeholder="noreply@company.com">
                </div>
                <div class="form-group">
                  <label for="setting-from-name">From Name</label>
                  <input type="text" id="setting-from-name" class="form-control" placeholder="IMS Recruitment">
                </div>
              </div>
              <div class="form-group">
                <label style="display: flex; align-items: center; gap: var(--space-2); cursor: pointer;">
                  <input type="checkbox" id="setting-email-enabled" style="width: auto;">
                  <span>Enable Email Notifications</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        <!-- Screening Gates -->
        <div class="settings-panel" id="panel-screening" role="tabpanel" aria-labelledby="tab-screening">
          <div class="card">
            <div class="card-header"><h3 class="card-title">Eligibility Gates</h3></div>
            <div class="card-body">
              <p style="color: var(--color-gray-600); margin-bottom: var(--space-4);">
                Configure automatic eligibility screening gates. Candidates failing any enabled gate will be auto-rejected.
              </p>
              <div id="gates-container"></div>
            </div>
          </div>
        </div>

        <!-- AI Provider -->
        <div class="settings-panel" id="panel-ai" role="tabpanel" aria-labelledby="tab-ai">
          <div class="card">
            <div class="card-header"><h3 class="card-title">AI Screening Provider</h3></div>
            <div class="card-body">
              <div class="form-group">
                <label for="setting-ai-provider">Provider</label>
                <select id="setting-ai-provider" class="form-control">
                  <option value="mock">Mock (Built-in)</option>
                  <option value="openai">OpenAI Compatible</option>
                </select>
              </div>

              <div id="ai-provider-config">
                <!-- OpenAI config shown when selected -->
              </div>

              <div class="card" style="margin-top: var(--space-4);">
                <div class="card-header"><h3 class="card-title">AI Scoring Weights</h3></div>
                <div class="card-body">
                  <p style="color: var(--color-gray-600); margin-bottom: var(--space-4);">
                    Adjust weights for the built-in AI scorer (must sum to 100).
                  </p>
                  <div class="form-row">
                    <div class="form-group">
                      <label for="weight-keyword">Keyword Match (%)</label>
                      <input type="number" id="weight-keyword" class="form-control" min="0" max="100" step="1" value="40">
                    </div>
                    <div class="form-group">
                      <label for="weight-substance">Substance (%)</label>
                      <input type="number" id="weight-substance" class="form-control" min="0" max="100" step="1" value="40">
                    </div>
                    <div class="form-group">
                      <label for="weight-clarity">Clarity (%)</label>
                      <input type="number" id="weight-clarity" class="form-control" min="0" max="100" step="1" value="20">
                    </div>
                  </div>
                  <div id="weight-sum" style="margin-top: var(--space-2); font-size: var(--font-size-sm);"></div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Data Retention -->
        <div class="settings-panel" id="panel-retention" role="tabpanel" aria-labelledby="tab-retention">
          <div class="card">
            <div class="card-header"><h3 class="card-title">Data Retention Policies</h3></div>
            <div class="card-body">
              <div class="form-row">
                <div class="form-group">
                  <label for="setting-retention-candidates">Candidate Data (days)</label>
                  <input type="number" id="setting-retention-candidates" class="form-control" min="30" step="1" value="1095">
                  <small style="color: var(--color-gray-500);">Default: 3 years (1095 days)</small>
                </div>
                <div class="form-group">
                  <label for="setting-retention-screenings">Screening Results (days)</label>
                  <input type="number" id="setting-retention-screenings" class="form-control" min="30" step="1" value="1095">
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label for="setting-retention-history">Stage History (days)</label>
                  <input type="number" id="setting-retention-history" class="form-control" min="30" step="1" value="1095">
                </div>
                <div class="form-group">
                  <label for="setting-retention-audit">Audit Logs (days)</label>
                  <input type="number" id="setting-retention-audit" class="form-control" min="30" step="1" value="2555">
                  <small style="color: var(--color-gray-500);">Default: 7 years (2555 days)</small>
                </div>
              </div>
              <div class="form-group" style="margin-top: var(--space-4);">
                <label style="display: flex; align-items: center; gap: var(--space-2); cursor: pointer;">
                  <input type="checkbox" id="setting-auto-purge" style="width: auto;">
                  <span>Enable Automatic Purging (runs daily)</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        <!-- Security -->
        <div class="settings-panel" id="panel-security" role="tabpanel" aria-labelledby="tab-security">
          <div class="card">
            <div class="card-header"><h3 class="card-title">Authentication & Security</h3></div>
            <div class="card-body">
              <div class="form-row">
                <div class="form-group">
                  <label for="setting-session-timeout">Session Timeout (minutes)</label>
                  <input type="number" id="setting-session-timeout" class="form-control" min="5" max="1440" step="5" value="120">
                </div>
                <div class="form-group">
                  <label for="setting-max-login-attempts">Max Login Attempts</label>
                  <input type="number" id="setting-max-login-attempts" class="form-control" min="3" max="20" step="1" value="5">
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label for="setting-lockout-duration">Lockout Duration (minutes)</label>
                  <input type="number" id="setting-lockout-duration" class="form-control" min="1" max="1440" step="1" value="15">
                </div>
                <div class="form-group">
                  <label for="setting-password-min-length">Min Password Length</label>
                  <input type="number" id="setting-password-min-length" class="form-control" min="8" max="64" step="1" value="10">
                </div>
              </div>
              <div class="form-group" style="margin-top: var(--space-4);">
                <label style="display: flex; align-items: center; gap: var(--space-2); cursor: pointer;">
                  <input type="checkbox" id="setting-require-2fa" style="width: auto;">
                  <span>Require Two-Factor Authentication (for admins)</span>
                </label>
              </div>
              <div class="form-group">
                <label style="display: flex; align-items: center; gap: var(--space-2); cursor: pointer;">
                  <input type="checkbox" id="setting-secure-cookies" style="width: auto;" checked>
                  <span>Secure Cookies (HTTPS only)</span>
                </label>
              </div>
              <div class="form-group">
                <label style="display: flex; align-items: center; gap: var(--space-2); cursor: pointer;">
                  <input type="checkbox" id="setting-csrf-protection" style="width: auto;" checked>
                  <span>CSRF Protection</span>
                </label>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header"><h3 class="card-title">Rate Limiting</h3></div>
            <div class="card-body">
              <div class="form-row">
                <div class="form-group">
                  <label for="setting-rate-limit-apply">Apply Endpoint (req/min)</label>
                  <input type="number" id="setting-rate-limit-apply" class="form-control" min="1" max="100" step="1" value="10">
                </div>
                <div class="form-group">
                  <label for="setting-rate-limit-api">API Endpoints (req/min)</label>
                  <input type="number" id="setting-rate-limit-api" class="form-control" min="10" max="1000" step="10" value="60">
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="settings-actions" style="display: flex; justify-content: flex-end; gap: var(--space-3); margin-top: var(--space-6); padding-top: var(--space-4); border-top: 1px solid var(--color-gray-200);">
        <button class="btn btn-secondary" id="reset-btn">Reset to Defaults</button>
        <button class="btn btn-primary" id="save-btn">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
            <polyline points="17 21 17 13 7 13 7 21"/>
            <polyline points="7 3 7 8 15 8"/>
          </svg>
          Save All Settings
        </button>
      </div>
    `;

    await loadSettings();
    bindEvents();
    renderGates();
    renderAIConfig();
    updateWeightSum();
  }

  async function loadSettings() {
    try {
      const data = await settingsApi.getAll();
      currentSettings = data.settings || {};
      populateForm();
    } catch (err) {
      console.error('Failed to load settings:', err);
      showToast('Failed to load settings', 'error');
    }
  }

  function populateForm() {
    const s = currentSettings;

    // General
    setValue('setting-app-name', s.app_name);
    setValue('setting-timezone', s.timezone || 'Asia/Kolkata');
    setValue('setting-date-format', s.date_format || 'DD/MM/YYYY');
    setValue('setting-currency', s.currency || 'INR');
    setValue('setting-company-name', s.company_name);

    // Email
    setValue('setting-smtp-host', s.smtp_host);
    setValue('setting-smtp-port', s.smtp_port);
    setValue('setting-smtp-user', s.smtp_user);
    setValue('setting-smtp-pass', s.smtp_pass);
    setValue('setting-from-email', s.from_email);
    setValue('setting-from-name', s.from_name);
    setChecked('setting-email-enabled', s.email_enabled);

    // AI Provider
    setValue('setting-ai-provider', s.ai_provider || 'mock');
    setValue('setting-openai-api-key', s.openai_api_key);
    setValue('setting-openai-base-url', s.openai_base_url || 'https://api.openai.com/v1');
    setValue('setting-openai-model', s.openai_model || 'gpt-3.5-turbo');
    setValue('setting-openai-temperature', s.openai_temperature || 0.3);
    setValue('setting-openai-max-tokens', s.openai_max_tokens || 500);

    // AI Weights
    setValue('weight-keyword', s.ai_weight_keyword || 40);
    setValue('weight-substance', s.ai_weight_substance || 40);
    setValue('weight-clarity', s.ai_weight_clarity || 20);

    // Retention
    setValue('setting-retention-candidates', s.retention_candidates || 1095);
    setValue('setting-retention-screenings', s.retention_screenings || 1095);
    setValue('setting-retention-history', s.retention_history || 1095);
    setValue('setting-retention-audit', s.retention_audit || 2555);
    setChecked('setting-auto-purge', s.auto_purge);

    // Security
    setValue('setting-session-timeout', s.session_timeout || 120);
    setValue('setting-max-login-attempts', s.max_login_attempts || 5);
    setValue('setting-lockout-duration', s.lockout_duration || 15);
    setValue('setting-password-min-length', s.password_min_length || 10);
    setChecked('setting-require-2fa', s.require_2fa);
    setChecked('setting-secure-cookies', s.secure_cookies !== false);
    setChecked('setting-csrf-protection', s.csrf_protection !== false);

    // Rate Limiting
    setValue('setting-rate-limit-apply', s.rate_limit_apply || 10);
    setValue('setting-rate-limit-api', s.rate_limit_api || 60);

    // Gates
    GATES.forEach(gate => {
      setChecked(`gate-${gate.key}-enabled`, s[`gate_${gate.key}_enabled`]);
      setValue(`gate-${gate.key}-value`, s[`gate_${gate.key}_value`]);
    });
  }

  function setValue(id, value) {
    const el = document.getElementById(id);
    if (el && value !== undefined && value !== null) {
      el.value = value;
    }
  }

  function setChecked(id, value) {
    const el = document.getElementById(id);
    if (el && value) {
      el.checked = true;
    }
  }

  function getValue(id) {
    const el = document.getElementById(id);
    if (!el) return null;

    if (el.type === 'checkbox') {
      return el.checked;
    }

    const val = el.value;
    if (el.type === 'number') {
      return val === '' ? null : parseFloat(val);
    }

    return val === '' ? null : val;
  }

  function renderGates() {
    const container = document.getElementById('gates-container');
    if (!container) return;

    container.innerHTML = GATES.map(gate => `
      <div class="gate-row" style="display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3); border: 1px solid var(--color-gray-200); border-radius: var(--radius-md); margin-bottom: var(--space-3); background: var(--color-gray-50);">
        <div style="display: flex; align-items: center; gap: var(--space-2); width: 48px;">
          <input type="checkbox" id="gate-${gate.key}-enabled" data-gate="${gate.key}" style="width: 18px; height: 18px;">
        </div>
        <div style="flex: 1;">
          <div style="font-weight: 500;">${gate.label}</div>
          <div style="font-size: var(--font-size-sm); color: var(--color-gray-500);">${gate.description}</div>
        </div>
        <div class="gate-config" id="gate-config-${gate.key}" style="display: none; flex: 2; max-width: 400px;">
          ${getGateConfigInput(gate.key)}
        </div>
      </div>
    `).join('');

    // Add event listeners
    GATES.forEach(gate => {
      const checkbox = document.getElementById(`gate-${gate.key}-enabled`);
      const config = document.getElementById(`gate-config-${gate.key}`);

      checkbox.addEventListener('change', () => {
        config.style.display = checkbox.checked ? 'flex' : 'none';
      });

      // Initial state
      config.style.display = checkbox.checked ? 'flex' : 'none';
    });
  }

  function getGateConfigInput(key) {
    switch (key) {
      case 'min_percentage':
        return `<input type="number" id="gate-min_percentage-value" class="form-control" placeholder="e.g., 60" min="0" max="100" step="0.1" style="width: 100px;"> <span style="color: var(--color-gray-500);">%</span>`;
      case 'min_cgpa':
        return `<input type="number" id="gate-min_cgpa-value" class="form-control" placeholder="e.g., 6.5" min="0" max="10" step="0.1" style="width: 100px;"> <span style="color: var(--color-gray-500);">/10</span>`;
      case 'allowed_branches':
        return `<input type="text" id="gate-allowed_branches-value" class="form-control" placeholder="CSE, IT, ECE, EEE (comma-separated)">`;
      case 'graduation_year':
        const currentYear = new Date().getFullYear();
        return `<input type="text" id="gate-graduation_year-value" class="form-control" placeholder="${currentYear}, ${currentYear+1} (comma-separated)">`;
      case 'ai_score':
        return `<input type="number" id="gate-ai_score-value" class="form-control" placeholder="e.g., 50" min="0" max="100" step="1" style="width: 100px;"> <span style="color: var(--color-gray-500);">/100</span>`;
      default:
        return '';
    }
  }

  function renderAIConfig() {
    const container = document.getElementById('ai-provider-config');
    const provider = document.getElementById('setting-ai-provider');

    const updateConfig = () => {
      const isOpenAI = provider.value === 'openai';
      container.style.display = isOpenAI ? 'block' : 'none';

      if (isOpenAI) {
        container.innerHTML = `
          <div class="form-group" style="margin-top: var(--space-4);">
            <label for="setting-openai-api-key">API Key <span class="required">*</span></label>
            <input type="password" id="setting-openai-api-key" class="form-control" placeholder="sk-..." autocomplete="current-password">
          </div>
          <div class="form-row">
            <div class="form-group">
              <label for="setting-openai-base-url">Base URL</label>
              <input type="url" id="setting-openai-base-url" class="form-control" placeholder="https://api.openai.com/v1">
            </div>
            <div class="form-group">
              <label for="setting-openai-model">Model</label>
              <input type="text" id="setting-openai-model" class="form-control" placeholder="gpt-3.5-turbo">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label for="setting-openai-temperature">Temperature</label>
              <input type="number" id="setting-openai-temperature" class="form-control" min="0" max="2" step="0.1" value="0.3">
            </div>
            <div class="form-group">
              <label for="setting-openai-max-tokens">Max Tokens</label>
              <input type="number" id="setting-openai-max-tokens" class="form-control" min="100" max="4000" step="50" value="500">
            </div>
          </div>
        `;
      }
    };

    provider.addEventListener('change', updateConfig);
    updateConfig();
  }

  function updateWeightSum() {
    const keyword = parseInt(document.getElementById('weight-keyword')?.value) || 0;
    const substance = parseInt(document.getElementById('weight-substance')?.value) || 0;
    const clarity = parseInt(document.getElementById('weight-clarity')?.value) || 0;
    const sum = keyword + substance + clarity;

    const el = document.getElementById('weight-sum');
    if (el) {
      el.textContent = `Total: ${sum}% ${sum !== 100 ? '(must equal 100%)' : '✓'}`;
      el.style.color = sum === 100 ? 'var(--color-success)' : 'var(--color-danger)';
    }
  }

  function bindEvents() {
    // Tab switching
    document.querySelectorAll('.settings-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.tab;

        document.querySelectorAll('.settings-tab').forEach(t => {
          t.classList.remove('active');
          t.setAttribute('aria-selected', 'false');
        });
        document.querySelectorAll('.settings-panel').forEach(p => p.classList.remove('active'));

        tab.classList.add('active');
        tab.setAttribute('aria-selected', 'true');
        document.getElementById(`panel-${target}`).classList.add('active');
      });
    });

    // Weight inputs
    ['weight-keyword', 'weight-substance', 'weight-clarity'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', updateWeightSum);
    });

    // Save button
    document.getElementById('save-btn')?.addEventListener('click', saveSettings);

    // Reset button
    document.getElementById('reset-btn')?.addEventListener('click', async () => {
      const confirmed = await confirmDialog(
        'Reset all settings to defaults? This cannot be undone.',
        'Reset Settings',
        { danger: true }
      );

      if (confirmed) {
        try {
          const result = await settingsApi.reset();
          if (result.ok) {
            showToast('Settings reset to defaults', 'success');
            loadSettings();
          } else {
            throw new Error(result.error);
          }
        } catch (err) {
          showToast(err.message, 'error');
        }
      }
    });
  }

  async function saveSettings() {
    const payload = {};

    // General
    payload.app_name = getValue('setting-app-name');
    payload.timezone = getValue('setting-timezone');
    payload.date_format = getValue('setting-date-format');
    payload.currency = getValue('setting-currency');
    payload.company_name = getValue('setting-company-name');

    // Email
    payload.smtp_host = getValue('setting-smtp-host');
    payload.smtp_port = getValue('setting-smtp-port');
    payload.smtp_user = getValue('setting-smtp-user');
    payload.smtp_pass = getValue('setting-smtp-pass');
    payload.from_email = getValue('setting-from-email');
    payload.from_name = getValue('setting-from-name');
    payload.email_enabled = getValue('setting-email-enabled');

    // AI Provider
    payload.ai_provider = getValue('setting-ai-provider');
    payload.openai_api_key = getValue('setting-openai-api-key');
    payload.openai_base_url = getValue('setting-openai-base-url');
    payload.openai_model = getValue('setting-openai-model');
    payload.openai_temperature = getValue('setting-openai-temperature');
    payload.openai_max_tokens = getValue('setting-openai-max-tokens');

    // AI Weights
    payload.ai_weight_keyword = getValue('weight-keyword');
    payload.ai_weight_substance = getValue('weight-substance');
    payload.ai_weight_clarity = getValue('weight-clarity');

    // Validate weights
    const weightSum = (payload.ai_weight_keyword || 0) + (payload.ai_weight_substance || 0) + (payload.ai_weight_clarity || 0);
    if (weightSum !== 100) {
      showToast('AI weights must sum to 100%', 'error');
      return;
    }

    // Retention
    payload.retention_candidates = getValue('setting-retention-candidates');
    payload.retention_screenings = getValue('setting-retention-screenings');
    payload.retention_history = getValue('setting-retention-history');
    payload.retention_audit = getValue('setting-retention-audit');
    payload.auto_purge = getValue('setting-auto-purge');

    // Security
    payload.session_timeout = getValue('setting-session-timeout');
    payload.max_login_attempts = getValue('setting-max-login-attempts');
    payload.lockout_duration = getValue('setting-lockout-duration');
    payload.password_min_length = getValue('setting-password-min-length');
    payload.require_2fa = getValue('setting-require-2fa');
    payload.secure_cookies = getValue('setting-secure-cookies');
    payload.csrf_protection = getValue('setting-csrf-protection');

    // Rate Limiting
    payload.rate_limit_apply = getValue('setting-rate-limit-apply');
    payload.rate_limit_api = getValue('setting-rate-limit-api');

    // Gates
    GATES.forEach(gate => {
      payload[`gate_${gate.key}_enabled`] = getValue(`gate-${gate.key}-enabled`);
      payload[`gate_${gate.key}_value`] = getValue(`gate-${gate.key}-value`);
    });

    try {
      const result = await settingsApi.update(payload);
      if (result.ok) {
        showToast('Settings saved successfully', 'success');
        currentSettings = { ...currentSettings, ...payload };
      } else {
        throw new Error(result.error);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  load();

  return {
    destroy() {
      destroyCallbacks.forEach(cb => cb());
    },
    onSearch() {},
    refresh: load,
  };
}