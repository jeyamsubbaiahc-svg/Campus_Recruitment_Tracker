/**
 * Charts Module - Chart.js Wrapper
 * Provides consistent chart creation and configuration for the dashboard
 */

import { showToast } from './toast.js';

let Chart = null;
let isLoading = false;
let loadPromise = null;

/**
 * Load Chart.js from local vendor
 */
async function loadChartJS() {
  if (Chart) return Chart;

  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    if (isLoading) {
      while (isLoading) await new Promise(r => setTimeout(r, 50));
      return Chart;
    }

    isLoading = true;

    try {
      // Check if already loaded globally
      if (window.Chart) {
        Chart = window.Chart;
        return Chart;
      }

      // Load from local vendor
      await loadScript('vendor/chart.umd.min.js');
      Chart = window.Chart;

      // Register default configuration
      configureDefaults();

      return Chart;
    } catch (err) {
      console.error('Failed to load Chart.js:', err);
      throw err;
    } finally {
      isLoading = false;
    }
  })();

  return loadPromise;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

function configureDefaults() {
  if (!Chart) return;

  Chart.defaults.font.family = 'var(--font-family)';
  Chart.defaults.font.size = 12;
  Chart.defaults.color = 'var(--color-gray-600)';
  Chart.defaults.borderColor = 'var(--color-gray-200)';
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.legend.labels.padding = 16;
  Chart.defaults.plugins.tooltip.backgroundColor = 'var(--color-gray-900)';
  Chart.defaults.plugins.tooltip.titleColor = 'var(--color-white)';
  Chart.defaults.plugins.tooltip.bodyColor = 'var(--color-white)';
  Chart.defaults.plugins.tooltip.borderColor = 'var(--color-gray-700)';
  Chart.defaults.plugins.tooltip.borderWidth = 1;
  Chart.defaults.plugins.tooltip.cornerRadius = 8;
  Chart.defaults.plugins.tooltip.padding = 12;
  Chart.defaults.plugins.tooltip.displayColors = true;
  Chart.defaults.scales.linear.grid.color = 'var(--color-gray-100)';
  Chart.defaults.scales.category.grid.display = false;
}

/**
 * Color palette for charts
 */
const PALETTE = {
  primary: ['#2563eb', '#3b82f6', '#60a5fa', '#93c5fd', '#bfdbfe'],
  success: ['#059669', '#10b981', '#34d399', '#6ee7b7', '#a7f3d0'],
  warning: ['#d97706', '#f59e0b', '#fbbf24', '#fcd34d', '#fef08a'],
  danger: ['#dc2626', '#ef4444', '#f87171', '#fca5a5', '#fecaca'],
  purple: ['#7c3aed', '#8b5cf6', '#a78bfa', '#c4b5fd', '#ddd6fe'],
  teal: ['#0d9488', '#14b8a6', '#2dd4bf', '#5eead4', '#99f6e4'],
  gray: ['#374151', '#4b5563', '#6b7280', '#9ca3af', '#d1d5db'],
};

const CATEGORICAL = [
  PALETTE.primary[0],
  PALETTE.success[0],
  PALETTE.warning[0],
  PALETTE.danger[0],
  PALETTE.purple[0],
  PALETTE.teal[0],
  PALETTE.gray[0],
];

/**
 * Get color with opacity
 */
function withOpacity(color, opacity) {
  const hex = color.replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

/**
 * Create gradient for area charts
 */
function createGradient(ctx, colorStops) {
  const gradient = ctx.createLinearGradient(0, 0, 0, ctx.canvas.height);
  colorStops.forEach(([offset, color]) => gradient.addColorStop(offset, color));
  return gradient;
}

/**
 * Chart creators
 */

export async function createStageFunnelChart(canvas, data) {
  await loadChartJS();

  const stages = data.stages || [];
  const counts = data.counts || [];
  const colors = data.colors || CATEGORICAL;

  const ctx = canvas.getContext('2d');

  // Calculate funnel widths
  const maxCount = Math.max(...counts, 1);
  const widths = counts.map(c => c / maxCount);

  return new Chart(ctx, {
    type: 'bar',
    data: {
      labels: stages,
      datasets: [{
        label: 'Candidates',
        data: counts,
        backgroundColor: widths.map((w, i) => withOpacity(colors[i % colors.length], 0.8)),
        borderColor: colors.map((c, i) => colors[i % colors.length]),
        borderWidth: 1,
        borderRadius: 4,
        barPercentage: 0.8,
        categoryPercentage: 0.9,
      }],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { right: 20 } },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.raw} candidates`,
          },
        },
      },
      scales: {
        x: {
          beginAtZero: true,
          grid: { color: 'var(--color-gray-100)' },
          ticks: { stepSize: 1 },
        },
        y: {
          grid: { display: false },
        },
      },
    },
  });
}

export async function createStageTrendChart(canvas, data) {
  await loadChartJS();

  const labels = data.labels || [];
  const datasets = data.datasets || [];

  const ctx = canvas.getContext('2d');

  const chartDatasets = datasets.map((ds, i) => ({
    label: ds.label,
    data: ds.data,
    borderColor: ds.color || CATEGORICAL[i % CATEGORICAL.length],
    backgroundColor: withOpacity(ds.color || CATEGORICAL[i % CATEGORICAL.length], 0.1),
    fill: true,
    tension: 0.3,
    pointRadius: 4,
    pointHoverRadius: 6,
    pointBackgroundColor: 'var(--color-white)',
    pointBorderWidth: 2,
  }));

  return new Chart(ctx, {
    type: 'line',
    data: { labels, datasets: chartDatasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'top' },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.dataset.label}: ${ctx.raw}`,
          },
        },
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          beginAtZero: true,
          grid: { color: 'var(--color-gray-100)' },
          ticks: { stepSize: 1 },
        },
      },
    },
  });
}

export async function createConversionFunnelChart(canvas, data) {
  await loadChartJS();

  const stages = data.stages || [];
  const counts = data.counts || [];
  const rates = data.rates || [];

  const ctx = canvas.getContext('2d');

  return new Chart(ctx, {
    type: 'funnel',
    data: {
      labels: stages,
      datasets: [{
        label: 'Conversion',
        data: counts,
        backgroundColor: CATEGORICAL.map(c => withOpacity(c, 0.8)),
        borderColor: CATEGORICAL,
        borderWidth: 1,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => {
              const idx = ctx.dataIndex;
              return [
                `Candidates: ${ctx.raw}`,
                `Conversion: ${rates[idx]?.toFixed(1) || '—'}%`,
              ];
            },
          },
        },
        datalabels: {
          color: 'var(--color-gray-900)',
          font: { weight: '600', size: 12 },
          formatter: (value, ctx) => {
            const idx = ctx.dataIndex;
            return `${value} (${rates[idx]?.toFixed(1) || '—'}%)`;
          },
        },
      },
    },
  });
}

export async function createSourceDistributionChart(canvas, data) {
  await loadChartJS();

  const labels = data.labels || [];
  const values = data.values || [];

  const ctx = canvas.getContext('2d');

  return new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data: values,
        backgroundColor: CATEGORICAL.map(c => withOpacity(c, 0.8)),
        borderColor: CATEGORICAL,
        borderWidth: 2,
        borderRadius: 4,
        spacing: 2,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '60%',
      plugins: {
        legend: { position: 'right', labels: { boxWidth: 12, boxHeight: 12 } },
        tooltip: {
          callbacks: {
            label: ctx => {
              const total = ctx.chart.data.datasets[0].data.reduce((a, b) => a + b, 0);
              const pct = ((ctx.raw / total) * 100).toFixed(1);
              return ` ${ctx.label}: ${ctx.raw} (${pct}%)`;
            },
          },
        },
      },
    },
  });
}

export async function createCollegePerformanceChart(canvas, data) {
  await loadChartJS();

  const colleges = data.colleges || [];
  const applied = data.applied || [];
  const selected = data.selected || [];
  const joined = data.joined || [];

  const ctx = canvas.getContext('2d');

  return new Chart(ctx, {
    type: 'bar',
    data: {
      labels: colleges,
      datasets: [
        {
          label: 'Applied',
          data: applied,
          backgroundColor: withOpacity(PALETTE.primary[1], 0.8),
          borderColor: PALETTE.primary[1],
          borderWidth: 1,
        },
        {
          label: 'Selected',
          data: selected,
          backgroundColor: withOpacity(PALETTE.success[1], 0.8),
          borderColor: PALETTE.success[1],
          borderWidth: 1,
        },
        {
          label: 'Joined',
          data: joined,
          backgroundColor: withOpacity(PALETTE.warning[1], 0.8),
          borderColor: PALETTE.warning[1],
          borderWidth: 1,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'top' },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.dataset.label}: ${ctx.raw}`,
          },
        },
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          beginAtZero: true,
          grid: { color: 'var(--color-gray-100)' },
          ticks: { stepSize: 1 },
        },
      },
    },
  });
}

export async function createAIDistributionChart(canvas, data) {
  await loadChartJS();

  const ranges = data.ranges || ['0-20', '21-40', '41-60', '61-80', '81-100'];
  const counts = data.counts || [];

  const ctx = canvas.getContext('2d');

  const colors = [
    withOpacity(PALETTE.danger[0], 0.8),
    withOpacity(PALETTE.warning[0], 0.8),
    withOpacity(PALETTE.primary[0], 0.8),
    withOpacity(PALETTE.teal[0], 0.8),
    withOpacity(PALETTE.success[0], 0.8),
  ];

  return new Chart(ctx, {
    type: 'bar',
    data: {
      labels: ranges,
      datasets: [{
        label: 'Candidates',
        data: counts,
        backgroundColor: colors,
        borderColor: colors.map(c => c.replace('0.8', '1')),
        borderWidth: 1,
        borderRadius: 4,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.raw} candidates`,
          },
        },
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          beginAtZero: true,
          grid: { color: 'var(--color-gray-100)' },
          ticks: { stepSize: 1 },
        },
      },
    },
  });
}

export async function createMonthlyTrendChart(canvas, data) {
  await loadChartJS();

  const months = data.months || [];
  const applied = data.applied || [];
  const screened = data.screened || [];
  const interviewed = data.interviewed || [];
  const selected = data.selected || [];
  const joined = data.joined || [];

  const ctx = canvas.getContext('2d');

  return new Chart(ctx, {
    type: 'line',
    data: {
      labels: months,
      datasets: [
        {
          label: 'Applied',
          data: applied,
          borderColor: PALETTE.primary[0],
          backgroundColor: withOpacity(PALETTE.primary[0], 0.1),
          fill: true,
          tension: 0.3,
          pointRadius: 3,
        },
        {
          label: 'Screened',
          data: screened,
          borderColor: PALETTE.purple[0],
          backgroundColor: withOpacity(PALETTE.purple[0], 0.1),
          fill: true,
          tension: 0.3,
          pointRadius: 3,
        },
        {
          label: 'Interviewed',
          data: interviewed,
          borderColor: PALETTE.warning[0],
          backgroundColor: withOpacity(PALETTE.warning[0], 0.1),
          fill: true,
          tension: 0.3,
          pointRadius: 3,
        },
        {
          label: 'Selected',
          data: selected,
          borderColor: PALETTE.success[0],
          backgroundColor: withOpacity(PALETTE.success[0], 0.1),
          fill: true,
          tension: 0.3,
          pointRadius: 3,
        },
        {
          label: 'Joined',
          data: joined,
          borderColor: PALETTE.teal[0],
          backgroundColor: withOpacity(PALETTE.teal[0], 0.1),
          fill: true,
          tension: 0.3,
          pointRadius: 3,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'top' },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.dataset.label}: ${ctx.raw}`,
          },
        },
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          beginAtZero: true,
          grid: { color: 'var(--color-gray-100)' },
          ticks: { stepSize: 1 },
        },
      },
    },
  });
}

export async function createRolePerformanceChart(canvas, data) {
  await loadChartJS();

  const roles = data.roles || [];
  const applied = data.applied || [];
  const qualified = data.qualified || [];
  const selected = data.selected || [];

  const ctx = canvas.getContext('2d');

  return new Chart(ctx, {
    type: 'bar',
    data: {
      labels: roles,
      datasets: [
        {
          label: 'Applied',
          data: applied,
          backgroundColor: withOpacity(PALETTE.primary[1], 0.8),
          borderColor: PALETTE.primary[1],
          borderWidth: 1,
        },
        {
          label: 'Qualified',
          data: qualified,
          backgroundColor: withOpacity(PALETTE.purple[1], 0.8),
          borderColor: PALETTE.purple[1],
          borderWidth: 1,
        },
        {
          label: 'Selected',
          data: selected,
          backgroundColor: withOpacity(PALETTE.success[1], 0.8),
          borderColor: PALETTE.success[1],
          borderWidth: 1,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'top' },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.dataset.label}: ${ctx.raw}`,
          },
        },
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          beginAtZero: true,
          grid: { color: 'var(--color-gray-100)' },
          ticks: { stepSize: 1 },
        },
      },
    },
  });
}

/**
 * Destroy chart instance
 */
export function destroyChart(chart) {
  if (chart && typeof chart.destroy === 'function') {
    chart.destroy();
  }
}

/**
 * Resize all charts
 */
export function resizeCharts(charts) {
  Object.values(charts).forEach(chart => {
    if (chart && typeof chart.resize === 'function') {
      chart.resize();
    }
  });
}

/**
 * Update chart theme (light/dark)
 */
export function updateChartTheme(charts, isDark) {
  const textColor = isDark ? 'var(--color-gray-300)' : 'var(--color-gray-600)';
  const gridColor = isDark ? 'var(--color-gray-700)' : 'var(--color-gray-100)';
  const bgColor = isDark ? 'var(--color-gray-800)' : 'var(--color-white)';

  Object.values(charts).forEach(chart => {
    if (!chart || !chart.options) return;

    chart.options.color = textColor;
    chart.options.plugins.tooltip.backgroundColor = isDark ? 'var(--color-gray-900)' : 'var(--color-gray-900)';

    if (chart.options.scales) {
      Object.values(chart.options.scales).forEach(scale => {
        if (scale.grid) scale.grid.color = gridColor;
        if (scale.ticks) scale.ticks.color = textColor;
      });
    }

    chart.update('none');
  });
}

/**
 * Format number for display
 */
export function formatNumber(num) {
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
  return num.toString();
}

/**
 * Calculate percentage
 */
export function calculatePercentage(value, total) {
  if (!total) return 0;
  return ((value / total) * 100).toFixed(1);
}

export { CATEGORICAL, PALETTE, withOpacity };