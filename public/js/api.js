/**
 * API Client Module
 * Handles all API communication with CSRF token management
 */

const API_BASE = '/api';

let csrfToken = null;
let csrfExpiry = 0;

class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

async function fetchCsrfToken() {
  try {
    const res = await fetch(`${API_BASE}/csrf.php`, { credentials: 'include' });
    if (!res.ok) throw new Error('Failed to fetch CSRF token');
    const data = await res.json();
    csrfToken = data.csrf_token;
    csrfExpiry = Date.now() + (data.expires_in || 3600) * 1000;
    return csrfToken;
  } catch (e) {
    console.error('CSRF token fetch failed:', e);
    throw new ApiError('Unable to initialize security token', 0, e);
  }
}

function getHeaders(includeCsrf = true) {
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };
  if (includeCsrf && csrfToken) {
    headers['X-CSRF-Token'] = csrfToken;
  }
  return headers;
}

async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const method = (options.method || 'GET').toUpperCase();
  const needsCsrf = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);

  // Refresh CSRF token if expired
  if (needsCsrf && (!csrfToken || Date.now() >= csrfExpiry)) {
    await fetchCsrfToken();
  }

  const config = {
    method,
    headers: getHeaders(needsCsrf),
    credentials: 'include',
    ...options,
  };

  if (options.body && typeof options.body === 'object') {
    config.body = JSON.stringify(options.body);
  }

  try {
    const res = await fetch(url, config);

    // Handle 401 - session expired
    if (res.status === 401) {
      csrfToken = null;
      window.dispatchEvent(new CustomEvent('auth:expired'));
      throw new ApiError('Session expired. Please sign in again.', 401);
    }

    // Handle 403 - CSRF token invalid
    if (res.status === 403 && needsCsrf) {
      csrfToken = null;
      await fetchCsrfToken();
      config.headers = getHeaders(true);
      const retryRes = await fetch(url, config);
      if (!retryRes.ok) {
        const err = await retryRes.json().catch(() => ({ error: 'Request failed' }));
        throw new ApiError(err.error || 'Request failed', retryRes.status, err);
      }
      return retryRes.json();
    }

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new ApiError(data.error || `HTTP ${res.status}`, res.status, data);
    }

    return data;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e instanceof TypeError && e.message.includes('fetch')) {
      throw new ApiError('Network error. Please check your connection.', 0, e);
    }
    throw new ApiError(e.message || 'Request failed', 0, e);
  }
}

// Auth API
export const authApi = {
  async login(email, password) {
    return apiRequest('/login.php', {
      method: 'POST',
      body: { email, password },
    });
  },

  async logout() {
    return apiRequest('/logout.php', { method: 'POST' });
  },

  async me() {
    return apiRequest('/me.php');
  },
};

// Candidates API
export const candidatesApi = {
  async list(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.set(k, v);
    });
    const qs = query.toString();
    return apiRequest(`/candidates.php${qs ? '?' + qs : ''}`);
  },

  async get(id) {
    return apiRequest(`/candidate.php?id=${encodeURIComponent(id)}`);
  },

  async update(id, data) {
    return apiRequest(`/candidate.php?id=${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: data,
    });
  },

  async changeStage(id, stage, note = '', dropReason = null) {
    return apiRequest('/stage.php', {
      method: 'POST',
      body: { candidate_id: id, stage, note, drop_reason: dropReason },
    });
  },

  async bulkChangeStage(ids, stage, note = '', dropReason = null) {
    return apiRequest('/stage.php', {
      method: 'POST',
      body: { candidate_ids: ids, stage, note, drop_reason: dropReason },
    });
  },

  async export(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.set(k, v);
    });
    const qs = query.toString();
    const res = await fetch(`${API_BASE}/candidates.php${qs ? '?' + qs : ''}`, {
      headers: getHeaders(false),
      credentials: 'include',
    });
    if (!res.ok) throw new ApiError('Export failed', res.status);
    return res.blob();
  },
};

// Colleges API
export const collegesApi = {
  async list() {
    return apiRequest('/colleges.php');
  },

  async create(data) {
    return apiRequest('/colleges.php', {
      method: 'POST',
      body: data,
    });
  },

  async update(id, data) {
    return apiRequest(`/colleges.php?id=${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: data,
    });
  },

  async delete(id) {
    return apiRequest(`/colleges.php?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};

// Roles API
export const rolesApi = {
  async list() {
    return apiRequest('/roles.php');
  },

  async create(data) {
    return apiRequest('/roles.php', {
      method: 'POST',
      body: data,
    });
  },

  async update(id, data) {
    return apiRequest(`/roles.php?id=${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: data,
    });
  },

  async delete(id) {
    return apiRequest(`/roles.php?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};

// Settings API
export const settingsApi = {
  async get() {
    return apiRequest('/settings.php');
  },

  async update(data) {
    return apiRequest('/settings.php', {
      method: 'PUT',
      body: data,
    });
  },
};

// Test Results API
export const testApi = {
  async submit(candidateId, testNum, result) {
    return apiRequest('/test.php', {
      method: 'POST',
      body: { candidate_id: candidateId, test: testNum, result },
    });
  },
};

// Apply API (public)
export const applyApi = {
  async submit(data) {
    return fetch(`${API_BASE}/apply.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(data),
    }).then(async res => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(data.error || 'Application failed', res.status, data);
      return data;
    });
  },

  async getColleges() {
    const res = await fetch(`${API_BASE}/colleges.php`, {
      headers: { 'Accept': 'application/json' },
      credentials: 'include',
    });
    if (!res.ok) throw new ApiError('Failed to load colleges', res.status);
    return res.json();
  },

  async getRoles() {
    const res = await fetch(`${API_BASE}/roles.php`, {
      headers: { 'Accept': 'application/json' },
      credentials: 'include',
    });
    if (!res.ok) throw new ApiError('Failed to load roles', res.status);
    return res.json();
  },
};

// Dashboard API
export const dashboardApi = {
  async summary() {
    return apiRequest('/metrics.php?action=summary');
  },

  async funnel() {
    return apiRequest('/metrics.php?action=funnel');
  },

  async funnelByCollege() {
    return apiRequest('/metrics.php?action=funnel_by_college');
  },

  async exportDashboard() {
    return apiRequest('/metrics.php?action=export_dashboard');
  },
};

// Initialize CSRF token on load
let initPromise = null;
export function initApi() {
  if (!initPromise) {
    initPromise = fetchCsrfToken().catch(() => {});
  }
  return initPromise;
}

export { ApiError, apiRequest };