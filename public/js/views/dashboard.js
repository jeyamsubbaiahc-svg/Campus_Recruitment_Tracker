/**
 * Dashboard View Renderer
 */

import { dashboardApi } from '../api.js';
import { showToast } from '../toast.js';

/**
 * Render dashboard view
 * @param {HTMLElement} container - Container element
 * @param {Object} state - Application state
 * @returns {Object} View instance with cleanup methods
 */
export function renderDashboard(container, state) {
  let destroyCallbacks = [];

  async function load() {
    container.innerHTML = `
      <div class="dashboard-header">
        <h1 class="dashboard-title">Dashboard</h1>
        <p class="dashboard-subtitle">Overview of your recruitment pipeline</p>
      </div>

      <div class="stat-grid" id="stats-grid">
        <div class="stat-card">
          <div class="stat-icon primary"><div class="spinner"></div></div>
          <div class="stat-content">
            <div class="stat-value">--</div>
            <div class="stat-label">Total Candidates</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon success"><div class="spinner"></div></div>
          <div class="stat-content">
            <div class="stat-value">--</div>
            <div class="stat-label">Shortlisted</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon warning"><div class="spinner"></div></div>
          <div class="stat-content">
            <div class="stat-value">--</div>
            <div class="stat-label">Test 1 Pending</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon info"><div class="spinner"></div></div>
          <div class="stat-content">
            <div class="stat-value">--</div>
            <div class="stat-label">HR Ready</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon danger"><div class="spinner"></div></div>
          <div class="stat-content">
            <div class="stat-value">--</div>
            <div class="stat-label">Dropped</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon primary"><div class="spinner"></div></div>
          <div class="stat-content">
            <div class="stat-value">--</div>
            <div class="stat-label">Joined</div>
          </div>
        </div>
      </div>

      <div class="chart-grid" id="charts-grid">
        <div class="chart-card">
          <div class="chart-card-header">
            <h3 class="chart-card-title">Funnel Overview</h3>
          </div>
          <div class="chart-card-body">
            <canvas id="funnel-chart" aria-label="Funnel chart showing candidates per stage"></canvas>
          </div>
        </div>
        <div class="chart-card">
          <div class="chart-card-header">
            <h3 class="chart-card-title">By College</h3>
          </div>
          <div class="chart-card-body">
            <canvas id="college-chart" aria-label="Bar chart showing candidates by college"></canvas>
          </div>
        </div>
      </div>

      <div class="chart-grid" id="charts-grid-2">
        <div class="chart-card">
          <div class="chart-card-header">
            <h3 class="chart-card-title">Stage Distribution</h3>
          </div>
          <div class="chart-card-body">
            <canvas id="stage-chart" aria-label="Doughnut chart showing stage distribution"></canvas>
          </div>
        </div>
        <div class="chart-card">
          <div class="chart-card-header">
            <h3 class="chart-card-title">Conversion Rates</h3>
          </div>
          <div class="chart-card-body">
            <canvas id="conversion-chart" aria-label="Bar chart showing conversion rates between stages"></canvas>
          </div>
        </div>
      </div>
    `;

    await loadData();
  }

  async function loadData() {
    try {
      const [summary, funnel, collegeData] = await Promise.all([
        dashboardApi.summary(),
        dashboardApi.funnel(),
        dashboardApi.funnelByCollege(),
      ]);

      renderStats(summary);
      renderFunnelChart(funnel);
      renderCollegeChart(collegeData);
      renderStageChart(funnel);
      renderConversionChart(funnel);
    } catch (err) {
      console.error('Dashboard load failed:', err);
      showToast('Failed to load dashboard data', 'error');
    }
  }

  function renderStats(summary) {
    const statsGrid = document.getElementById('stats-grid');
    if (!statsGrid || !summary) return;

    const stats = [
      { key: 'total', label: 'Total Candidates', iconClass: 'primary' },
      { key: 'shortlisted', label: 'Shortlisted', iconClass: 'success' },
      { key: 'test1_pending', label: 'Test 1 Pending', iconClass: 'warning' },
      { key: 'hr_ready', label: 'HR Ready', iconClass: 'info' },
      { key: 'dropped', label: 'Dropped', iconClass: 'danger' },
      { key: 'joined', label: 'Joined', iconClass: 'primary' },
    ];

    statsGrid.innerHTML = stats.map(stat => `
      <div class="stat-card">
        <div class="stat-icon ${stat.iconClass}">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            ${getStatIcon(stat.key)}
          </svg>
        </div>
        <div class="stat-content">
          <div class="stat-value">${formatNumber(summary[stat.key] || 0)}</div>
          <div class="stat-label">${stat.label}</div>
        </div>
      </div>
    `).join('');
  }

  function getStatIcon(key) {
    const icons = {
      total: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
      shortlisted: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
      test1_pending: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="6" x2="12" y2="12"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
      hr_ready: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
      dropped: '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
      joined: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    };
    return icons[key] || icons.total;
  }

  function formatNumber(num) {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toString();
  }

  let funnelChart = null;
  let collegeChart = null;
  let stageChart = null;
  let conversionChart = null;

  function renderFunnelChart(funnel) {
    const ctx = document.getElementById('funnel-chart');
    if (!ctx || !funnel) return;

    const labels = funnel.map(f => f.stage_label);
    const data = funnel.map(f => f.count);
    const colors = funnel.map(f => getStageColor(f.stage));

    if (funnelChart) funnelChart.destroy();

    funnelChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Candidates',
          data,
          backgroundColor: colors,
          borderColor: colors.map(c => c.replace('0.6', '1')),
          borderWidth: 1,
          borderRadius: 6,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => `${ctx.raw} candidates`,
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: 'var(--color-gray-200)' },
            ticks: { color: 'var(--color-gray-600)' },
          },
          y: {
            grid: { display: false },
            ticks: { color: 'var(--color-gray-600)' },
          },
        },
      },
    });
  }

  function renderCollegeChart(collegeData) {
    const ctx = document.getElementById('college-chart');
    if (!ctx || !collegeData?.length) return;

    // Top 10 colleges
    const top10 = collegeData.slice(0, 10);
    const labels = top10.map(c => c.college_name);
    const data = top10.map(c => c.total);

    if (collegeChart) collegeChart.destroy();

    collegeChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Candidates',
          data,
          backgroundColor: 'var(--color-primary)',
          borderRadius: 6,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: 'var(--color-gray-200)' },
            ticks: { color: 'var(--color-gray-600)' },
          },
          y: {
            grid: { display: false },
            ticks: { color: 'var(--color-gray-600)' },
          },
        },
      },
    });
  }

  function renderStageChart(funnel) {
    const ctx = document.getElementById('stage-chart');
    if (!ctx || !funnel) return;

    const labels = funnel.map(f => f.stage_label);
    const data = funnel.map(f => f.count);
    const colors = funnel.map(f => getStageColor(f.stage));

    if (stageChart) stageChart.destroy();

    stageChart = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: colors,
          borderWidth: 2,
          borderColor: 'var(--color-white)',
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'right',
            labels: { color: 'var(--color-gray-600)', padding: 16, usePointStyle: true },
          },
        },
        cutout: '60%',
      },
    });
  }

  function renderConversionChart(funnel) {
    const ctx = document.getElementById('conversion-chart');
    if (!ctx || !funnel) return;

    // Calculate conversion rates between stages
    const stages = ['contacted', 'screened', 'shortlisted', 'test1_sent', 'test2_sent', 'hr_ready', 'offered', 'joined'];
    const conversions = [];
    const labels = [];

    for (let i = 1; i < stages.length; i++) {
      const from = funnel.find(f => f.stage === stages[i - 1]);
      const to = funnel.find(f => f.stage === stages[i]);
      if (from && from.count > 0) {
        const rate = ((to?.count || 0) / from.count * 100).toFixed(1);
        conversions.push(parseFloat(rate));
        labels.push(`${getStageLabel(stages[i - 1])} → ${getStageLabel(stages[i])}`);
      }
    }

    if (conversionChart) conversionChart.destroy();

    conversionChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Conversion %',
          data: conversions,
          backgroundColor: 'var(--color-info)',
          borderRadius: 6,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
        },
        scales: {
          y: {
            beginAtZero: true,
            max: 100,
            grid: { color: 'var(--color-gray-200)' },
            ticks: { color: 'var(--color-gray-600)', callback: v => v + '%' },
          },
          x: {
            grid: { display: false },
            ticks: { color: 'var(--color-gray-600)', maxRotation: 45, minRotation: 45 },
          },
        },
      },
    });
  }

  function getStageColor(stage) {
    const colors = {
      contacted: 'rgba(59, 130, 246, 0.6)',
      screened: 'rgba(139, 92, 246, 0.6)',
      shortlisted: 'rgba(6, 182, 212, 0.6)',
      test1_sent: 'rgba(245, 158, 11, 0.6)',
      test2_sent: 'rgba(236, 72, 153, 0.6)',
      hr_ready: 'rgba(16, 185, 129, 0.6)',
      offered: 'rgba(34, 197, 94, 0.6)',
      joined: 'rgba(5, 150, 105, 0.6)',
      dropped: 'rgba(239, 68, 68, 0.6)',
    };
    return colors[stage] || 'rgba(100, 116, 139, 0.6)';
  }

  function getStageLabel(stage) {
    const labels = {
      contacted: 'Contacted',
      screened: 'Screened',
      shortlisted: 'Shortlisted',
      test1_sent: 'Test 1 Sent',
      test2_sent: 'Test 2 Sent',
      hr_ready: 'HR Ready',
      offered: 'Offered',
      joined: 'Joined',
      dropped: 'Dropped',
    };
    return labels[stage] || stage;
  }

  // Initial load
  load();

  // Return view instance
  return {
    destroy() {
      [funnelChart, collegeChart, stageChart, conversionChart].forEach(c => c?.destroy());
      destroyCallbacks.forEach(cb => cb());
    },
    onSearch() {}, // No search on dashboard
    refresh: load,
  };
}