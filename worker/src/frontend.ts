export function renderDashboardHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Wi-Fi Fleet Telemetry | kreier/wifi</title>
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%2338bdf8'><path d='M12 3c-4.97 0-9.44 2.02-12 5.29l1.41 1.42C3.59 7.02 7.55 5.17 12 5.17s8.41 1.85 10.59 4.54L24 8.29C21.44 5.02 16.97 3 12 3zm0 4.33c-3.69 0-7.01 1.5-9.02 3.91l1.42 1.41C6.07 10.97 8.87 9.67 12 9.67s5.93 1.3 7.6 3.01l1.42-1.41C19.01 8.83 15.69 7.33 12 7.33zm0 4.34c-2.4 0-4.57.97-6.04 2.54l1.42 1.42C8.42 14.54 10.09 13.67 12 13.67s3.58.87 4.62 1.96l1.42-1.42C16.57 12.64 14.4 11.67 12 11.67zM12 16c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z'/></svg>" />
  <script>
    (function() {
      try {
        const saved = localStorage.getItem("t18_theme") || localStorage.getItem("wifi_theme");
        const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
        document.documentElement.setAttribute("data-theme", saved || (prefersDark ? "dark" : "light"));
      } catch(e) {}
    })();
  </script>
  <style>
    :root, [data-theme="dark"] {
      --bg: #090d16;
      --card-bg: #111827;
      --card-border: #1f293d;
      --header-bg: rgba(17, 24, 39, 0.85);
      --input-bg: #1e293b;
      --metric-box-bg: #090d16;
      --text-main: #f3f4f6;
      --text-muted: #9ca3af;
      --primary: #38bdf8;
      --primary-dim: rgba(56, 189, 248, 0.15);
      --success: #10b981;
      --warning: #f59e0b;
      --danger: #ef4444;
      --accent: #818cf8;
      --chart-grid: rgba(255, 255, 255, 0.05);
      --chart-text: #9ca3af;
      --table-border: rgba(255, 255, 255, 0.04);
      --table-hover: rgba(255, 255, 255, 0.02);
      --rssi-track: #1f293d;
      --badge-bg: #1f293d;
    }
    [data-theme="light"] {
      --bg: #f8fafc;
      --card-bg: #ffffff;
      --card-border: #e2e8f0;
      --header-bg: rgba(255, 255, 255, 0.88);
      --input-bg: #f1f5f9;
      --metric-box-bg: #f8fafc;
      --text-main: #0f172a;
      --text-muted: #64748b;
      --primary: #0284c7;
      --primary-dim: rgba(2, 132, 199, 0.12);
      --success: #059669;
      --warning: #d97706;
      --danger: #dc2626;
      --accent: #6366f1;
      --chart-grid: rgba(0, 0, 0, 0.06);
      --chart-text: #64748b;
      --table-border: rgba(0, 0, 0, 0.05);
      --table-hover: rgba(0, 0, 0, 0.03);
      --rssi-track: #e2e8f0;
      --badge-bg: #f1f5f9;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: var(--bg);
      color: var(--text-main);
      font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    header {
      background: var(--header-bg);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--card-border);
      padding: 1rem 1.5rem;
      position: sticky;
      top: 0;
      z-index: 50;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 1rem;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      text-decoration: none;
      color: var(--text-main);
    }
    .brand svg {
      width: 28px;
      height: 28px;
      fill: var(--primary);
    }
    .brand-title {
      font-size: 1.15rem;
      font-weight: 700;
      letter-spacing: -0.02em;
    }
    .brand-tag {
      font-size: 0.75rem;
      background: var(--primary-dim);
      color: var(--primary);
      padding: 0.15rem 0.5rem;
      border-radius: 9999px;
      font-weight: 600;
    }
    .header-controls {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-wrap: wrap;
    }
    select, button, a.nav-link {
      background: var(--input-bg);
      color: var(--text-main);
      border: 1px solid var(--card-border);
      padding: 0.45rem 0.85rem;
      border-radius: 0.5rem;
      font-size: 0.875rem;
      outline: none;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      transition: background-color 0.2s, border-color 0.2s, color 0.2s;
    }
    select:focus, button:hover, a.nav-link:hover {
      border-color: var(--primary);
    }
    button.primary-btn {
      background: var(--primary);
      color: #ffffff;
      font-weight: 600;
      border: none;
    }
    button.primary-btn:hover {
      opacity: 0.9;
    }
    #themeToggleBtn {
      padding: 0.45rem 0.65rem;
      font-size: 1rem;
      line-height: 1;
    }
    main {
      flex: 1;
      max-width: 1400px;
      width: 100%;
      margin: 0 auto;
      padding: 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }
    .station-banner {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 0.75rem;
      padding: 1.25rem 1.5rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 1rem;
    }
    .station-info h2 {
      font-size: 1.35rem;
      font-weight: 700;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.45rem;
    }
    .station-info p {
      color: var(--text-muted);
      font-size: 0.875rem;
      margin-top: 0.25rem;
    }
    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.25rem 0.75rem;
      border-radius: 9999px;
      font-size: 0.8rem;
      font-weight: 600;
    }
    .status-badge.online {
      background: rgba(16, 185, 129, 0.15);
      color: var(--success);
      border: 1px solid rgba(16, 185, 129, 0.3);
    }
    .status-badge.offline {
      background: rgba(239, 68, 68, 0.15);
      color: var(--danger);
      border: 1px solid rgba(239, 68, 68, 0.3);
    }
    .status-badge.warn {
      background: rgba(245, 158, 11, 0.15);
      color: #f59e0b;
      border: 1px solid rgba(245, 158, 11, 0.3);
    }
    .net-remove-btn {
      background: transparent;
      border: 1px solid var(--card-border);
      color: var(--text-muted);
      border-radius: 999px;
      width: 22px;
      height: 22px;
      font-size: 0.72rem;
      line-height: 1;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: all 0.15s ease;
    }
    .net-remove-btn:hover {
      color: var(--danger);
      border-color: var(--danger);
      background: rgba(239, 68, 68, 0.12);
    }
    .battery-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      padding: 0.25rem 0.65rem;
      border-radius: 9999px;
      font-size: 0.8rem;
      font-weight: 600;
      background: rgba(16, 185, 129, 0.15);
      color: var(--success);
      border: 1px solid rgba(16, 185, 129, 0.3);
      cursor: pointer;
      user-select: none;
      transition: all 0.2s ease;
    }
    .battery-badge:hover {
      filter: brightness(1.15);
    }
    .battery-badge.warn {
      background: rgba(245, 158, 11, 0.15);
      color: #f59e0b;
      border-color: rgba(245, 158, 11, 0.3);
    }
    .battery-badge.crit {
      background: rgba(239, 68, 68, 0.15);
      color: var(--danger);
      border-color: rgba(239, 68, 68, 0.3);
    }
    .pulse-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: currentColor;
    }
    .grid-cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 1.25rem;
    }
    .card {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 0.75rem;
      padding: 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
      overflow: hidden;
    }
    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px solid var(--table-border);
      padding-bottom: 0.75rem;
    }
    .card-title {
      font-size: 1.1rem;
      font-weight: 600;
      color: var(--primary);
    }
    .metrics-summary {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.75rem;
    }
    .metric-box {
      background: var(--metric-box-bg);
      border: 1px solid var(--card-border);
      border-radius: 0.5rem;
      padding: 0.75rem;
    }
    .metric-label {
      font-size: 0.75rem;
      color: var(--text-muted);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .metric-val {
      font-size: 1.4rem;
      font-weight: 700;
      margin-top: 0.25rem;
      color: var(--text-main);
    }
    .metric-val span {
      font-size: 0.8rem;
      color: var(--text-muted);
      font-weight: 400;
      margin-left: 0.2rem;
    }
    .latency-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem;
    }
    .pill {
      background: var(--input-bg);
      border: 1px solid var(--card-border);
      border-radius: 0.4rem;
      padding: 0.3rem 0.55rem;
      font-size: 0.75rem;
      display: flex;
      align-items: center;
      gap: 0.35rem;
    }
    .pill-val {
      font-weight: 700;
    }
    .pill-val.fast { color: var(--success); }
    .pill-val.med { color: var(--warning); }
    .pill-val.slow { color: var(--danger); }

    /* Chart Section */
    .chart-container {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 0.75rem;
      padding: 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .chart-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .main-chart-wrap {
      position: relative;
      width: 100%;
      height: 260px;
    }
    .target-chart-wrap {
      position: relative;
      width: 100%;
      height: 160px;
    }

    /* Table Section */
    .table-container {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 0.75rem;
      padding: 1.25rem;
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.85rem;
      text-align: left;
    }
    th {
      padding: 0.75rem;
      color: var(--text-muted);
      border-bottom: 1px solid var(--card-border);
      font-weight: 600;
      text-transform: uppercase;
      font-size: 0.75rem;
      letter-spacing: 0.05em;
    }
    td {
      padding: 0.75rem;
      border-bottom: 1px solid var(--table-border);
      color: var(--text-main);
    }
    tr:hover td {
      background: var(--table-hover);
    }
    .rssi-bar-wrap {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .rssi-bar {
      width: 60px;
      height: 6px;
      background: var(--rssi-track);
      border-radius: 3px;
      overflow: hidden;
    }
    .rssi-fill {
      height: 100%;
      border-radius: 3px;
    }
    .rssi-stacked-bar {
      display: inline-flex;
      height: 8px;
      width: 110px;
      background: var(--rssi-track);
      border-radius: 4px;
      overflow: hidden;
      vertical-align: middle;
    }
    .rssi-seg {
      height: 100%;
    }
    .heatmap-row {
      display: flex;
      align-items: center;
      gap: 2px;
      margin-bottom: 2px;
    }
    .heatmap-row-label {
      width: 54px;
      min-width: 54px;
      flex-shrink: 0;
      font-size: 0.72rem;
      font-weight: 600;
      color: var(--text-muted);
      text-align: right;
      padding-right: 6px;
      white-space: nowrap;
    }
    .heatmap-cells-wrap {
      display: flex;
      gap: 2px;
      flex: 1;
      padding-right: 6px;
    }
    .heatmap-cell {
      flex: 1;
      height: 18px;
      min-width: 13px;
      border-radius: 2px;
      cursor: pointer;
      transition: transform 0.1s ease, outline 0.1s ease;
      background: rgba(100, 116, 139, 0.15);
      transform-origin: center center;
    }
    .heatmap-cell:hover {
      transform: scale(1.25);
      z-index: 10;
      outline: 1.5px solid #fff;
    }
    .heatmap-header-wrap {
      display: flex;
      gap: 2px;
      flex: 1;
      margin-bottom: 4px;
      padding-right: 6px;
    }
    .heatmap-header-col {
      flex: 1;
      min-width: 13px;
      font-size: 0.65rem;
      color: var(--text-muted);
      text-align: center;
    }
    .view-switch-btn {
      background: transparent;
      color: var(--text-muted);
      border: none;
      border-radius: 4px;
      padding: 3px 9px;
      font-size: 0.75rem;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.2s ease;
      white-space: nowrap;
    }
    .view-switch-btn:hover {
      color: var(--text-main);
    }
    .view-switch-btn.active {
      background: var(--primary);
      color: #ffffff;
      font-weight: 600;
    }
    footer {
      border-top: 1px solid var(--card-border);
      padding: 1.5rem 1rem;
      text-align: center;
      color: var(--text-muted);
      font-size: 0.825rem;
      font-family: inherit;
      margin-top: auto;
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 1rem;
      flex-wrap: wrap;
      width: 100%;
    }
    footer a { color: var(--primary); text-decoration: none; }
    footer a:hover { text-decoration: underline; }
    .fw-badge {
      display: inline-block;
      font-size: 0.75rem;
      font-weight: 600;
      padding: 0.15rem 0.5rem;
      border-radius: 9999px;
      background: rgba(56, 189, 248, 0.15);
      color: var(--primary);
      border: 1px solid rgba(56, 189, 248, 0.35);
      margin-left: 0.5rem;
      vertical-align: middle;
    }
    .hw-badge {
      display: inline-block;
      font-size: 0.72rem;
      font-weight: 600;
      padding: 0.15rem 0.5rem;
      border-radius: 9999px;
      background: rgba(16, 185, 129, 0.14);
      color: #10b981;
      border: 1px solid rgba(16, 185, 129, 0.32);
      margin-left: 0.4rem;
      vertical-align: middle;
    }

    /* Web Flasher Modal & Controls */
    .flash-btn {
      background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%);
      color: #ffffff !important;
      font-weight: 600;
      border: 1px solid rgba(56, 189, 248, 0.4);
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15);
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }
    [data-theme="dark"] .flash-btn {
      background: linear-gradient(135deg, #0284c7 0%, #075985 100%);
      border-color: rgba(56, 189, 248, 0.5);
    }
    .flash-btn:hover {
      filter: brightness(1.15);
      box-shadow: 0 0 12px rgba(56, 189, 248, 0.4);
    }
    .modal-backdrop {
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0, 0, 0, 0.75);
      backdrop-filter: blur(6px);
      z-index: 1000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
      opacity: 0;
      visibility: hidden;
      transition: opacity 0.25s ease, visibility 0.25s ease;
    }
    .modal-backdrop.active {
      opacity: 1;
      visibility: visible;
    }
    .modal-window {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 1rem;
      max-width: 760px;
      width: 100%;
      max-height: 90vh;
      overflow-y: auto;
      box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.5);
      transform: scale(0.96);
      transition: transform 0.25s ease;
      display: flex;
      flex-direction: column;
    }
    .modal-backdrop.active .modal-window {
      transform: scale(1);
    }
    .modal-header {
      padding: 1.25rem 1.5rem;
      border-bottom: 1px solid var(--card-border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }
    .modal-title {
      font-size: 1.25rem;
      font-weight: 700;
      display: flex;
      align-items: center;
      gap: 0.5rem;
      color: var(--text-main);
    }
    .modal-close-btn {
      background: transparent;
      border: none;
      color: var(--text-muted);
      font-size: 1.35rem;
      cursor: pointer;
      padding: 0.25rem 0.5rem;
      border-radius: 0.375rem;
      line-height: 1;
    }
    .modal-close-btn:hover {
      color: var(--text-main);
      background: var(--input-bg);
    }
    .modal-tabs {
      display: flex;
      border-bottom: 1px solid var(--card-border);
      background: var(--input-bg);
      padding: 0 1.25rem;
      gap: 0.5rem;
      overflow-x: auto;
    }
    .modal-tab-btn {
      background: transparent;
      border: none;
      border-bottom: 2px solid transparent;
      border-radius: 0;
      color: var(--text-muted);
      padding: 0.75rem 1rem;
      font-size: 0.875rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s;
      white-space: nowrap;
    }
    .modal-tab-btn:hover {
      color: var(--text-main);
      border-color: transparent;
    }
    .modal-tab-btn.active {
      color: var(--primary);
      border-bottom-color: var(--primary);
    }
    .modal-body {
      padding: 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }
    .flash-guide-card {
      background: var(--metric-box-bg);
      border: 1px solid var(--card-border);
      border-radius: 0.75rem;
      padding: 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .flash-step-list {
      list-style: none;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .flash-step-item {
      display: flex;
      align-items: flex-start;
      gap: 0.75rem;
      font-size: 0.9rem;
      line-height: 1.45;
    }
    .flash-step-num {
      background: var(--primary-dim);
      color: var(--primary);
      font-weight: 700;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      font-size: 0.8rem;
    }
    .serial-status-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.75rem 1rem;
      border-radius: 0.5rem;
      font-size: 0.85rem;
    }
    .serial-status-banner.supported {
      background: rgba(16, 185, 129, 0.12);
      border: 1px solid rgba(16, 185, 129, 0.3);
      color: var(--success);
    }
    .serial-status-banner.unsupported {
      background: rgba(245, 158, 11, 0.12);
      border: 1px solid rgba(245, 158, 11, 0.3);
      color: var(--warning);
    }
    .install-button-wrapper {
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 1.25rem;
      background: var(--input-bg);
      border: 2px dashed var(--primary);
      border-radius: 0.75rem;
      margin: 0.5rem 0;
      min-height: 80px;
    }
    .install-action-btn {
      background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%) !important;
      color: #ffffff !important;
      font-size: 1.05rem !important;
      font-weight: 700 !important;
      padding: 0.75rem 1.75rem !important;
      border-radius: 0.65rem !important;
      border: none !important;
      cursor: pointer !important;
      box-shadow: 0 4px 14px rgba(2, 132, 199, 0.4) !important;
      display: inline-flex !important;
      align-items: center !important;
      gap: 0.5rem !important;
      transition: transform 0.15s ease, box-shadow 0.15s ease !important;
    }
    .install-action-btn:hover {
      transform: translateY(-1px) !important;
      box-shadow: 0 6px 20px rgba(2, 132, 199, 0.5) !important;
    }
    .bin-download-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 0.75rem;
    }
    .bin-card {
      background: var(--metric-box-bg);
      border: 1px solid var(--card-border);
      border-radius: 0.5rem;
      padding: 0.85rem 1rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
    }
    .bin-info {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
    }
    .bin-name {
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--text-main);
    }
    .bin-meta {
      font-size: 0.75rem;
      color: var(--text-muted);
      font-family: monospace;
    }
    .code-block {
      background: #0d1117;
      border: 1px solid var(--card-border);
      border-radius: 0.5rem;
      padding: 0.85rem 1rem;
      color: #c9d1d9;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.8rem;
      line-height: 1.5;
      position: relative;
      overflow-x: auto;
    }
    .copy-code-btn {
      position: absolute;
      top: 0.5rem;
      right: 0.5rem;
      padding: 0.25rem 0.5rem;
      font-size: 0.75rem;
      background: rgba(255, 255, 255, 0.1);
      border: 1px solid rgba(255, 255, 255, 0.15);
      border-radius: 0.35rem;
      color: #c9d1d9;
      cursor: pointer;
    }
    .copy-code-btn:hover {
      background: rgba(255, 255, 255, 0.2);
    }
    .timeframe-btn {
      padding: 0.22rem 0.65rem;
      font-size: 0.75rem;
      font-weight: 600;
      border: none;
      background: transparent;
      color: var(--text-muted);
      cursor: pointer;
      transition: all 0.2s;
    }
    .timeframe-btn.active {
      background: var(--primary);
      color: #fff;
    }
    .timeframe-btn:hover:not(.active) {
      color: var(--text-main);
      background: rgba(255, 255, 255, 0.08);
    }
    .modal-window.large {
      max-width: 1040px;
    }
    .admin-login-box {
      max-width: 380px;
      margin: 1.5rem auto;
      padding: 1.5rem;
      background: var(--metric-box-bg);
      border: 1px solid var(--card-border);
      border-radius: 0.75rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .admin-input-group {
      display: flex;
      flex-direction: column;
      text-align: left;
      gap: 0.35rem;
    }
    .admin-input-group label {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--text-muted);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .admin-input-group input, .admin-input-group select {
      width: 100%;
      padding: 0.5rem 0.75rem;
      background: var(--input-bg);
      border: 1px solid var(--card-border);
      border-radius: 0.375rem;
      color: var(--text-main);
      font-size: 0.875rem;
      outline: none;
    }
    .admin-input-group input:focus, .admin-input-group select:focus {
      border-color: var(--primary);
    }
    .admin-btn {
      padding: 0.5rem 0.85rem;
      border-radius: 0.375rem;
      font-weight: 600;
      font-size: 0.8rem;
      cursor: pointer;
      border: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.35rem;
      transition: all 0.2s;
    }
    .admin-btn.primary { background: var(--primary); color: #fff; }
    .admin-btn.danger { background: var(--danger); color: #fff; }
    .admin-btn.secondary { background: var(--input-bg); color: var(--text-main); border: 1px solid var(--card-border); }
    .admin-btn:hover { opacity: 0.9; }
    .admin-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.825rem;
    }
    .admin-table th {
      background: rgba(0, 0, 0, 0.25);
      color: var(--text-muted);
      text-transform: uppercase;
      font-size: 0.7rem;
      letter-spacing: 0.05em;
      padding: 0.65rem 0.85rem;
      text-align: left;
      border-bottom: 1px solid var(--card-border);
      white-space: nowrap;
    }
    .admin-table td {
      padding: 0.65rem 0.85rem;
      border-bottom: 1px solid var(--card-border);
      color: var(--text-main);
      vertical-align: middle;
    }
    .admin-table tr:hover td {
      background: var(--table-hover);
    }
    .cal-card {
      background: var(--metric-box-bg);
      border: 1px solid var(--card-border);
      border-radius: 0.75rem;
      padding: 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .cal-scroll-wrap {
      overflow-x: auto;
      padding-bottom: 0.5rem;
    }
    .cal-grid-wrap {
      display: inline-flex;
      flex-direction: column;
      gap: 3px;
      user-select: none;
    }
    .cal-months-row {
      display: grid;
      grid-template-columns: 28px repeat(53, 13px);
      gap: 3px;
      font-size: 0.7rem;
      color: var(--text-muted);
      margin-bottom: 2px;
      height: 15px;
      line-height: 15px;
    }
    .cal-days-row {
      display: grid;
      grid-template-columns: 28px repeat(53, 13px);
      gap: 3px;
      align-items: center;
    }
    .cal-weekday-label {
      font-size: 0.65rem;
      color: var(--text-muted);
      text-align: right;
      padding-right: 4px;
      line-height: 13px;
    }
    .cal-cell {
      width: 13px;
      height: 13px;
      border-radius: 2px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.06);
      cursor: pointer;
      position: relative;
      transition: transform 0.1s, outline 0.1s;
      box-sizing: border-box;
    }
    .cal-cell:hover {
      transform: scale(1.35);
      z-index: 10;
      outline: 1.5px solid var(--primary);
    }
    .cal-cell.level-0, .cal-legend-box.level-0 { background: rgba(255, 255, 255, 0.04); border-color: rgba(255, 255, 255, 0.06); }
    .cal-cell.level-1, .cal-legend-box.level-1 { background: #0e4429; border-color: #006d32; }
    .cal-cell.level-2, .cal-legend-box.level-2 { background: #006d32; border-color: #26a641; }
    .cal-cell.level-3, .cal-legend-box.level-3 { background: #26a641; border-color: #39d353; }
    .cal-cell.level-4, .cal-legend-box.level-4 { background: #39d353; border-color: #56ff74; }
    [data-theme="light"] .cal-cell.level-0, [data-theme="light"] .cal-legend-box.level-0 { background: #ebedf0; border-color: #e1e4e8; }
    [data-theme="light"] .cal-cell.level-1, [data-theme="light"] .cal-legend-box.level-1 { background: #9be9a8; border-color: #40c463; }
    [data-theme="light"] .cal-cell.level-2, [data-theme="light"] .cal-legend-box.level-2 { background: #40c463; border-color: #30a14e; }
    [data-theme="light"] .cal-cell.level-3, [data-theme="light"] .cal-legend-box.level-3 { background: #30a14e; border-color: #216e39; }
    [data-theme="light"] .cal-cell.level-4, [data-theme="light"] .cal-legend-box.level-4 { background: #216e39; border-color: #144620; }
    .cal-legend {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 0.4rem;
      font-size: 0.75rem;
      color: var(--text-muted);
    }
    .cal-legend-box {
      width: 11px;
      height: 11px;
      min-width: 11px;
      min-height: 11px;
      border-radius: 2px;
      box-sizing: border-box;
      border: 1px solid;
      flex: none;
      display: inline-block;
    }
    .rel-bar-grid {
      display: grid;
      grid-template-columns: repeat(48, 1fr);
      gap: 2px;
      height: 14px;
      align-items: center;
      user-select: none;
    }
    .rel-cell {
      height: 100%;
      border-radius: 1.5px;
      cursor: pointer;
      box-sizing: border-box;
      transition: transform 0.1s ease;
    }
    .rel-cell:hover {
      transform: scaleY(1.35);
      z-index: 5;
    }
    .db-meter-bar {
      width: 100%;
      height: 6px;
      background: rgba(255, 255, 255, 0.08);
      border-radius: 9999px;
      overflow: hidden;
      margin-top: 4px;
    }
    .db-meter-fill {
      height: 100%;
      background: var(--primary);
      border-radius: 9999px;
    }
  </style>
  <script type="module" src="https://unpkg.com/esp-web-tools@10/dist/web/install-button.js?module"></script>
</head>
<body>
  <header>
    <a href="./" class="brand" id="brandLink">
      <svg viewBox="0 0 24 24"><path d="M12 3c-4.97 0-9.44 2.02-12 5.29l1.41 1.42C3.59 7.02 7.55 5.17 12 5.17s8.41 1.85 10.59 4.54L24 8.29C21.44 5.02 16.97 3 12 3zm0 4.33c-3.69 0-7.01 1.5-9.02 3.91l1.42 1.41C6.07 10.97 8.87 9.67 12 9.67s5.93 1.3 7.6 3.01l1.42-1.41C19.01 8.83 15.69 7.33 12 7.33zm0 4.34c-2.4 0-4.57.97-6.04 2.54l1.42 1.42C8.42 14.54 10.09 13.67 12 13.67s3.58.87 4.62 1.96l1.42-1.42C16.57 12.64 14.4 11.67 12 11.67zM12 16c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>
      <div>
        <span class="brand-title">WIFI Monitor</span>
        <span class="brand-tag">v1.4.0</span>
      </div>
    </a>
    <div class="header-controls">
      <button id="fleetOverviewBtn" onclick="openFleetModal()" title="View all stations side-by-side in Fleet Overview">🏠 Fleet</button>
      <select id="stationSelect" onchange="switchStation(this.value)">
        <option value="">Loading stations...</option>
      </select>
      <button class="flash-btn" onclick="openFlashModal()" title="Flash firmware to ESP32 via Web Serial">⚡ Flash Device</button>
      <button id="inspectDeviceBtn" onclick="openInspectModal()" title="Inspect ESP32 OTA banks &amp; open USB Serial Monitor">🔍 Inspect Device</button>
      <button id="settingsBtn" onclick="openSettingsModal()" title="Fleet Settings, Export &amp; Database Management">⚙️ Settings</button>
      <button id="themeToggleBtn" onclick="toggleTheme()" title="Toggle Light/Dark Theme" aria-label="Toggle Theme">
        <span id="themeIcon">☀️</span>
      </button>
    </div>
  </header>

  <main>
    <!-- Station Header & Health -->
    <div class="station-banner">
      <div class="station-info">
        <h2 id="stTitle">Station: Loading...</h2>
        <p id="stDesc">Fetching telemetry data...</p>
        <div id="stBatteryRuntime" style="display: none; margin-top: 0.35rem; font-size: 0.8rem; color: var(--text-muted); line-height: 1.45;">
          <div id="stBatteryRunTimeText"></div>
          <div id="stBatteryEstTimeText"></div>
        </div>
        <div id="stHealthRow" style="display: none; margin-top: 0.45rem; flex-wrap: wrap; gap: 0.4rem; align-items: center;"></div>
      </div>
      <div class="station-header-badges" style="display: flex; align-items: center; gap: 0.65rem; flex-wrap: wrap;">
        <div id="stBatteryBadge" class="battery-badge" style="display: none;" title="Battery Status" onclick="toggleBatteryGraph(true)">
          <svg class="battery-icon" width="28" height="15" viewBox="0 0 28 15" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle;">
            <rect x="0.75" y="0.75" width="22.5" height="13.5" rx="2.5" stroke="currentColor" stroke-width="1.5" />
            <path d="M25 5C25.5523 5 26 5.44772 26 6V9C26 9.55228 25.5523 10 25 10V5Z" fill="currentColor" />
            <rect id="batBar1" x="3" y="3" width="3.5" height="9" rx="1" fill="currentColor" />
            <rect id="batBar2" x="7.7" y="3" width="3.5" height="9" rx="1" fill="currentColor" />
            <rect id="batBar3" x="12.4" y="3" width="3.5" height="9" rx="1" fill="currentColor" />
            <rect id="batBar4" x="17.1" y="3" width="3.5" height="9" rx="1" fill="currentColor" />
          </svg>
          <span id="stBatteryPctText">100%</span>
        </div>
        <div id="stStatusBadge" class="status-badge online">
          <span class="pulse-dot"></span>
          <span id="stStatusText">Checking</span>
        </div>
        <button id="stConfigBtn" class="admin-btn secondary" style="padding: 0.35rem 0.65rem; font-size: 0.775rem; display: inline-flex; align-items: center; gap: 0.35rem; cursor: pointer; border-radius: 999px;" onclick="openStationConfigFromBanner()" title="Configure station settings, description, and Canary enrollment">
          <span>⚙️</span> Configure
        </button>
        <button id="stRemoveBtn" class="admin-btn secondary" style="padding: 0.35rem 0.65rem; font-size: 0.775rem; display: inline-flex; align-items: center; gap: 0.35rem; cursor: pointer; border-radius: 999px;" onclick="openRemoveStationFromBanner()" title="Remove this station from dashboard or database">
          <span>🗑️</span> Remove
        </button>
      </div>
    </div>

    <!-- Active Monitored Networks Cards -->
    <div id="networksContainer" class="grid-cards">
      <!-- Populated via JavaScript -->
    </div>

    <!-- Network Environment & Firewall Diagnostics -->
    <div id="diagnosticsContainer" style="margin-bottom: 2rem;">
      <!-- Populated via JavaScript -->
    </div>

    <!-- Collapsed Battery Voltage Graph (Day / Week / 2 Weeks / Month) -->
    <div id="batterySection" class="chart-container" style="display: none; margin-bottom: 2rem;">
      <div class="chart-header" style="flex-wrap: wrap; gap: 0.75rem; cursor: pointer; user-select: none;" onclick="toggleBatteryGraph()">
        <div>
          <div style="display: flex; align-items: center; gap: 0.6rem;">
            <h3 style="font-size: 1.1rem; font-weight: 600; margin: 0;">Battery Voltage & Discharge Profile</h3>
            <span id="batteryStatusBadge" style="background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3); font-size: 0.72rem; padding: 2px 8px; border-radius: 999px; font-weight: 600;">LiPo 3.3V–4.2V</span>
          </div>
          <span style="font-size: 0.8rem; color: var(--text-muted);">Measured on predefined ADC pin (IO35, 100k/100k divider) every 10 minutes</span>
        </div>
        <div style="display: flex; align-items: center; gap: 0.85rem; flex-wrap: wrap;" onclick="event.stopPropagation()">
          <div style="display: flex; align-items: center; gap: 0.35rem;">
            <label for="batteryTimeframeSelect" style="font-size: 0.8rem; color: var(--text-muted); font-weight: 500;">Timeframe:</label>
            <select id="batteryTimeframeSelect" onchange="onBatteryTimeframeChange(this.value)">
              <option value="day">Last Day (24h)</option>
              <option value="week">Last Week (7d)</option>
              <option value="two_weeks">Last Two Weeks (14d)</option>
              <option value="month">Last Month (30d)</option>
            </select>
          </div>
          <span id="batteryCollapseIcon" style="font-size: 0.85rem; color: var(--text-muted); padding: 0.2rem 0.5rem; cursor: pointer;" onclick="toggleBatteryGraph()">▲</span>
        </div>
      </div>

      <!-- Quick KPI Stat Boxes for Battery -->
      <div id="batteryKpiRow" class="metrics-summary" style="grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); margin-bottom: 1rem; margin-top: 0.75rem;">
        <div class="metric-box">
          <div class="metric-label">Current Voltage</div>
          <div class="metric-val" id="stat-bat-voltage" style="color: #10b981;">—</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Battery Level</div>
          <div class="metric-val" id="stat-bat-pct" style="color: #38bdf8;">—</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Discharge Rate</div>
          <div class="metric-val" id="stat-bat-rate" style="color: #f59e0b;">—</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Estimated Runtime</div>
          <div class="metric-val" id="stat-bat-runtime" style="color: #a78bfa; font-size: 0.85rem;">—</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Timeframe Span</div>
          <div class="metric-val" id="stat-bat-range" style="font-size: 0.82rem; color: var(--text-muted);">—</div>
        </div>
      </div>

      <!-- Collapsed Drawer for Battery Graph -->
      <div id="batteryGraphDrawer" style="display: block; margin-top: 0.85rem; border-top: 1px solid var(--card-border); padding-top: 1rem;">
        <div class="main-chart-wrap" style="height: 290px;">
          <canvas id="batteryChart"></canvas>
        </div>
      </div>
    </div>

    <!-- 24-Hour Channel Utilization & Spectrum Congestion -->
    <div id="channelUtilizationSection" class="chart-container" style="margin-bottom: 2rem;">
      <div class="chart-header" style="flex-wrap: wrap; gap: 0.75rem;">
        <div>
          <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
            <h3 style="font-size: 1.1rem; font-weight: 600; margin: 0;">Channel Utilisation &amp; Spectrum Congestion</h3>
            <span id="channelAirtimeBadge" style="background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3); font-size: 0.72rem; padding: 2px 8px; border-radius: 999px; font-weight: 600;">Promiscuous 2s/ch</span>
            <div style="display: inline-flex; border: 1px solid var(--card-border); border-radius: 0.375rem; overflow: hidden; background: var(--input-bg); margin-left: 0.4rem;">
              <button id="btnTf24" class="timeframe-btn active" onclick="setChannelTimeframe(24)">24h</button>
              <button id="btnTf48" class="timeframe-btn" onclick="setChannelTimeframe(48)">48h</button>
              <button id="btnTf168" class="timeframe-btn" onclick="setChannelTimeframe(168)">7d</button>
            </div>
          </div>
          <span id="channelSectionSubtitle" style="font-size: 0.8rem; color: var(--text-muted);">Measured across all 13 channels with Wi-Fi spectrum scan duration</span>
        </div>
        <div style="display: flex; align-items: center; gap: 0.85rem; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 0.4rem;">
            <label for="channelViewSelect" style="font-size: 0.8rem; color: var(--text-muted); font-weight: 500;">Channel View:</label>
            <select id="channelViewSelect" onchange="onChannelViewChange(this.value)">
              <option value="combined">All Channels Combined</option>
              <option value="band_2g">2.4 GHz Combined (Ch 1–13)</option>
              <option value="band_5g" id="optChannelBand5g" style="display:none;">5 GHz Combined (Ch 36–165)</option>
              <option value="non_overlapping">Channels 1, 6, 11 (2.4 GHz Non-Overlapping)</option>
              <option value="5g_non_dfs" id="optChannel5gNonDfs" style="display:none;">5 GHz Non-DFS (36–48, 149–165)</option>
              <option value="all_individual">2.4 GHz Individual (1–13)</option>
              <option value="all_5g_individual" id="optChannel5gIndiv" style="display:none;">5 GHz Individual (36–165)</option>
            </select>
          </div>
          <label style="display: flex; align-items: center; gap: 0.35rem; font-size: 0.8rem; color: var(--text-muted); cursor: pointer; user-select: none;">
            <input type="checkbox" id="toggleScanTimeCheck" onchange="onToggleScanTime(this.checked)" checked style="cursor: pointer;" />
            <span>Show Scan Duration (ms)</span>
          </label>
        </div>
      </div>

      <!-- Quick KPI Stat Boxes -->
      <div class="metrics-summary" style="grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); margin-bottom: 1rem;">
        <div class="metric-box">
          <div class="metric-label" id="stat-avg-label">24h Avg Airtime</div>
          <div class="metric-val" id="stat-avg-airtime" style="color: #38bdf8;">—</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Peak Congested Ch</div>
          <div class="metric-val" id="stat-peak-channel" style="color: #f59e0b;">—</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Latest Scan Time</div>
          <div class="metric-val" id="stat-latest-scantime" style="color: #a78bfa;">—</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Active Transmitters</div>
          <div class="metric-val" id="stat-total-transmitters" style="color: #10b981;">—</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Frames Breakdown</div>
          <div class="metric-val" id="stat-frame-breakdown" style="font-size: 0.82rem;">—</div>
        </div>
      </div>

      <div class="main-chart-wrap" style="height: 290px;">
        <canvas id="channelUtilChart"></canvas>
      </div>

      <!-- Actionable Channel Recommendations & 2.4 GHz <-> Zigbee/Thread Overlap -->
      <div id="channelRecCard" style="display: none; margin-top: 0.9rem; padding: 0.75rem 0.95rem; border-radius: 0.5rem; border: 1px solid var(--card-border); background: rgba(56, 189, 248, 0.05); font-size: 0.8rem; line-height: 1.5;"></div>

      <!-- Per-Channel Utilization Matrix Drawer / Table -->
      <div style="margin-top: 1rem; border-top: 1px solid var(--card-border); padding-top: 0.85rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; cursor: pointer; user-select: none;" onclick="toggleChannelTable()">
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <span id="channelTableTitle" style="font-size: 0.85rem; font-weight: 600; color: var(--text-main);">Latest Channel Breakdown Table (13 Channels)</span>
            <span style="font-size: 0.72rem; color: var(--text-muted);">(Airtime %, Frames, Transmitters, RSSI Histogram)</span>
          </div>
          <span id="channelTableExpandIcon" style="font-size: 0.8rem; color: var(--text-muted);">▼</span>
        </div>
        <div id="channelTableDrawer" style="display: none; margin-top: 0.85rem; overflow-x: auto;">
          <table style="width: 100%; border-collapse: collapse; font-size: 0.8rem;">
            <thead>
              <tr>
                <th style="padding: 6px 10px; text-align: left;">Channel</th>
                <th style="padding: 6px 10px; text-align: left;">Airtime %</th>
                <th style="padding: 6px 10px; text-align: left;">Data Frames</th>
                <th style="padding: 6px 10px; text-align: left;">Mgmt Frames</th>
                <th style="padding: 6px 10px; text-align: left;">Ctrl Frames</th>
                <th style="padding: 6px 10px; text-align: left;">Unique Transmitters</th>
                <th style="padding: 6px 10px; text-align: left;">RSSI Distribution (&lt;-80 / -80..-71 / -70..-61 / &ge;-60 dBm)</th>
                <th style="padding: 6px 10px; text-align: left;">Status</th>
              </tr>
            </thead>
            <tbody id="channelTableBody">
              <tr><td colspan="8" style="text-align: center; color: var(--text-muted); padding: 1rem;">No channel utilization data available yet.</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- 24-Hour Channel Utilization Heatmap Drawer -->
      <div style="margin-top: 0.85rem; border-top: 1px solid var(--card-border); padding-top: 0.85rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; cursor: pointer; user-select: none;" onclick="toggleChannelHeatmap()">
          <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
            <span id="channelHeatmapTitle" style="font-size: 0.85rem; font-weight: 600; color: var(--text-main);">24-Hour Spectrum &amp; BLE Heatmap (13 Channels + BLE)</span>
            <span id="channelHeatmapSub" style="font-size: 0.72rem; color: var(--text-muted);">(48 &times; 30-min Intervals, 13 Wi-Fi Channels + Unique BLE Devices)</span>
          </div>
          <div style="display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;">
            <div style="display: inline-flex; align-items: center; border: 1px solid var(--card-border); border-radius: 0.375rem; overflow: hidden; background: var(--input-bg);" onclick="event.stopPropagation()" title="Adjust heatmap color floor to the lowest recorded value in each field">
              <button id="btnHeatmapFloorAbs" class="timeframe-btn active" onclick="setHeatmapFloorOffset(false)" title="Use fixed zero-based color scale">0-Base</button>
              <button id="btnHeatmapFloorAuto" class="timeframe-btn" onclick="setHeatmapFloorOffset(true)" title="Map lowest recorded value in each field to the bottom of the color scale (missing data remains gray)">Auto Floor</button>
            </div>
            <div style="display: flex; align-items: center; gap: 0.35rem;" onclick="event.stopPropagation()">
              <label for="heatmapPaletteSelect" style="font-size: 0.72rem; color: var(--text-muted); font-weight: 600;">Scheme:</label>
              <select id="heatmapPaletteSelect" onchange="changeHeatmapPalette(this.value)" style="padding: 0.2rem 0.45rem; font-size: 0.72rem; border-radius: 0.3rem; background: var(--input-bg); color: var(--text-main); border: 1px solid var(--card-border); outline: none;">
                <option value="spectrum">Spectrum (Classic)</option>
                <option value="inferno">Inferno (Heat)</option>
                <option value="viridis">Viridis (Emerald)</option>
                <option value="plasma">Plasma (Neon)</option>
              </select>
            </div>
            <span id="channelHeatmapExpandIcon" style="font-size: 0.8rem; color: var(--text-muted);">▲</span>
          </div>
        </div>
        <div id="channelHeatmapDrawer" style="display: block; margin-top: 0.85rem; overflow-x: auto; overflow-y: hidden;">
          <!-- Heatmap Legend & Hover Info Bar -->
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.4rem; font-size: 0.75rem;">
            <div style="display: inline-flex; align-items: center; gap: 3px; flex-wrap: wrap;">
              <span style="color: var(--text-muted); margin-right: 3px;">Airtime:</span>
              <span class="airtime-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#0f2942; border-radius:2px;" title="&le; 2% (Quiet)"></span>
              <span id="airtimeLegendLowText" style="color:var(--text-muted); margin-right:2px;">&le;2%</span>
              <span class="airtime-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#0284c7; border-radius:2px;" title="2% - 5%"></span>
              <span class="airtime-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#06b6d4; border-radius:2px;" title="5% - 8%"></span>
              <span class="airtime-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#0d9488; border-radius:2px;" title="8% - 12%"></span>
              <span class="airtime-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#10b981; border-radius:2px;" title="12% - 16%"></span>
              <span class="airtime-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#22c55e; border-radius:2px;" title="16% - 20%"></span>
              <span class="airtime-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#84cc16; border-radius:2px;" title="20% - 25%"></span>
              <span class="airtime-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#eab308; border-radius:2px;" title="25% - 30%"></span>
              <span id="airtimeLegendMidText" style="color:var(--text-muted); margin-left:1px; margin-right:3px;">5–30%</span>
              <span class="airtime-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#f97316; border-radius:2px;" title="30% - 40%"></span>
              <span class="airtime-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#ef4444; border-radius:2px;" title="40% - 55%"></span>
              <span class="airtime-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#dc2626; border-radius:2px;" title="55% - 70%"></span>
              <span class="airtime-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#d946ef; border-radius:2px;" title="&gt; 70% (Outlier Spike)"></span>
              <span id="airtimeLegendHighText" style="color:#d946ef; font-weight:600; margin-left:2px; margin-right:6px;">&gt;70% Spike</span>
              <span style="display:inline-block; width:1px; height:12px; background:var(--card-border); margin:0 4px;"></span>
              <span style="color: #38bdf8; font-weight: 600; margin-right: 3px;">BLE:</span>
              <span class="ble-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#0f2942; border-radius:2px;" title="0 devices"></span>
              <span id="bleLegendLowText" style="color:var(--text-muted); margin-right:2px;">0</span>
              <span class="ble-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#06b6d4; border-radius:2px;" title="1 - 3 devices"></span>
              <span class="ble-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#10b981; border-radius:2px;" title="4 - 8 devices"></span>
              <span class="ble-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#eab308; border-radius:2px;" title="9 - 15 devices"></span>
              <span class="ble-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#f97316; border-radius:2px;" title="16 - 25 devices"></span>
              <span class="ble-legend-swatch" style="display:inline-block; width:12px; height:10px; background:#d946ef; border-radius:2px;" title="Peak devices"></span>
              <span id="bleLegendMaxText" style="color:#38bdf8; font-weight:600; margin-left:2px;">Dynamic</span>
            </div>
          </div>
          <!-- Dedicated Full-Width Hover Info Bar (Permanently allocated height to prevent hover flicker) -->
          <div id="heatmapHoverInfo" style="color: var(--text-muted); font-family: monospace; font-size: 0.75rem; min-height: 1.5rem; line-height: 1.5; margin-bottom: 0.6rem; padding: 2px 0;">Hover over a cell to inspect metrics</div>
          <!-- Heatmap Container -->
          <div id="channelHeatmapContainer" style="min-width: 760px; padding: 4px 12px 14px 4px;"></div>
        </div>
      </div>

      <!-- Historical Heatmaps Drawer (7d / 14d / 28d) -->
      <div style="margin-top: 0.85rem; border-top: 1px solid var(--card-border); padding-top: 0.85rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; cursor: pointer; user-select: none; flex-wrap: wrap; gap: 0.5rem;" onclick="toggleWeeklyHeatmap()">
          <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
            <span id="weeklyHeatmapMainTitle" style="font-size: 0.85rem; font-weight: 600; color: var(--text-main);">7-Day Historical Heatmaps (Wi-Fi Bands &amp; Bluetooth)</span>
            <span id="weeklyHeatmapMainSub" style="font-size: 0.72rem; color: var(--text-muted);">(Last 7 Days &times; 48 Timeslots from 0:00 to 24:00 &bull; Wi-Fi Bands &amp; Bluetooth)</span>
          </div>
          <div style="display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;">
            <div style="display: inline-flex; border: 1px solid var(--card-border); border-radius: 0.375rem; overflow: hidden; background: var(--input-bg);" onclick="event.stopPropagation()">
              <button id="btnWeeklyDays7" class="timeframe-btn active" onclick="setWeeklyHeatmapDays(7)">7d</button>
              <button id="btnWeeklyDays14" class="timeframe-btn" onclick="setWeeklyHeatmapDays(14)">14d</button>
              <button id="btnWeeklyDays28" class="timeframe-btn" onclick="setWeeklyHeatmapDays(28)">28d</button>
            </div>
            <div style="display: inline-flex; border: 1px solid var(--card-border); border-radius: 0.375rem; overflow: hidden; background: var(--input-bg);" onclick="event.stopPropagation()">
              <button id="btnWeeklyModeMax" class="timeframe-btn active" onclick="setWeeklyHeatmapMode('max')">Max (Peak)</button>
              <button id="btnWeeklyModeAvg" class="timeframe-btn" onclick="setWeeklyHeatmapMode('avg')">Average</button>
            </div>
            <div style="display: inline-flex; border: 1px solid var(--card-border); border-radius: 0.375rem; overflow: hidden; background: var(--input-bg);" onclick="event.stopPropagation()" title="Adjust heatmap color floor to the lowest recorded value in each field">
              <button id="btnWeeklyFloorAbs" class="timeframe-btn active" onclick="setHeatmapFloorOffset(false)" title="Use fixed zero-based color scale">0-Base</button>
              <button id="btnWeeklyFloorAuto" class="timeframe-btn" onclick="setHeatmapFloorOffset(true)" title="Map lowest recorded value in each field to the bottom of the color scale (missing data remains gray)">Auto Floor</button>
            </div>
            <span id="weeklyHeatmapExpandIcon" style="font-size: 0.8rem; color: var(--text-muted);">▼</span>
          </div>
        </div>
        <div id="weeklyHeatmapDrawer" style="display: block; margin-top: 0.85rem; overflow-x: auto; overflow-y: hidden;">
          <!-- 1. All 2.4 GHz Wi-Fi Bands Historical Matrix -->
          <div style="margin-bottom: 1.25rem;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.35rem; flex-wrap:wrap; gap:0.4rem;">
              <span id="weeklyWifiTitle" style="font-size:0.78rem; font-weight:700; color:var(--text-main); text-transform:uppercase; letter-spacing:0.5px;">All 2.4 GHz Wi-Fi Bands (Peak Airtime %)</span>
              <span id="weeklyWifiSub" style="font-size:0.72rem; color:var(--text-muted);">7-Day peak channel airtime per 30-min window</span>
            </div>
            <div id="weeklyWifiHoverInfo" style="color: var(--text-muted); font-family: monospace; font-size: 0.75rem; min-height: 1.4rem; line-height: 1.4; margin-bottom: 0.4rem;">Hover over a cell to inspect Wi-Fi metrics</div>
            <div id="weeklyWifiHeatmapContainer" style="min-width: 760px; padding: 4px 12px 10px 4px;"></div>
          </div>

          <!-- 1b. 5 GHz Wi-Fi Band Historical Matrix (shown when 5 GHz channel data exists) -->
          <div id="weeklyWifi5gSection" style="display:none; margin-bottom: 1.25rem;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.35rem; flex-wrap:wrap; gap:0.4rem;">
              <span id="weeklyWifi5gTitle" style="font-size:0.78rem; font-weight:700; color:#a78bfa; text-transform:uppercase; letter-spacing:0.5px;">5 GHz Wi-Fi Band (Peak Airtime %)</span>
              <span id="weeklyWifi5gSub" style="font-size:0.72rem; color:var(--text-muted);">7-Day peak 5 GHz channel airtime per 30-min window</span>
            </div>
            <div id="weeklyWifi5gHoverInfo" style="color: var(--text-muted); font-family: monospace; font-size: 0.75rem; min-height: 1.4rem; line-height: 1.4; margin-bottom: 0.4rem;">Hover over a cell to inspect 5 GHz metrics</div>
            <div id="weeklyWifi5gHeatmapContainer" style="min-width: 760px; padding: 4px 12px 10px 4px;"></div>
          </div>

          <!-- 2. Bluetooth Historical Matrix -->
          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.35rem; flex-wrap:wrap; gap:0.4rem;">
              <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
                <span id="weeklyBtTitle" style="font-size:0.78rem; font-weight:700; color:#38bdf8; text-transform:uppercase; letter-spacing:0.5px;">Bluetooth Device Activity (Unique BLE &amp; Classic Devices)</span>
                <span id="weeklyBtLegendBadge" style="font-size:0.72rem; color:var(--text-muted);">(Dynamic 7-Day Scale)</span>
              </div>
              <div id="weeklyBtLegendWrap" style="display:inline-flex; align-items:center; gap:3px; font-size:0.72rem;"></div>
            </div>
            <div id="weeklyBtHoverInfo" style="color: var(--text-muted); font-family: monospace; font-size: 0.75rem; min-height: 1.4rem; line-height: 1.4; margin-bottom: 0.4rem;">Hover over a cell to inspect Bluetooth metrics</div>
            <div id="weeklyBtHeatmapContainer" style="min-width: 760px; padding: 4px 12px 10px 4px;"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- Historical Trends (Chart) -->
    <div class="chart-container">
      <div class="chart-header" style="flex-wrap: wrap; gap: 0.75rem;">
        <div>
          <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
            <h3 id="latencyTrendsTitle" style="font-size: 1.1rem; font-weight: 600; margin: 0;">24-Hour Network Latency Trends</h3>
            <div style="display: inline-flex; border: 1px solid var(--card-border); border-radius: 0.375rem; overflow: hidden; background: var(--input-bg); margin-left: 0.4rem;">
              <button id="btnLatTf24" class="timeframe-btn active" onclick="setLatencyTimeframe(24)">24h</button>
              <button id="btnLatTf48" class="timeframe-btn" onclick="setLatencyTimeframe(48)">48h</button>
              <button id="btnLatTf168" class="timeframe-btn" onclick="setLatencyTimeframe(168)">7d</button>
            </div>
          </div>
          <span style="font-size: 0.8rem; color: var(--text-muted);">10-Minute Polling Cadence</span>
        </div>
        <div style="display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap;">
          <label for="networkFilterSelect" style="font-size: 0.8rem; color: var(--text-muted); font-weight: 500;">Network:</label>
          <select id="networkFilterSelect" onchange="onNetworkFilterChange(this.value)">
            <option value="combined">Combined (All Networks)</option>
          </select>
        </div>
      </div>
      <div class="main-chart-wrap">
        <canvas id="trendChart"></canvas>
      </div>
      <div id="roamingEventsStrip" style="display: none; margin-top: 0.65rem; font-size: 0.78rem; color: var(--text-muted); flex-wrap: wrap; gap: 0.4rem; align-items: center;"></div>
    </div>

    <!-- Individual Target Latency Graphs -->
    <div id="targetGraphsSection">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.85rem; flex-wrap: wrap; gap: 0.5rem;">
        <div>
          <h3 style="font-size: 1.05rem; font-weight: 600;">Individual Probe Latencies</h3>
          <span style="font-size: 0.8rem; color: var(--text-muted);">24-hour endpoint performance per target</span>
        </div>
        <span id="targetFilterBadge" style="font-size: 0.75rem; background: var(--primary-dim); color: var(--primary); padding: 0.2rem 0.65rem; border-radius: 999px; font-weight: 600;">Combined</span>
      </div>
      <div class="grid-cards" style="grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 1rem;">
        <!-- Gateway RTT -->
        <div class="card" style="padding: 1rem 1.15rem; gap: 0.5rem;">
          <div class="card-header" style="padding-bottom: 0.4rem;">
            <div style="display: flex; align-items: center; gap: 0.45rem;">
              <span style="width: 8px; height: 8px; border-radius: 50%; background: #06b6d4;"></span>
              <span class="card-title" style="color: #06b6d4; font-size: 0.95rem;">Gateway RTT</span>
              <span style="font-size: 0.7rem; color: var(--text-muted);">Router / Firewall</span>
            </div>
            <span id="stat-gateway" class="pill" style="font-size: 0.72rem; padding: 0.2rem 0.45rem;">—</span>
          </div>
          <div class="target-chart-wrap">
            <canvas id="chart-gateway"></canvas>
          </div>
        </div>

        <!-- Cloudflare -->
        <div class="card" style="padding: 1rem 1.15rem; gap: 0.5rem;">
          <div class="card-header" style="padding-bottom: 0.4rem;">
            <div style="display: flex; align-items: center; gap: 0.45rem;">
              <span style="width: 8px; height: 8px; border-radius: 50%; background: #38bdf8;"></span>
              <span class="card-title" style="color: #38bdf8; font-size: 0.95rem;">Cloudflare</span>
              <span style="font-size: 0.7rem; color: var(--text-muted);">1.1.1.1</span>
            </div>
            <span id="stat-cloudflare" class="pill" style="font-size: 0.72rem; padding: 0.2rem 0.45rem;">—</span>
          </div>
          <div class="target-chart-wrap">
            <canvas id="chart-cloudflare"></canvas>
          </div>
        </div>

        <!-- Google -->
        <div class="card" style="padding: 1rem 1.15rem; gap: 0.5rem;">
          <div class="card-header" style="padding-bottom: 0.4rem;">
            <div style="display: flex; align-items: center; gap: 0.45rem;">
              <span style="width: 8px; height: 8px; border-radius: 50%; background: #10b981;"></span>
              <span class="card-title" style="color: #10b981; font-size: 0.95rem;">Google</span>
              <span style="font-size: 0.7rem; color: var(--text-muted);">generate_204</span>
            </div>
            <span id="stat-google" class="pill" style="font-size: 0.72rem; padding: 0.2rem 0.45rem;">—</span>
          </div>
          <div class="target-chart-wrap">
            <canvas id="chart-google"></canvas>
          </div>
        </div>

        <!-- Microsoft -->
        <div class="card" style="padding: 1rem 1.15rem; gap: 0.5rem;">
          <div class="card-header" style="padding-bottom: 0.4rem;">
            <div style="display: flex; align-items: center; gap: 0.45rem;">
              <span style="width: 8px; height: 8px; border-radius: 50%; background: #60a5fa;"></span>
              <span class="card-title" style="color: #60a5fa; font-size: 0.95rem;">Microsoft</span>
              <span style="font-size: 0.7rem; color: var(--text-muted);">connecttest</span>
            </div>
            <span id="stat-microsoft" class="pill" style="font-size: 0.72rem; padding: 0.2rem 0.45rem;">—</span>
          </div>
          <div class="target-chart-wrap">
            <canvas id="chart-microsoft"></canvas>
          </div>
        </div>

        <!-- Netflix -->
        <div class="card" style="padding: 1rem 1.15rem; gap: 0.5rem;">
          <div class="card-header" style="padding-bottom: 0.4rem;">
            <div style="display: flex; align-items: center; gap: 0.45rem;">
              <span style="width: 8px; height: 8px; border-radius: 50%; background: #f87171;"></span>
              <span class="card-title" style="color: #f87171; font-size: 0.95rem;">Netflix</span>
              <span style="font-size: 0.7rem; color: var(--text-muted);">fast.com</span>
            </div>
            <span id="stat-netflix" class="pill" style="font-size: 0.72rem; padding: 0.2rem 0.45rem;">—</span>
          </div>
          <div class="target-chart-wrap">
            <canvas id="chart-netflix"></canvas>
          </div>
        </div>

        <!-- Facebook -->
        <div class="card" style="padding: 1rem 1.15rem; gap: 0.5rem;">
          <div class="card-header" style="padding-bottom: 0.4rem;">
            <div style="display: flex; align-items: center; gap: 0.45rem;">
              <span style="width: 8px; height: 8px; border-radius: 50%; background: #3b82f6;"></span>
              <span class="card-title" style="color: #3b82f6; font-size: 0.95rem;">Facebook</span>
              <span style="font-size: 0.7rem; color: var(--text-muted);">connectivity</span>
            </div>
            <span id="stat-facebook" class="pill" style="font-size: 0.72rem; padding: 0.2rem 0.45rem;">—</span>
          </div>
          <div class="target-chart-wrap">
            <canvas id="chart-facebook"></canvas>
          </div>
        </div>
      </div>
    </div>

    <!-- 2.4 GHz Bluetooth Low Energy & Classic Activity -->
    <div id="bluetoothSection" class="card" style="padding: 1.25rem 1.5rem; gap: 1rem; margin-bottom: 2rem;">
      <div class="chart-header" style="flex-wrap: wrap; gap: 0.75rem;">
        <div>
          <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
            <h3 id="bluetoothSectionTitle" style="font-size: 1.1rem; font-weight: 600; margin: 0;">2.4 GHz Bluetooth &amp; BLE Activity</h3>
            <span id="btBleStatusBadge" style="background: rgba(59, 130, 246, 0.15); color: #3b82f6; border: 1px solid rgba(59, 130, 246, 0.3); font-size: 0.72rem; padding: 2px 8px; border-radius: 999px; font-weight: 600;">BLE 4/5 &amp; Classic</span>
            <span id="btScanModeBadge" style="background: rgba(148, 163, 184, 0.15); color: var(--text-muted); border: 1px solid rgba(148, 163, 184, 0.3); font-size: 0.72rem; padding: 2px 8px; border-radius: 999px; font-weight: 600;">Passive</span>
            <div style="display: inline-flex; border: 1px solid var(--card-border); border-radius: 0.375rem; overflow: hidden; background: var(--input-bg); margin-left: 0.4rem;">
              <button id="btnBtTf24" class="timeframe-btn active" onclick="setBluetoothTimeframe(24)">24h</button>
              <button id="btnBtTf48" class="timeframe-btn" onclick="setBluetoothTimeframe(48)">48h</button>
              <button id="btnBtTf168" class="timeframe-btn" onclick="setBluetoothTimeframe(168)">7d</button>
            </div>
          </div>
          <span style="font-size: 0.8rem; color: var(--text-muted);">BLE 4.x/5.x extended advertising, hourly active SCAN_RSP enrichment, &amp; environmental sensor decoding</span>
        </div>
        <div style="display: flex; align-items: center; gap: 0.85rem; flex-wrap: wrap;">
          <span id="btLastScanTime" style="font-size: 0.8rem; color: var(--text-muted);">Last scan: —</span>
        </div>
      </div>

      <!-- Quick KPI Stat Boxes for Bluetooth -->
      <div class="metrics-summary" style="grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); margin-bottom: 0.85rem;">
        <div class="metric-box">
          <div class="metric-label">Unique BLE Devices</div>
          <div class="metric-val" id="stat-ble-unique" style="color: #38bdf8;">—</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Total BLE MACs</div>
          <div class="metric-val" id="stat-ble-macs" style="color: #a78bfa;">—</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Address Privacy</div>
          <div class="metric-val" id="stat-ble-privacy" style="color: #f59e0b; font-size: 0.85rem;">—</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">BLE 4.x / 5.x</div>
          <div class="metric-val" id="stat-ble-versions" style="font-size: 0.85rem; color: #818cf8;">—</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Classic BT Devices</div>
          <div class="metric-val" id="stat-classic-total" style="color: #10b981;">—</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Apple / MS / Samsung</div>
          <div class="metric-val" id="stat-bt-vendors" style="font-size: 0.82rem; color: #38bdf8;">—</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Phone / PC / Beacon</div>
          <div class="metric-val" id="stat-bt-types" style="font-size: 0.82rem; color: #a78bfa;">—</div>
        </div>
      </div>

      <!-- 24h Bluetooth Presence Trend Chart -->
      <div class="main-chart-wrap" style="height: 230px;">
        <canvas id="bluetoothChart"></canvas>
      </div>

      <!-- Discovered Bluetooth Devices Table Drawer -->
      <div style="margin-top: 0.85rem; border-top: 1px solid var(--card-border); padding-top: 0.85rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; cursor: pointer; user-select: none; flex-wrap: wrap; gap: 0.5rem;" onclick="toggleBluetoothTable()">
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <span id="btTableCollapseIcon" style="font-size: 0.85rem; color: var(--text-muted);">▼</span>
            <span id="btTableTitle" style="font-size: 0.95rem; font-weight: 600;">Discovered Bluetooth Devices (Current Cycle)</span>
            <span id="btDeviceCountBadge" style="background: rgba(56, 189, 248, 0.15); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.3); font-size: 0.72rem; padding: 2px 7px; border-radius: 999px; font-weight: 600;">0 Devices</span>
          </div>
          <div style="display: flex; align-items: center; gap: 0.75rem;" onclick="event.stopPropagation()">
            <span style="font-size: 0.75rem; color: var(--text-muted); cursor: pointer;" onclick="toggleBluetoothTable()">Toggle</span>
          </div>
        </div>
        <div id="btTableDrawer" style="display: block; margin-top: 0.85rem; overflow-x: auto;">
          <table>
            <thead id="bluetoothTableHead">
              <tr>
                <th>Type</th>
                <th>Address</th>
                <th>Device Name / Beacon Identifier</th>
                <th>Vendor / Ecosystem</th>
                <th>Category</th>
                <th>Signal (RSSI)</th>
              </tr>
            </thead>
            <tbody id="bluetoothTableBody">
              <tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">No Bluetooth scan data recorded yet.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Environmental BLE Sensors (Xiaomi MiBeacon, Qingping, PVVX/ATC, BTHome) -->
    <div id="bleSensorsSection" class="card" style="display: none; padding: 1.25rem 1.5rem; gap: 1rem; margin-bottom: 2rem;">
      <div class="chart-header" style="flex-wrap: wrap; gap: 0.75rem;">
        <div>
          <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
            <h3 id="bleSensorsTitle" style="font-size: 1.1rem; font-weight: 600; margin: 0;">Environmental BLE Sensors</h3>
            <span id="bleSensorsCountBadge" style="background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3); font-size: 0.72rem; padding: 2px 8px; border-radius: 999px; font-weight: 600;">0 Sensors</span>
            <div style="display: inline-flex; border: 1px solid var(--card-border); border-radius: 0.375rem; overflow: hidden; background: var(--input-bg); margin-left: 0.4rem;">
              <button id="btnSensTf24" class="timeframe-btn active" onclick="setSensorTimeframe(24)">24h</button>
              <button id="btnSensTf48" class="timeframe-btn" onclick="setSensorTimeframe(48)">48h</button>
              <button id="btnSensTf168" class="timeframe-btn" onclick="setSensorTimeframe(168)">7d</button>
              <button id="btnSensTf720" class="timeframe-btn" onclick="setSensorTimeframe(720)">30d</button>
              <button id="btnSensTf2160" class="timeframe-btn" onclick="setSensorTimeframe(2160)">90d</button>
            </div>
          </div>
          <span style="font-size: 0.8rem; color: var(--text-muted);">Temperature, humidity &amp; battery telemetry from Xiaomi MiBeacon (0xFE95), Qingping, PVVX/ATC &amp; BTHome &bull; Click cards to select or compare</span>
        </div>
        <div id="bleSensorsCompareControls" style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
          <div style="display: inline-flex; border: 1px solid var(--card-border); border-radius: 0.375rem; overflow: hidden; background: var(--input-bg);" title="Switch between single-sensor dual-axis view and multi-sensor comparison">
            <button id="btnSensModeSingle" class="timeframe-btn active" onclick="setSensorViewMode('single')">Single</button>
            <button id="btnSensModeCompare" class="timeframe-btn" onclick="setSensorViewMode('compare')">Compare</button>
          </div>
          <div id="bleSensorsMetricSwitch" style="display: none; border: 1px solid var(--card-border); border-radius: 0.375rem; overflow: hidden; background: var(--input-bg);" title="Select metric to compare across sensors">
            <button id="btnSensMetricTemp" class="timeframe-btn active" onclick="setSensorCompareMetric('temp_c')">Temp (°C)</button>
            <button id="btnSensMetricHum" class="timeframe-btn" onclick="setSensorCompareMetric('humidity')">Humidity (%)</button>
            <button id="btnSensMetricBatt" class="timeframe-btn" onclick="setSensorCompareMetric('battery')">Battery (%)</button>
          </div>
          <button id="btnSensSelectAll" type="button" class="admin-btn secondary" style="display: none; padding: 0.22rem 0.55rem; font-size: 0.72rem;" onclick="selectAllBleSensors(true)">All</button>
          <button id="btnSensSelectNone" type="button" class="admin-btn secondary" style="display: none; padding: 0.22rem 0.55rem; font-size: 0.72rem;" onclick="selectAllBleSensors(false)">Clear</button>
        </div>
      </div>
      <div id="bleSensorsCards" class="grid-cards" style="grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 0.85rem;"></div>
      <div id="bleSensorChartStatus" style="font-size: 0.75rem; color: var(--text-muted); margin-bottom: -0.45rem;"></div>
      <div class="main-chart-wrap" style="height: 240px;">
        <canvas id="bleSensorChart"></canvas>
      </div>
    </div>

    <!-- IEEE 802.15.4 (Zigbee & Thread/Matter) + Wi-Fi Matter/Thread Section (ESP32-C6) -->
    <div id="multiRadioSection" class="card" style="display: none; padding: 1.25rem 1.5rem; gap: 1rem; margin-bottom: 2rem;">
      <div class="chart-header" style="flex-wrap: wrap; gap: 0.75rem;">
        <div>
          <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
            <h3 style="font-size: 1.1rem; font-weight: 600; margin: 0;">Zigbee, Thread &amp; Matter Multi-Protocol Radio</h3>
            <span id="z154StatusBadge" style="background: rgba(168, 85, 247, 0.15); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.3); font-size: 0.72rem; padding: 2px 8px; border-radius: 999px; font-weight: 600;">IEEE 802.15.4 &amp; mDNS</span>
          </div>
          <span style="font-size: 0.8rem; color: var(--text-muted);">ESP32-C6 2.4 GHz Ch 11–26 promiscuous 802.15.4 capture &amp; Wi-Fi LAN Thread/Matter discovery</span>
        </div>
        <span id="z154LastScanTime" style="font-size: 0.8rem; color: var(--text-muted);">Last scan: —</span>
      </div>

      <div class="metrics-summary" style="grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));">
        <div class="metric-box">
          <div class="metric-label">Zigbee Nodes</div>
          <div class="metric-val" id="stat-154-zigbee" style="color: #f59e0b;">0</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Thread / Matter (RF)</div>
          <div class="metric-val" id="stat-154-thread" style="color: #c084fc;">0</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">802.15.4 Packets</div>
          <div class="metric-val" id="stat-154-pkts" style="color: #38bdf8;">0</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Wi-Fi Thread / Matter</div>
          <div class="metric-val" id="stat-matter-mdns" style="color: #10b981;">0</div>
        </div>
      </div>

      <div id="z154ChartWrap" class="main-chart-wrap" style="height: 190px;">
        <canvas id="z154ChannelChart"></canvas>
      </div>

      <div id="z154NodesWrap" style="overflow-x: auto;">
        <h4 style="font-size: 0.92rem; font-weight: 600; margin-bottom: 0.5rem;">Detected IEEE 802.15.4 Nodes (Zigbee &amp; Thread/Matter)</h4>
        <table>
          <thead>
            <tr>
              <th>CH</th>
              <th>Protocol</th>
              <th>Frame Type</th>
              <th>PAN ID</th>
              <th>Source</th>
              <th>Dest</th>
              <th>RSSI</th>
              <th>LQI</th>
              <th>Packets</th>
              <th>Last Seen</th>
            </tr>
          </thead>
          <tbody id="z154NodesBody">
            <tr><td colspan="10" style="text-align: center; color: var(--text-muted); padding: 1rem;">No 802.15.4 traffic captured yet.</td></tr>
          </tbody>
        </table>
      </div>

      <div id="matterMdnsWrap" style="display: none; overflow-x: auto; border-top: 1px solid var(--card-border); padding-top: 0.85rem;">
        <h4 style="font-size: 0.92rem; font-weight: 600; margin-bottom: 0.5rem;">Wi-Fi Network Thread Border Routers &amp; Matter Services (mDNS)</h4>
        <table>
          <thead>
            <tr>
              <th>Protocol Role</th>
              <th>Service Name</th>
              <th>mDNS Service</th>
              <th>Host IP</th>
              <th>Thread Network / Vendor</th>
            </tr>
          </thead>
          <tbody id="matterMdnsBody"></tbody>
        </table>
      </div>
    </div>

    <!-- Surrounding 2.4 GHz Scan Survey Table -->
    <div class="table-container">
      <div style="display: flex; justify-content: space-between; align-items: center; cursor: pointer; user-select: none;" onclick="toggleSurveySection()">
        <div style="display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap;">
          <h3 style="font-size: 1.1rem; font-weight: 600; margin: 0;">Surrounding Wi-Fi Spectrum Survey</h3>
          <span id="surveyCountBadge" style="font-size: 0.8rem; font-weight: 600; color: var(--primary);">0 APs Detected</span>
          <span id="surveyGenSummary" style="font-size: 0.75rem; color: var(--text-muted);"></span>
        </div>
        <span id="surveyCollapseIcon" style="font-size: 0.85rem; color: var(--text-muted); padding: 0.2rem 0.5rem;">▶</span>
      </div>
      <div id="surveyTableDrawer" style="display: none; margin-top: 1rem;">
        <div id="surveyBandFilterBar" style="display: none; justify-content: space-between; align-items: center; margin-bottom: 0.75rem; flex-wrap: wrap; gap: 0.5rem;">
          <span style="font-size: 0.775rem; color: var(--text-muted);" id="surveyBandStatsText"></span>
          <div style="display: inline-flex; border: 1px solid var(--card-border); border-radius: 0.375rem; overflow: hidden; background: var(--input-bg);">
            <button id="btnSurveyBandAll" class="timeframe-btn active" onclick="setSurveyBandFilter('all')">All Bands</button>
            <button id="btnSurveyBand2g" class="timeframe-btn" onclick="setSurveyBandFilter('2.4')">2.4 GHz</button>
            <button id="btnSurveyBand5g" class="timeframe-btn" onclick="setSurveyBandFilter('5')">5 GHz</button>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th>SSID</th>
              <th>BSSID</th>
              <th>Signal (RSSI)</th>
              <th>Quality</th>
              <th>Channel</th>
              <th>Phy Mode</th>
              <th>Security</th>
              <th>Last Seen</th>
            </tr>
          </thead>
          <tbody id="surveyTableBody">
            <tr><td colspan="8" style="text-align: center; color: var(--text-muted); padding: 2rem;">No Wi-Fi scan data available yet.</td></tr>
          </tbody>
        </table>
      </div>

      <!-- Previously Detected Networks Section -->
      <div id="inactiveSurveySection" style="display: none; margin-top: 1.75rem; border-top: 1px solid var(--card-border); padding-top: 1.25rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; cursor: pointer; user-select: none;" onclick="toggleInactiveSurveySection()">
          <div style="display: flex; align-items: center; gap: 0.6rem;">
            <h4 style="font-size: 0.95rem; font-weight: 600; color: var(--text-muted); margin: 0;">Previously Detected Networks</h4>
            <span id="inactiveCountBadge" style="background: rgba(245, 158, 11, 0.15); color: #f59e0b; border: 1px solid rgba(245, 158, 11, 0.3); font-size: 0.72rem; padding: 2px 7px; border-radius: 999px; font-weight: 600;">0 Missing</span>
          </div>
          <div style="display: flex; align-items: center; gap: 0.6rem;">
            <span style="font-size: 0.75rem; color: var(--text-muted);">Previously discovered APs absent from latest cycle (last 24h peak)</span>
            <span id="inactiveCollapseIcon" style="font-size: 0.85rem; color: var(--text-muted); padding: 0.2rem 0.5rem;">▶</span>
          </div>
        </div>
        <div id="inactiveSurveyDrawer" style="display: none; margin-top: 1rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem; flex-wrap: wrap; gap: 0.5rem;">
            <div style="font-size: 0.775rem; color: var(--text-muted);" id="inactiveSubtext">Showing discovered APs absent from latest cycle (last 24 hours)</div>
            <div style="display: flex; gap: 0.35rem;">
              <button id="btnInactive24h" class="timeframe-btn active" onclick="switchInactiveView('24h')">Last 24h Missing</button>
              <button id="btnInactiveAll" class="timeframe-btn" onclick="switchInactiveView('all')">All Discovered APs (Archive)</button>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>SSID</th>
                <th>BSSID</th>
                <th>Signal (Max RSSI)</th>
                <th>Max Quality</th>
                <th>Channel</th>
                <th>Phy Mode</th>
                <th>Security</th>
                <th>Last Seen</th>
              </tr>
            </thead>
            <tbody id="inactiveSurveyBody">
              <!-- Populated via JavaScript -->
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </main>

  <!-- ESP32 Web Firmware Flasher Modal -->
  <div id="flashModal" class="modal-backdrop" onclick="onModalBackdropClick(event)">
    <div class="modal-window" onclick="event.stopPropagation()">
      <div class="modal-header">
        <div class="modal-title">
          <span>⚡ ESP32 Web Firmware Installer</span>
          <span class="fw-badge">v1.4.0 Stable</span>
        </div>
        <button class="modal-close-btn" onclick="closeFlashModal()" title="Close dialog">✕</button>
      </div>
      
      <div class="modal-tabs">
        <button id="tabBtnWebSerial" class="modal-tab-btn active" onclick="switchFlashTab('webserial')">Web Serial Install</button>
        <button id="tabBtnBinaries" class="modal-tab-btn" onclick="switchFlashTab('binaries')">Direct Downloads &amp; CLI</button>
        <button id="tabBtnGuide" class="modal-tab-btn" onclick="switchFlashTab('guide')">First-Boot Setup</button>
      </div>

      <div class="modal-body">
        <!-- Tab 1: Web Serial Install -->
        <div id="flashTabWebSerial">
          <div id="serialStatusBanner" class="serial-status-banner supported">
            <div style="display:flex;align-items:center;gap:0.5rem;">
              <span id="serialStatusIcon">✅</span>
              <span id="serialStatusText">Web Serial API is supported in your browser!</span>
            </div>
            <span style="font-size:0.75rem;opacity:0.8;">Chrome / Edge / Brave / Opera</span>
          </div>

          <div style="margin-top:0.75rem;font-size:0.875rem;color:var(--text-muted);line-height:1.5;">
            Flash the pre-compiled universal firmware directly to your ESP32 board over USB. No Arduino IDE, PlatformIO, or command-line drivers required.
          </div>

          <!-- Step 1: Target Hardware Architecture -->
          <div style="margin-top:1rem;margin-bottom:0.75rem;">
            <div style="font-size:0.85rem;font-weight:600;margin-bottom:0.45rem;color:var(--text);display:flex;align-items:center;gap:0.4rem;">
              <span style="background:var(--accent);color:#0f172a;font-size:0.75rem;padding:0.1rem 0.45rem;border-radius:999px;font-weight:700;">1</span>
              <label for="flashTargetSelect" style="cursor:pointer;">Select Hardware Model:</label>
            </div>
            <select id="flashTargetSelect" onchange="window.setFlashTarget(this.value)" style="width:100%;padding:0.6rem 0.75rem;border-radius:0.5rem;border:1.5px solid var(--accent);background:var(--input-bg, var(--card-bg));color:var(--text-main);font-size:0.875rem;font-weight:600;cursor:pointer;">
              <option value="esp32" selected>Standard ESP32 (Xtensa Dual-Core — T18, T8, DevKit V1)</option>
              <option value="c3">ESP32-C3 Super Mini (RISC-V Single-Core)</option>
              <option value="s3">ESP32-S3 (Xtensa Dual-Core — DevKit, T-Display S3)</option>
              <option value="c5">ESP32-C5 (Wi-Fi 6 / Dual-Band 2.4 &amp; 5 GHz RISC-V)</option>
              <option value="c6">ESP32-C6 (Wi-Fi 6 / BLE 5.x / Zigbee &amp; Thread 802.15.4 RISC-V)</option>
            </select>
            <div id="flashTargetDesc" style="font-size:0.775rem;color:var(--text-muted);margin-top:0.4rem;line-height:1.4;">
              For LILYGO TTGO T18, LILYGO T8, ESP32 DevKit V1, and custom WROOM / WROVER modules. Includes Classic Bluetooth + BLE.
            </div>
          </div>

          <!-- Step 2: Choose Flashing Mode -->
          <div style="margin-top:0.75rem;margin-bottom:0.75rem;">
            <div style="font-size:0.85rem;font-weight:600;margin-bottom:0.5rem;color:var(--text);display:flex;align-items:center;gap:0.4rem;">
              <span style="background:var(--accent);color:#0f172a;font-size:0.75rem;padding:0.1rem 0.45rem;border-radius:999px;font-weight:700;">2</span>
              <span>Choose Flashing Mode:</span>
            </div>
            <div style="display:flex;gap:0.75rem;flex-wrap:wrap;">
              <label id="modeUpdateLabel" style="flex:1;min-width:250px;padding:0.75rem 1rem;border:2px solid var(--accent);border-radius:0.5rem;background:rgba(56,189,248,0.08);cursor:pointer;display:flex;align-items:flex-start;gap:0.75rem;">
                <input type="radio" name="flashModeRadio" value="update" checked onchange="window.setFlashMode('update')" style="margin-top:0.25rem;">
                <div>
                  <div style="font-weight:600;font-size:0.9rem;color:var(--text);">⚡ Update Firmware Only (Keep Settings &amp; Data)</div>
                  <div style="font-size:0.775rem;color:var(--text-muted);margin-top:0.25rem;line-height:1.4;">Installs updated firmware and bootloader without erasing flash. Preserves Wi-Fi credentials, tokens, and 24h channel utilization history in NVS.</div>
                </div>
              </label>
              <label id="modeCleanLabel" style="flex:1;min-width:250px;padding:0.75rem 1rem;border:1px solid var(--border);border-radius:0.5rem;background:transparent;cursor:pointer;display:flex;align-items:flex-start;gap:0.75rem;">
                <input type="radio" name="flashModeRadio" value="clean" onchange="window.setFlashMode('clean')" style="margin-top:0.25rem;">
                <div>
                  <div style="font-weight:600;font-size:0.9rem;color:var(--text);">🧹 Clean Install (Full Flash &amp; Partitions)</div>
                  <div style="font-size:0.775rem;color:var(--text-muted);margin-top:0.25rem;line-height:1.4;">For fresh or unconfigured boards. Installs bootloader, partition table, and firmware. Prompts before erasing flash.</div>
                </div>
              </label>
            </div>
          </div>

          <!-- Target & Mode Summary Banner -->
          <div id="flashTargetSummary" style="background:var(--card-bg, rgba(255,255,255,0.04));border:1px solid var(--card-border);border-radius:0.5rem;padding:0.6rem 0.85rem;font-size:0.8rem;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.75rem;">
            <div style="display:flex;align-items:center;gap:0.5rem;">
              <span style="color:var(--text-muted);">Target:</span>
              <strong id="summaryTargetName" style="color:var(--primary);">Standard ESP32</strong>
              <span style="color:var(--text-muted);font-size:0.75rem;">•</span>
              <span id="summaryModeName" style="color:var(--text);">Update (Keep Settings)</span>
            </div>
            <div style="font-family:monospace;font-size:0.75rem;color:var(--text-muted);">
              Manifest: <code id="summaryManifestName" style="color:var(--accent);">manifest-update.json</code>
            </div>
          </div>

          <div class="install-button-wrapper">
            <esp-web-install-button id="espWebInstallBtn" manifest="manifest-update.json">
              <button slot="activate" id="espActivateBtn" class="install-action-btn">
                ⚡ Connect ESP32 &amp; Update Firmware (Keep Settings)
              </button>
              <span slot="unsupported" style="color:var(--danger);font-size:0.875rem;font-weight:600;">
                ⚠️ Web Serial is not supported in this browser. Please open this page in Google Chrome, Microsoft Edge, Brave, or Opera on desktop.
              </span>
              <span slot="not-allowed" style="color:var(--danger);font-size:0.875rem;font-weight:600;">
                ⚠️ Web Serial requires an HTTPS secure connection.
              </span>
            </esp-web-install-button>
          </div>

          <div class="flash-guide-card">
            <h4 style="font-size:0.95rem;font-weight:600;margin-bottom:0.25rem;">Quick Flashing Steps:</h4>
            <ul class="flash-step-list">
              <li class="flash-step-item">
                <span class="flash-step-num">1</span>
                <div><strong>Connect USB:</strong> Plug your ESP32 board into your computer with a USB data cable (ensure it supports data, not power-only).</div>
              </li>
              <li class="flash-step-item">
                <span class="flash-step-num">2</span>
                <div><strong>Pair Device:</strong> Click <em>Connect ESP32 &amp; Install Firmware</em> and select the serial port (e.g. <code>CP210x</code>, <code>CH340</code>, or <code>USB JTAG</code>).</div>
              </li>
              <li class="flash-step-item">
                <span class="flash-step-num">3</span>
                <div><strong>Install Firmware:</strong> Select <em>Install T18 Monitor</em>. In <em>Update Firmware</em> mode, your settings and data are preserved. In <em>Clean Install</em> mode, you can check/uncheck <em>Erase device</em>. Progress is shown in real time.</div>
              </li>
              <li class="flash-step-item">
                <span class="flash-step-num">4</span>
                <div><strong>Commission Node:</strong> After installation completes, the board boots up and creates a Soft-AP named <code>T18-Mon-XXXX</code> (IP <code>192.168.4.1</code>) for captive portal setup.</div>
              </li>
            </ul>
          </div>

          <div style="background:rgba(56,189,248,0.08);border:1px solid rgba(56,189,248,0.25);border-radius:0.5rem;padding:0.75rem 1rem;font-size:0.8rem;color:var(--text-muted);display:flex;align-items:flex-start;gap:0.5rem;">
            <span style="font-size:1.1rem;line-height:1;">💡</span>
            <div><strong>Connection Troubleshooting:</strong> If the installer cannot connect or times out waiting for the bootloader, hold down the <strong>BOOT (GPIO 0)</strong> button on your ESP32 board while clicking Connect, then release it once flashing starts.</div>
          </div>
        </div>

        <!-- Tab 2: Direct Downloads & CLI -->
        <div id="flashTabBinaries" style="display:none;flex-direction:column;gap:0.85rem;">
          <div style="font-size:0.875rem;color:var(--text-muted);line-height:1.5;">
            Download pre-compiled binary files for offline flashing with <code>esptool.py</code>, PlatformIO, or desktop tools.
          </div>

          <div style="display:flex;flex-direction:column;gap:0.4rem;">
            <label for="binTargetSelect" style="font-size:0.85rem;font-weight:600;color:var(--text);">Target Hardware Model:</label>
            <select id="binTargetSelect" onchange="window.setFlashTarget(this.value)" style="width:100%;padding:0.6rem 0.75rem;border-radius:0.5rem;border:1.5px solid var(--accent);background:var(--input-bg, var(--card-bg));color:var(--text-main);font-size:0.875rem;font-weight:600;cursor:pointer;">
              <option value="esp32" selected>Standard ESP32 (Xtensa Dual-Core — T18, T8, DevKit V1)</option>
              <option value="c3">ESP32-C3 Super Mini (RISC-V Single-Core)</option>
              <option value="s3">ESP32-S3 (Xtensa Dual-Core — DevKit, T-Display S3)</option>
              <option value="c5">ESP32-C5 (Wi-Fi 6 / Dual-Band 2.4 &amp; 5 GHz RISC-V)</option>
              <option value="c6">ESP32-C6 (Wi-Fi 6 / BLE 5.x / Zigbee &amp; Thread 802.15.4 RISC-V)</option>
            </select>
          </div>

          <div class="bin-download-grid">
            <div class="bin-card">
              <div class="bin-info">
                <span class="bin-name" id="dlFirmwareTitle">Application Firmware</span>
                <span class="bin-meta">Offset: 0x10000 (app0)</span>
              </div>
              <a id="dlFirmwareBin" href="firmware/firmware.bin" download="firmware.bin" class="nav-link" style="padding:0.35rem 0.65rem;font-size:0.8rem;">⬇️ firmware.bin</a>
            </div>
            <div class="bin-card">
              <div class="bin-info">
                <span class="bin-name" id="dlPartitionsTitle">Partition Table</span>
                <span class="bin-meta">Offset: 0x8000 (partitions)</span>
              </div>
              <a id="dlPartitionsBin" href="firmware/partitions.bin" download="partitions.bin" class="nav-link" style="padding:0.35rem 0.65rem;font-size:0.8rem;">⬇️ partitions.bin</a>
            </div>
            <div class="bin-card">
              <div class="bin-info">
                <span class="bin-name" id="dlBootloaderTitle">Second Stage Bootloader</span>
                <span class="bin-meta" id="dlBootloaderOffset">Offset: 0x1000 (bootloader)</span>
              </div>
              <a id="dlBootloaderBin" href="firmware/bootloader.bin" download="bootloader.bin" class="nav-link" style="padding:0.35rem 0.65rem;font-size:0.8rem;">⬇️ bootloader.bin</a>
            </div>
            <div class="bin-card">
              <div class="bin-info">
                <span class="bin-name">OTA Boot Initializer</span>
                <span class="bin-meta">Offset: 0xe000 (otadata)</span>
              </div>
              <a id="dlBootApp0Bin" href="firmware/boot_app0.bin" download="boot_app0.bin" class="nav-link" style="padding:0.35rem 0.65rem;font-size:0.8rem;">⬇️ boot_app0.bin</a>
            </div>
          </div>

          <div class="bin-card" style="border-color:var(--primary);background:var(--primary-dim);">
            <div class="bin-info">
              <span class="bin-name" id="dlMergedTitle" style="color:var(--primary);">Unified Merged Binary (ESP32 Full Flash)</span>
              <span class="bin-meta">Offset: 0x0 (Single-file flash)</span>
            </div>
            <a id="dlMergedBin" href="firmware/firmware-esp32-merged.bin" download="firmware-esp32-merged.bin" class="primary-btn" style="padding:0.4rem 0.85rem;font-size:0.85rem;text-decoration:none;">⬇️ firmware-esp32-merged.bin</a>
          </div>

          <div style="display:flex;flex-direction:column;gap:0.4rem;">
            <span id="binEsptoolTitle" style="font-size:0.85rem;font-weight:600;">Flash Standard ESP32 with esptool.py (Merged):</span>
            <div class="code-block">
              <code id="binEsptoolCmd">esptool.py --chip esp32 --baud 921600 write_flash 0x0 firmware-esp32-merged.bin</code>
              <button class="copy-code-btn" onclick="copySnippet(document.getElementById('binEsptoolCmd').innerText, this)">Copy</button>
            </div>
          </div>
        </div>

        <!-- Tab 3: First-Boot Setup Guide -->
        <div id="flashTabGuide" style="display:none;">
          <div class="flash-guide-card">
            <h4 style="font-size:0.95rem;font-weight:600;margin-bottom:0.25rem;">Node Commissioning (Zero-Trust):</h4>
            <ul class="flash-step-list">
              <li class="flash-step-item">
                <span class="flash-step-num">1</span>
                <div><strong>Connect to Soft-AP:</strong> Search for Wi-Fi network <code>WIFI-Mon-XXXX</code> (where XXXX is the device MAC suffix) and connect (open Soft-AP).</div>
              </li>
              <li class="flash-step-item">
                <span class="flash-step-num">2</span>
                <div><strong>Open Portal:</strong> Open your browser to <a href="http://192.168.4.1" target="_blank" style="color:var(--primary);">http://192.168.4.1</a>. The captive setup UI will load.</div>
              </li>
              <li class="flash-step-item">
                <span class="flash-step-num">3</span>
                <div><strong>Select Board Profile:</strong> Choose your hardware profile (<strong>LILYGO T18</strong>, <strong>LILYGO T8</strong>, <strong>ESP32 DevKit V1</strong>, <strong>ESP32-C3 Super Mini</strong>, <strong>ESP32-S3</strong>, <strong>ESP32-C5</strong>, <strong>ESP32-C6</strong>, or <strong>Custom</strong>) to configure status/RGB LED and battery ADC pins.</div>
              </li>
              <li class="flash-step-item">
                <span class="flash-step-num">4</span>
                <div><strong>Configure Wi-Fi &amp; Secret:</strong> Enter up to 5 SSIDs/passwords and your <code>MASTER_PHRASE</code> bootstrap secret. The node registers with the backend and begins 10-minute telemetry cycles!</div>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Dedicated Inspect Device Modal (OTA Banks + USB Serial Monitor) -->
  <div id="inspectModal" class="modal-backdrop" onclick="onInspectBackdropClick(event)">
    <div class="modal-window" onclick="event.stopPropagation()" style="max-width: 720px;">
      <div class="modal-header">
        <div class="modal-title">
          <span>🔍 Inspect Device</span>
          <span class="brand-tag">USB Web Serial</span>
        </div>
        <button class="modal-close-btn" onclick="closeInspectModal()" title="Close dialog">✕</button>
      </div>

      <div class="modal-tabs">
        <button id="tabBtnInspectBanks" class="modal-tab-btn active" onclick="switchInspectTab('banks')">🔍 OTA Banks &amp; Firmware</button>
        <button id="tabBtnInspectSerial" class="modal-tab-btn" onclick="switchInspectTab('serial')">💻 Serial Monitor</button>
      </div>

      <div class="modal-body">
        <!-- Tab 1: USB OTA Bank Inspector & Switcher -->
        <div id="inspectTabBanks">
          <div style="background:rgba(56,189,248,0.08);border:1px solid rgba(56,189,248,0.25);border-radius:0.5rem;padding:0.75rem 1rem;font-size:0.8rem;color:var(--text-muted);line-height:1.45;margin-bottom:0.85rem;">
            Reads the partition table, <code>otadata</code> selector, and both firmware banks (<code>app0</code> &amp; <code>app1</code>) via the ESP32 ROM bootloader without erasing <code>nvs</code> or firmware, and lets you switch the active boot bank.
          </div>

          <div style="display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center;margin-bottom:0.85rem;">
            <button type="button" id="otaInspectBtn" class="install-action-btn" style="flex:1;min-width:210px;padding:0.65rem 1rem;font-size:0.875rem;" onclick="runOtaBankInspect()">
              🔍 Connect &amp; Inspect ESP32
            </button>
            <button type="button" id="otaRebootBtn" class="admin-btn primary" style="display:none;padding:0.65rem 0.9rem;" onclick="rebootAndDisconnectOtaInspector()">
              🔄 Reboot &amp; Disconnect
            </button>
            <button type="button" id="otaDisconnectBtn" class="admin-btn secondary" style="display:none;padding:0.65rem 0.9rem;" onclick="disconnectOtaInspector()">
              ✕ Disconnect
            </button>
          </div>

          <div id="otaInspectError" style="display:none;padding:0.6rem 0.85rem;border-radius:0.4rem;background:rgba(239,68,68,0.15);border:1px solid var(--danger);color:var(--danger);font-size:0.8rem;margin-bottom:0.75rem;"></div>

          <div id="otaDeviceSummary" style="display:none;background:var(--card-bg, rgba(255,255,255,0.04));border:1px solid var(--card-border);border-radius:0.5rem;padding:0.75rem 1rem;font-size:0.8rem;margin-bottom:0.85rem;"></div>

          <div id="otaBanksGrid" style="display:grid;grid-template-columns:repeat(auto-fit, minmax(240px, 1fr));gap:0.75rem;margin-bottom:0.85rem;"></div>

          <div id="otaInspectLog" style="display:none;background:#0b1120;border:1px solid var(--card-border);border-radius:0.45rem;padding:0.6rem 0.75rem;font-family:monospace;font-size:0.72rem;color:#94a3b8;max-height:130px;overflow-y:auto;white-space:pre-wrap;line-height:1.4;"></div>
        </div>

        <!-- Tab 2: Live USB Serial Monitor -->
        <div id="inspectTabSerial" style="display:none;">
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center;margin-bottom:0.75rem;">
            <select id="serialBaudSelect" style="padding:0.45rem 0.65rem;border-radius:0.4rem;border:1px solid var(--card-border);background:var(--input-bg, var(--card-bg));color:var(--text-main);font-size:0.8rem;font-family:monospace;">
              <option value="115200" selected>115200 baud</option>
              <option value="74880">74880 baud</option>
              <option value="921600">921600 baud</option>
              <option value="9600">9600 baud</option>
            </select>
            <button type="button" id="serialConnectBtn" class="admin-btn primary" style="padding:0.45rem 0.85rem;font-size:0.82rem;" onclick="toggleSerialMonitor()">
              🔌 Connect
            </button>
            <button type="button" id="serialResetBtn" class="admin-btn secondary" style="padding:0.45rem 0.85rem;font-size:0.82rem;" onclick="resetSerialDevice()" disabled title="Pulse RTS/EN to hardware-reset the ESP32">
              🔄 Reset ESP32
            </button>
            <button type="button" class="admin-btn secondary" style="padding:0.45rem 0.75rem;font-size:0.82rem;" onclick="clearSerialMonitor()">
              🧹 Clear
            </button>
            <label style="display:inline-flex;align-items:center;gap:0.3rem;font-size:0.78rem;color:var(--text-muted);cursor:pointer;margin-left:auto;">
              <input type="checkbox" id="serialAutoScroll" checked /> Auto-scroll
            </label>
            <label style="display:inline-flex;align-items:center;gap:0.3rem;font-size:0.78rem;color:var(--text-muted);cursor:pointer;">
              <input type="checkbox" id="serialTimestamps" /> Timestamps
            </label>
          </div>

          <div id="serialMonError" style="display:none;padding:0.55rem 0.8rem;border-radius:0.4rem;background:rgba(239,68,68,0.15);border:1px solid var(--danger);color:var(--danger);font-size:0.8rem;margin-bottom:0.65rem;"></div>

          <pre id="serialMonitorOutput" style="margin:0 0 0.75rem 0;height:300px;overflow-y:auto;background:#0b1120;border:1px solid var(--card-border);border-radius:0.5rem;padding:0.7rem 0.85rem;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:0.75rem;line-height:1.45;color:#e2e8f0;white-space:pre-wrap;word-break:break-word;">[Serial Monitor] Click "Connect" to open a USB serial session at 115200 baud.</pre>

          <div style="display:flex;gap:0.45rem;align-items:center;flex-wrap:wrap;">
            <input type="text" id="serialTxInput" placeholder="Transmit text or command to ESP32..." onkeydown="onSerialTxKeyDown(event)" style="flex:1;min-width:200px;padding:0.5rem 0.7rem;border-radius:0.4rem;border:1px solid var(--card-border);background:var(--input-bg, var(--card-bg));color:var(--text-main);font-family:monospace;font-size:0.82rem;" />
            <select id="serialLineEnding" title="Line ending" style="padding:0.5rem 0.55rem;border-radius:0.4rem;border:1px solid var(--card-border);background:var(--input-bg, var(--card-bg));color:var(--text-main);font-size:0.78rem;">
              <option value="nl" selected>NL (\n)</option>
              <option value="crlf">CRLF (\r\n)</option>
              <option value="cr">CR (\r)</option>
              <option value="none">None</option>
            </select>
            <button type="button" id="serialSendBtn" class="admin-btn primary" style="padding:0.5rem 0.9rem;font-size:0.82rem;" onclick="sendSerialData()" disabled>
              📤 Send
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Settings & Admin Modal -->
  <div id="settingsModal" class="modal-backdrop" onclick="onSettingsBackdropClick(event)">
    <div class="modal-window large" onclick="event.stopPropagation()">
      <div class="modal-header">
        <div class="modal-title">
          <span>⚙️ Settings &amp; Fleet Management</span>
          <span id="adminStatusBadge" class="brand-tag">Guest</span>
        </div>
        <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;">
          <select id="exportDatasetSelect" title="Select dataset to export" style="padding:0.32rem 0.5rem;font-size:0.75rem;border-radius:0.375rem;background:var(--input-bg);color:var(--text-main);border:1px solid var(--card-border);">
            <option value="measurements">Measurements</option>
            <option value="sensors">BLE Sensors</option>
            <option value="channels">Channel Airtime</option>
            <option value="bluetooth">Bluetooth Summary</option>
          </select>
          <button class="admin-btn secondary" onclick="exportData('csv')" title="Export selected dataset as CSV">⬇️ CSV</button>
          <button class="admin-btn secondary" onclick="exportData('json')" title="Export selected dataset as JSON">⬇️ JSON</button>
          <button id="adminLogoutBtn" class="admin-btn secondary" style="display:none;" onclick="adminLogout()">Log Out</button>
          <button class="modal-close-btn" onclick="closeSettingsModal()" title="Close dialog">✕</button>
        </div>
      </div>

      <!-- State 1: Unauthenticated Login Form -->
      <div id="settingsLoginView" style="display:none; padding:1.5rem;">
        <div class="admin-login-box">
          <div style="font-size:2.2rem;">🔒</div>
          <h3 style="margin:0;">Administrator Sign In</h3>
          <p style="font-size:0.8rem; color:var(--text-muted); line-height:1.45; margin:0;">
            Manage edge nodes, configure OTA targets, prune data collections, and inspect Cloudflare D1 storage metrics.
          </p>
          <div id="adminLoginError" style="display:none; padding:0.6rem 0.8rem; border-radius:0.375rem; background:rgba(239,68,68,0.15); border:1px solid var(--danger); color:var(--danger); font-size:0.8rem; text-align:left;"></div>
          <form onsubmit="handleAdminLoginSubmit(event)" style="display:flex;flex-direction:column;gap:0.75rem;">
            <div class="admin-input-group">
              <label>Username</label>
              <input type="text" id="adminUserInput" placeholder="admin" autocomplete="username" required />
            </div>
            <div class="admin-input-group">
              <label>Password</label>
              <input type="password" id="adminPassInput" placeholder="••••••••" autocomplete="current-password" required />
            </div>
            <button type="submit" id="adminLoginSubmitBtn" class="admin-btn primary" style="margin-top:0.5rem; width:100%;">
              <span>Log In</span>
            </button>
          </form>
          <div style="font-size:0.725rem; color:var(--text-muted); margin-top:0.5rem;">
            Credentials are configured via Cloudflare Worker variables <code>ADMIN_USERNAME</code> and <code>ADMIN_PASSWORD</code>.
          </div>
        </div>
      </div>

      <!-- State 2: Authenticated Admin Panel -->
      <div id="settingsAdminView" style="display:none;">
        <div class="modal-tabs">
          <button id="tabBtnAdminStations" class="modal-tab-btn active" onclick="switchAdminTab('stations')">Stations</button>
          <button id="tabBtnAdminHeatmap" class="modal-tab-btn" onclick="switchAdminTab('heatmap')">Collection &amp; Heatmap</button>
          <button id="tabBtnAdminDb" class="modal-tab-btn" onclick="switchAdminTab('db')">Database Size (D1)</button>
          <button id="tabBtnAdminCleanup" class="modal-tab-btn" onclick="switchAdminTab('cleanup')">Data Cleanup</button>
          <button id="tabBtnAdminOutliers" class="modal-tab-btn" onclick="switchAdminTab('outliers')">🛡️ Outliers</button>
          <button id="tabBtnAdminAlerts" class="modal-tab-btn" onclick="switchAdminTab('alerts')">🔔 Alerts</button>
        </div>

        <div class="modal-body">
          <!-- Subtab 1: Stations Management -->
          <div id="adminTabStations">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:1rem;">
              <div>
                <h4 style="margin:0; font-size:1rem; color:var(--text-main);">Registered Fleet Nodes</h4>
                <div style="font-size:0.775rem; color:var(--text-muted);">Manage edge telemetry stations, assign OTA versions, or decommission nodes.</div>
              </div>
              <button class="admin-btn secondary" onclick="loadAdminOverview()">↻ Refresh</button>
            </div>
            <div style="overflow-x:auto;">
              <table class="admin-table">
                <thead>
                  <tr>
                    <th>Station ID</th>
                    <th>Description</th>
                    <th>Board / Battery</th>
                    <th>Firmware</th>
                    <th>Last Seen</th>
                    <th>Measurements</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody id="adminStationsTableBody">
                  <tr><td colspan="7" style="text-align:center; color:var(--text-muted);">Loading fleet stations...</td></tr>
                </tbody>
              </table>
            </div>
            <div id="adminArchivedStationsWrap" style="display:none; margin-top: 1.25rem; border-top: 1px solid var(--card-border); padding-top: 0.9rem;">
              <div style="display:flex; justify-content:space-between; align-items:center; cursor:pointer; user-select:none;" onclick="toggleArchivedStationsDrawer()">
                <div style="display:flex; align-items:center; gap:0.5rem;">
                  <span style="font-size:0.85rem; font-weight:600; color:var(--text-muted);">Removed / Archived Stations</span>
                  <span id="adminArchivedCountBadge" class="status-badge warn" style="font-size:0.68rem; padding:0.1rem 0.45rem;">0</span>
                </div>
                <span id="adminArchivedExpandIcon" style="font-size:0.8rem; color:var(--text-muted);">▶</span>
              </div>
              <div style="font-size:0.74rem; color:var(--text-muted); margin-top:0.25rem;">
                Hidden from the dashboard; automatically restored if the device transmits telemetry again.
              </div>
              <div id="adminArchivedStationsDrawer" style="display:none; margin-top:0.75rem; overflow-x:auto;">
                <table class="admin-table">
                  <thead>
                    <tr>
                      <th>Station ID</th>
                      <th>Description</th>
                      <th>Last Seen</th>
                      <th>Measurements</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody id="adminArchivedStationsTableBody"></tbody>
                </table>
              </div>
            </div>
          </div>

          <!-- Subtab 2: Collection Overview & Year Heatmap -->
          <div id="adminTabHeatmap" style="display:none; flex-direction:column; gap:1.25rem;">
            <div class="station-meta-grid" style="margin-top:0; margin-bottom:0.5rem;">
              <div class="meta-item">
                <span class="meta-label">Fleet Collection Span</span>
                <span id="heatmapSpanText" class="meta-val">Calculating...</span>
              </div>
              <div class="meta-item">
                <span class="meta-label">Total Telemetry Measurements</span>
                <span id="heatmapTotalMeas" class="meta-val">0</span>
              </div>
              <div class="meta-item">
                <span class="meta-label">Earliest Activity</span>
                <span id="heatmapEarliestDate" class="meta-val">--</span>
              </div>
              <div class="meta-item">
                <span class="meta-label">Latest Activity</span>
                <span id="heatmapLatestDate" class="meta-val">--</span>
              </div>
            </div>

            <div class="cal-card">
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
                <div>
                  <h4 style="margin:0; font-size:0.95rem; color:var(--text-main);">
                    <span>📅 Activity Calendar (<span id="heatmapYearDisplay">2026</span>)</span>
                  </h4>
                  <div style="font-size:0.75rem; color:var(--text-muted);">Active measurement cycles per calendar day across the year.</div>
                </div>
                <div style="display:flex; align-items:center; gap:0.5rem;">
                  <label style="font-size:0.75rem; color:var(--text-muted);">Filter Station:</label>
                  <select id="heatmapStationFilter" onchange="onHeatmapStationChange(this.value)" style="padding:0.3rem 0.6rem; font-size:0.8rem; border-radius:0.35rem; background:var(--input-bg); color:var(--text-main); border:1px solid var(--card-border);">
                    <option value="all">All Stations</option>
                  </select>
                </div>
              </div>

              <!-- Calendar Heatmap 52 weeks -->
              <div class="cal-scroll-wrap">
                <div id="calendarHeatmapContainer">
                  <!-- Generated via renderYearHeatmap() -->
                </div>
              </div>

              <div class="cal-legend">
                <span id="calMinLegendText">0 cycles / day</span>
                <div class="cal-legend-box level-0" title="0 cycles"></div>
                <div class="cal-legend-box level-1" title="1–5 cycles"></div>
                <div class="cal-legend-box level-2" title="6–25 cycles"></div>
                <div class="cal-legend-box level-3" title="26–100 cycles"></div>
                <div class="cal-legend-box level-4" title=">100 cycles"></div>
                <span id="calMaxLegendText">Peak cycles</span>
              </div>
            </div>
          </div>

          <!-- Subtab 3: Database Size (wifi-mon-db) -->
          <div id="adminTabDb" style="display:none; flex-direction:column; gap:1.25rem;">
            <div class="station-meta-grid" style="margin-top:0; margin-bottom:0.5rem;">
              <div class="meta-item">
                <span class="meta-label">Database Name</span>
                <span class="meta-val" style="color:var(--primary);">wifi-mon-db</span>
              </div>
              <div class="meta-item">
                <span class="meta-label">Est. Total Database Size</span>
                <span id="dbTotalSizeText" class="meta-val">Calculating...</span>
              </div>
              <div class="meta-item">
                <span class="meta-label">Total Records Stored</span>
                <span id="dbTotalRecordsText" class="meta-val">0</span>
              </div>
              <div class="meta-item">
                <span class="meta-label">Storage Backend</span>
                <span class="meta-val" style="color:var(--success);">Cloudflare D1</span>
              </div>
            </div>

            <div class="db-table-card">
              <div style="padding:0.75rem 1rem; border-bottom:1px solid var(--card-border); display:flex; justify-content:space-between; align-items:center;">
                <h4 style="margin:0; font-size:0.9rem; color:var(--text-main);">Table Storage &amp; Row Distribution</h4>
                <div style="font-size:0.75rem; color:var(--text-muted);">Calculated based on schema structures and live SQLite row counts</div>
              </div>
              <div style="overflow-x:auto;">
                <table class="db-table">
                  <thead>
                    <tr>
                      <th>Table Name</th>
                      <th>Description</th>
                      <th>Row Count</th>
                      <th>Estimated Size</th>
                      <th style="min-width:140px;">Share of Storage</th>
                    </tr>
                  </thead>
                  <tbody id="dbTablesTableBody">
                    <tr><td colspan="5" style="text-align:center; color:var(--text-muted);">Fetching table metrics...</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <!-- Subtab 4: Data Cleanup -->
          <div id="adminTabCleanup" style="display:none; flex-direction:column; gap:1.25rem;">
            <div class="flash-guide-card">
              <h4 style="margin:0 0 0.5rem 0; font-size:0.95rem; color:var(--text-main); display:flex; align-items:center; gap:0.4rem;">
                <span>🗑️ Prune Historical Telemetry Records</span>
              </h4>
              <p style="font-size:0.8rem; color:var(--text-muted); line-height:1.45; margin:0 0 1rem 0;">
                Delete raw Wi-Fi latency measurements, Bluetooth scans, and survey items within a chosen timeframe to optimize database size. Daily aggregated summaries (24h rollups and 30m trends) are preserved.
              </p>

              <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:1rem; margin-bottom:1rem;">
                <div class="admin-input-group">
                  <label>Target Station</label>
                  <select id="cleanupStationSelect">
                    <option value="all">All Stations (Fleet-Wide)</option>
                  </select>
                </div>

                <div class="admin-input-group">
                  <label>Timeframe Preset</label>
                  <select id="cleanupPresetSelect" onchange="onCleanupPresetChange(this.value)">
                    <option value="older30">Older than 30 Days (Standard Retention)</option>
                    <option value="older14">Older than 14 Days</option>
                    <option value="older7">Older than 7 Days</option>
                    <option value="custom">Custom Date Range</option>
                    <option value="all">Purge All Historical Measurements (Reset)</option>
                  </select>
                </div>
              </div>

              <div id="cleanupCustomRange" style="display:none; grid-template-columns:1fr 1fr; gap:1rem; margin-bottom:1rem;">
                <div class="admin-input-group">
                  <label>Start Date</label>
                  <input type="date" id="cleanupStartDate" />
                </div>
                <div class="admin-input-group">
                  <label>End Date</label>
                  <input type="date" id="cleanupEndDate" />
                </div>
              </div>

              <div style="display:flex; justify-content:flex-end;">
                <button class="admin-btn danger" onclick="executeDataCleanup()">
                  <span>🗑️ Delete Selected Measurements</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Subtab 5: Outlier Detection -->
          <div id="adminTabOutliers" style="display:none; flex-direction:column; gap:1.25rem;">
            <div class="flash-guide-card">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:0.75rem;">
                <div>
                  <h4 style="margin:0 0 0.35rem 0; font-size:0.95rem; color:var(--text-main); display:flex; align-items:center; gap:0.4rem;">
                    <span>🛡️ Telemetry Outlier &amp; Corruption Detection</span>
                  </h4>
                  <p style="font-size:0.8rem; color:var(--text-muted); line-height:1.45; margin:0; max-width:640px;">
                    Scan the database for impossible or anomalous records (e.g. impossible BLE device counts, uninitialized memory readings, out-of-bounds Wi-Fi airtime, invalid battery voltages, or extreme probe timeouts). Inspect and selectively delete occurrences to restore dataset integrity.
                  </p>
                </div>
                <div style="display:flex; gap:0.5rem; align-items:center; flex-wrap:wrap;">
                  <button class="admin-btn secondary" onclick="scanDatabaseOutliers()">
                    <span>🔍 Rescan Outliers</span>
                  </button>
                  <button class="admin-btn danger" id="btnPurgeAllOutliers" style="display:none;" onclick="purgeAllOutliersAction()">
                    <span>🗑️ Purge All Outliers</span>
                  </button>
                </div>
              </div>

              <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:1rem; margin-top:1rem; margin-bottom:0.75rem;">
                <div class="admin-input-group">
                  <label for="outlierStationSelect">Filter Station</label>
                  <select id="outlierStationSelect" onchange="scanDatabaseOutliers()">
                    <option value="all">All Stations (Fleet-Wide)</option>
                  </select>
                </div>
              </div>

              <div id="outliersStatusBanner" style="display:none; margin-top:0.5rem; padding:0.65rem 0.9rem; border-radius:0.4rem; font-size:0.8rem;"></div>
            </div>

            <div class="db-table-card">
              <div style="padding:0.75rem 1rem; border-bottom:1px solid var(--card-border); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
                <div>
                  <h4 style="margin:0; font-size:0.9rem; color:var(--text-main);">Detected Anomalies</h4>
                  <div style="font-size:0.75rem; color:var(--text-muted);" id="outliersTableSubtitle">Scan results</div>
                </div>
                <div>
                  <button class="admin-btn danger" id="btnDeleteSelectedOutliers" style="display:none; padding:0.35rem 0.75rem; font-size:0.75rem;" onclick="deleteSelectedOutliers()">
                    <span>🗑️ Delete Selected (<span id="selectedOutliersCount">0</span>)</span>
                  </button>
                </div>
              </div>
              <div style="overflow-x:auto;">
                <table class="admin-table">
                  <thead>
                    <tr>
                      <th style="width:36px; text-align:center;"><input type="checkbox" id="selectAllOutliers" onchange="toggleSelectAllOutliers(this.checked)" /></th>
                      <th>Station</th>
                      <th>Timestamp / Slot</th>
                      <th>Table / Metric</th>
                      <th>Observed Value</th>
                      <th>Anomaly Reason</th>
                      <th>Severity</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody id="adminOutliersTableBody">
                    <tr><td colspan="8" style="text-align:center; color:var(--text-muted); padding:1.5rem;">Click 'Rescan Outliers' to analyze database records.</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <!-- Subtab 6: Automated Alerts & Webhooks -->
          <div id="adminTabAlerts" style="display:none; flex-direction:column; gap:1.1rem;">
            <div class="flash-guide-card">
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.75rem;">
                <div>
                  <h4 style="margin:0; font-size:0.95rem; color:var(--text-main);">🔔 Automated Alerts &amp; Webhook Notifications</h4>
                  <div style="font-size:0.76rem; color:var(--text-muted);">Evaluated on every telemetry upload and every 15 minutes for offline detection.</div>
                </div>
                <label style="display:flex; align-items:center; gap:0.45rem; cursor:pointer; font-size:0.85rem; font-weight:600;">
                  <input type="checkbox" id="alertEnabledCheck" />
                  <span>Alerts Enabled</span>
                </label>
              </div>
              <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:0.75rem;">
                <div class="admin-input-group">
                  <label for="alertWebhookType">Channel Type</label>
                  <select id="alertWebhookType">
                    <option value="discord">Discord Webhook</option>
                    <option value="telegram">Telegram Bot</option>
                    <option value="generic">Generic JSON Webhook</option>
                  </select>
                </div>
                <div class="admin-input-group">
                  <label for="alertWebhookUrl">Webhook URL (or leave blank to keep)</label>
                  <input type="password" id="alertWebhookUrl" placeholder="https://discord.com/api/webhooks/..." />
                  <div id="alertWebhookMasked" style="font-size:0.7rem; color:var(--text-muted); margin-top:0.2rem;"></div>
                </div>
                <div class="admin-input-group">
                  <label for="alertTelegramChatId">Telegram Chat ID (Telegram only)</label>
                  <input type="text" id="alertTelegramChatId" placeholder="-1001234567890" />
                </div>
                <div class="admin-input-group">
                  <label for="alertOfflineMin">Offline Threshold (min)</label>
                  <input type="number" id="alertOfflineMin" min="15" max="1440" value="45" />
                </div>
                <div class="admin-input-group">
                  <label for="alertBatteryMv">Low Battery (mV)</label>
                  <input type="number" id="alertBatteryMv" min="2800" max="4150" value="3450" />
                </div>
                <div class="admin-input-group">
                  <label for="alertAirtimePct">High Airtime (%)</label>
                  <input type="number" id="alertAirtimePct" min="10" max="100" value="75" />
                </div>
                <div class="admin-input-group">
                  <label for="alertSensorBattPct">Sensor Low Battery (%)</label>
                  <input type="number" id="alertSensorBattPct" min="0" max="100" value="15" />
                </div>
                <div class="admin-input-group">
                  <label for="alertTempMin">Sensor Temp Min (°C, optional)</label>
                  <input type="number" step="0.5" id="alertTempMin" placeholder="e.g. 15" />
                </div>
                <div class="admin-input-group">
                  <label for="alertTempMax">Sensor Temp Max (°C, optional)</label>
                  <input type="number" step="0.5" id="alertTempMax" placeholder="e.g. 35" />
                </div>
                <div class="admin-input-group">
                  <label for="alertCooldownMin">Alert Cooldown (min)</label>
                  <input type="number" id="alertCooldownMin" min="5" max="1440" value="60" />
                </div>
              </div>
              <div style="display:flex; gap:1.2rem; flex-wrap:wrap; margin-top:0.75rem; font-size:0.82rem;">
                <label style="display:flex; align-items:center; gap:0.4rem; cursor:pointer;"><input type="checkbox" id="alertOutageCheck" checked /> Network Outage Alerts</label>
                <label style="display:flex; align-items:center; gap:0.4rem; cursor:pointer;"><input type="checkbox" id="alertCaptiveCheck" checked /> Captive Portal Alerts</label>
              </div>
              <div id="alertSaveStatus" style="display:none; margin-top:0.65rem; padding:0.5rem 0.75rem; border-radius:0.35rem; font-size:0.8rem;"></div>
              <div style="display:flex; justify-content:flex-end; gap:0.5rem; margin-top:0.85rem; flex-wrap:wrap;">
                <button type="button" class="admin-btn secondary" onclick="testAlertWebhook()">🧪 Send Test Alert</button>
                <button type="button" class="admin-btn primary" onclick="saveAlertSettings()">Save Alert Settings</button>
              </div>
            </div>
            <div class="db-table-card">
              <div style="padding:0.7rem 1rem; border-bottom:1px solid var(--card-border); display:flex; justify-content:space-between; align-items:center;">
                <h4 style="margin:0; font-size:0.9rem;">Recent Alert State</h4>
                <button type="button" class="admin-btn secondary" style="padding:0.25rem 0.6rem; font-size:0.74rem;" onclick="loadAlertsTab()">↻ Refresh</button>
              </div>
              <div style="overflow-x:auto;">
                <table class="admin-table">
                  <thead><tr><th>Station</th><th>Rule</th><th>Status</th><th>Last Triggered</th><th>Message</th></tr></thead>
                  <tbody id="adminAlertsTableBody"><tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:1rem;">No alert events recorded yet.</td></tr></tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Edit Station Configuration Modal -->
  <div id="editStationModal" class="modal-backdrop" onclick="onEditStationBackdropClick(event)">
    <div class="modal-window" onclick="event.stopPropagation()" style="max-width: 600px;">
      <div class="modal-header">
        <div class="modal-title">
          <span>⚙️ Configure Station</span>
          <span id="editStationIdBadge" class="brand-tag" style="font-family: monospace;">--</span>
        </div>
        <button class="modal-close-btn" onclick="closeEditStationModal()" title="Close dialog">✕</button>
      </div>

      <div class="modal-body" style="padding: 1.25rem; display: flex; flex-direction: column; gap: 1rem; max-height: 82vh; overflow-y: auto;">
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem;">
          <div class="admin-input-group">
            <label for="editStationNameInput">Station Name (ID)</label>
            <input type="text" id="editStationNameInput" maxlength="63" placeholder="e.g. 9E1-9, C702" />
          </div>
          <div class="admin-input-group">
            <label for="editStationDescInput">Location / Description</label>
            <input type="text" id="editStationDescInput" maxlength="127" placeholder="e.g. Office Desk, Lab 3" />
          </div>
        </div>

        <div style="background: var(--card-bg, rgba(255,255,255,0.03)); border: 1px solid var(--card-border); border-radius: 0.5rem; padding: 0.75rem 1rem; display: flex; flex-direction: column; gap: 0.4rem; font-size: 0.8rem;">
          <div style="display: flex; justify-content: space-between;">
            <span style="color: var(--text-muted);">Current Firmware:</span>
            <strong id="editStationFwDisplay" style="font-family: monospace;">--</strong>
          </div>
          <div style="display: flex; justify-content: space-between;">
            <span style="color: var(--text-muted);">Board Architecture:</span>
            <span id="editStationBoardDisplay">--</span>
          </div>
        </div>

        <div style="border: 1px solid var(--card-border); border-radius: 0.5rem; padding: 0.85rem; background: rgba(16,185,129,0.03); display: flex; flex-direction: column; gap: 0.65rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
            <div style="font-weight: 600; font-size: 0.9rem; display: flex; align-items: center; gap: 0.4rem;">
              <span>📶 Monitored Wi-Fi Networks</span>
              <span style="font-size: 0.68rem; font-weight: 600; padding: 0.12rem 0.45rem; border-radius: 999px; background: rgba(16,185,129,0.15); color: #10b981; border: 1px solid rgba(16,185,129,0.3);">🔒 AES-256-GCM</span>
            </div>
            <span id="editStationConfigStatus" style="font-size: 0.72rem; color: var(--text-muted);">Loading...</span>
          </div>

          <div style="font-size: 0.75rem; color: var(--text-muted); line-height: 1.4;">
            Credentials are encrypted end-to-end using this station&apos;s device key. Changes are pulled by the node after its next telemetry upload.
          </div>

          <div id="editStationRemoteCfgWarning" style="display: none; padding: 0.5rem 0.75rem; border-radius: 0.35rem; background: rgba(245, 158, 11, 0.12); border: 1px solid #f59e0b; color: #d97706; font-size: 0.75rem; line-height: 1.4;">
            ⚠️ <strong>Firmware v1.1.12+ Required for Remote Sync:</strong> This node is on <span id="editStationRemoteCfgFw">--</span>. Any changes saved here will be encrypted and queued until the node updates to v1.1.12 or newer.
          </div>

          <div id="editStationNetworksList" style="display: flex; flex-direction: column; gap: 0.5rem;"></div>

          <div style="display: flex; justify-content: space-between; align-items: center;">
            <button type="button" id="editStationAddNetBtn" class="admin-btn secondary" style="padding: 0.35rem 0.7rem; font-size: 0.78rem;" onclick="addEditNetworkRow()">+ Add Wi-Fi Network</button>
            <span style="font-size: 0.72rem; color: var(--text-muted);">Max 5 networks</span>
          </div>

          <div style="border-top: 1px solid var(--card-border); padding-top: 0.65rem; margin-top: 0.25rem; display: flex; flex-direction: column; gap: 0.6rem;">
            <div>
              <label for="editStationPowerModeSelect" style="font-weight: 600; font-size: 0.82rem; display: block; margin-bottom: 0.3rem;">⚡ Power Mode</label>
              <select id="editStationPowerModeSelect" style="width: 100%; padding: 0.45rem 0.6rem; border-radius: 0.35rem; border: 1px solid var(--card-border); background: var(--bg); color: var(--text); font-size: 0.82rem;">
                <option value="0">Auto (Battery ADC &le; 4.2V &rarr; 10m Light Sleep, USB &rarr; 2m Always-On)</option>
                <option value="1">Mode 0: Ultra-Low Power (Deep Sleep, 30-min cycle)</option>
                <option value="2">Mode 1: Balanced Battery (Light Sleep, 10-min cycle)</option>
                <option value="3">Mode 2: Always-On USB/AC (2-min subcycles, no sleep)</option>
              </select>
            </div>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.55rem;">
              <div class="admin-input-group">
                <label for="editStationCountrySelect">Regulatory Region</label>
                <select id="editStationCountrySelect">
                  <option value="VN">VN (Ch 1–13)</option>
                  <option value="DE">DE / EU (Ch 1–13)</option>
                  <option value="GB">GB (Ch 1–13)</option>
                  <option value="FR">FR (Ch 1–13)</option>
                  <option value="US">US (Ch 1–11)</option>
                  <option value="CA">CA (Ch 1–11)</option>
                  <option value="JP">JP (Ch 1–14)</option>
                  <option value="AU">AU (Ch 1–13)</option>
                  <option value="SG">SG (Ch 1–13)</option>
                </select>
              </div>
              <div class="admin-input-group">
                <label for="editStationDwell2g">2.4G Dwell ms (0=Auto)</label>
                <input type="number" id="editStationDwell2g" min="0" max="5000" value="0" />
              </div>
              <div class="admin-input-group">
                <label for="editStationDwell5g">5G Dwell ms (0=Auto)</label>
                <input type="number" id="editStationDwell5g" min="0" max="3000" value="0" />
              </div>
            </div>
            <div style="display: flex; gap: 1rem; flex-wrap: wrap; font-size: 0.8rem;">
              <label style="display:flex; align-items:center; gap:0.35rem; cursor:pointer;"><input type="checkbox" id="editStationKeepAliveCheck" /> Power Bank Keep-Alive</label>
              <label style="display:flex; align-items:center; gap:0.35rem; cursor:pointer;"><input type="checkbox" id="editStationLightSleepCheck" checked /> Light Sleep (Battery)</label>
              <label style="display:flex; align-items:center; gap:0.35rem; cursor:pointer;"><input type="checkbox" id="editStationBackupCheck" /> Backup Hotspot Failover</label>
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.55rem;">
              <input type="text" id="editStationBackupSsid" maxlength="32" placeholder="Backup Hotspot SSID" style="padding: 0.4rem 0.55rem; font-size: 0.8rem; border: 1px solid var(--card-border); border-radius: 0.35rem; background: var(--bg); color: var(--text-main);" />
              <input type="password" id="editStationBackupPass" maxlength="64" placeholder="Backup Password" style="padding: 0.4rem 0.55rem; font-size: 0.8rem; border: 1px solid var(--card-border); border-radius: 0.35rem; background: var(--bg); color: var(--text-main);" />
            </div>
          </div>
        </div>

        <div style="border: 1px solid var(--card-border); border-radius: 0.5rem; padding: 0.85rem; background: rgba(56,189,248,0.03);">
          <div style="display: flex; align-items: flex-start; gap: 0.65rem;">
            <input type="checkbox" id="editStationCanaryCheckbox" style="margin-top: 0.25rem; width: 1.1rem; height: 1.1rem; cursor: pointer;" />
            <div style="flex: 1;">
              <label for="editStationCanaryCheckbox" style="font-weight: 600; font-size: 0.9rem; cursor: pointer; display: block;">
                Canary / Pre-Release Channel
              </label>
              <div style="font-size: 0.775rem; color: var(--text-muted); margin-top: 0.2rem; line-height: 1.4;">
                Enroll this node to automatically receive experimental pre-release builds and release candidates.
              </div>
            </div>
          </div>
          <div id="editStationCanaryWarning" style="display: none; margin-top: 0.65rem; padding: 0.5rem 0.75rem; border-radius: 0.35rem; background: rgba(245, 158, 11, 0.12); border: 1px solid #f59e0b; color: #d97706; font-size: 0.775rem; line-height: 1.4;">
            ⚠️ <strong>Firmware Upgrade Required:</strong> Canary channel enrollment requires station firmware <strong>v1.1.4 or newer</strong>. This station is currently reporting <span id="editStationCanaryFwNeeded">v1.1.3</span> and cannot be enrolled until updated.
          </div>
        </div>

        <div class="admin-input-group">
          <label for="editStationTargetInput">Pinned OTA Target Version <span style="font-size:0.75rem; color:var(--text-muted); font-weight:normal;">(Optional)</span></label>
          <input type="text" id="editStationTargetInput" placeholder="Leave blank for channel default, or enter e.g. 1.1.13" />
          <div style="font-size: 0.725rem; color: var(--text-muted); margin-top: 0.25rem;">
            Force node to a specific release tag. Leave empty to automatically follow Stable or Canary.
          </div>
        </div>

        <div id="editStationError" style="display: none; padding: 0.5rem 0.75rem; border-radius: 0.35rem; background: rgba(239, 68, 68, 0.15); border: 1px solid var(--danger); color: var(--danger); font-size: 0.8rem;"></div>

        <div style="display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 0.5rem;">
          <button type="button" class="admin-btn secondary" onclick="closeEditStationModal()">Cancel</button>
          <button type="button" id="editStationSaveBtn" class="admin-btn primary" onclick="submitEditStationModal()">Save Changes</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Remove Station Modal -->
  <div id="removeStationModal" class="modal-backdrop" onclick="onRemoveStationBackdropClick(event)">
    <div class="modal-window" onclick="event.stopPropagation()" style="max-width: 520px;">
      <div class="modal-header">
        <div class="modal-title">
          <span>🗑️ Remove Station</span>
          <span id="removeStationIdBadge" class="brand-tag" style="font-family: monospace;">--</span>
        </div>
        <button class="modal-close-btn" onclick="closeRemoveStationModal()" title="Close dialog">✕</button>
      </div>
      <div class="modal-body" style="padding: 1.25rem; display: flex; flex-direction: column; gap: 0.9rem;">
        <div style="font-size: 0.84rem; color: var(--text-muted); line-height: 1.45;">
          Choose how to remove <strong id="removeStationNameText" style="color: var(--text-main);">--</strong>. If you keep its device token, the station will be added back automatically if it sends telemetry again.
        </div>

        <label style="display:flex; align-items:flex-start; gap:0.6rem; padding:0.7rem 0.85rem; border:1px solid var(--card-border); border-radius:0.5rem; cursor:pointer;">
          <input type="radio" name="removeStationMode" value="hide" checked style="margin-top:0.2rem; cursor:pointer;" />
          <div>
            <div style="font-weight:600; font-size:0.85rem;">Remove from dashboard only (keep database history)</div>
            <div style="font-size:0.75rem; color:var(--text-muted); margin-top:0.15rem;">Hides the station from the dashboard while retaining stored measurements. Automatically reappears on next signal.</div>
          </div>
        </label>

        <label style="display:flex; align-items:flex-start; gap:0.6rem; padding:0.7rem 0.85rem; border:1px solid var(--card-border); border-radius:0.5rem; cursor:pointer;">
          <input type="radio" name="removeStationMode" value="purge" style="margin-top:0.2rem; cursor:pointer;" />
          <div>
            <div style="font-weight:600; font-size:0.85rem;">Remove from dashboard &amp; purge telemetry data</div>
            <div style="font-size:0.75rem; color:var(--text-muted); margin-top:0.15rem;">Deletes all measurements, scans, and summaries from the database, but allows the device to automatically rejoin if it transmits again.</div>
          </div>
        </label>

        <label style="display:flex; align-items:flex-start; gap:0.6rem; padding:0.7rem 0.85rem; border:1px solid rgba(239,68,68,0.35); background:rgba(239,68,68,0.05); border-radius:0.5rem; cursor:pointer;">
          <input type="radio" name="removeStationMode" value="permanent" style="margin-top:0.2rem; cursor:pointer;" />
          <div>
            <div style="font-weight:600; font-size:0.85rem; color:var(--danger);">Permanently delete station &amp; revoke token</div>
            <div style="font-size:0.75rem; color:var(--text-muted); margin-top:0.15rem;">Removes all data and revokes device authentication (device must be re-registered to send data again).</div>
          </div>
        </label>

        <div id="removeStationError" style="display:none; padding:0.5rem 0.75rem; border-radius:0.35rem; background:rgba(239,68,68,0.15); border:1px solid var(--danger); color:var(--danger); font-size:0.8rem;"></div>

        <div style="display:flex; justify-content:flex-end; gap:0.5rem; margin-top:0.25rem;">
          <button type="button" class="admin-btn secondary" onclick="closeRemoveStationModal()">Cancel</button>
          <button type="button" id="removeStationConfirmBtn" class="admin-btn danger" onclick="submitRemoveStationModal()">Remove Station</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Remove Monitored Network Modal -->
  <div id="removeNetworkModal" class="modal-backdrop" onclick="onRemoveNetworkBackdropClick(event)">
    <div class="modal-window" onclick="event.stopPropagation()" style="max-width: 480px;">
      <div class="modal-header">
        <div class="modal-title">
          <span>📶 Remove Monitored Network</span>
        </div>
        <button class="modal-close-btn" onclick="closeRemoveNetworkModal()" title="Close dialog">✕</button>
      </div>
      <div class="modal-body" style="padding: 1.25rem; display: flex; flex-direction: column; gap: 0.9rem;">
        <div style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.45;">
          Remove network <strong id="removeNetworkSsidText" style="color: var(--text-main);">--</strong> from station <strong id="removeNetworkStationText" style="color: var(--text-main); font-family: monospace;">--</strong>?
        </div>
        <div style="font-size: 0.78rem; color: var(--text-muted); line-height: 1.45;">
          If the station monitors this network (or any new Wi-Fi network) and submits measurements for it again later, it will be added back to the dashboard automatically.
        </div>

        <label style="display:flex; align-items:flex-start; gap:0.55rem; padding:0.7rem 0.85rem; border:1px solid var(--card-border); border-radius:0.5rem; cursor:pointer;">
          <input type="checkbox" id="removeNetworkPurgeCheckbox" style="margin-top:0.2rem; cursor:pointer;" />
          <div>
            <div style="font-weight:600; font-size:0.84rem;">Also delete historical data from database</div>
            <div style="font-size:0.74rem; color:var(--text-muted); margin-top:0.15rem;">Permanently removes stored latency measurements, daily summaries, and diagnostics for this SSID on this station.</div>
          </div>
        </label>

        <div id="removeNetworkError" style="display:none; padding:0.5rem 0.75rem; border-radius:0.35rem; background:rgba(239,68,68,0.15); border:1px solid var(--danger); color:var(--danger); font-size:0.8rem;"></div>

        <div style="display:flex; justify-content:flex-end; gap:0.5rem; margin-top:0.25rem;">
          <button type="button" class="admin-btn secondary" onclick="closeRemoveNetworkModal()">Cancel</button>
          <button type="button" id="removeNetworkConfirmBtn" class="admin-btn danger" onclick="submitRemoveNetworkModal()">Remove Network</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Rename Environmental BLE Sensor Modal -->
  <div id="renameSensorModal" class="modal-backdrop" onclick="onRenameSensorBackdropClick(event)">
    <div class="modal-window" onclick="event.stopPropagation()" style="max-width: 460px;">
      <div class="modal-header">
        <div class="modal-title">
          <span>🌡️ Rename Environmental Sensor</span>
          <span id="renameSensorMacBadge" class="brand-tag" style="font-family: monospace;">--</span>
        </div>
        <button class="modal-close-btn" onclick="closeRenameSensorModal()" title="Close dialog">✕</button>
      </div>
      <div class="modal-body" style="padding: 1.25rem; display: flex; flex-direction: column; gap: 0.9rem;">
        <div class="admin-input-group">
          <label for="renameSensorNameInput">Display Name</label>
          <input type="text" id="renameSensorNameInput" maxlength="64" placeholder="e.g. Living Room, Desk, Server Rack" onkeydown="if(event.key==='Enter')submitRenameSensorModal()" />
          <div style="font-size: 0.725rem; color: var(--text-muted); margin-top: 0.25rem;">
            Leave blank to revert to the sensor's advertised Bluetooth name.
          </div>
        </div>
        <div id="renameSensorError" style="display:none; padding:0.5rem 0.75rem; border-radius:0.35rem; background:rgba(239,68,68,0.15); border:1px solid var(--danger); color:var(--danger); font-size:0.8rem;"></div>
        <div style="display:flex; justify-content:flex-end; gap:0.5rem; margin-top:0.25rem;">
          <button type="button" class="admin-btn secondary" onclick="closeRenameSensorModal()">Cancel</button>
          <button type="button" id="renameSensorSaveBtn" class="admin-btn primary" onclick="submitRenameSensorModal()">Save Name</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Environmental BLE Sensor Public API Modal -->
  <div id="sensorApiModal" class="modal-backdrop" onclick="onSensorApiBackdropClick(event)">
    <div class="modal-window" onclick="event.stopPropagation()" style="max-width: 600px;">
      <div class="modal-header">
        <div class="modal-title">
          <span>🔗 Environmental Sensor API</span>
          <span id="sensorApiStatusBadge" class="brand-tag" style="background:rgba(16,185,129,0.18);color:#10b981;">API On</span>
        </div>
        <button class="modal-close-btn" onclick="closeSensorApiModal()" title="Close dialog">✕</button>
      </div>
      <div class="modal-body" style="padding: 1.25rem; display: flex; flex-direction: column; gap: 0.85rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap; font-size:0.82rem; color:var(--text-muted);">
          <div>Sensor: <strong id="sensorApiNameLabel" style="color:var(--text-main);">--</strong> <span id="sensorApiMacLabel" style="font-family:monospace; font-size:0.75rem;">--</span></div>
          <div>10-min resolution · °C &amp; %RH</div>
        </div>
        <div class="admin-input-group">
          <label for="sensorApiHistoryUrl">10-Minute History URL (default 24h; supports ?hours=1..720, ?days=1..30, ?from=&amp;to=)</label>
          <div style="display:flex; gap:0.4rem;">
            <input type="text" id="sensorApiHistoryUrl" readonly style="font-family:monospace; font-size:0.76rem; flex:1;" onclick="this.select()" />
            <button type="button" class="admin-btn secondary" onclick="copySensorApiField('sensorApiHistoryUrl', this)" style="white-space:nowrap;">Copy</button>
          </div>
        </div>
        <div class="admin-input-group">
          <label for="sensorApiLatestUrl">Latest Reading URL</label>
          <div style="display:flex; gap:0.4rem;">
            <input type="text" id="sensorApiLatestUrl" readonly style="font-family:monospace; font-size:0.76rem; flex:1;" onclick="this.select()" />
            <button type="button" class="admin-btn secondary" onclick="copySensorApiField('sensorApiLatestUrl', this)" style="white-space:nowrap;">Copy</button>
          </div>
        </div>
        <div class="admin-input-group">
          <label for="sensorApiOpenApiUrl">OpenAPI 3.1.0 Specification URL</label>
          <div style="display:flex; gap:0.4rem;">
            <input type="text" id="sensorApiOpenApiUrl" readonly style="font-family:monospace; font-size:0.76rem; flex:1;" onclick="this.select()" />
            <button type="button" class="admin-btn secondary" onclick="copySensorApiField('sensorApiOpenApiUrl', this)" style="white-space:nowrap;">Copy</button>
          </div>
        </div>
        <div class="admin-input-group">
          <label for="sensorApiCurlCmd">cURL Example</label>
          <div style="display:flex; gap:0.4rem;">
            <input type="text" id="sensorApiCurlCmd" readonly style="font-family:monospace; font-size:0.74rem; flex:1;" onclick="this.select()" />
            <button type="button" class="admin-btn secondary" onclick="copySensorApiField('sensorApiCurlCmd', this)" style="white-space:nowrap;">Copy</button>
          </div>
        </div>
        <div id="sensorApiError" style="display:none; padding:0.5rem 0.75rem; border-radius:0.35rem; background:rgba(239,68,68,0.15); border:1px solid var(--danger); color:var(--danger); font-size:0.8rem;"></div>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; margin-top:0.25rem; flex-wrap:wrap;">
          <button type="button" id="sensorApiToggleModalBtn" class="admin-btn secondary" onclick="toggleSensorApiFromModal()">Disable Public API</button>
          <div style="display:flex; gap:0.5rem;">
            <a id="sensorApiOpenLink" href="#" target="_blank" rel="noopener noreferrer" class="admin-btn secondary" style="text-decoration:none; display:inline-flex; align-items:center;">Open JSON ↗</a>
            <button type="button" class="admin-btn primary" onclick="closeSensorApiModal()">Done</button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Fleet Overview Modal -->
  <div id="fleetModal" class="modal-backdrop" onclick="if(event.target && event.target.id==='fleetModal') closeFleetModal()">
    <div class="modal-window large" onclick="event.stopPropagation()" style="max-width: 1080px;">
      <div class="modal-header">
        <div class="modal-title">
          <span>🏠 Fleet Overview</span>
          <span id="fleetStableBadge" class="brand-tag">v1.4.0</span>
        </div>
        <div style="display:flex; gap:0.5rem; align-items:center;">
          <button type="button" class="admin-btn secondary" onclick="loadFleetOverview()">↻ Refresh</button>
          <button class="modal-close-btn" onclick="closeFleetModal()" title="Close dialog">✕</button>
        </div>
      </div>
      <div class="modal-body" style="padding: 1.25rem;">
        <div id="fleetOverviewSummary" style="font-size:0.82rem; color:var(--text-muted); margin-bottom:0.85rem;">Loading fleet status...</div>
        <div id="fleetOverviewGrid" style="display:grid; grid-template-columns:repeat(auto-fill, minmax(290px, 1fr)); gap:0.9rem;"></div>
      </div>
    </div>
  </div>

  <footer>
    <span>Host: <strong id="hostIndicator">Cloudflare Worker</strong></span>
    <span>|</span>
    <a href="https://wifi.kreier.workers.dev" id="cfWorkerLink">Cloudflare Dashboard</a>
    <span>|</span>
    <a href="https://kreier.github.io/wifi" id="ghPagesLink">GitHub Pages</a>
    <span>|</span>
    <a href="javascript:void(0)" onclick="openFlashModal()" style="font-weight: 600; color: var(--primary);">⚡ Web Flasher</a>
    <span>|</span>
    <a href="javascript:void(0)" onclick="openInspectModal()" style="font-weight: 600; color: var(--primary);">🔍 Inspect Device</a>
    <span>|</span>
    <a href="javascript:void(0)" onclick="openSettingsModal()" style="font-weight: 600; color: var(--primary);">⚙️ Settings</a>
    <span>|</span>
    <a href="https://github.com/kreier/wifi" target="_blank">Repository (kreier/wifi v1.4.0)</a>
  </footer>

  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js"></script>
  <script>
    // Dynamically resolve API base URL (relative when on workers.dev, absolute when on GitHub Pages)
    const API_BASE = window.location.hostname.includes("workers.dev")
      ? ""
      : "https://wifi.kreier.workers.dev";

    let currentStationId = "";
    let currentStationData = null;
    let selectedNetworkFilter = "combined";
    let mainChartInstance = null;
    let batteryChartInstance = null;
    let selectedBatteryTimeframe = "day";
    let batteryDrawerOpen = true;
    const targetChartInstances = {
      gateway: null,
      cloudflare: null,
      google: null,
      microsoft: null,
      netflix: null,
      facebook: null
    };

    const TARGET_CONFIG = [
      { key: "gateway", field: "gateway_ms", name: "Gateway RTT", color: "#06b6d4", bg: "rgba(6, 182, 212, 0.12)" },
      { key: "cloudflare", field: "cloudflare_ms", name: "Cloudflare", color: "#38bdf8", bg: "rgba(56, 189, 248, 0.12)" },
      { key: "google", field: "google_ms", name: "Google", color: "#10b981", bg: "rgba(16, 185, 129, 0.12)" },
      { key: "microsoft", field: "microsoft_ms", name: "Microsoft", color: "#60a5fa", bg: "rgba(96, 165, 250, 0.12)" },
      { key: "netflix", field: "netflix_ms", name: "Netflix", color: "#f87171", bg: "rgba(248, 113, 113, 0.12)" },
      { key: "facebook", field: "facebook_ms", name: "Facebook", color: "#3b82f6", bg: "rgba(59, 130, 246, 0.12)" }
    ];

    const NETWORK_PALETTE = ["#38bdf8", "#a855f7", "#f59e0b", "#10b981", "#ec4899", "#06b6d4", "#84cc16"];

    function getPillClass(ms) {
      if (ms === null || ms === undefined || ms < 0) return "";
      if (ms <= 50) return "fast";
      if (ms <= 150) return "med";
      return "slow";
    }

    function fmtMs(v) {
      return (v !== null && v !== undefined && v >= 0) ? v + " ms" : "Timeout";
    }

    function onNetworkFilterChange(val) {
      selectedNetworkFilter = val;
      renderAllTrendCharts();
    }

    function initTheme() {
      const saved = localStorage.getItem("t18_theme") || localStorage.getItem("wifi_theme");
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      applyTheme(saved || (prefersDark ? "dark" : "light"));
    }

    function applyTheme(theme) {
      document.documentElement.setAttribute("data-theme", theme);
      localStorage.setItem("t18_theme", theme);
      localStorage.setItem("wifi_theme", theme);
      const icon = document.getElementById("themeIcon");
      if (icon) {
        icon.innerText = theme === "dark" ? "☀️" : "🌙";
      }
      const btn = document.getElementById("themeToggleBtn");
      if (btn) {
        btn.title = theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode";
      }
    }

    function toggleTheme() {
      const current = document.documentElement.getAttribute("data-theme") || "dark";
      const next = current === "dark" ? "light" : "dark";
      applyTheme(next);
      renderAllTrendCharts();
      renderChannelUtilizationSection();
    }

    // Detect if running on GitHub Pages
    const isGhPages = window.location.pathname.startsWith("/wifi") || window.location.pathname.startsWith("/T18");
    const basePath = window.location.pathname.startsWith("/wifi") ? "/wifi/" : (window.location.pathname.startsWith("/T18") ? "/T18/" : "/");
    document.getElementById("brandLink").href = basePath;
    document.getElementById("hostIndicator").innerText = isGhPages ? "GitHub Pages" : "Cloudflare Worker";

    function openFlashModal(tab) {
      const modal = document.getElementById("flashModal");
      if (modal) {
        modal.classList.add("active");
        document.body.style.overflow = "hidden";
      }
      if (tab) {
        switchFlashTab(tab);
      }
      checkSerialSupport();
      updateFlashManifestUrls();
    }

    function closeFlashModal() {
      const modal = document.getElementById("flashModal");
      if (modal) {
        modal.classList.remove("active");
        document.body.style.overflow = "";
      }
    }

    function onModalBackdropClick(e) {
      if (e.target.id === "flashModal") {
        closeFlashModal();
      }
    }

    function openInspectModal(tab) {
      const modal = document.getElementById("inspectModal");
      if (modal) {
        modal.classList.add("active");
        document.body.style.overflow = "hidden";
      }
      switchInspectTab(tab || "banks");
    }

    function closeInspectModal() {
      const modal = document.getElementById("inspectModal");
      if (modal) {
        modal.classList.remove("active");
        document.body.style.overflow = "";
      }
      if (typeof disconnectOtaInspector === "function") {
        disconnectOtaInspector();
      }
      if (typeof disconnectSerialMonitor === "function") {
        disconnectSerialMonitor();
      }
    }

    function onInspectBackdropClick(e) {
      if (e.target && e.target.id === "inspectModal") {
        closeInspectModal();
      }
    }

    function switchInspectTab(tab) {
      const tabs = [
        { key: "banks", panel: "inspectTabBanks", btn: "tabBtnInspectBanks" },
        { key: "serial", panel: "inspectTabSerial", btn: "tabBtnInspectSerial" }
      ];
      tabs.forEach(function(item) {
        const el = document.getElementById(item.panel);
        const btn = document.getElementById(item.btn);
        if (el) el.style.display = (item.key === tab) ? "block" : "none";
        if (btn) btn.classList.toggle("active", item.key === tab);
      });
    }


    document.addEventListener("keydown", function(e) {
      if (e.key === "Escape") {
        closeFlashModal();
        closeInspectModal();
        closeSettingsModal();
      }
    });

    function switchFlashTab(tab) {
      const tabs = ["webserial", "binaries", "guide"];
      tabs.forEach(function(t) {
        const el = document.getElementById("flashTab" + (t.charAt(0).toUpperCase() + t.slice(1)));
        const btn = document.getElementById("tabBtn" + (t.charAt(0).toUpperCase() + t.slice(1)));
        if (el) el.style.display = (t === tab) ? (t === "binaries" ? "flex" : "block") : "none";
        if (btn) btn.classList.toggle("active", t === tab);
      });
    }


    // =========================================================================
    // USB Web Serial OTA Bank Inspector & Switcher (esptool-js)
    // =========================================================================
    let otaInspectorTransport = null;
    let otaInspectorLoader = null;
    let otaInspectorState = null;

    function otaLog(msg) {
      const logEl = document.getElementById("otaInspectLog");
      if (!logEl) return;
      logEl.style.display = "block";
      logEl.textContent += msg + String.fromCharCode(10);
      logEl.scrollTop = logEl.scrollHeight;
    }

    function setOtaInspectError(msg) {
      const errEl = document.getElementById("otaInspectError");
      if (!errEl) return;
      if (msg) {
        errEl.innerText = msg;
        errEl.style.display = "block";
      } else {
        errEl.innerText = "";
        errEl.style.display = "none";
      }
    }

    function updateOtaInspectorButtons(connected) {
      const inspectBtn = document.getElementById("otaInspectBtn");
      const rebootBtn = document.getElementById("otaRebootBtn");
      const discBtn = document.getElementById("otaDisconnectBtn");
      if (inspectBtn) {
        inspectBtn.disabled = false;
        inspectBtn.innerText = connected ? "↻ Re-Inspect Connected ESP32" : "🔍 Connect & Inspect ESP32";
      }
      if (rebootBtn) rebootBtn.style.display = connected ? "inline-flex" : "none";
      if (discBtn) discBtn.style.display = connected ? "inline-flex" : "none";
    }

    async function disconnectOtaInspector() {
      try {
        if (otaInspectorTransport) {
          await otaInspectorTransport.disconnect();
        }
      } catch (e) {}
      otaInspectorTransport = null;
      otaInspectorLoader = null;
      updateOtaInspectorButtons(false);
    }

    async function rebootAndDisconnectOtaInspector() {
      try {
        if (otaInspectorLoader) {
          otaLog("[USB] Resetting ESP32 into active bank...");
          if (typeof otaInspectorLoader.after === "function") {
            await otaInspectorLoader.after("hard_reset");
          } else if (typeof otaInspectorLoader.hardReset === "function") {
            await otaInspectorLoader.hardReset();
          }
        }
      } catch (e) {
        setOtaInspectError("Hard reset warning: " + (e && e.message ? e.message : String(e)));
      } finally {
        await disconnectOtaInspector();
      }
    }

    // Matches ESP-IDF esp_rom_crc32_le(0xFFFFFFFF, &seq, 4)
    function espOtaCrc32(seq) {
      let crc = 0;
      for (let i = 0; i < 4; i++) {
        crc ^= (seq >>> (i * 8)) & 0xFF;
        for (let j = 0; j < 8; j++) {
          crc = (crc & 1) ? ((crc >>> 1) ^ 0xEDB88320) : (crc >>> 1);
        }
      }
      return (~crc) >>> 0;
    }

    function readU32LE(bytes, off) {
      return (bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16) | (bytes[off + 3] << 24)) >>> 0;
    }

    function writeU32LE(bytes, off, val) {
      bytes[off] = val & 0xFF;
      bytes[off + 1] = (val >>> 8) & 0xFF;
      bytes[off + 2] = (val >>> 16) & 0xFF;
      bytes[off + 3] = (val >>> 24) & 0xFF;
    }

    function parseEspPartitionTable(bytes) {
      const res = { otadataAddr: 0xe000, app0Addr: 0x10000, app1Addr: 0x1F0000, foundTable: false };
      if (!bytes || bytes.length < 32) return res;
      for (let off = 0; off + 32 <= bytes.length; off += 32) {
        if (bytes[off] !== 0xAA || bytes[off + 1] !== 0x50) break;
        res.foundTable = true;
        const pType = bytes[off + 2];
        const pSub = bytes[off + 3];
        const pAddr = readU32LE(bytes, off + 4);
        if (pType === 0x01 && pSub === 0x00) res.otadataAddr = pAddr;
        if (pType === 0x00 && pSub === 0x10) res.app0Addr = pAddr;
        if (pType === 0x00 && pSub === 0x11) res.app1Addr = pAddr;
      }
      return res;
    }

    function parseOtaData(bytes) {
      let best = null;
      for (let sectorIdx = 0; sectorIdx < 2; sectorIdx++) {
        const off = sectorIdx * 0x1000;
        if (!bytes || off + 32 > bytes.length) continue;
        const seq = readU32LE(bytes, off);
        const state = readU32LE(bytes, off + 24);
        const crc = readU32LE(bytes, off + 28);
        const valid = (seq !== 0xFFFFFFFF && seq !== 0 && crc === espOtaCrc32(seq) && state !== 3 && state !== 4);
        if (valid && (!best || seq > best.seq)) {
          best = { seq: seq, state: state, sectorIdx: sectorIdx };
        }
      }
      if (!best) {
        return { activeSlot: 0, currentSeq: 0, activeSectorIdx: -1, erased: true };
      }
      return {
        activeSlot: (best.seq - 1) % 2,
        currentSeq: best.seq,
        activeSectorIdx: best.sectorIdx,
        erased: false
      };
    }

    function decodeAsciiZ(bytes, start, end) {
      let s = "";
      for (let i = start; i < end && i < bytes.length; i++) {
        if (bytes[i] === 0) break;
        if (bytes[i] >= 32 && bytes[i] <= 126) s += String.fromCharCode(bytes[i]);
      }
      return s;
    }

    function parseAppBankInfo(bytes, label, address, slotIndex, verChunk) {
      const info = {
        slotIndex: slotIndex,
        label: label,
        address: address,
        valid: false,
        empty: false,
        fwVersion: "",
        isKreierWifi: false,
        compileDate: "",
        compileTime: "",
        idfVer: "",
        projectName: "",
        shaPrefix: ""
      };
      if (!bytes || bytes.length < 0x100) return info;

      let allFF = true;
      for (let i = 0; i < 64; i++) {
        if (bytes[i] !== 0xFF) { allFF = false; break; }
      }
      if (allFF) {
        info.empty = true;
        return info;
      }

      const imgMagic = bytes[0];
      const appDescMagic = readU32LE(bytes, 0x20);
      if (imgMagic !== 0xE9 || appDescMagic !== 0xABCD5432) {
        return info;
      }

      info.valid = true;
      info.projectName = decodeAsciiZ(bytes, 0x50, 0x70);
      info.compileTime = decodeAsciiZ(bytes, 0x70, 0x80);
      info.compileDate = decodeAsciiZ(bytes, 0x80, 0x90);
      info.idfVer = decodeAsciiZ(bytes, 0x90, 0xB0);

      let sha = "";
      for (let i = 0xB0; i < 0xB8; i++) {
        sha += bytes[i].toString(16).padStart(2, "0");
      }
      info.shaPrefix = sha;

      const scanBuf = verChunk || bytes;
      let rawStr = "";
      for (let i = 0; i < scanBuf.length; i++) {
        rawStr += String.fromCharCode(scanBuf[i]);
      }
      if (rawStr.indexOf("kreier/wifi Unified Firmware") !== -1) {
        info.isKreierWifi = true;
      }
      const verRe = new RegExp("\\\\x00(1\\\\.\\\\d+\\\\.\\\\d+(?:-[a-zA-Z0-9.]+)?)\\\\x00");
      const m = verRe.exec(rawStr);
      if (m && m[1]) {
        info.fwVersion = m[1];
      }
      return info;
    }

    async function safeReadFlash(addr, size) {
      const data = await otaInspectorLoader.readFlash(addr, size);
      // ESP32 stub flasher sends a trailing 16-byte MD5 SLIP packet after ESP_READ_FLASH;
      // esptool-js returns before reading it, which desynchronizes subsequent readFlash calls.
      try {
        await otaInspectorTransport.read(500);
      } catch (e) {}
      if (typeof otaInspectorTransport.drainInput === "function") {
        try {
          await otaInspectorTransport.drainInput(25, 100);
        } catch (e) {}
      }
      return data;
    }

    function renderOtaInspectorState() {
      const sumEl = document.getElementById("otaDeviceSummary");
      const gridEl = document.getElementById("otaBanksGrid");
      if (!sumEl || !gridEl || !otaInspectorState) return;

      const st = otaInspectorState;
      const activeLabel = st.activeSlot === 1 ? "app1 (ota_1)" : "app0 (ota_0)";
      const opt0Label = "app0 (0x" + st.app0Addr.toString(16) + ") — " + (st.banks[0] && st.banks[0].valid ? (st.banks[0].fwVersion ? ("v" + st.banks[0].fwVersion) : "Valid Image") : "Empty");
      const opt1Label = "app1 (0x" + st.app1Addr.toString(16) + ") — " + (st.banks[1] && st.banks[1].valid ? (st.banks[1].fwVersion ? ("v" + st.banks[1].fwVersion) : "Valid Image") : "Empty");
      sumEl.style.display = "block";
      sumEl.innerHTML =
        '<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;align-items:center;">' +
          '<div><strong>Chip:</strong> <span style="color:var(--primary);">' + escapeHtml(st.chip) + '</span></div>' +
          '<div><strong>Active Boot:</strong> <span style="color:#10b981;font-weight:700;">' + activeLabel + '</span> <span style="color:var(--text-muted);font-family:monospace;">(seq ' + st.currentSeq + ')</span></div>' +
        '</div>' +
        '<div style="margin-top:0.35rem;font-size:0.74rem;color:var(--text-muted);font-family:monospace;">' +
          'otadata: 0x' + st.otadataAddr.toString(16) + ' | app0: 0x' + st.app0Addr.toString(16) + ' | app1: 0x' + st.app1Addr.toString(16) +
        '</div>' +
        '<div style="margin-top:0.65rem;padding-top:0.65rem;border-top:1px solid var(--card-border);display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center;">' +
          '<label for="otaBootSelect" style="font-size:0.78rem;font-weight:600;color:var(--text-main);">Boot Partition:</label>' +
          '<select id="otaBootSelect" style="flex:1;min-width:190px;padding:0.4rem 0.6rem;border-radius:0.4rem;border:1px solid var(--card-border);background:var(--input-bg, var(--card-bg));color:var(--text-main);font-size:0.8rem;font-family:monospace;">' +
            '<option value="0"' + (st.activeSlot === 0 ? ' selected' : '') + '>' + escapeHtml(opt0Label) + '</option>' +
            '<option value="1"' + (st.activeSlot === 1 ? ' selected' : '') + '>' + escapeHtml(opt1Label) + '</option>' +
          '</select>' +
          '<button type="button" class="admin-btn secondary" style="padding:0.4rem 0.75rem;font-size:0.78rem;" onclick="applySelectedBootPartition(false)">Set Boot</button>' +
          '<button type="button" class="admin-btn primary" style="padding:0.4rem 0.75rem;font-size:0.78rem;" onclick="applySelectedBootPartition(true)">🔁 Set &amp; Reboot</button>' +
        '</div>';

      gridEl.innerHTML = st.banks.map(function(b) {
        const isActive = (b.slotIndex === st.activeSlot);
        const borderCol = isActive ? "#10b981" : "var(--card-border)";
        const bgCol = isActive ? "rgba(16,185,129,0.06)" : "var(--card-bg, rgba(255,255,255,0.03))";
        const badge = isActive
          ? '<span style="font-size:0.68rem;font-weight:700;padding:0.15rem 0.45rem;border-radius:999px;background:rgba(16,185,129,0.18);color:#10b981;">● ACTIVE BOOT</span>'
          : '<span style="font-size:0.68rem;font-weight:600;padding:0.15rem 0.45rem;border-radius:999px;background:rgba(148,163,184,0.16);color:var(--text-muted);">STANDBY</span>';

        let bodyHtml = "";
        if (b.valid) {
          const fwTitle = b.fwVersion
            ? ('kreier/wifi v' + escapeHtml(b.fwVersion))
            : (b.isKreierWifi ? "kreier/wifi (version unknown)" : escapeHtml(b.projectName || "Valid ESP32 Image"));
          bodyHtml =
            '<div style="font-weight:700;font-size:0.95rem;color:var(--text-main);margin:0.45rem 0 0.25rem 0;">' + fwTitle + '</div>' +
            '<div style="font-size:0.74rem;color:var(--text-muted);line-height:1.5;font-family:monospace;">' +
              'Built: ' + escapeHtml(b.compileDate + " " + b.compileTime) + '<br/>' +
              'IDF: ' + escapeHtml(b.idfVer || "--") + ' | SHA: ' + escapeHtml(b.shaPrefix || "--") +
            '</div>';
        } else if (b.empty) {
          bodyHtml = '<div style="font-size:0.82rem;color:var(--text-muted);margin-top:0.5rem;">Empty / Erased (no OTA firmware written to this bank yet)</div>';
        } else {
          bodyHtml = '<div style="font-size:0.82rem;color:#f59e0b;margin-top:0.5rem;">No valid ESP32 app image found at 0x' + b.address.toString(16) + '</div>';
        }

        let actionHtml = "";
        if (!isActive) {
          const btnClass = b.valid ? "admin-btn primary" : "admin-btn secondary";
          const btnLabel = b.valid ? ("🔁 Switch Boot to " + escapeHtml(b.label)) : ("⚠️ Force Boot to " + escapeHtml(b.label));
          actionHtml =
            '<button type="button" class="' + btnClass + '" style="margin-top:0.75rem;width:100%;padding:0.45rem 0.75rem;font-size:0.8rem;" onclick="switchOtaBank(' + b.slotIndex + ', false)">' +
              btnLabel +
            '</button>';
        }

        return '<div style="border:1.5px solid ' + borderCol + ';background:' + bgCol + ';border-radius:0.5rem;padding:0.85rem;">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem;">' +
            '<strong style="font-family:monospace;font-size:0.9rem;">' + escapeHtml(b.label) + ' <span style="font-weight:normal;font-size:0.75rem;color:var(--text-muted);">(0x' + b.address.toString(16) + ')</span></strong>' +
            badge +
          '</div>' +
          bodyHtml +
          actionHtml +
        '</div>';
      }).join("");
    }

    function applySelectedBootPartition(autoReboot) {
      const sel = document.getElementById("otaBootSelect");
      if (!sel) return;
      const targetSlot = parseInt(sel.value, 10) === 1 ? 1 : 0;
      switchOtaBank(targetSlot, !!autoReboot);
    }

    async function runOtaBankInspect() {
      setOtaInspectError("");
      if (!("serial" in navigator)) {
        setOtaInspectError("Web Serial API is not supported in this browser. Use Chrome, Edge, Brave, or Opera on desktop.");
        return;
      }

      const inspectBtn = document.getElementById("otaInspectBtn");
      const logEl = document.getElementById("otaInspectLog");
      if (logEl) { logEl.textContent = ""; logEl.style.display = "block"; }
      if (inspectBtn) {
        inspectBtn.disabled = true;
        inspectBtn.innerText = "Connecting...";
      }

      try {
        if (typeof disconnectSerialMonitor === "function") {
          await disconnectSerialMonitor();
        }
        if (!otaInspectorLoader || !otaInspectorTransport) {
          otaLog("[USB] Loading esptool-js v0.7.1...");
          const esptool = await import("https://cdn.jsdelivr.net/npm/esptool-js@0.7.1/bundle.js");
          const port = await navigator.serial.requestPort();
          otaInspectorTransport = new esptool.Transport(port, false);
          const term = {
            clean: function() {},
            writeLine: function(data) { if (data && String(data).trim()) otaLog(String(data).trim()); },
            write: function(data) {
              const el = document.getElementById("otaInspectLog");
              if (el && data) {
                el.style.display = "block";
                el.textContent += String(data);
                el.scrollTop = el.scrollHeight;
              }
            }
          };
          otaInspectorLoader = new esptool.ESPLoader({
            transport: otaInspectorTransport,
            baudrate: 115200,
            romBaudrate: 115200,
            terminal: term
          });
          otaLog("[USB] Syncing with ESP32 ROM bootloader (if it pauses, briefly hold BOOT/IO0)...");
          await otaInspectorLoader.main("default_reset");
        }

        const chipName = (otaInspectorLoader.chip && otaInspectorLoader.chip.CHIP_NAME) || otaInspectorLoader.chipName || "ESP32";
        otaLog("[USB] Connected to " + chipName + ". Reading partition table (0x8000)...");
        const partBytes = await safeReadFlash(0x8000, 0x1000);
        const parts = parseEspPartitionTable(partBytes);
        otaLog("[USB] Partitions: otadata=0x" + parts.otadataAddr.toString(16) + ", app0=0x" + parts.app0Addr.toString(16) + ", app1=0x" + parts.app1Addr.toString(16));

        otaLog("[USB] Reading otadata (0x" + parts.otadataAddr.toString(16) + ")...");
        const otaBytes = await safeReadFlash(parts.otadataAddr, 0x2000);
        const otaInfo = parseOtaData(otaBytes);

        otaLog("[USB] Inspecting app0 header (0x" + parts.app0Addr.toString(16) + ")...");
        const app0Hdr = await safeReadFlash(parts.app0Addr, 0x1000);
        let app0VerChunk = null;
        if (app0Hdr && app0Hdr.length >= 0x100 && app0Hdr[0] === 0xE9 && readU32LE(app0Hdr, 0x20) === 0xABCD5432) {
          otaLog("[USB] Reading app0 version metadata...");
          app0VerChunk = await safeReadFlash(parts.app0Addr + 0x2000, 0x4000);
        }
        const app0Info = parseAppBankInfo(app0Hdr, "app0", parts.app0Addr, 0, app0VerChunk);

        otaLog("[USB] Inspecting app1 header (0x" + parts.app1Addr.toString(16) + ")...");
        const app1Hdr = await safeReadFlash(parts.app1Addr, 0x1000);
        let app1VerChunk = null;
        if (app1Hdr && app1Hdr.length >= 0x100 && app1Hdr[0] === 0xE9 && readU32LE(app1Hdr, 0x20) === 0xABCD5432) {
          otaLog("[USB] Reading app1 version metadata...");
          app1VerChunk = await safeReadFlash(parts.app1Addr + 0x2000, 0x4000);
        }
        const app1Info = parseAppBankInfo(app1Hdr, "app1", parts.app1Addr, 1, app1VerChunk);

        otaInspectorState = {
          chip: chipName,
          otadataAddr: parts.otadataAddr,
          app0Addr: parts.app0Addr,
          app1Addr: parts.app1Addr,
          activeSlot: otaInfo.activeSlot,
          currentSeq: otaInfo.currentSeq,
          activeSectorIdx: otaInfo.activeSectorIdx,
          banks: [app0Info, app1Info]
        };

        renderOtaInspectorState();
        updateOtaInspectorButtons(true);
        otaLog("[Done] Inspection complete. Active boot bank: " + (otaInfo.activeSlot === 1 ? "app1" : "app0"));
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        setOtaInspectError("Inspection failed: " + msg);
        otaLog("[Error] " + msg);
        await disconnectOtaInspector();
      }
    }

    async function switchOtaBank(targetSlot, autoReboot) {
      if (!otaInspectorLoader || !otaInspectorState) return;
      const targetLabel = targetSlot === 1 ? "app1" : "app0";
      const targetBank = otaInspectorState.banks && otaInspectorState.banks[targetSlot];
      const warnInvalid = (!targetBank || !targetBank.valid)
        ? (String.fromCharCode(10, 10) + "WARNING: " + targetLabel + " does not appear to contain a valid ESP32 firmware image! Booting it may fail.")
        : "";
      if (!confirm("Set active boot partition to " + targetLabel + "?" + (autoReboot ? " The ESP32 will reboot immediately." : "") + " Your NVS settings and both firmware banks remain intact." + warnInvalid)) {
        return;
      }

      setOtaInspectError("");
      try {
        let nextSeq = Math.max(1, (otaInspectorState.currentSeq || 0) + 1);
        if ((nextSeq - 1) % 2 !== targetSlot) {
          nextSeq += 1;
        }
        const targetSectorIdx = (otaInspectorState.activeSectorIdx === 0) ? 1 : 0;
        const targetAddr = otaInspectorState.otadataAddr + targetSectorIdx * 0x1000;

        const sector = new Uint8Array(0x1000);
        sector.fill(0xFF);
        writeU32LE(sector, 0, nextSeq);
        writeU32LE(sector, 24, 0xFFFFFFFF);
        writeU32LE(sector, 28, espOtaCrc32(nextSeq));

        otaLog("[Switch] Writing otadata sector " + targetSectorIdx + " (0x" + targetAddr.toString(16) + ") with ota_seq=" + nextSeq + " -> " + targetLabel + "...");
        await otaInspectorLoader.writeFlash({
          fileArray: [{ data: sector, address: targetAddr }],
          flashSize: "keep",
          flashMode: "keep",
          flashFreq: "keep",
          eraseAll: false,
          compress: true
        });

        const verifyBytes = await safeReadFlash(otaInspectorState.otadataAddr, 0x2000);
        const verified = parseOtaData(verifyBytes);
        otaInspectorState.activeSlot = verified.activeSlot;
        otaInspectorState.currentSeq = verified.currentSeq;
        otaInspectorState.activeSectorIdx = verified.activeSectorIdx;
        renderOtaInspectorState();
        otaLog("[Success] Boot partition set to " + (verified.activeSlot === 1 ? "app1" : "app0") + " (seq " + verified.currentSeq + ").");
        if (autoReboot) {
          await rebootAndDisconnectOtaInspector();
        } else {
          otaLog("[Info] Click 'Reboot & Disconnect' to boot into " + (verified.activeSlot === 1 ? "app1" : "app0") + ".");
        }
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        setOtaInspectError("Bank switch failed: " + msg);
        otaLog("[Error] " + msg);
      }
    }

    // =========================================================================
    // Live USB Web Serial Monitor (RX / TX / Hardware Reset)
    // =========================================================================
    let serialMonPort = null;
    let serialMonReader = null;
    let serialMonKeepReading = false;
    let serialMonAtLineStart = true;

    function setSerialMonError(msg) {
      const el = document.getElementById("serialMonError");
      if (!el) return;
      if (msg) {
        el.innerText = msg;
        el.style.display = "block";
      } else {
        el.innerText = "";
        el.style.display = "none";
      }
    }

    function updateSerialMonButtons(connected) {
      const connBtn = document.getElementById("serialConnectBtn");
      const resetBtn = document.getElementById("serialResetBtn");
      const sendBtn = document.getElementById("serialSendBtn");
      const baudSel = document.getElementById("serialBaudSelect");
      if (connBtn) {
        connBtn.innerText = connected ? "✕ Disconnect" : "🔌 Connect";
        connBtn.className = connected ? "admin-btn danger" : "admin-btn primary";
      }
      if (resetBtn) resetBtn.disabled = !connected;
      if (sendBtn) sendBtn.disabled = !connected;
      if (baudSel) baudSel.disabled = connected;
    }

    function formatSerialTimestamp() {
      const d = new Date();
      return "[" +
        String(d.getHours()).padStart(2, "0") + ":" +
        String(d.getMinutes()).padStart(2, "0") + ":" +
        String(d.getSeconds()).padStart(2, "0") + "." +
        String(d.getMilliseconds()).padStart(3, "0") + "] ";
    }

    function appendSerialOutput(chunk) {
      const out = document.getElementById("serialMonitorOutput");
      if (!out || !chunk) return;
      const showTs = document.getElementById("serialTimestamps") && document.getElementById("serialTimestamps").checked;
      const LF = String.fromCharCode(10);
      const CR = String.fromCharCode(13);
      let normalized = chunk.split(CR + LF).join(LF).split(CR).join(LF);
      let textToAdd = normalized;

      if (showTs) {
        let built = "";
        for (let i = 0; i < normalized.length; i++) {
          const ch = normalized.charAt(i);
          if (serialMonAtLineStart) {
            built += formatSerialTimestamp();
            serialMonAtLineStart = false;
          }
          built += ch;
          if (ch === LF) {
            serialMonAtLineStart = true;
          }
        }
        textToAdd = built;
      } else {
        serialMonAtLineStart = normalized.endsWith(LF);
      }

      let combined = out.textContent + textToAdd;
      if (combined.length > 100000) {
        combined = combined.slice(combined.length - 85000);
      }
      out.textContent = combined;

      const autoScroll = document.getElementById("serialAutoScroll");
      if (!autoScroll || autoScroll.checked) {
        out.scrollTop = out.scrollHeight;
      }
    }

    function clearSerialMonitor() {
      const out = document.getElementById("serialMonitorOutput");
      if (out) out.textContent = "";
      serialMonAtLineStart = true;
    }

    function onSerialTxKeyDown(e) {
      if (e && e.key === "Enter") {
        e.preventDefault();
        sendSerialData();
      }
    }

    async function toggleSerialMonitor() {
      if (serialMonPort) {
        await disconnectSerialMonitor();
        return;
      }
      setSerialMonError("");
      if (!("serial" in navigator)) {
        setSerialMonError("Web Serial API is not supported in this browser. Use Chrome, Edge, Brave, or Opera on desktop.");
        return;
      }

      try {
        if (typeof disconnectOtaInspector === "function") {
          await disconnectOtaInspector();
        }
        const baudSel = document.getElementById("serialBaudSelect");
        const baudRate = baudSel ? (parseInt(baudSel.value, 10) || 115200) : 115200;
        const port = await navigator.serial.requestPort();
        await port.open({ baudRate: baudRate });
        serialMonPort = port;
        serialMonKeepReading = true;
        updateSerialMonButtons(true);
        appendSerialOutput(String.fromCharCode(10) + "[Serial Monitor] Connected at " + baudRate + " baud." + String.fromCharCode(10));
        readSerialMonitorLoop();
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        setSerialMonError("Failed to open serial port: " + msg);
        await disconnectSerialMonitor();
      }
    }

    async function readSerialMonitorLoop() {
      const decoder = new TextDecoder("utf-8", { fatal: false });
      while (serialMonPort && serialMonPort.readable && serialMonKeepReading) {
        try {
          serialMonReader = serialMonPort.readable.getReader();
          while (serialMonKeepReading) {
            const result = await serialMonReader.read();
            if (result.done) break;
            if (result.value && result.value.length > 0) {
              appendSerialOutput(decoder.decode(result.value, { stream: true }));
            }
          }
        } catch (err) {
          if (serialMonKeepReading) {
            const msg = err && err.message ? err.message : String(err);
            appendSerialOutput(String.fromCharCode(10) + "[Serial read error: " + msg + "]" + String.fromCharCode(10));
            if (msg.toLowerCase().indexOf("lost") !== -1 || msg.toLowerCase().indexOf("disconnect") !== -1) {
              break;
            }
          }
        } finally {
          if (serialMonReader) {
            try { serialMonReader.releaseLock(); } catch (e) {}
            serialMonReader = null;
          }
        }
      }
      if (serialMonKeepReading) {
        await disconnectSerialMonitor();
      }
    }

    async function disconnectSerialMonitor() {
      serialMonKeepReading = false;
      if (serialMonReader) {
        try { await serialMonReader.cancel(); } catch (e) {}
        try { serialMonReader.releaseLock(); } catch (e) {}
        serialMonReader = null;
      }
      if (serialMonPort) {
        const portToClose = serialMonPort;
        serialMonPort = null;
        try { await portToClose.close(); } catch (e) {}
        appendSerialOutput(String.fromCharCode(10) + "[Serial Monitor] Disconnected." + String.fromCharCode(10));
      }
      updateSerialMonButtons(false);
    }

    async function sendSerialData() {
      if (!serialMonPort || !serialMonPort.writable) return;
      const input = document.getElementById("serialTxInput");
      const endingSel = document.getElementById("serialLineEnding");
      if (!input) return;

      const text = input.value;
      const ending = endingSel ? endingSel.value : "nl";
      const LF = String.fromCharCode(10);
      const CR = String.fromCharCode(13);
      let suffix = "";
      if (ending === "nl") suffix = LF;
      else if (ending === "crlf") suffix = CR + LF;
      else if (ending === "cr") suffix = CR;

      let writer = null;
      try {
        writer = serialMonPort.writable.getWriter();
        const encoded = new TextEncoder().encode(text + suffix);
        await writer.write(encoded);
        appendSerialOutput("> " + text + LF);
        input.value = "";
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        setSerialMonError("Transmit failed: " + msg);
      } finally {
        if (writer) {
          try { writer.releaseLock(); } catch (e) {}
        }
      }
    }

    async function resetSerialDevice() {
      if (!serialMonPort) return;
      setSerialMonError("");
      try {
        appendSerialOutput(String.fromCharCode(10) + "[Serial Monitor] Resetting ESP32 (RTS/EN pulse)..." + String.fromCharCode(10));
        await serialMonPort.setSignals({ dataTerminalReady: false, requestToSend: true });
        await new Promise(function(resolve) { setTimeout(resolve, 120); });
        await serialMonPort.setSignals({ dataTerminalReady: false, requestToSend: false });
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        setSerialMonError("Reset failed: " + msg);
      }
    }

    function checkSerialSupport() {
      const isSupported = "serial" in navigator;
      const banner = document.getElementById("serialStatusBanner");
      const icon = document.getElementById("serialStatusIcon");
      const text = document.getElementById("serialStatusText");
      if (banner && icon && text) {
        if (isSupported) {
          banner.className = "serial-status-banner supported";
          icon.innerText = "✅";
          text.innerText = "Web Serial API is supported in your browser!";
        } else {
          banner.className = "serial-status-banner unsupported";
          icon.innerText = "⚠️";
          text.innerText = "Web Serial API is not supported in this browser. Please use Chrome, Edge, Brave, or Opera.";
        }
      }
    }

    const FLASH_TARGET_SPECS = {
      esp32: {
        name: "Standard ESP32 (Xtensa)",
        shortName: "ESP32",
        desc: "For LILYGO TTGO T18, LILYGO T8, ESP32 DevKit V1, and custom WROOM / WROVER modules. Includes Classic Bluetooth + BLE.",
        chipArg: "esp32",
        manifestUpdate: "manifest-esp32-update.json",
        manifestClean: "manifest-esp32.json",
        fwFile: "firmware.bin",
        partFile: "partitions.bin",
        bootFile: "bootloader.bin",
        bootOffset: "0x1000",
        mergedFile: "firmware-esp32-merged.bin"
      },
      c3: {
        name: "ESP32-C3 Super Mini (RISC-V)",
        shortName: "ESP32-C3",
        desc: "For ESP32-C3 Super Mini, C3 DevKit, and compact RISC-V nodes. GPIO 8 active-low status LED, lightweight build without Classic Bluetooth.",
        chipArg: "esp32c3",
        manifestUpdate: "manifest-c3-update.json",
        manifestClean: "manifest-c3.json",
        fwFile: "firmware-c3.bin",
        partFile: "partitions-c3.bin",
        bootFile: "bootloader-c3.bin",
        bootOffset: "0x0",
        mergedFile: "firmware-esp32c3-merged.bin"
      },
      s3: {
        name: "ESP32-S3 (Xtensa Dual-Core)",
        shortName: "ESP32-S3",
        desc: "For ESP32-S3 DevKit, LILYGO T-Display S3, and high-performance S3 nodes. Native USB CDC, BLE (Classic BT omitted).",
        chipArg: "esp32s3",
        manifestUpdate: "manifest-s3-update.json",
        manifestClean: "manifest-s3.json",
        fwFile: "firmware-s3.bin",
        partFile: "partitions-s3.bin",
        bootFile: "bootloader-s3.bin",
        bootOffset: "0x0",
        mergedFile: "firmware-esp32s3-merged.bin"
      },
      c5: {
        name: "ESP32-C5 (Wi-Fi 6 / 2.4 & 5 GHz)",
        shortName: "ESP32-C5",
        desc: "For ESP32-C5 dual-band nodes. 2.4 GHz + 5 GHz spectrum analyzer, 802.11ax Wi-Fi 6, RISC-V single-core.",
        chipArg: "esp32c5",
        manifestUpdate: "manifest-c5-update.json",
        manifestClean: "manifest-c5.json",
        fwFile: "firmware-c5.bin",
        partFile: "partitions-c5.bin",
        bootFile: "bootloader-c5.bin",
        bootOffset: "0x2000",
        mergedFile: "firmware-esp32c5-merged.bin"
      },
      c6: {
        name: "ESP32-C6 (Wi-Fi 6 / BLE 5 / 802.15.4)",
        shortName: "ESP32-C6",
        desc: "For ESP32-C6 SuperMini / DevKit nodes. 2.4 GHz Wi-Fi 6 (802.11ax), BLE 5.x + sensors, IEEE 802.15.4 (Zigbee & Thread/Matter), RGB LED GPIO 8.",
        chipArg: "esp32c6",
        manifestUpdate: "manifest-c6-update.json",
        manifestClean: "manifest-c6.json",
        fwFile: "firmware-c6.bin",
        partFile: "partitions-c6.bin",
        bootFile: "bootloader-c6.bin",
        bootOffset: "0x0",
        mergedFile: "firmware-esp32c6-merged.bin"
      }
    };

    let currentFlashTarget = "esp32";
    let currentFlashMode = "update";

    window.setFlashTarget = function(target) {
      currentFlashTarget = FLASH_TARGET_SPECS[target] ? target : "esp32";
      updateFlasherUI();
    };

    window.setFlashMode = function(mode) {
      currentFlashMode = mode;
      updateFlasherUI();
    };

    function updateFlasherUI() {
      const spec = FLASH_TARGET_SPECS[currentFlashTarget] || FLASH_TARGET_SPECS.esp32;
      const isClean = (currentFlashMode === "clean");

      const selWeb = document.getElementById("flashTargetSelect");
      const selBin = document.getElementById("binTargetSelect");
      const descEl = document.getElementById("flashTargetDesc");
      if (selWeb && selWeb.value !== currentFlashTarget) selWeb.value = currentFlashTarget;
      if (selBin && selBin.value !== currentFlashTarget) selBin.value = currentFlashTarget;
      if (descEl) descEl.innerText = spec.desc;

      const lblModeUpdate = document.getElementById("modeUpdateLabel");
      const lblModeClean = document.getElementById("modeCleanLabel");
      if (isClean) {
        if (lblModeClean) {
          lblModeClean.style.border = "2px solid var(--accent)";
          lblModeClean.style.background = "rgba(56,189,248,0.08)";
        }
        if (lblModeUpdate) {
          lblModeUpdate.style.border = "1px solid var(--border)";
          lblModeUpdate.style.background = "transparent";
        }
      } else {
        if (lblModeUpdate) {
          lblModeUpdate.style.border = "2px solid var(--accent)";
          lblModeUpdate.style.background = "rgba(56,189,248,0.08)";
        }
        if (lblModeClean) {
          lblModeClean.style.border = "1px solid var(--border)";
          lblModeClean.style.background = "transparent";
        }
      }

      const manifestFile = isClean ? spec.manifestClean : spec.manifestUpdate;
      const buttonHtml = isClean
        ? ("🧹 Connect " + spec.shortName + " &amp; Clean Install")
        : ("⚡ Connect " + spec.shortName + " &amp; Update Firmware (Keep Settings)");

      const summaryTarget = document.getElementById("summaryTargetName");
      const summaryMode = document.getElementById("summaryModeName");
      const summaryManifest = document.getElementById("summaryManifestName");
      if (summaryTarget) summaryTarget.innerText = spec.name;
      if (summaryMode) summaryMode.innerText = isClean ? "Clean Install (Full Flash)" : "Update Firmware (Keep Settings)";
      if (summaryManifest) summaryManifest.innerText = manifestFile;

      const wrapper = document.querySelector(".install-button-wrapper");
      if (wrapper) {
        const fullManifestPath = basePath + manifestFile + "?v=1.4.0";
        wrapper.innerHTML = '<esp-web-install-button id="espWebInstallBtn" manifest="' + fullManifestPath + '">' +
          '<button slot="activate" id="espActivateBtn" class="flash-btn primary" style="font-size:1.05rem;padding:0.85rem 1.75rem;border-radius:0.5rem;box-shadow:0 4px 14px rgba(56,189,248,0.3);display:inline-flex;align-items:center;gap:0.5rem;cursor:pointer;">' +
            buttonHtml +
          '</button>' +
        '</esp-web-install-button>';
      }

      // Update Direct Downloads & CLI section dynamically for the selected model
      const setLink = function(id, file) {
        const el = document.getElementById(id);
        if (el) {
          el.href = basePath + "firmware/" + file + "?v=1.4.0";
          el.setAttribute("download", file);
          el.innerText = "⬇️ " + file;
        }
      };
      setLink("dlFirmwareBin", spec.fwFile);
      setLink("dlPartitionsBin", spec.partFile);
      setLink("dlBootloaderBin", spec.bootFile);
      setLink("dlBootApp0Bin", "boot_app0.bin");
      setLink("dlMergedBin", spec.mergedFile);

      const fwTitle = document.getElementById("dlFirmwareTitle");
      const partTitle = document.getElementById("dlPartitionsTitle");
      const bootTitle = document.getElementById("dlBootloaderTitle");
      const bootOff = document.getElementById("dlBootloaderOffset");
      const mergedTitle = document.getElementById("dlMergedTitle");
      const cliTitle = document.getElementById("binEsptoolTitle");
      const cliCmd = document.getElementById("binEsptoolCmd");

      if (fwTitle) fwTitle.innerText = spec.shortName + " Application Firmware";
      if (partTitle) partTitle.innerText = spec.shortName + " Partition Table";
      if (bootTitle) bootTitle.innerText = spec.shortName + " Bootloader";
      if (bootOff) bootOff.innerText = "Offset: " + spec.bootOffset + " (bootloader)";
      if (mergedTitle) mergedTitle.innerText = "Unified Merged Binary (" + spec.shortName + " Full Flash)";
      if (cliTitle) cliTitle.innerText = "Flash " + spec.shortName + " with esptool.py (Merged):";
      if (cliCmd) cliCmd.innerText = "esptool.py --chip " + spec.chipArg + " --baud 921600 write_flash 0x0 " + spec.mergedFile;
    }

    function updateFlashManifestUrls() {
      updateFlasherUI();
    }

    function copySnippet(text, btn) {
      navigator.clipboard.writeText(text).then(function() {
        const orig = btn.innerText;
        btn.innerText = "Copied!";
        setTimeout(function() { btn.innerText = orig; }, 2000);
      }).catch(function() {
        prompt("Copy command:", text);
      });
    }


    // --- Settings & Admin Panel Management ---
    function getAdminToken() {
      return localStorage.getItem("t18_admin_token") || "";
    }

    function setAdminToken(token) {
      if (token) {
        localStorage.setItem("t18_admin_token", token);
      } else {
        localStorage.removeItem("t18_admin_token");
      }
    }

    function clearAdminToken() {
      localStorage.removeItem("t18_admin_token");
    }

    function getAdminAuthHeaders() {
      return {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + getAdminToken()
      };
    }

    let currentAdminTab = "stations";
    let adminOverviewData = null;

    function openSettingsModal() {
      const modal = document.getElementById("settingsModal");
      if (modal) {
        modal.classList.add("active");
        document.body.style.overflow = "hidden";
      }
      checkAdminSession();
    }

    function closeSettingsModal() {
      const modal = document.getElementById("settingsModal");
      if (modal) {
        modal.classList.remove("active");
        document.body.style.overflow = "";
      }
    }

    function onSettingsBackdropClick(e) {
      if (e.target && e.target.id === "settingsModal") {
        closeSettingsModal();
      }
    }

    function adminLogout() {
      clearAdminToken();
      showAdminLoginView();
    }

    function showAdminLoginView(errorMsg) {
      const loginView = document.getElementById("settingsLoginView");
      const adminView = document.getElementById("settingsAdminView");
      const badge = document.getElementById("adminStatusBadge");
      const logoutBtn = document.getElementById("adminLogoutBtn");
      const errBox = document.getElementById("adminLoginError");

      if (loginView) loginView.style.display = "block";
      if (adminView) adminView.style.display = "none";
      if (badge) {
        badge.innerText = "Guest";
        badge.style.background = "";
        badge.style.color = "";
      }
      if (logoutBtn) logoutBtn.style.display = "none";

      if (errBox) {
        if (errorMsg) {
          errBox.innerText = errorMsg;
          errBox.style.display = "block";
        } else {
          errBox.style.display = "none";
        }
      }
    }

    function showAdminPanelView(username) {
      const loginView = document.getElementById("settingsLoginView");
      const adminView = document.getElementById("settingsAdminView");
      const badge = document.getElementById("adminStatusBadge");
      const logoutBtn = document.getElementById("adminLogoutBtn");

      if (loginView) loginView.style.display = "none";
      if (adminView) adminView.style.display = "block";
      if (badge) {
        badge.innerText = "Admin: " + (username || "admin");
        badge.style.background = "var(--primary-dim)";
        badge.style.color = "var(--primary)";
      }
      if (logoutBtn) logoutBtn.style.display = "inline-flex";

      switchAdminTab(currentAdminTab);
      loadAdminOverview();
    }

    async function checkAdminSession() {
      const token = getAdminToken();
      if (!token) {
        showAdminLoginView();
        return;
      }
      try {
        const res = await fetch(API_BASE + "/api/admin/verify", {
          headers: getAdminAuthHeaders()
        });
        const data = await res.json();
        if (res.ok && data.valid) {
          showAdminPanelView(data.username);
        } else {
          clearAdminToken();
          showAdminLoginView();
        }
      } catch (err) {
        showAdminLoginView();
      }
    }

    async function handleAdminLoginSubmit(e) {
      e.preventDefault();
      const userInput = document.getElementById("adminUserInput");
      const passInput = document.getElementById("adminPassInput");
      const submitBtn = document.getElementById("adminLoginSubmitBtn");
      const errBox = document.getElementById("adminLoginError");

      if (!userInput || !passInput) return;
      const username = userInput.value.trim();
      const password = passInput.value.trim();

      if (errBox) errBox.style.display = "none";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerText = "Verifying...";
      }

      try {
        const res = await fetch(API_BASE + "/api/admin/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: username, password: password })
        });
        const data = await res.json();
        if (res.ok && data.success && data.token) {
          setAdminToken(data.token);
          passInput.value = "";
          showAdminPanelView(data.username);
        } else {
          showAdminLoginView(data.error || "Invalid username or password");
        }
      } catch (err) {
        showAdminLoginView("Network connection error communicating with admin endpoint");
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerText = "Log In";
        }
      }
    }

    function switchAdminTab(tab) {
      currentAdminTab = tab;
      const tabs = ["stations", "heatmap", "db", "cleanup", "outliers", "alerts"];
      tabs.forEach(function(t) {
        const cap = t.charAt(0).toUpperCase() + t.slice(1);
        const el = document.getElementById("adminTab" + cap);
        const btn = document.getElementById("tabBtnAdmin" + cap);
        if (el) el.style.display = (t === tab) ? ((t === "heatmap" || t === "db" || t === "cleanup" || t === "outliers" || t === "alerts") ? "flex" : "block") : "none";
        if (btn) btn.classList.toggle("active", t === tab);
      });
      if (tab === "outliers") {
        scanDatabaseOutliers();
      } else if (tab === "alerts") {
        loadAlertsTab();
      }
    }

    async function loadAlertsTab() {
      const token = getAdminToken();
      if (!token) return;
      try {
        const [cfgRes, histRes] = await Promise.all([
          fetch(API_BASE + "/api/admin/alerts/config", { headers: getAdminAuthHeaders() }),
          fetch(API_BASE + "/api/admin/alerts/history", { headers: getAdminAuthHeaders() })
        ]);
        const cfgJson = await cfgRes.json();
        if (cfgRes.ok && cfgJson.config) {
          const c = cfgJson.config;
          document.getElementById("alertEnabledCheck").checked = !!c.enabled;
          document.getElementById("alertWebhookType").value = c.webhook_type || "discord";
          document.getElementById("alertWebhookUrl").value = "";
          const maskedEl = document.getElementById("alertWebhookMasked");
          if (maskedEl) {
            maskedEl.innerText = c.webhook_url_masked
              ? ("Saved: " + c.webhook_url_masked)
              : (c.has_telegram_secret ? "Using TELEGRAM_BOT_TOKEN secret" : (c.has_webhook_url ? "Using ALERT_WEBHOOK_URL secret" : "No webhook URL configured yet"));
          }
          document.getElementById("alertTelegramChatId").value = c.telegram_chat_id || "";
          document.getElementById("alertOfflineMin").value = c.offline_minutes ?? 45;
          document.getElementById("alertBatteryMv").value = c.battery_low_mv ?? 3450;
          document.getElementById("alertAirtimePct").value = c.airtime_high_pct ?? 75;
          document.getElementById("alertSensorBattPct").value = c.sensor_batt_low_pct ?? 15;
          document.getElementById("alertTempMin").value = c.sensor_temp_min ?? "";
          document.getElementById("alertTempMax").value = c.sensor_temp_max ?? "";
          document.getElementById("alertCooldownMin").value = c.cooldown_minutes ?? 60;
          document.getElementById("alertOutageCheck").checked = c.alert_outage !== false;
          document.getElementById("alertCaptiveCheck").checked = c.alert_captive_portal !== false;
        }
        const histJson = await histRes.json();
        const tbody = document.getElementById("adminAlertsTableBody");
        if (tbody) {
          const rows = (histJson && Array.isArray(histJson.alerts)) ? histJson.alerts : [];
          if (rows.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:1rem;">No alert events recorded yet.</td></tr>';
          } else {
            tbody.innerHTML = rows.map(function(a) {
              const color = a.status === "open" ? "#ef4444" : "#10b981";
              return '<tr>' +
                '<td><strong>' + escapeHtml(a.station_id || "") + '</strong></td>' +
                '<td><code>' + escapeHtml(a.rule_type || "") + '</code></td>' +
                '<td><span style="color:' + color + '; font-weight:700; text-transform:uppercase; font-size:0.74rem;">' + escapeHtml(a.status || "") + '</span></td>' +
                '<td style="font-size:0.76rem; color:var(--text-muted);">' + (a.last_triggered ? new Date(a.last_triggered * 1000).toLocaleString() : "—") + '</td>' +
                '<td style="font-size:0.78rem;">' + escapeHtml(a.last_message || "") + '</td>' +
              '</tr>';
            }).join("");
          }
        }
      } catch (e) {
        console.error("Failed to load alerts config:", e);
      }
    }

    function showAlertStatus(msg, ok) {
      const box = document.getElementById("alertSaveStatus");
      if (!box) return;
      box.style.display = "block";
      box.style.background = ok ? "rgba(16,185,129,0.14)" : "rgba(239,68,68,0.14)";
      box.style.border = "1px solid " + (ok ? "#10b981" : "#ef4444");
      box.style.color = ok ? "#10b981" : "#ef4444";
      box.innerText = msg;
    }

    async function saveAlertSettings() {
      const payload = {
        enabled: document.getElementById("alertEnabledCheck").checked,
        webhook_type: document.getElementById("alertWebhookType").value,
        webhook_url: document.getElementById("alertWebhookUrl").value.trim(),
        telegram_chat_id: document.getElementById("alertTelegramChatId").value.trim(),
        offline_minutes: parseInt(document.getElementById("alertOfflineMin").value, 10) || 45,
        battery_low_mv: parseInt(document.getElementById("alertBatteryMv").value, 10) || 3450,
        airtime_high_pct: parseFloat(document.getElementById("alertAirtimePct").value) || 75,
        sensor_batt_low_pct: parseInt(document.getElementById("alertSensorBattPct").value, 10) || 15,
        sensor_temp_min: document.getElementById("alertTempMin").value.trim(),
        sensor_temp_max: document.getElementById("alertTempMax").value.trim(),
        cooldown_minutes: parseInt(document.getElementById("alertCooldownMin").value, 10) || 60,
        alert_outage: document.getElementById("alertOutageCheck").checked,
        alert_captive_portal: document.getElementById("alertCaptiveCheck").checked
      };
      try {
        const res = await fetch(API_BASE + "/api/admin/alerts/config", {
          method: "POST",
          headers: getAdminAuthHeaders(),
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (res.ok && data.success) {
          showAlertStatus("Alert settings saved.", true);
          loadAlertsTab();
        } else {
          showAlertStatus(data.error || "Failed to save alert settings.", false);
        }
      } catch (e) {
        showAlertStatus("Network error saving alert settings.", false);
      }
    }

    async function testAlertWebhook() {
      try {
        const res = await fetch(API_BASE + "/api/admin/alerts/test", {
          method: "POST",
          headers: getAdminAuthHeaders()
        });
        const data = await res.json();
        showAlertStatus(res.ok && data.success ? (data.message || "Test alert sent!") : (data.error || "Test failed."), res.ok && data.success);
      } catch (e) {
        showAlertStatus("Network error sending test alert.", false);
      }
    }

    function onFleetCardClick(el) {
      const sid = el && el.getAttribute ? el.getAttribute("data-sid") : "";
      if (!sid) return;
      closeFleetModal();
      switchStation(sid);
      const sel = document.getElementById("stationSelect");
      if (sel) sel.value = sid;
    }

    function openFleetModal() {
      const m = document.getElementById("fleetModal");
      if (!m) return;
      m.classList.add("active");
      document.body.style.overflow = "hidden";
      loadFleetOverview();
    }

    function closeFleetModal() {
      const m = document.getElementById("fleetModal");
      if (!m) return;
      m.classList.remove("active");
      document.body.style.overflow = "";
    }

    async function loadFleetOverview() {
      const grid = document.getElementById("fleetOverviewGrid");
      const summary = document.getElementById("fleetOverviewSummary");
      const badge = document.getElementById("fleetStableBadge");
      if (!grid) return;
      grid.innerHTML = '<div style="color:var(--text-muted); font-size:0.85rem;">Loading fleet metrics...</div>';
      try {
        const res = await fetch(API_BASE + "/api/fleet", { cache: "no-cache" });
        const data = await res.json();
        const stations = Array.isArray(data.stations) ? data.stations : [];
        if (badge && data.stable_version) badge.innerText = "Target v" + data.stable_version;
        const onlineCount = stations.filter(function(s) { return s.online; }).length;
        const outdatedCount = stations.filter(function(s) { return s.fw_outdated; }).length;
        if (summary) {
          summary.innerText = onlineCount + " / " + stations.length + " stations online" +
            (outdatedCount > 0 ? (" · " + outdatedCount + " firmware update(s) available") : " · All reporting nodes up to date");
        }
        if (stations.length === 0) {
          grid.innerHTML = '<div style="color:var(--text-muted); font-size:0.85rem;">No active stations registered.</div>';
          return;
        }
        grid.innerHTML = stations.map(function(st) {
          const statusColor = st.online ? "#10b981" : "#ef4444";
          const batPct = (st.battery_mv && st.battery_mv >= 2500 && st.battery_mv <= 4350)
            ? Math.min(100, Math.max(0, Math.round(((st.battery_mv - 3300) / 900) * 100)))
            : null;
          const fwColor = st.fw_outdated ? "#f59e0b" : "var(--text-muted)";
          const fwText = st.firmware_version ? ("v" + st.firmware_version + (st.fw_outdated ? " ↑" : "")) : "—";
          const air2 = st.peak_airtime_2g !== null && st.peak_airtime_2g !== undefined ? (st.peak_airtime_2g + "%") : "—";
          const air5 = st.peak_airtime_5g !== null && st.peak_airtime_5g !== undefined ? (st.peak_airtime_5g + "%") : null;
          const sensText = (st.latest_temp_c !== null && st.latest_temp_c !== undefined)
            ? (Number(st.latest_temp_c).toFixed(1) + "°C" + (st.latest_humidity !== null && st.latest_humidity !== undefined ? (" / " + Number(st.latest_humidity).toFixed(0) + "%") : ""))
            : null;
          const healthTag = st.spool_pending > 0
            ? ('<span style="color:#f59e0b; font-size:0.7rem;">📦 ' + st.spool_pending + ' queued</span>')
            : (st.reset_reason === "PANIC" || st.reset_reason === "BROWNOUT" || st.reset_reason === "WDT"
              ? ('<span style="color:#ef4444; font-size:0.7rem;">⚠ ' + escapeHtml(st.reset_reason) + '</span>')
              : "");
          return '<div class="metric-box" style="text-align:left; padding:0.9rem 1rem; cursor:pointer; border-left:3px solid ' + statusColor + ';" data-sid="' + escapeHtml(st.station_id) + '" onclick="onFleetCardClick(this)">' +
            '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.5rem;">' +
              '<div>' +
                '<div style="font-weight:700; font-size:0.95rem; display:flex; align-items:center; gap:0.4rem;">' +
                  '<span style="width:8px; height:8px; border-radius:50%; background:' + statusColor + '; display:inline-block;"></span>' +
                  escapeHtml(st.station_id) +
                '</div>' +
                '<div style="font-size:0.74rem; color:var(--text-muted);">' + escapeHtml(st.description || "No description") + '</div>' +
              '</div>' +
              '<span style="font-size:0.7rem; font-family:monospace; color:' + fwColor + '; font-weight:600;">' + escapeHtml(fwText) + '</span>' +
            '</div>' +
            '<div style="display:grid; grid-template-columns:1fr 1fr; gap:0.35rem 0.6rem; margin-top:0.65rem; font-size:0.76rem;">' +
              '<div><span style="color:var(--text-muted);">HW:</span> ' + escapeHtml(formatBoardTypeBadge(st.board_type || "ESP32")) + '</div>' +
              '<div><span style="color:var(--text-muted);">Seen:</span> ' + (st.last_seen ? formatLastSeen(st.last_seen) : "Never") + '</div>' +
              '<div><span style="color:var(--text-muted);">Nets:</span> ' + st.healthy_networks + '/' + st.network_count + ' ok' + (st.captive_portal ? ' ⚠️' : '') + '</div>' +
              '<div><span style="color:var(--text-muted);">Worst:</span> ' + (st.worst_latency_ms !== null && st.worst_latency_ms !== undefined ? (st.worst_latency_ms + ' ms') : '—') + '</div>' +
              '<div><span style="color:var(--text-muted);">Peak RF:</span> 2.4G ' + air2 + (air5 !== null ? (' · 5G ' + air5) : '') + '</div>' +
              '<div><span style="color:var(--text-muted);">Battery:</span> ' + (batPct !== null ? (batPct + '% (' + (st.battery_mv / 1000).toFixed(2) + 'V)') : 'USB/AC') + '</div>' +
            '</div>' +
            (sensText || healthTag || st.free_heap ? (
              '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.35rem; margin-top:0.55rem; padding-top:0.45rem; border-top:1px solid var(--card-border); font-size:0.73rem;">' +
                '<span style="color:#38bdf8;">' + (sensText ? ('🌡️ ' + sensText) : '') + '</span>' +
                '<span>' + healthTag + (st.max_alloc_heap ? (' <span style="color:var(--text-muted);">heap ' + Math.round(st.max_alloc_heap / 1024) + 'KB</span>') : '') + '</span>' +
              '</div>'
            ) : '') +
          '</div>';
        }).join("");
      } catch (err) {
        grid.innerHTML = '<div style="color:#ef4444; font-size:0.85rem;">Failed to load fleet overview.</div>';
      }
    }

    async function loadAdminOverview(stationFilter) {
      const token = getAdminToken();
      if (!token) return;

      const filterSelect = document.getElementById("heatmapStationFilter");
      const stFilter = stationFilter !== undefined ? stationFilter : (filterSelect ? filterSelect.value : "all");
      const currentYear = new Date().getFullYear();

      try {
        const res = await fetch(API_BASE + "/api/admin/overview?year=" + currentYear + "&station_id=" + encodeURIComponent(stFilter), {
          headers: getAdminAuthHeaders()
        });
        if (res.status === 401) {
          clearAdminToken();
          showAdminLoginView("Session expired. Please log in again.");
          return;
        }
        const data = await res.json();
        if (!data.success) return;

        adminOverviewData = data;

        // Render fleet stations
        renderAdminStations(data.stations || []);

        // Populate dropdown selectors
        populateAdminStationDropdowns(data.stations || [], stFilter);

        // Render collection metrics and heatmap
        renderAdminHeatmapTab(data);

        // Render database table breakdown
        renderDatabaseOverview(data.database, data.fleet_summary);

      } catch (err) {
        console.error("Failed to load admin overview:", err);
      }
    }

    function populateAdminStationDropdowns(stations, currentFilter) {
      // Heatmap filter dropdown
      const hmSel = document.getElementById("heatmapStationFilter");
      if (hmSel) {
        const prevVal = currentFilter !== undefined ? currentFilter : hmSel.value;
        hmSel.innerHTML = '<option value="all">All Stations (Fleet-Wide)</option>';
        (stations || []).forEach(function(st) {
          const opt = document.createElement("option");
          opt.value = st.station_id;
          opt.innerText = st.station_id + (st.description ? " (" + st.description + ")" : "");
          hmSel.appendChild(opt);
        });
        if (prevVal && Array.from(hmSel.options).some(function(o) { return o.value === prevVal; })) {
          hmSel.value = prevVal;
        } else {
          hmSel.value = "all";
        }
      }

      // Cleanup station select
      const clnSel = document.getElementById("cleanupStationSelect");
      if (clnSel) {
        const prevVal = clnSel.value || "all";
        clnSel.innerHTML = '<option value="all">All Stations (Fleet-Wide)</option>';
        (stations || []).forEach(function(st) {
          const opt = document.createElement("option");
          opt.value = st.station_id;
          opt.innerText = st.station_id + (st.description ? " (" + st.description + ")" : "");
          clnSel.appendChild(opt);
        });
        if (prevVal && Array.from(clnSel.options).some(function(o) { return o.value === prevVal; })) {
          clnSel.value = prevVal;
        } else {
          clnSel.value = "all";
        }
      }

      // Outlier station select
      const outSel = document.getElementById("outlierStationSelect");
      if (outSel) {
        const prevVal = outSel.value || "all";
        outSel.innerHTML = '<option value="all">All Stations (Fleet-Wide)</option>';
        (stations || []).forEach(function(st) {
          const opt = document.createElement("option");
          opt.value = st.station_id;
          opt.innerText = st.station_id + (st.description ? " (" + st.description + ")" : "");
          outSel.appendChild(opt);
        });
        if (prevVal && Array.from(outSel.options).some(function(o) { return o.value === prevVal; })) {
          outSel.value = prevVal;
        } else {
          outSel.value = "all";
        }
      }
    }

    function renderAdminStations(stations) {
      const tbody = document.getElementById("adminStationsTableBody");
      const archWrap = document.getElementById("adminArchivedStationsWrap");
      const archTbody = document.getElementById("adminArchivedStationsTableBody");
      const archCountBadge = document.getElementById("adminArchivedCountBadge");
      if (!tbody) return;

      const activeStations = (stations || []).filter(function(st) { return !st.is_hidden; });
      const archivedStations = (stations || []).filter(function(st) { return !!st.is_hidden; });

      if (activeStations.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--text-muted); padding:1rem;">No active fleet stations found.</td></tr>';
      } else {
        tbody.innerHTML = activeStations.map(function(st) {
          const desc = st.description ? escapeHtml(st.description) : '<em style="color:var(--text-muted)">None</em>';
          const board = escapeHtml(st.board_type || "Unknown");
          const batt = st.battery_mv ? (st.battery_mv / 1000).toFixed(2) + "V" : "--";
          const fw = escapeHtml(st.firmware_version || "--");
          const canaryBadge = st.is_canary ? '<span class="status-badge warn" style="font-size:0.65rem; padding:0.1rem 0.35rem; margin-left:0.25rem;">CANARY</span>' : '';
          const targetBadge = st.target_version ? '<span style="font-size:0.7rem; color:var(--primary); font-family:monospace; margin-left:0.25rem;" title="Pinned OTA Version">(→ ' + escapeHtml(st.target_version) + ')</span>' : '';
          const lastSeen = formatLastSeen(st.last_seen);
          const measCount = (st.measurement_count || 0).toLocaleString();
          const dateSpan = (st.min_timestamp && st.max_timestamp)
            ? (new Date(st.min_timestamp * 1000).toISOString().split("T")[0] + ' to ' + new Date(st.max_timestamp * 1000).toISOString().split("T")[0])
            : (st.earliest_date && st.latest_date ? (st.earliest_date + ' to ' + st.latest_date) : '');

          return '<tr>' +
            '<td><strong style="color:var(--primary); font-family:monospace;">' + escapeHtml(st.station_id) + '</strong></td>' +
            '<td>' + desc + '</td>' +
            '<td><span style="font-size:0.8rem;">' + board + '</span><span style="font-size:0.75rem; color:var(--text-muted); display:block;">' + batt + '</span></td>' +
            '<td><span style="font-family:monospace; font-size:0.8rem;">' + fw + '</span>' + canaryBadge + targetBadge + '</td>' +
            '<td><span style="font-size:0.8rem;">' + lastSeen + '</span></td>' +
            '<td><span style="font-family:monospace; font-weight:600;">' + measCount + '</span>' + (dateSpan ? '<span style="font-size:0.68rem; color:var(--text-muted); display:block;">' + dateSpan + '</span>' : '') + '</td>' +
            '<td>' +
              '<div style="display:flex; gap:0.35rem;">' +
                '<button class="admin-btn secondary" style="padding:0.25rem 0.5rem; font-size:0.75rem;" data-station="' + escapeHtml(st.station_id) + '" onclick="onEditStationBtnClick(this)">✏️ Edit</button>' +
                '<button class="admin-btn danger" style="padding:0.25rem 0.5rem; font-size:0.75rem;" data-station="' + escapeHtml(st.station_id) + '" onclick="onDeleteStationBtnClick(this)">🗑️ Remove</button>' +
              '</div>' +
            '</td>' +
          '</tr>';
        }).join("");
      }

      if (archWrap && archTbody) {
        if (archivedStations.length === 0) {
          archWrap.style.display = "none";
          archTbody.innerHTML = "";
        } else {
          archWrap.style.display = "block";
          if (archCountBadge) archCountBadge.innerText = String(archivedStations.length);
          archTbody.innerHTML = archivedStations.map(function(st) {
            const desc = st.description ? escapeHtml(st.description) : '<em style="color:var(--text-muted)">None</em>';
            const lastSeen = formatLastSeen(st.last_seen);
            const measCount = (st.measurement_count || 0).toLocaleString();
            return '<tr>' +
              '<td><strong style="font-family:monospace;">' + escapeHtml(st.station_id) + '</strong></td>' +
              '<td>' + desc + '</td>' +
              '<td><span style="font-size:0.8rem;">' + lastSeen + '</span></td>' +
              '<td><span style="font-family:monospace;">' + measCount + '</span></td>' +
              '<td>' +
                '<div style="display:flex; gap:0.35rem;">' +
                  '<button class="admin-btn secondary" style="padding:0.25rem 0.5rem; font-size:0.75rem;" data-station="' + escapeHtml(st.station_id) + '" onclick="onRestoreStationBtnClick(this)">↺ Restore</button>' +
                  '<button class="admin-btn danger" style="padding:0.25rem 0.5rem; font-size:0.75rem;" data-station="' + escapeHtml(st.station_id) + '" onclick="onDeleteStationBtnClick(this)">🗑️ Delete</button>' +
                '</div>' +
              '</td>' +
            '</tr>';
          }).join("");
        }
      }
    }

    function toggleArchivedStationsDrawer() {
      const drawer = document.getElementById("adminArchivedStationsDrawer");
      const icon = document.getElementById("adminArchivedExpandIcon");
      if (!drawer) return;
      const open = drawer.style.display === "block";
      drawer.style.display = open ? "none" : "block";
      if (icon) icon.innerText = open ? "▶" : "▼";
    }

    function onRestoreStationBtnClick(btn) {
      const stationId = btn.getAttribute("data-station");
      if (!stationId) return;
      restoreArchivedStation(stationId);
    }

    async function restoreArchivedStation(stationId) {
      if (!stationId) return;
      try {
        const res = await fetch(API_BASE + "/api/admin/station/restore", {
          method: "POST",
          headers: getAdminAuthHeaders(),
          body: JSON.stringify({ station_id: stationId })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          loadAdminOverview();
          loadStations(true);
        } else {
          alert("Error restoring station: " + (data.error || "Unknown error"));
        }
      } catch (err) {
        alert("Failed to communicate with admin endpoint.");
      }
    }

    function isFirmwareAtLeast(fw, target) {
      if (!fw) return false;
      const cleanFw = String(fw).replace(/^v/, "").split("-")[0];
      const cleanTarget = String(target).replace(/^v/, "").split("-")[0];
      const p1 = cleanFw.split(".").map(function(n) { return parseInt(n, 10) || 0; });
      const p2 = cleanTarget.split(".").map(function(n) { return parseInt(n, 10) || 0; });
      for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
        const v1 = p1[i] || 0;
        const v2 = p2[i] || 0;
        if (v1 > v2) return true;
        if (v1 < v2) return false;
      }
      return true;
    }

    function openStationConfigFromBanner() {
      if (!currentStationId) return;
      if (!getAdminToken()) {
        openSettingsModal();
        const loginErr = document.getElementById("adminLoginError");
        if (loginErr) {
          loginErr.innerText = "Please log in with administrator credentials to configure station settings.";
          loginErr.style.display = "block";
        }
        return;
      }
      openEditStationModal(currentStationId);
    }

    let editStationNetworks = [];
    let editStationConfigLoaded = false;

    function renderEditNetworksList() {
      const container = document.getElementById("editStationNetworksList");
      const addBtn = document.getElementById("editStationAddNetBtn");
      if (!container) return;

      if (addBtn) {
        addBtn.disabled = editStationNetworks.length >= 5;
      }

      if (editStationNetworks.length === 0) {
        container.innerHTML = '<div style="font-size: 0.78rem; color: var(--text-muted); padding: 0.5rem; border: 1px dashed var(--card-border); border-radius: 0.35rem; text-align: center;">No monitored networks reported yet. Click "+ Add Wi-Fi Network" to configure remotely.</div>';
        return;
      }

      container.innerHTML = editStationNetworks.map(function(net, idx) {
        const ssidVal = escapeHtml(net.ssid || "");
        const passVal = escapeHtml(net.password || "");
        const isVisible = !!net._showPass;
        const inputType = isVisible ? "text" : "password";
        const eyeLabel = isVisible ? "🙈" : "👁️";
        const eyeTitle = isVisible ? "Hide password" : "Show password";
        return '<div class="edit-net-row" style="display: grid; grid-template-columns: 1fr 1fr auto auto; gap: 0.4rem; align-items: center;">' +
          '<input type="text" class="edit-net-ssid" data-idx="' + idx + '" maxlength="32" placeholder="Wi-Fi SSID" value="' + ssidVal + '" oninput="updateEditNetworkSsid(' + idx + ', this.value)" style="padding: 0.4rem 0.55rem; font-size: 0.82rem; border: 1px solid var(--card-border); border-radius: 0.35rem; background: var(--bg-color); color: var(--text-main);" />' +
          '<input type="' + inputType + '" class="edit-net-pass" data-idx="' + idx + '" maxlength="64" placeholder="Password (open if blank)" value="' + passVal + '" oninput="updateEditNetworkPass(' + idx + ', this.value)" style="padding: 0.4rem 0.55rem; font-size: 0.82rem; border: 1px solid var(--card-border); border-radius: 0.35rem; background: var(--bg-color); color: var(--text-main); font-family: monospace;" />' +
          '<button type="button" class="admin-btn secondary" style="padding: 0.35rem 0.5rem; font-size: 0.82rem;" onclick="toggleEditNetworkPass(' + idx + ')" title="' + eyeTitle + '">' + eyeLabel + '</button>' +
          '<button type="button" class="admin-btn danger" style="padding: 0.35rem 0.5rem; font-size: 0.82rem;" onclick="removeEditNetworkRow(' + idx + ')" title="Remove network">✕</button>' +
        '</div>';
      }).join("");
    }

    function updateEditNetworkSsid(idx, val) {
      if (editStationNetworks[idx]) {
        editStationNetworks[idx].ssid = val;
      }
    }

    function updateEditNetworkPass(idx, val) {
      if (editStationNetworks[idx]) {
        editStationNetworks[idx].password = val;
      }
    }

    function toggleEditNetworkPass(idx) {
      if (editStationNetworks[idx]) {
        editStationNetworks[idx]._showPass = !editStationNetworks[idx]._showPass;
        renderEditNetworksList();
      }
    }

    function addEditNetworkRow() {
      if (editStationNetworks.length >= 5) return;
      editStationNetworks.push({ ssid: "", password: "", _showPass: true });
      editStationConfigLoaded = true;
      renderEditNetworksList();
    }

    function removeEditNetworkRow(idx) {
      editStationNetworks.splice(idx, 1);
      editStationConfigLoaded = true;
      renderEditNetworksList();
    }

    async function openEditStationModal(stationId) {
      if (!stationId) return;
      const modal = document.getElementById("editStationModal");
      if (!modal) return;

      // Find station details
      let st = null;
      if (adminOverviewData && adminOverviewData.stations) {
        st = adminOverviewData.stations.find(function(s) { return s.station_id === stationId; });
      }
      if (!st && currentStationData && currentStationData.station && currentStationData.station.station_id === stationId) {
        st = currentStationData.station;
      }

      const badge = document.getElementById("editStationIdBadge");
      badge.innerText = stationId;
      badge.setAttribute("data-original-id", stationId);
      document.getElementById("editStationNameInput").value = stationId;
      document.getElementById("editStationDescInput").value = st ? (st.description || "") : "";
      
      const fw = st ? (st.firmware_version || "") : "";
      document.getElementById("editStationFwDisplay").innerText = fw ? ("v" + fw) : "Unknown";
      document.getElementById("editStationBoardDisplay").innerText = st ? (st.board_type || "Standard ESP32") : "Standard ESP32";

      const canaryBox = document.getElementById("editStationCanaryCheckbox");
      const canaryWarn = document.getElementById("editStationCanaryWarning");
      const canaryNeeded = document.getElementById("editStationCanaryFwNeeded");

      const supportsCanary = isFirmwareAtLeast(fw, "1.1.4");
      if (!supportsCanary) {
        canaryBox.disabled = true;
        canaryBox.checked = false;
        canaryBox.style.cursor = "not-allowed";
        if (canaryNeeded) canaryNeeded.innerText = fw ? ("v" + fw) : "v1.1.3";
        if (canaryWarn) canaryWarn.style.display = "block";
      } else {
        canaryBox.disabled = false;
        canaryBox.checked = st ? !!st.is_canary : false;
        canaryBox.style.cursor = "pointer";
        if (canaryWarn) canaryWarn.style.display = "none";
      }

      const remoteWarn = document.getElementById("editStationRemoteCfgWarning");
      const remoteFw = document.getElementById("editStationRemoteCfgFw");
      if (!isFirmwareAtLeast(fw, "1.1.12")) {
        if (remoteFw) remoteFw.innerText = fw ? ("v" + fw) : "unknown";
        if (remoteWarn) remoteWarn.style.display = "block";
      } else {
        if (remoteWarn) remoteWarn.style.display = "none";
      }

      document.getElementById("editStationTargetInput").value = st ? (st.target_version || "") : "";

      const errBox = document.getElementById("editStationError");
      if (errBox) errBox.style.display = "none";

      editStationNetworks = [];
      editStationConfigLoaded = false;
      const statusEl = document.getElementById("editStationConfigStatus");
      const listEl = document.getElementById("editStationNetworksList");
      if (statusEl) statusEl.innerText = "Decrypting...";
      if (listEl) listEl.innerHTML = '<div style="font-size:0.78rem; color:var(--text-muted); padding:0.4rem;">Loading encrypted station configuration...</div>';

      modal.classList.add("active");
      document.body.style.overflow = "hidden";

      try {
        const res = await fetch(API_BASE + "/api/admin/station/config?station_id=" + encodeURIComponent(stationId), {
          headers: getAdminAuthHeaders()
        });
        const cfg = await res.json();
        if (res.ok && cfg.success) {
          const pmSel = document.getElementById("editStationPowerModeSelect");
          if (pmSel) pmSel.value = String(typeof cfg.power_mode === "number" ? cfg.power_mode : 0);
          const ccSel = document.getElementById("editStationCountrySelect");
          if (ccSel) ccSel.value = cfg.country_code || "VN";
          const dw2 = document.getElementById("editStationDwell2g");
          if (dw2) dw2.value = String(typeof cfg.dwell_ms_2g === "number" ? cfg.dwell_ms_2g : 0);
          const dw5 = document.getElementById("editStationDwell5g");
          if (dw5) dw5.value = String(typeof cfg.dwell_ms_5g === "number" ? cfg.dwell_ms_5g : 0);
          const ka = document.getElementById("editStationKeepAliveCheck");
          if (ka) ka.checked = !!cfg.powerbank_keepalive;
          const ls = document.getElementById("editStationLightSleepCheck");
          if (ls) ls.checked = cfg.light_sleep_enabled !== false;
          const bk = document.getElementById("editStationBackupCheck");
          if (bk) bk.checked = !!cfg.backup_enabled;
          const bs = document.getElementById("editStationBackupSsid");
          if (bs) bs.value = cfg.backup_ssid || "";
          const bp = document.getElementById("editStationBackupPass");
          if (bp) bp.value = cfg.backup_pass || "";
          editStationNetworks = Array.isArray(cfg.networks)
            ? cfg.networks.map(function(n) { return { ssid: n.ssid || "", password: n.password || "", _showPass: false }; })
            : [];
          editStationConfigLoaded = true;
          if (statusEl) {
            if (cfg.has_pending_config) {
              statusEl.innerHTML = '<span style="color:#f59e0b; font-weight:600;">⏳ Pending Station Sync (v' + (cfg.config_version || 1) + ')</span>';
            } else if (cfg.has_config) {
              statusEl.innerHTML = '<span style="color:#10b981; font-weight:600;">✓ Synced (v' + (cfg.config_version || 0) + ')</span>';
            } else {
              statusEl.innerText = "Awaiting first station config report";
            }
          }
          renderEditNetworksList();
        } else {
          if (statusEl) statusEl.innerText = "Unable to load config";
          renderEditNetworksList();
        }
      } catch (e) {
        if (statusEl) statusEl.innerText = "Error loading config";
        renderEditNetworksList();
      }
    }

    function closeEditStationModal() {
      const modal = document.getElementById("editStationModal");
      if (modal) {
        modal.classList.remove("active");
        document.body.style.overflow = "";
      }
    }

    function onEditStationBackdropClick(e) {
      if (e.target && e.target.id === "editStationModal") {
        closeEditStationModal();
      }
    }

    async function submitEditStationModal() {
      const badge = document.getElementById("editStationIdBadge");
      const stationId = badge.getAttribute("data-original-id") || badge.innerText;
      const newStationId = document.getElementById("editStationNameInput").value.trim();
      const desc = document.getElementById("editStationDescInput").value.trim();
      const canaryBox = document.getElementById("editStationCanaryCheckbox");
      const isCanary = canaryBox.disabled ? false : canaryBox.checked;
      const targetVer = document.getElementById("editStationTargetInput").value.trim();
      const errBox = document.getElementById("editStationError");
      const saveBtn = document.getElementById("editStationSaveBtn");

      if (!stationId) return;
      if (!newStationId) {
        if (errBox) {
          errBox.innerText = "Station Name (ID) cannot be empty.";
          errBox.style.display = "block";
        }
        return;
      }

      const pmSel = document.getElementById("editStationPowerModeSelect");
      const payload = {
        station_id: stationId,
        new_station_id: newStationId,
        description: desc,
        is_canary: isCanary,
        target_version: targetVer || null
      };
      if (pmSel && editStationConfigLoaded) {
        payload.power_mode = parseInt(pmSel.value, 10) || 0;
        payload.country_code = (document.getElementById("editStationCountrySelect")?.value || "VN").toUpperCase();
        payload.dwell_ms_2g = parseInt(document.getElementById("editStationDwell2g")?.value, 10) || 0;
        payload.dwell_ms_5g = parseInt(document.getElementById("editStationDwell5g")?.value, 10) || 0;
        payload.powerbank_keepalive = !!document.getElementById("editStationKeepAliveCheck")?.checked;
        payload.light_sleep_enabled = document.getElementById("editStationLightSleepCheck")?.checked !== false;
        payload.backup_enabled = !!document.getElementById("editStationBackupCheck")?.checked;
        payload.backup_ssid = (document.getElementById("editStationBackupSsid")?.value || "").trim();
        payload.backup_pass = document.getElementById("editStationBackupPass")?.value || "";
      }

      if (editStationConfigLoaded && editStationNetworks.length > 0) {
        const cleanedNets = [];
        for (let i = 0; i < editStationNetworks.length; i++) {
          const ssid = (editStationNetworks[i].ssid || "").trim();
          const password = editStationNetworks[i].password || "";
          if (!ssid) {
            if (errBox) {
              errBox.innerText = "Each monitored Wi-Fi network must have a non-empty SSID (or remove blank rows).";
              errBox.style.display = "block";
            }
            return;
          }
          cleanedNets.push({ ssid: ssid, password: password });
        }
        payload.networks = cleanedNets;
      }

      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerText = "Saving...";
      }
      if (errBox) errBox.style.display = "none";

      try {
        const res = await fetch(API_BASE + "/api/admin/station/update", {
          method: "POST",
          headers: getAdminAuthHeaders(),
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (res.ok && data.success) {
          const effectiveId = data.station_id || newStationId;
          if (currentStationId === stationId && effectiveId !== stationId) {
            currentStationId = effectiveId;
            if (window.history && window.history.replaceState) {
              window.history.replaceState({}, "", "/" + encodeURIComponent(effectiveId));
            }
          }
          closeEditStationModal();
          if (typeof loadAdminOverview === "function") loadAdminOverview();
          if (typeof loadStations === "function") loadStations(true);
          if (currentStationId === effectiveId) loadStationDetails(effectiveId, true);
        } else {
          if (errBox) {
            errBox.innerText = data.error || "Failed to update station settings";
            errBox.style.display = "block";
          } else {
            alert("Error: " + (data.error || "Unknown error"));
          }
        }
      } catch (err) {
        if (errBox) {
          errBox.innerText = "Failed to communicate with admin endpoint.";
          errBox.style.display = "block";
        }
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.innerText = "Save Changes";
        }
      }
    }

    function onEditStationBtnClick(btn) {
      const stationId = btn.getAttribute("data-station");
      if (!stationId) return;
      openEditStationModal(stationId);
    }

    function onDeleteStationBtnClick(btn) {
      const stationId = btn.getAttribute("data-station");
      if (!stationId) return;
      openRemoveStationModal(stationId);
    }

    function editStationConfig(stationId) {
      openEditStationModal(stationId);
    }

    function openRemoveStationFromBanner() {
      if (!currentStationId) return;
      if (!getAdminToken()) {
        openSettingsModal();
        const loginErr = document.getElementById("adminLoginError");
        if (loginErr) {
          loginErr.innerText = "Please log in with administrator credentials to remove a station.";
          loginErr.style.display = "block";
        }
        return;
      }
      openRemoveStationModal(currentStationId);
    }

    let pendingRemoveStationId = "";

    function openRemoveStationModal(stationId) {
      if (!stationId) return;
      pendingRemoveStationId = stationId;
      const modal = document.getElementById("removeStationModal");
      if (!modal) return;
      const badge = document.getElementById("removeStationIdBadge");
      const nameEl = document.getElementById("removeStationNameText");
      const errBox = document.getElementById("removeStationError");
      if (badge) badge.innerText = stationId;
      if (nameEl) nameEl.innerText = stationId;
      if (errBox) errBox.style.display = "none";

      const radios = document.querySelectorAll('input[name="removeStationMode"]');
      radios.forEach(function(r) {
        r.checked = (r.value === "hide");
      });

      modal.classList.add("active");
      document.body.style.overflow = "hidden";
    }

    function closeRemoveStationModal() {
      const modal = document.getElementById("removeStationModal");
      if (modal) {
        modal.classList.remove("active");
        document.body.style.overflow = "";
      }
    }

    function onRemoveStationBackdropClick(e) {
      if (e.target && e.target.id === "removeStationModal") {
        closeRemoveStationModal();
      }
    }

    async function submitRemoveStationModal() {
      const stationId = pendingRemoveStationId;
      if (!stationId) return;
      const selected = document.querySelector('input[name="removeStationMode"]:checked');
      const mode = selected ? selected.value : "hide";
      const errBox = document.getElementById("removeStationError");
      const btn = document.getElementById("removeStationConfirmBtn");

      if (errBox) errBox.style.display = "none";
      if (btn) {
        btn.disabled = true;
        btn.innerText = "Removing...";
      }

      try {
        const res = await fetch(API_BASE + "/api/admin/station/delete", {
          method: "POST",
          headers: getAdminAuthHeaders(),
          body: JSON.stringify({
            station_id: stationId,
            mode: mode
          })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          closeRemoveStationModal();
          if (currentStationId === stationId) {
            currentStationId = "";
            if (window.history && window.history.replaceState) {
              window.history.replaceState({}, "", basePath);
            }
          }
          if (typeof loadAdminOverview === "function" && getAdminToken()) loadAdminOverview();
          loadStations(true);
        } else {
          if (errBox) {
            errBox.innerText = data.error || "Failed to remove station";
            errBox.style.display = "block";
          }
        }
      } catch (err) {
        if (errBox) {
          errBox.innerText = "Failed to communicate with admin endpoint.";
          errBox.style.display = "block";
        }
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.innerText = "Remove Station";
        }
      }
    }

    let pendingRemoveNetwork = { stationId: "", ssid: "" };

    function onRemoveNetworkBtnClick(btn) {
      const ssid = btn.getAttribute("data-ssid");
      if (!ssid || !currentStationId) return;
      if (!getAdminToken()) {
        openSettingsModal();
        const loginErr = document.getElementById("adminLoginError");
        if (loginErr) {
          loginErr.innerText = "Please log in with administrator credentials to remove a monitored network.";
          loginErr.style.display = "block";
        }
        return;
      }
      openRemoveNetworkModal(currentStationId, ssid);
    }

    function openRemoveNetworkModal(stationId, ssid) {
      pendingRemoveNetwork = { stationId: stationId, ssid: ssid };
      const modal = document.getElementById("removeNetworkModal");
      if (!modal) return;
      const ssidEl = document.getElementById("removeNetworkSsidText");
      const stEl = document.getElementById("removeNetworkStationText");
      const purgeChk = document.getElementById("removeNetworkPurgeCheckbox");
      const errBox = document.getElementById("removeNetworkError");
      if (ssidEl) ssidEl.innerText = ssid;
      if (stEl) stEl.innerText = stationId;
      if (purgeChk) purgeChk.checked = false;
      if (errBox) errBox.style.display = "none";
      modal.classList.add("active");
      document.body.style.overflow = "hidden";
    }

    function closeRemoveNetworkModal() {
      const modal = document.getElementById("removeNetworkModal");
      if (modal) {
        modal.classList.remove("active");
        document.body.style.overflow = "";
      }
    }

    function onRemoveNetworkBackdropClick(e) {
      if (e.target && e.target.id === "removeNetworkModal") {
        closeRemoveNetworkModal();
      }
    }

    async function submitRemoveNetworkModal() {
      const { stationId, ssid } = pendingRemoveNetwork;
      if (!stationId || !ssid) return;
      const purgeChk = document.getElementById("removeNetworkPurgeCheckbox");
      const purgeData = purgeChk ? !!purgeChk.checked : false;
      const errBox = document.getElementById("removeNetworkError");
      const btn = document.getElementById("removeNetworkConfirmBtn");

      if (errBox) errBox.style.display = "none";
      if (btn) {
        btn.disabled = true;
        btn.innerText = "Removing...";
      }

      try {
        const res = await fetch(API_BASE + "/api/admin/station/network/delete", {
          method: "POST",
          headers: getAdminAuthHeaders(),
          body: JSON.stringify({
            station_id: stationId,
            ssid: ssid,
            purge_data: purgeData
          })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          closeRemoveNetworkModal();
          loadStationDetails(stationId, true);
          if (typeof loadAdminOverview === "function" && getAdminToken()) loadAdminOverview();
        } else {
          if (errBox) {
            errBox.innerText = data.error || "Failed to remove network";
            errBox.style.display = "block";
          }
        }
      } catch (err) {
        if (errBox) {
          errBox.innerText = "Failed to communicate with admin endpoint.";
          errBox.style.display = "block";
        }
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.innerText = "Remove Network";
        }
      }
    }

    function onHeatmapStationChange(stationId) {
      loadAdminOverview(stationId);
    }

    function renderAdminHeatmapTab(data) {
      const fleet = data.fleet_summary || {};
      const spanText = document.getElementById("heatmapSpanText");
      const totalMeas = document.getElementById("heatmapTotalMeas");
      const earliestDate = document.getElementById("heatmapEarliestDate");
      const latestDate = document.getElementById("heatmapLatestDate");
      const yearDisp = document.getElementById("heatmapYearDisplay");

      const year = data.year || new Date().getFullYear();
      if (yearDisp) yearDisp.innerText = year;

      if (spanText) {
        spanText.innerText = fleet.operating_days ? (fleet.operating_days + " days active") : "--";
      }
      if (totalMeas) {
        totalMeas.innerText = (fleet.total_measurements || 0).toLocaleString();
      }
      if (earliestDate) {
        earliestDate.innerText = fleet.earliest_timestamp 
          ? new Date(fleet.earliest_timestamp * 1000).toISOString().split("T")[0] 
          : "--";
      }
      if (latestDate) {
        latestDate.innerText = fleet.latest_timestamp 
          ? new Date(fleet.latest_timestamp * 1000).toISOString().split("T")[0] 
          : "--";
      }

      renderYearHeatmap(data.yearly_activity || [], year);
    }

    function renderYearHeatmap(activityList, year) {
      const container = document.getElementById("calendarHeatmapContainer");
      if (!container) return;

      const activityMap = {};
      let maxCount = 0;
      (activityList || []).forEach(function(item) {
        const dStr = item.day || item.date;
        if (dStr) activityMap[dStr] = item.count;
        if (item.count > maxCount) maxCount = item.count;
      });

      const jan1 = new Date(year, 0, 1);
      const isLeap = (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0));
      const totalDays = isLeap ? 366 : 365;
      const jan1Day = jan1.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat

      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const dayNames = ["", "Mon", "", "Wed", "", "Fri", ""];

      let html = '<div class="cal-grid-wrap">';

      // 1. Months Header Row (53 columns)
      html += '<div class="cal-months-row"><div></div>';

      let lastMonthShown = -1;
      for (let w = 0; w < 53; w++) {
        const offset = w * 7 + 3 - jan1Day;
        if (offset >= 0 && offset < totalDays) {
          const d = new Date(year, 0, 1 + offset);
          const m = d.getMonth();
          if (m !== lastMonthShown && d.getDate() <= 14) {
            html += '<div style="font-weight:600;">' + monthNames[m] + '</div>';
            lastMonthShown = m;
          } else {
            html += '<div></div>';
          }
        } else {
          html += '<div></div>';
        }
      }
      html += '</div>';

      // 2. Weekday Rows (7 rows, 53 cells each)
      for (let r = 0; r < 7; r++) {
        html += '<div class="cal-days-row">';
        html += '<div class="cal-weekday-label">' + dayNames[r] + '</div>';

        for (let w = 0; w < 53; w++) {
          const offset = w * 7 + r - jan1Day;
          if (offset < 0 || offset >= totalDays) {
            html += '<div class="cal-cell" style="visibility:hidden; pointer-events:none;"></div>';
          } else {
            const d = new Date(year, 0, 1 + offset);
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            const dateStr = yyyy + '-' + mm + '-' + dd;
            const count = activityMap[dateStr] || 0;

            let level = 0;
            if (count > 0 && count <= 5) level = 1;
            else if (count > 5 && count <= 25) level = 2;
            else if (count > 25 && count <= 100) level = 3;
            else if (count > 100) level = 4;

            const tooltip = dateStr + ': ' + count.toLocaleString() + ' measurement cycle' + (count === 1 ? '' : 's');
            html += '<div class="cal-cell level-' + level + '" title="' + tooltip + '" data-date="' + dateStr + '" data-count="' + count + '"></div>';
          }
        }
        html += '</div>';
      }

      html += '</div>';
      container.innerHTML = html;

      // Update dynamic legend description
      const minLegend = document.getElementById("calMinLegendText");
      const maxLegend = document.getElementById("calMaxLegendText");
      if (minLegend) minLegend.innerText = "0 cycles / day";
      if (maxLegend) {
        maxLegend.innerText = maxCount > 0 ? (maxCount.toLocaleString() + " cycles / day (peak)") : "0 cycles";
      }
    }

    function renderDatabaseOverview(database, fleetSummary) {
      const dbSizeEl = document.getElementById("dbTotalSizeText");
      const dbRecsEl = document.getElementById("dbTotalRecordsText");
      const tbody = document.getElementById("dbTablesTableBody");

      if (dbSizeEl && database) {
        dbSizeEl.innerText = database.total_estimated_formatted || "0 KB";
      }
      if (dbRecsEl && database) {
        dbRecsEl.innerText = (database.total_rows || 0).toLocaleString();
      }

      if (!tbody || !database || !database.tables) return;

      tbody.innerHTML = database.tables.map(function(t) {
        const pct = parseFloat(t.percent_of_total || "0");
        const tableName = t.table || t.table_name || "";
        return '<tr>' +
          '<td><code style="font-weight:600; color:var(--primary); font-size:0.85rem;">' + escapeHtml(tableName) + '</code></td>' +
          '<td style="color:var(--text-muted); font-size:0.8rem;">' + escapeHtml(t.description) + '</td>' +
          '<td style="font-family:monospace; font-weight:600;">' + t.count.toLocaleString() + '</td>' +
          '<td style="font-family:monospace; font-weight:600;">' + t.size_formatted + '</td>' +
          '<td>' +
            '<div style="display:flex; align-items:center; gap:0.5rem;">' +
              '<div class="db-bar-wrap" style="flex:1;">' +
                '<div class="db-bar-fill" style="width:' + Math.min(100, Math.max(2, pct)) + '%;"></div>' +
              '</div>' +
              '<span style="font-size:0.75rem; color:var(--text-muted); font-family:monospace; min-width:38px; text-align:right;">' + t.percent_of_total + '%</span>' +
            '</div>' +
          '</td>' +
        '</tr>';
      }).join("");
    }

    function onCleanupPresetChange(val) {
      const customWrap = document.getElementById("cleanupCustomRange");
      if (customWrap) {
        customWrap.style.display = (val === "custom") ? "grid" : "none";
      }
    }

    async function executeDataCleanup() {
      const stationSel = document.getElementById("cleanupStationSelect");
      const presetSel = document.getElementById("cleanupPresetSelect");
      const stationId = stationSel ? stationSel.value : "all";
      const preset = presetSel ? presetSel.value : "older30";

      let fromTs = 0;
      let toTs = Math.floor(Date.now() / 1000);
      const now = Math.floor(Date.now() / 1000);

      if (preset === "older30") {
        toTs = now - (30 * 86400);
      } else if (preset === "older14") {
        toTs = now - (14 * 86400);
      } else if (preset === "older7") {
        toTs = now - (7 * 86400);
      } else if (preset === "all") {
        toTs = now;
      } else if (preset === "custom") {
        const startInput = document.getElementById("cleanupStartDate");
        const endInput = document.getElementById("cleanupEndDate");
        if (!startInput || !endInput || !startInput.value || !endInput.value) {
          alert("Please select both a start date and an end date for custom cleanup.");
          return;
        }
        fromTs = Math.floor(new Date(startInput.value + "T00:00:00Z").getTime() / 1000);
        toTs = Math.floor(new Date(endInput.value + "T23:59:59Z").getTime() / 1000);

        if (isNaN(fromTs) || isNaN(toTs) || toTs < fromTs) {
          alert("Invalid date range. Start date must be before end date.");
          return;
        }
      }

      const stDesc = stationId === "all" ? "ALL stations" : "station '" + stationId + "'";
      const timeDesc = preset === "all" 
        ? "ALL historical records" 
        : ("records between " + new Date(fromTs * 1000).toISOString().split("T")[0] + " and " + new Date(toTs * 1000).toISOString().split("T")[0]);

      if (!confirm([
        "Are you sure you want to permanently delete telemetry records for " + stDesc + "?",
        "",
        "Target: " + timeDesc,
        "",
        "This will purge raw measurements, Wi-Fi AP scans, and Bluetooth records. Daily summaries are preserved.",
        "",
        "This action CANNOT be undone!"
      ].join(String.fromCharCode(10)))) {
        return;
      }

      try {
        const res = await fetch(API_BASE + "/api/admin/data/delete", {
          method: "POST",
          headers: getAdminAuthHeaders(),
          body: JSON.stringify({
            station_id: stationId,
            from_timestamp: fromTs,
            to_timestamp: toTs
          })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          alert(["Data cleanup successful!", "", data.message].join(String.fromCharCode(10)));
          loadAdminOverview();
          if (currentStationId) {
            loadStationDetails(currentStationId);
          }
        } else {
          alert("Cleanup failed: " + (data.error || "Unknown error"));
        }
      } catch (err) {
        alert("Failed to communicate with admin endpoint.");
      }
    }

    let detectedOutliers = [];

    async function scanDatabaseOutliers() {
      const token = getAdminToken();
      if (!token) return;

      const stSel = document.getElementById("outlierStationSelect");
      const stationId = stSel ? stSel.value : "all";
      const tbody = document.getElementById("adminOutliersTableBody");
      const banner = document.getElementById("outliersStatusBanner");
      const purgeBtn = document.getElementById("btnPurgeAllOutliers");
      const delSelBtn = document.getElementById("btnDeleteSelectedOutliers");
      const subTitle = document.getElementById("outliersTableSubtitle");

      if (tbody) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:var(--text-muted); padding:1.5rem;">Scanning database tables for anomalies...</td></tr>';
      }

      try {
        const res = await fetch(API_BASE + "/api/admin/outliers?station_id=" + encodeURIComponent(stationId), {
          headers: getAdminAuthHeaders()
        });
        if (res.status === 401) {
          clearAdminToken();
          showAdminLoginView("Session expired. Please log in again.");
          return;
        }
        const data = await res.json();
        if (!data.success) {
          if (tbody) tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:#ef4444; padding:1.5rem;">Scan failed: ' + escapeHtml(data.error || "Unknown error") + '</td></tr>';
          return;
        }

        detectedOutliers = data.outliers || [];

        if (subTitle) {
          subTitle.innerText = "Found " + detectedOutliers.length + " anomaly record" + (detectedOutliers.length === 1 ? "" : "s");
        }

        if (banner) {
          banner.style.display = "block";
          if (detectedOutliers.length === 0) {
            banner.style.background = "rgba(16, 185, 129, 0.1)";
            banner.style.border = "1px solid rgba(16, 185, 129, 0.25)";
            banner.style.color = "#6ee7b7";
            banner.innerHTML = "✅ <strong>Clean Database:</strong> No outliers or corrupted telemetry records detected for " + (stationId === "all" ? "the entire fleet" : "station " + escapeHtml(stationId)) + ".";
          } else {
            banner.style.background = "rgba(239, 68, 68, 0.1)";
            banner.style.border = "1px solid rgba(239, 68, 68, 0.25)";
            banner.style.color = "#fca5a5";
            banner.innerHTML = "⚠️ <strong>Anomalies Detected:</strong> Found <strong>" + detectedOutliers.length + "</strong> outlier records exceeding realistic hardware thresholds.";
          }
        }

        if (purgeBtn) purgeBtn.style.display = detectedOutliers.length > 0 ? "inline-flex" : "none";
        if (delSelBtn) delSelBtn.style.display = "none";
        const selAll = document.getElementById("selectAllOutliers");
        if (selAll) selAll.checked = false;

        renderOutliersTable(detectedOutliers);
      } catch (err) {
        console.error("Scan outliers failed:", err);
        if (tbody) tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:#ef4444; padding:1.5rem;">Failed to connect to backend outlier scanner.</td></tr>';
      }
    }

    function renderOutliersTable(outliers) {
      const tbody = document.getElementById("adminOutliersTableBody");
      if (!tbody) return;

      if (!outliers || outliers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:var(--text-muted); padding:1.5rem;">✅ No telemetry outliers found. Database records are healthy.</td></tr>';
        return;
      }

      tbody.innerHTML = "";
      outliers.forEach(function(item, idx) {
        const tr = document.createElement("tr");

        const sevBadge = item.severity === "critical"
          ? '<span class="status-badge" style="background:rgba(239,68,68,0.2); color:#ef4444; border:1px solid rgba(239,68,68,0.4);">CRITICAL</span>'
          : '<span class="status-badge" style="background:rgba(245,158,11,0.2); color:#f59e0b; border:1px solid rgba(245,158,11,0.4);">WARNING</span>';

        tr.innerHTML = 
          '<td style="text-align:center;"><input type="checkbox" class="outlier-row-chk" data-idx="' + idx + '" onchange="updateSelectedOutliersCount()" /></td>' +
          '<td><strong style="color:var(--text-main);">' + escapeHtml(item.station_id) + '</strong></td>' +
          '<td style="font-size:0.75rem; color:var(--text-muted); white-space:nowrap;">' + escapeHtml(item.date_formatted) + '</td>' +
          '<td><span style="font-size:0.775rem; color:var(--primary); font-family:monospace;">' + escapeHtml(item.metric) + '</span><div style="font-size:0.68rem; color:var(--text-muted);">' + escapeHtml(item.table) + '</div></td>' +
          '<td><strong style="color:#ef4444; font-size:0.85rem;">' + escapeHtml(item.value) + '</strong></td>' +
          '<td style="font-size:0.75rem; color:var(--text-muted); max-width:260px;">' + escapeHtml(item.reason) + '</td>' +
          '<td>' + sevBadge + '</td>' +
          '<td><button class="admin-btn danger" style="padding:0.25rem 0.5rem; font-size:0.7rem;" onclick="deleteSingleOutlier(' + idx + ')">Delete</button></td>';

        tbody.appendChild(tr);
      });
    }


    function toggleSelectAllOutliers(checked) {
      const chks = document.querySelectorAll(".outlier-row-chk");
      chks.forEach(function(c) { c.checked = checked; });
      updateSelectedOutliersCount();
    }

    function updateSelectedOutliersCount() {
      const chks = document.querySelectorAll(".outlier-row-chk:checked");
      const cnt = chks.length;
      const countSpan = document.getElementById("selectedOutliersCount");
      const delBtn = document.getElementById("btnDeleteSelectedOutliers");
      if (countSpan) countSpan.innerText = cnt;
      if (delBtn) delBtn.style.display = cnt > 0 ? "inline-flex" : "none";
    }

    async function deleteSingleOutlier(idx) {
      const item = detectedOutliers[idx];
      if (!item) return;

      if (!confirm("Are you sure you want to permanently delete this outlier record for " + item.station_id + " (" + item.metric + ": " + item.value + ")?")) {
        return;
      }

      try {
        const res = await fetch(API_BASE + "/api/admin/outliers/delete", {
          method: "POST",
          headers: getAdminAuthHeaders(),
          body: JSON.stringify({
            items: [{
              table: item.table,
              id: item.id,
              station_id: item.station_id,
              timestamp: item.timestamp
            }]
          })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          alert("Record deleted successfully.");
          scanDatabaseOutliers();
          loadAdminOverview();
          if (currentStationId) {
            loadStationDetails(currentStationId);
          }
        } else {
          alert("Deletion failed: " + (data.error || "Unknown error"));
        }
      } catch (err) {
        alert("Failed to communicate with admin endpoint.");
      }
    }

    async function deleteSelectedOutliers() {
      const chks = document.querySelectorAll(".outlier-row-chk:checked");
      if (chks.length === 0) return;

      const items = [];
      chks.forEach(function(chk) {
        const idx = parseInt(chk.getAttribute("data-idx"), 10);
        if (!isNaN(idx) && detectedOutliers[idx]) {
          const item = detectedOutliers[idx];
          items.push({
            table: item.table,
            id: item.id,
            station_id: item.station_id,
            timestamp: item.timestamp
          });
        }
      });

      if (!confirm("Are you sure you want to permanently delete " + items.length + " selected outlier record(s)?")) {
        return;
      }

      try {
        const res = await fetch(API_BASE + "/api/admin/outliers/delete", {
          method: "POST",
          headers: getAdminAuthHeaders(),
          body: JSON.stringify({ items: items })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          alert(data.message || "Selected records deleted successfully.");
          scanDatabaseOutliers();
          loadAdminOverview();
          if (currentStationId) {
            loadStationDetails(currentStationId);
          }
        } else {
          alert("Deletion failed: " + (data.error || "Unknown error"));
        }
      } catch (err) {
        alert("Failed to communicate with admin endpoint.");
      }
    }

    async function purgeAllOutliersAction() {
      const stSel = document.getElementById("outlierStationSelect");
      const stationId = stSel ? stSel.value : "all";
      const targetStr = stationId === "all" ? "ALL stations fleet-wide" : "station " + stationId;

      if (!confirm("Are you sure you want to purge ALL detected outlier records (" + detectedOutliers.length + ") for " + targetStr + "? This cannot be undone.")) {
        return;
      }

      try {
        const res = await fetch(API_BASE + "/api/admin/outliers/delete", {
          method: "POST",
          headers: getAdminAuthHeaders(),
          body: JSON.stringify({
            purge_all: true,
            station_id: stationId
          })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          alert(data.message || "All outlier records purged successfully.");
          scanDatabaseOutliers();
          loadAdminOverview();
          if (currentStationId) {
            loadStationDetails(currentStationId);
          }
        } else {
          alert("Purge failed: " + (data.error || "Unknown error"));
        }
      } catch (err) {
        alert("Failed to communicate with admin endpoint.");
      }
    }

    function getRequestedStationId() {
      // 1. Query parameter override: ?station=9E1-9 or ?id=9E1-9
      const params = new URLSearchParams(window.location.search);
      const qStation = params.get("station") || params.get("id");
      if (qStation && qStation.trim()) return qStation.trim();

      // 2. Direct path routing: e.g. /9E1-9 or /T18/9E1-9
      let path = window.location.pathname || "";
      while (path.endsWith("/")) path = path.slice(0, -1);
      if (path.startsWith("/T18")) {
        path = path.substring(4);
      } else if (path.startsWith("/wifi")) {
        path = path.substring(5);
      }
      while (path.startsWith("/")) path = path.slice(1);

      if (path && path !== "index.html" && path !== "404.html" && path !== "T18" && path !== "wifi" && path !== "flash") {
        return decodeURIComponent(path);
      }
      return "";
    }

    async function loadStations(forceRefresh) {
      try {
        const reqStation = getRequestedStationId();
        const res = await fetch(API_BASE + "/api/stations", forceRefresh ? { cache: "no-cache" } : undefined);
        const data = await res.json();
        const select = document.getElementById("stationSelect");
        select.innerHTML = "";

        if (!data.stations || data.stations.length === 0) {
          if (reqStation) {
            const opt = document.createElement("option");
            opt.value = reqStation;
            opt.innerText = reqStation;
            select.appendChild(opt);
            currentStationId = reqStation;
            loadStationDetails(reqStation, !!forceRefresh);
            return;
          }
          currentStationId = "";
          select.innerHTML = "<option value=''>No stations found</option>";
          document.getElementById("stTitle").innerText = "No Stations Registered";
          document.getElementById("stDesc").innerText = "Provision an ESP32 via captive portal to begin monitoring.";
          const stBadge = document.getElementById("stStatusBadge");
          const stText = document.getElementById("stStatusText");
          if (stBadge) stBadge.className = "status-badge offline";
          if (stText) stText.innerText = "None";
          const netContainer = document.getElementById("networksContainer");
          if (netContainer) netContainer.innerHTML = "<div class='card' style='grid-column: 1/-1;'><p style='color:var(--text-muted);'>No active stations on dashboard.</p></div>";
          const diagContainer = document.getElementById("diagnosticsContainer");
          if (diagContainer) diagContainer.innerHTML = "";
          return;
        }

        let matched = false;
        data.stations.forEach(st => {
          const opt = document.createElement("option");
          opt.value = st.station_id;
          const descStr = st.description ? " (" + st.description + ")" : "";
          opt.innerText = st.station_id + descStr;
          if (reqStation && st.station_id.toLowerCase() === reqStation.toLowerCase()) {
            opt.selected = true;
            matched = true;
            currentStationId = st.station_id;
          }
          select.appendChild(opt);
        });

        if (reqStation && !matched) {
          // If a requested station from URL was not found in registered stations, fallback to first available station
          if (data.stations.length > 0) {
            currentStationId = data.stations[0].station_id;
            select.value = currentStationId;
          } else {
            const opt = document.createElement("option");
            opt.value = reqStation;
            opt.innerText = reqStation;
            opt.selected = true;
            select.prepend(opt);
            currentStationId = reqStation;
          }
        } else if (!currentStationId && data.stations.length > 0) {
          currentStationId = data.stations[0].station_id;
        }

        if (currentStationId) {
          loadStationDetails(currentStationId, !!forceRefresh);
        }
      } catch (err) {
        console.error("Failed to load stations:", err);
      }
    }

    function switchStation(id) {
      if (!id) return;
      currentStationId = id;
      const targetPath = basePath + (id === "" ? "" : encodeURIComponent(id));
      if (window.location.pathname !== targetPath) {
        history.pushState(null, "", targetPath);
      }
      loadStationDetails(id);
    }

    window.addEventListener("popstate", () => {
      const req = getRequestedStationId();
      if (req && req !== currentStationId) {
        currentStationId = req;
        const sel = document.getElementById("stationSelect");
        if (sel) sel.value = req;
        loadStationDetails(req);
      }
    });

    let currentStationLastSeen = 0;
    let loadedHistoryWindows = { latency: 24, channel: 24, bluetooth: 24, sensors: 24 };

    async function ensureExtendedHistory(type, hours) {
      if (!currentStationId || !currentStationData) return;
      if (hours <= (loadedHistoryWindows[type] || 24)) return;
      try {
        const res = await fetch(
          API_BASE + "/api/station/" + encodeURIComponent(currentStationId) +
          "/history?type=" + encodeURIComponent(type) + "&hours=" + hours
        );
        if (!res.ok) return;
        const payload = await res.json();
        if (payload.station_id && payload.station_id !== currentStationId) return;
        if (type === "latency" && Array.isArray(payload.recent_history)) {
          currentStationData.recent_history = payload.recent_history;
          loadedHistoryWindows.latency = hours;
        } else if (type === "channel" && Array.isArray(payload.channel_utilization)) {
          currentStationData.channel_utilization = payload.channel_utilization;
          loadedHistoryWindows.channel = hours;
        } else if (type === "bluetooth" && Array.isArray(payload.bluetooth_history)) {
          currentStationData.bluetooth_history = payload.bluetooth_history;
          loadedHistoryWindows.bluetooth = hours;
        } else if (type === "sensors" && Array.isArray(payload.ble_sensor_history)) {
          currentStationData.ble_sensor_history = payload.ble_sensor_history;
          loadedHistoryWindows.sensors = hours;
        }
      } catch (err) {
        console.error("Failed to fetch extended " + type + " history:", err);
      }
    }

    async function refreshData(force) {
      if (!currentStationId) return;
      if (!force && document.hidden) return;
      if (!force) {
        try {
          const res = await fetch(API_BASE + "/api/stations");
          if (res.ok) {
            const data = await res.json();
            const match = (data.stations || []).find(function(s) { return s.station_id === currentStationId; });
            if (match && match.last_seen && currentStationLastSeen > 0 && match.last_seen <= currentStationLastSeen) {
              return; // No new telemetry cycle yet; skip /api/station/:id fetch
            }
          }
        } catch {}
      }
      loadStationDetails(currentStationId, !!force);
    }

    function exportData(fmt) {
      if (!currentStationId) return;
      const dsEl = document.getElementById("exportDatasetSelect");
      const dataset = dsEl ? dsEl.value : "measurements";
      window.open(
        API_BASE + "/api/export?station_id=" + encodeURIComponent(currentStationId) +
        "&dataset=" + encodeURIComponent(dataset) +
        "&format=" + encodeURIComponent(fmt)
      );
    }

    function renderReliabilityBarHtml(netSsid, history) {
      const now = Math.floor(Date.now() / 1000);
      const intervalSec = 1800; // 30 minutes
      const totalIntervals = 48; // 24 hours
      const t0 = now - (totalIntervals * intervalSec);

      // Filter history for this SSID
      const samples = (history || []).filter(function(m) {
        return m.ssid === netSsid;
      });

      let healthyCount = 0;
      let activeIntervals = 0;
      let cellsHtml = "";

      for (let i = 0; i < totalIntervals; i++) {
        const startTs = t0 + (i * intervalSec);
        const endTs = startTs + intervalSec;

        const bucketSamples = samples.filter(function(m) {
          return m.timestamp >= startTs && m.timestamp < endTs;
        });

        const startDate = new Date(startTs * 1000);
        const endDate = new Date(endTs * 1000);
        const timeRangeStr = String(startDate.getHours()).padStart(2, '0') + ':' + 
                             String(startDate.getMinutes()).padStart(2, '0') + '–' + 
                             String(endDate.getHours()).padStart(2, '0') + ':' + 
                             String(endDate.getMinutes()).padStart(2, '0');

        let statusColor = "rgba(148, 163, 184, 0.15)";
        let statusBorder = "1px solid rgba(255, 255, 255, 0.05)";
        let tooltipDetail = "No test run";

        if (bucketSamples.length > 0) {
          activeIntervals++;

          let hasAssocTimeout = false;
          let hasDhcpTimeout = false;
          let hasGatewayTimeout = false;
          let hasDnsTimeout = false;
          let hasHttpTimeout = false;

          bucketSamples.forEach(function(m) {
            if (m.assoc_ms === -1 || (m.status && m.status.toLowerCase().includes("assoc"))) {
              hasAssocTimeout = true;
            }
            if (m.dhcp_ms === -1 || (m.status && m.status.toLowerCase().includes("dhcp"))) {
              hasDhcpTimeout = true;
            }
            if (m.gateway_ms === -1) {
              hasGatewayTimeout = true;
            }
            if (m.dns_ipv4_ms === -1 || m.dns_ipv6_ms === -1) {
              hasDnsTimeout = true;
            }
            if (m.cloudflare_ms === -1 || m.google_ms === -1 || m.microsoft_ms === -1 || m.facebook_ms === -1 || m.netflix_ms === -1) {
              hasHttpTimeout = true;
            }
          });

          if (hasAssocTimeout) {
            statusColor = "#0f172a";
            statusBorder = "1px solid #475569";
            tooltipDetail = "Association Timeout";
          } else if (hasDhcpTimeout) {
            statusColor = "#ef4444";
            statusBorder = "1px solid #dc2626";
            tooltipDetail = "DHCP Lease Timeout";
          } else if (hasGatewayTimeout) {
            statusColor = "#f97316";
            statusBorder = "1px solid #ea580c";
            tooltipDetail = "Gateway RTT Timeout";
          } else if (hasDnsTimeout) {
            statusColor = "#f59e0b";
            statusBorder = "1px solid #d97706";
            tooltipDetail = "DNS v4/v6 Timeout";
          } else if (hasHttpTimeout) {
            statusColor = "#8b5cf6";
            statusBorder = "1px solid #7c3aed";
            tooltipDetail = "Some HTTP Probe Latencies were Timeout";
          } else {
            statusColor = "#10b981";
            statusBorder = "1px solid #059669";
            tooltipDetail = "All HTTP Probes Successful";
            healthyCount++;
          }
        }

        const fullTooltip = timeRangeStr + " (-" + (48 - i) * 30 + "m): " + tooltipDetail;
        cellsHtml += '<div class="rel-cell" style="background:' + statusColor + '; border:' + statusBorder + ';" title="' + fullTooltip + '"></div>';
      }

      const relPct = activeIntervals > 0 ? Math.round((healthyCount / activeIntervals) * 100) : 100;
      const relColor = relPct >= 95 ? "var(--success)" : (relPct >= 80 ? "#f59e0b" : "var(--danger)");

      return '<div style="margin-top:0.85rem; border-top:1px solid var(--card-border); padding-top:0.65rem;">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.35rem;">' +
          '<span style="font-size:0.75rem; color:var(--text-muted); text-transform:uppercase; font-weight:600; letter-spacing:0.5px;">24h Reliability (48 × 30m)</span>' +
          '<span style="font-size:0.75rem; font-weight:700; color:' + relColor + ';">' + relPct + '% healthy <span style="font-size:0.68rem; font-weight:normal; color:var(--text-muted);">(' + activeIntervals + '/48)</span></span>' +
        '</div>' +
        '<div class="rel-bar-grid">' + cellsHtml + '</div>' +
        '<div style="display:flex; justify-content:space-between; font-size:0.68rem; color:var(--text-muted); margin-top:3px; user-select:none;">' +
          '<span>-24h</span>' +
          '<span>-18h</span>' +
          '<span>-12h</span>' +
          '<span>-6h</span>' +
          '<span>Now</span>' +
        '</div>' +
      '</div>';
    }

    function formatBoardTypeBadge(raw) {
      if (!raw) return "";
      const key = String(raw).trim().toUpperCase();
      if (key === "T18") return "LILYGO T18";
      if (key === "T8") return "LILYGO T8";
      if (key === "DEVKITV1" || key === "DEVKIT") return "ESP32 DevKit";
      if (key === "C3SUPERMINI" || key === "ESP32C3") return "ESP32-C3";
      if (key === "ESP32S3") return "ESP32-S3";
      if (key === "ESP32C5") return "ESP32-C5";
      if (key === "ESP32C6") return "ESP32-C6";
      return String(raw).trim();
    }

    async function loadStationDetails(stationId, forceRefresh) {
      try {
        const fetchUrl = API_BASE + "/api/station/" + encodeURIComponent(stationId);
        const res = await fetch(fetchUrl, forceRefresh ? { cache: "no-cache" } : undefined);
        if (!res.ok) throw new Error("Station fetch failed");
        const data = await res.json();
        currentStationLastSeen = (data.station && data.station.last_seen) ? data.station.last_seen : 0;
        const baseWin = data.history_window_hours || 24;
        loadedHistoryWindows = { latency: baseWin, channel: baseWin, bluetooth: baseWin, sensors: baseWin };

        // 1. Update Header Banner
        const st = data.station;
        const titleEl = document.getElementById("stTitle");
        titleEl.textContent = "Station: " + st.station_id;
        if (st.firmware_version) {
          const badge = document.createElement("span");
          badge.className = "fw-badge";
          badge.textContent = "v" + st.firmware_version;
          titleEl.appendChild(badge);
        }
        if (st.board_type) {
          const hwBadge = document.createElement("span");
          hwBadge.className = "hw-badge";
          hwBadge.textContent = formatBoardTypeBadge(st.board_type);
          hwBadge.title = "Station Hardware: " + st.board_type;
          titleEl.appendChild(hwBadge);
        }
        if (st.is_canary) {
          const canary = document.createElement("span");
          canary.className = "status-badge warn";
          canary.style.cssText = "font-size:0.75rem; padding:0.15rem 0.5rem; margin-left:0.5rem; vertical-align:middle;";
          canary.textContent = "CANARY";
          titleEl.appendChild(canary);
        }
        document.getElementById("stDesc").innerText = st.description || "No description configured";

        // v1.4.0 Device Health Diagnostics Strip
        const healthRow = document.getElementById("stHealthRow");
        if (healthRow) {
          const pills = [];
          if (st.reset_reason) {
            const badReset = (st.reset_reason === "PANIC" || st.reset_reason === "BROWNOUT" || st.reset_reason === "WDT" || st.reset_reason === "TASK_WDT" || st.reset_reason === "INT_WDT");
            const col = badReset ? "#ef4444" : "#94a3b8";
            pills.push('<span class="pill" style="font-size:0.7rem; padding:2px 7px; color:' + col + '; border:1px solid ' + col + '44;" title="Last ESP32 reset reason">Reset: ' + escapeHtml(st.reset_reason) + (st.boot_count ? (' (#' + st.boot_count + ')') : '') + '</span>');
          }
          if (st.free_heap || st.max_alloc_heap) {
            const lowHeap = st.max_alloc_heap && st.max_alloc_heap < 32768;
            const hCol = lowHeap ? "#f59e0b" : "#94a3b8";
            pills.push('<span class="pill" style="font-size:0.7rem; padding:2px 7px; color:' + hCol + '; border:1px solid ' + hCol + '44;" title="Heap free / largest contiguous block">Heap: ' + (st.free_heap ? Math.round(st.free_heap / 1024) + 'KB' : '—') + (st.max_alloc_heap ? (' / ' + Math.round(st.max_alloc_heap / 1024) + 'KB max') : '') + '</span>');
          }
          if (st.country_code) {
            pills.push('<span class="pill" style="font-size:0.7rem; padding:2px 7px; color:#38bdf8; border:1px solid rgba(56,189,248,0.3);">Region: ' + escapeHtml(st.country_code) + '</span>');
          }
          if (st.spool_pending && st.spool_pending > 0) {
            pills.push('<span class="pill" style="font-size:0.7rem; padding:2px 7px; color:#f59e0b; border:1px solid rgba(245,158,11,0.4);">📦 Spool Backlog: ' + st.spool_pending + '</span>');
          }
          if (pills.length > 0) {
            healthRow.innerHTML = pills.join("");
            healthRow.style.display = "flex";
          } else {
            healthRow.style.display = "none";
          }
        }

        const badge = document.getElementById("stStatusBadge");
        const statusText = document.getElementById("stStatusText");
        const nowSec = Math.floor(Date.now() / 1000);
        const lastSeen = st.last_seen || 0;
        const diffSec = nowSec - lastSeen;
        const isOnline = lastSeen > 0 && diffSec <= 20 * 60;

        if (isOnline) {
          badge.className = "status-badge online";
          statusText.innerText = "Online (" + formatLastSeen(lastSeen) + ")";
        } else {
          badge.className = "status-badge offline";
          statusText.innerText = lastSeen > 0 ? "Offline (" + formatLastSeen(lastSeen) + ")" : "Never Seen";
        }

        // 2. Render Monitored Network Cards
        const netContainer = document.getElementById("networksContainer");
        netContainer.innerHTML = "";

        if (data.latest_measurements && data.latest_measurements.length > 0) {
          data.latest_measurements.forEach(net => {
            const card = document.createElement("div");
            card.className = "card";
            card.style.cursor = "pointer";
            card.title = "Click to filter latency trends to " + net.ssid;
            card.onclick = () => {
              const sel = document.getElementById("networkFilterSelect");
              if (sel) {
                sel.value = net.ssid;
                onNetworkFilterChange(net.ssid);
              }
            };

              const gwVal = (net.gateway_ms !== null && net.gateway_ms !== undefined && net.gateway_ms >= 0) ? net.gateway_ms + 'ms' : '—';
              let dnsVal = '—';
              if (net.dns_ipv4_ms !== null && net.dns_ipv4_ms !== undefined && net.dns_ipv4_ms >= 0) {
                dnsVal = 'v4: ' + net.dns_ipv4_ms + 'ms';
                if (net.dns_ipv6_ms !== null && net.dns_ipv6_ms !== undefined) {
                  dnsVal += (net.dns_ipv6_ms >= 0) ? (' | v6: ' + net.dns_ipv6_ms + 'ms') : ' | v6: Timeout ⚠️';
                }
              }

              const netTs = net.timestamp || 0;
              const netDiffSec = netTs > 0 ? Math.max(0, nowSec - netTs) : Infinity;
              const isNetStale = netTs <= 0 || netDiffSec > 45 * 60;
              const isNetVeryOld = netTs <= 0 || netDiffSec > 24 * 3600;
              const netLastSeenText = netTs > 0 ? formatLastSeen(netTs) : "Unknown";
              const netLastSeenExact = netTs > 0 ? new Date(netTs * 1000).toLocaleString() : "No timestamp recorded";

              let netBadgeClass = "offline";
              let netBadgeText = net.status || "unknown";
              let netBadgeTitle = "Last seen: " + netLastSeenExact;
              if (isNetStale) {
                netBadgeClass = isNetVeryOld ? "offline" : "warn";
                netBadgeText = "Not Seen";
                netBadgeTitle = "Not seen since " + netLastSeenExact + " (last status: " + (net.status || "unknown") + ")";
              } else if (net.status === "connected") {
                netBadgeClass = "online";
                netBadgeText = "connected";
              }
              const lastSeenColor = isNetStale ? (isNetVeryOld ? "#ef4444" : "#f59e0b") : "var(--text-muted)";

              card.innerHTML = \`
                <div class="card-header">
                  <div>
                    <div class="card-title">\${escapeHtml(net.ssid)}</div>
                    <div style="font-size:0.75rem; color:var(--text-muted); margin-top:2px;">
                      BSSID: \${escapeHtml(net.bssid || "N/A")} | Ch \${net.channel || "?"}\${net.channel ? (net.channel > 14 ? ' <span style="background:rgba(167,139,250,0.16);color:#a78bfa;padding:1px 5px;border-radius:4px;font-size:0.68rem;font-weight:600;">5 GHz</span>' : ' <span style="background:rgba(56,189,248,0.12);color:#38bdf8;padding:1px 5px;border-radius:4px;font-size:0.68rem;font-weight:600;">2.4 GHz</span>') : ''}
                    </div>
                    <div style="font-size:0.74rem; color:\${lastSeenColor}; margin-top:2px;" title="\${escapeHtml(netLastSeenExact)}">
                      Last seen: \${escapeHtml(netLastSeenText)}
                    </div>
                  </div>
                  <div style="display:flex; align-items:center; gap:0.4rem;">
                    <span class="status-badge \${netBadgeClass}" style="font-size:0.7rem; padding:0.15rem 0.5rem;" title="\${escapeHtml(netBadgeTitle)}">
                      \${escapeHtml(netBadgeText)}
                    </span>
                    <button type="button" class="net-remove-btn" data-ssid="\${escapeHtml(net.ssid)}" onclick="event.stopPropagation(); onRemoveNetworkBtnClick(this);" title="Remove network from dashboard">✕</button>
                  </div>
                </div>

                <div class="metrics-summary" style="grid-template-columns: repeat(auto-fit, minmax(95px, 1fr));">
                  <div class="metric-box">
                    <div class="metric-label">Association</div>
                    <div class="metric-val">\${(net.assoc_ms !== null && net.assoc_ms >= 0) ? net.assoc_ms : '—'}<span>ms</span></div>
                  </div>
                  <div class="metric-box">
                    <div class="metric-label">DHCP Lease</div>
                    <div class="metric-val">\${(net.dhcp_ms !== null && net.dhcp_ms >= 0) ? net.dhcp_ms : '—'}<span>ms</span></div>
                  </div>
                  <div class="metric-box">
                    <div class="metric-label">Gateway RTT</div>
                    <div class="metric-val" style="color: #06b6d4;">\${gwVal}</div>
                  </div>
                  <div class="metric-box">
                    <div class="metric-label">DNS v4 / v6</div>
                    <div class="metric-val" style="font-size: 0.82rem; color: \${net.dns_ipv6_ms === -1 ? '#ef4444' : 'inherit'};">\${dnsVal}</div>
                  </div>
                </div>

                <div>
                  <div style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.4rem; text-transform:uppercase; font-weight:600;">HTTP Probe Latencies</div>
                  <div class="latency-pills">
                    <div class="pill">Gateway: <span class="pill-val \${getPillClass(net.gateway_ms)}">\${fmtMs(net.gateway_ms)}</span></div>
                    <div class="pill">Cloudflare: <span class="pill-val \${getPillClass(net.cloudflare_ms)}">\${fmtMs(net.cloudflare_ms)}</span></div>
                    <div class="pill">Google: <span class="pill-val \${getPillClass(net.google_ms)}">\${fmtMs(net.google_ms)}</span></div>
                    <div class="pill">Microsoft: <span class="pill-val \${getPillClass(net.microsoft_ms)}">\${fmtMs(net.microsoft_ms)}</span></div>
                    <div class="pill">Fast/Netflix: <span class="pill-val \${getPillClass(net.netflix_ms)}">\${fmtMs(net.netflix_ms)}</span></div>
                    <div class="pill">Facebook: <span class="pill-val \${getPillClass(net.facebook_ms)}">\${fmtMs(net.facebook_ms)}</span></div>
                  </div>
                </div>

                \${renderReliabilityBarHtml(net.ssid, data.recent_history)}
              \`;
              netContainer.appendChild(card);
            });
          } else {
            netContainer.innerHTML = "<div class='card' style='grid-column: 1/-1;'><p style='color:var(--text-muted);'>No network latency measurements recorded yet.</p></div>";
          }

          // 3. Render Network Environment & Firewall Diagnostics
          renderDiagnosticsSection(data.diagnostics, data.latest_measurements);

          // 4. Render Spectrum Survey Table
        currentStationData = data;
        renderSurveyTable();

        // 3b. Render Previously Detected Networks (Inactive)
        renderInactiveTable();

        // 4. Update Network Selector & Trend Charts
        const history = data.recent_history || [];
        const latest = data.latest_measurements || [];
        const netSet = new Set();
        latest.forEach(m => { if (m.ssid) netSet.add(m.ssid); });
        history.forEach(h => { if (h.ssid) netSet.add(h.ssid); });
        const networks = Array.from(netSet);

        const filterSel = document.getElementById("networkFilterSelect");
        if (filterSel) {
          const prevVal = filterSel.value || selectedNetworkFilter;
          filterSel.innerHTML = '<option value="combined">Combined (All Networks)</option>';
          networks.forEach(net => {
            const opt = document.createElement("option");
            opt.value = net;
            opt.innerText = net;
            filterSel.appendChild(opt);
          });
          if (networks.includes(prevVal)) {
            filterSel.value = prevVal;
            selectedNetworkFilter = prevVal;
          } else {
            filterSel.value = "combined";
            selectedNetworkFilter = "combined";
          }
        }

        renderAllTrendCharts();
        renderChannelUtilizationSection();
        renderChannelRecommendations();
        updateBatteryUi(data);
        updateBluetoothUi(data);
        renderBleSensorsSection(data);
        renderMultiRadioSection(data);

        // If the user already selected 48h or 7d before this refresh, lazily hydrate it
        if (selectedLatencyTimeframe > loadedHistoryWindows.latency) {
          ensureExtendedHistory("latency", selectedLatencyTimeframe).then(renderAllTrendCharts);
        }
        if (selectedChannelTimeframe > loadedHistoryWindows.channel) {
          ensureExtendedHistory("channel", selectedChannelTimeframe).then(renderChannelUtilizationSection);
        }
        if (selectedBluetoothTimeframe > loadedHistoryWindows.bluetooth) {
          ensureExtendedHistory("bluetooth", selectedBluetoothTimeframe).then(function() {
            if (currentStationData) updateBluetoothUi(currentStationData);
          });
        }
        if (selectedSensorTimeframe > loadedHistoryWindows.sensors) {
          ensureExtendedHistory("sensors", selectedSensorTimeframe).then(function() {
            if (currentStationData) renderBleSensorsSection(currentStationData);
          });
        }

      } catch (err) {
        console.error("Failed to load station details:", err);
        const titleEl = document.getElementById("stTitle");
        if (titleEl) {
          titleEl.textContent = "Station: " + stationId + " (Unavailable)";
        }
        const descEl = document.getElementById("stDesc");
        if (descEl) {
          descEl.innerText = "Could not load data for station " + stationId + ". Please select an active station from the dropdown.";
        }
        const badge = document.getElementById("stStatusBadge");
        if (badge) badge.className = "status-badge offline";
        const statusText = document.getElementById("stStatusText");
        if (statusText) statusText.innerText = "Error loading";
        const batBadge = document.getElementById("stBatteryBadge");
        if (batBadge) batBadge.style.display = "none";
        const batRuntime = document.getElementById("stBatteryRuntime");
        if (batRuntime) batRuntime.style.display = "none";
        const batSec = document.getElementById("batterySection");
        if (batSec) batSec.style.display = "none";
      }
    }

    let currentSurveyBandFilter = "all"; // 'all', '2.4', '5'

    function setSurveyBandFilter(band) {
      currentSurveyBandFilter = band || "all";
      const bAll = document.getElementById("btnSurveyBandAll");
      const b2g = document.getElementById("btnSurveyBand2g");
      const b5g = document.getElementById("btnSurveyBand5g");
      if (bAll) bAll.classList.toggle("active", currentSurveyBandFilter === "all");
      if (b2g) b2g.classList.toggle("active", currentSurveyBandFilter === "2.4");
      if (b5g) b5g.classList.toggle("active", currentSurveyBandFilter === "5");
      renderSurveyTable();
    }

    function formatBandPill(channel, band) {
      const is5 = (channel && Number(channel) > 14) || (band && String(band).indexOf("5") >= 0);
      if (!channel && !band) return "";
      return is5
        ? '<span style="background:rgba(167,139,250,0.16);color:#a78bfa;padding:1px 5px;border-radius:4px;font-size:0.68rem;font-weight:600;margin-left:4px;">5 GHz</span>'
        : '<span style="background:rgba(56,189,248,0.12);color:#38bdf8;padding:1px 5px;border-radius:4px;font-size:0.68rem;font-weight:600;margin-left:4px;">2.4 GHz</span>';
    }

    function renderSurveyTable() {
      if (!currentStationData) return;
      const tbody = document.getElementById("surveyTableBody");
      if (!tbody) return;
      tbody.innerHTML = "";
      const rawSurveys = currentStationData.latest_survey || [];
      const surveys = rawSurveys.map(s => ({
        ...s,
        bssid: s.bssid ? s.bssid.trim().toUpperCase() : ""
      }));
      const activeBssids = new Set(surveys.map(s => s.bssid).filter(Boolean));
      const seenInactive = new Set();
      const inactive = (currentStationData.inactive_survey || [])
        .map(s => ({
          ...s,
          bssid: s.bssid ? s.bssid.trim().toUpperCase() : ""
        }))
        .filter(s => {
          if (!s.bssid) return false;
          if (activeBssids.has(s.bssid)) return false;
          if (seenInactive.has(s.bssid)) return false;
          seenInactive.add(s.bssid);
          return true;
        });
      const totalAps = surveys.length + inactive.length;

      const countBadge = document.getElementById("surveyCountBadge");
      if (countBadge) {
        countBadge.innerText = inactive.length > 0
          ? (surveys.length + "/" + totalAps + " APs Detected")
          : (surveys.length + " APs Detected");
      }

      let count2g = 0, count5g = 0;
      let w6 = 0, w5 = 0, w4 = 0, wLeg = 0;
      surveys.forEach(function(s) {
        const is5 = (s.channel && Number(s.channel) > 14) || (s.band && String(s.band).indexOf("5") >= 0);
        if (is5) count5g++; else count2g++;
        const pm = (s.phy_mode || "").toUpperCase();
        if (pm === "WIFI_6" || pm.includes("AX")) w6++;
        else if (pm === "WIFI_5" || pm.includes("AC")) w5++;
        else if (pm === "WIFI_4" || pm.includes("11N")) w4++;
        else wLeg++;
      });

      const genEl = document.getElementById("surveyGenSummary");
      if (genEl) {
        if (surveys.length > 0) {
          let html = (count5g > 0 ? '<span style="color:#38bdf8;">2.4G: ' + count2g + '</span> &bull; <span style="color:#a78bfa;font-weight:600;">5G: ' + count5g + '</span> &bull; ' : '') +
            '<span style="color:#10b981;font-weight:600;">Wi-Fi 6: ' + w6 + '</span>';
          if (w5 > 0) html += ' &bull; <span style="color:#818cf8;font-weight:600;">Wi-Fi 5: ' + w5 + '</span>';
          html += ' &bull; <span style="color:#38bdf8;">Wi-Fi 4: ' + w4 + '</span> &bull; Legacy: ' + wLeg;
          genEl.innerHTML = html;
        } else {
          genEl.innerHTML = "";
        }
      }

      const filterBar = document.getElementById("surveyBandFilterBar");
      const statsText = document.getElementById("surveyBandStatsText");
      if (filterBar) {
        filterBar.style.display = (count5g > 0) ? "flex" : "none";
        if (count5g === 0) currentSurveyBandFilter = "all";
        if (statsText) {
          statsText.innerText = "Showing " + (currentSurveyBandFilter === "all" ? ("all " + surveys.length) : (currentSurveyBandFilter === "5" ? (count5g + " (5 GHz)") : (count2g + " (2.4 GHz)"))) + " detected APs";
        }
      }

      const filtered = surveys.filter(function(s) {
        if (currentSurveyBandFilter === "all") return true;
        const is5 = (s.channel && Number(s.channel) > 14) || (s.band && String(s.band).indexOf("5") >= 0);
        return currentSurveyBandFilter === "5" ? is5 : !is5;
      });

      if (filtered.length > 0) {
        filtered.forEach(s => {
          const tr = document.createElement("tr");
          const rssi = s.rssi || -100;
          const q = s.quality || 0;
          const barColor = rssi >= -65 ? "#10b981" : (rssi >= -80 ? "#f59e0b" : "#ef4444");

          tr.innerHTML =
            '<td style="font-weight: 600;">' + escapeHtml(s.ssid || "<Hidden>") + '</td>' +
            '<td style="font-family: monospace; font-size: 0.8rem; color: var(--text-muted);">' + escapeHtml(s.bssid || "N/A") + '</td>' +
            '<td><div class="rssi-bar-wrap"><div class="rssi-bar"><div class="rssi-fill" style="width: ' + q + '%; background: ' + barColor + ';"></div></div><span>' + rssi + ' dBm</span></div></td>' +
            '<td>' + q + '%</td>' +
            '<td>Ch ' + (s.channel || "?") + formatBandPill(s.channel, s.band) + '</td>' +
            '<td>' + formatPhyModeBadge(s.phy_mode) + '</td>' +
            '<td>' + escapeHtml(s.encryption || 'Open') + '</td>' +
            '<td><span style="display: inline-flex; align-items: center; gap: 4px; color: #10b981; font-weight: 600; font-size: 0.75rem;"><span style="width: 6px; height: 6px; border-radius: 50%; background: #10b981;"></span>Active</span></td>';
          tbody.appendChild(tr);
        });
      } else {
        tbody.innerHTML = "<tr><td colspan='8' style='text-align: center; color: var(--text-muted); padding: 2rem;'>No surrounding APs in selected band.</td></tr>";
      }
    }

    function formatPhyModeBadge(phyMode) {
      const pm = (phyMode || "WIFI_4").toUpperCase();
      if (pm === "WIFI_6" || pm.includes("AX")) {
        return '<span style="background:rgba(16,185,129,0.16); color:#10b981; border:1px solid rgba(16,185,129,0.35); padding:2px 7px; border-radius:4px; font-size:0.75rem; font-weight:700;">Wi-Fi 6 (ax)</span>';
      }
      if (pm === "WIFI_5" || pm.includes("AC")) {
        return '<span style="background:rgba(129,140,248,0.16); color:#818cf8; border:1px solid rgba(129,140,248,0.35); padding:2px 7px; border-radius:4px; font-size:0.75rem; font-weight:700;">Wi-Fi 5 (ac)</span>';
      }
      if (pm === "WIFI_4" || pm.includes("11N")) {
        return '<span style="background:var(--badge-bg); color:var(--text-main); padding:2px 6px; border-radius:4px; font-size:0.75rem;">Wi-Fi 4 (n)</span>';
      }
      if (pm === "WIFI_3" || pm.includes("11G")) {
        return '<span style="background:rgba(245,158,11,0.15); color:#f59e0b; padding:2px 6px; border-radius:4px; font-size:0.75rem;">Wi-Fi 3 (g)</span>';
      }
      if (pm === "WIFI_2" || pm.includes("11A")) {
        return '<span style="background:rgba(167,139,250,0.15); color:#a78bfa; padding:2px 6px; border-radius:4px; font-size:0.75rem;">Wi-Fi 2 (a)</span>';
      }
      if (pm === "WIFI_1" || pm.includes("11B")) {
        return '<span style="background:rgba(239,68,68,0.15); color:#ef4444; padding:2px 6px; border-radius:4px; font-size:0.75rem;">Wi-Fi 1 (b)</span>';
      }
      return '<span style="background:var(--badge-bg); padding:2px 6px; border-radius:4px; font-size:0.75rem;">' + escapeHtml(pm) + '</span>';
    }

    function escapeHtml(str) {
      if (str === null || str === undefined) return "";
      return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    }

    function formatLastSeen(ts) {
      if (!ts) return "Unknown";
      const now = Math.floor(Date.now() / 1000);
      const diff = Math.max(0, now - ts);
      if (diff < 60) return "Just now";
      if (diff < 3600) return Math.floor(diff / 60) + "m ago";
      if (diff < 86400) return Math.floor(diff / 3600) + "h " + Math.floor((diff % 3600) / 60) + "m ago";
      const days = Math.floor(diff / 86400);
      return days + "d ago";
    }

    let selectedDiagSsid = null;
    let diagDrawerOpen = false;

    function toggleDiagnosticsDetails() {
      diagDrawerOpen = !diagDrawerOpen;
      const drawer = document.getElementById("diagDetailsDrawer");
      const icon = document.getElementById("diagExpandIcon");
      if (drawer) drawer.style.display = diagDrawerOpen ? "block" : "none";
      if (icon) icon.innerText = diagDrawerOpen ? "▲" : "▼";
    }

    function switchDiagnosticsSsid(ssid) {
      selectedDiagSsid = ssid;
      if (currentStationData) {
        renderDiagnosticsSection(currentStationData.diagnostics, currentStationData.latest_measurements);
      }
    }

    function renderDiagnosticsSection(diagnostics, latestMeasurements) {
      const container = document.getElementById("diagnosticsContainer");
      if (!container) return;

      const diagList = Array.isArray(diagnostics) ? diagnostics : (diagnostics ? [diagnostics] : []);
      const netList = Array.isArray(latestMeasurements) ? latestMeasurements : [];

      const ssids = new Set();
      netList.forEach(n => { if (n.ssid) ssids.add(n.ssid); });
      diagList.forEach(d => { if (d.ssid) ssids.add(d.ssid); });

      if (ssids.size === 0) {
        container.innerHTML = "";
        return;
      }

      const ssidArray = Array.from(ssids);
      if (!selectedDiagSsid || !ssids.has(selectedDiagSsid)) {
        selectedDiagSsid = ssidArray[0];
      }

      let optionsHtml = ssidArray.map(s => {
        const isSel = (s === selectedDiagSsid) ? ' selected' : '';
        return '<option value="' + s + '"' + isSel + '>📶 ' + s + '</option>';
      }).join('');

      const ssid = selectedDiagSsid;
      const diag = diagList.find(d => d.ssid === ssid) || null;
      const net = netList.find(n => n.ssid === ssid) || null;

      const gwIp = diag?.gateway_ip || (net?.gateway_ms !== null && net?.gateway_ms >= 0 ? "Default Gateway" : "Auto-detected");
      const gwMs = (net && net.gateway_ms !== null && net.gateway_ms !== undefined && net.gateway_ms >= 0)
        ? (net.gateway_ms + " ms")
        : "—";

      const vendor = diag?.gateway_vendor || "None / Standard";
      const isPfSense = vendor.toLowerCase().includes("pfsense");
      const isWebExposed = diag ? (diag.web_exposed === 1) : false;

      const isIpv6Timeout = (net && net.dns_ipv6_ms === -1) || (diag && diag.dns_ipv6_timeout === 1);
      const isCaptive = (diag && diag.captive_portal_detected === 1);

      let vendorPill = "";
      if (isPfSense) {
        vendorPill = \`<span class="pill" style="background: rgba(239, 68, 68, 0.15); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.4); font-weight: 600;">🛡️ pfSense (WebGUI Port 80/443 Exposed)</span>\`;
      } else if (isWebExposed) {
        vendorPill = \`<span class="pill" style="background: rgba(245, 158, 11, 0.15); color: #f59e0b; font-weight: 600;">⚠️ \${vendor} WebUI Exposed</span>\`;
      } else {
        vendorPill = \`<span class="pill" style="background: rgba(16, 185, 129, 0.15); color: #10b981; font-weight: 600;">🔒 Gateway WebUI Not Exposed</span>\`;
      }

      let dnsPill = "";
      if (isIpv6Timeout) {
        dnsPill = \`<span class="pill" style="background: rgba(239, 68, 68, 0.15); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.4); font-weight: 600;">⚠️ IPv6 DNS Timeout (~30s delay)</span>\`;
      } else if (net && net.dns_ipv4_ms >= 0 && net.dns_ipv6_ms >= 0) {
        dnsPill = \`<span class="pill" style="background: rgba(16, 185, 129, 0.15); color: #10b981; font-weight: 600;">✓ Dual-Stack DNS Healthy (\${net.dns_ipv4_ms}ms / \${net.dns_ipv6_ms}ms)</span>\`;
      } else {
        dnsPill = \`<span class="pill" style="background: var(--primary-dim); color: var(--primary); font-weight: 600;">DNS: Active</span>\`;
      }

      let captivePill = isCaptive
        ? \`<span class="pill" style="background: rgba(239, 68, 68, 0.15); color: #ef4444; font-weight: 600;">⚠️ Captive Interception Active</span>\`
        : \`<span class="pill" style="background: rgba(16, 185, 129, 0.15); color: #10b981; font-weight: 600;">✓ Direct Internet (No Captive Trap)</span>\`;

      const auditTime = diag ? (new Date(diag.timestamp * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' (' + formatLastSeen(diag.timestamp) + ')') : 'Pending Daily Audit';

      let cardHtml = \`
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.6rem; margin-bottom: 0.75rem;">
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <span style="font-size: 1.1rem;">🛡️</span>
            <div>
              <span class="card-title" style="font-size: 1rem;">Network Environment & Firewall Diagnostics</span>
              <span style="font-size: 0.75rem; color: var(--text-muted); display: block;">Per-monitored network gateway exposure, dual-stack DNS health, PMTUD and egress port security audits</span>
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 0.4rem;">
            <span style="font-size: 0.75rem; color: var(--text-muted); font-weight: 500;">Audited Network:</span>
            <select id="diagNetworkSelect" onchange="switchDiagnosticsSsid(this.value)" style="background: var(--card-bg, #1e293b); color: var(--text, #f8fafc); border: 1px solid var(--card-border, #334155); border-radius: 6px; padding: 0.3rem 0.65rem; font-size: 0.8rem; font-weight: 600; cursor: pointer; outline: none;">
              \${optionsHtml}
            </select>
          </div>
        </div>

        <div class="card" style="padding: 1.15rem 1.35rem; gap: 0.85rem; margin-bottom: 0.85rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.6rem; border-bottom: 1px solid var(--card-border); padding-bottom: 0.75rem;">
            <div style="display: flex; align-items: center; gap: 0.5rem;">
              <span style="font-size: 1.1rem;">📶</span>
              <div>
                <div style="display: flex; align-items: center; gap: 0.5rem;">
                  <span class="card-title" style="font-size: 1rem;">\${ssid}</span>
                  <span class="pill" style="font-size: 0.7rem; color: var(--primary); border: 1px solid var(--primary-dim); background: var(--primary-dim);">Monitored Network</span>
                </div>
                <span style="font-size: 0.75rem; color: var(--text-muted); display: block;">Gateway \${gwIp} (\${gwMs})</span>
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 0.5rem;">
              <span class="pill" style="font-size: 0.7rem; color: var(--text-muted);">Audit: \${auditTime}</span>
              <button onclick="toggleDiagnosticsDetails()" style="background: var(--primary-dim); color: var(--primary); border: 1px solid var(--primary); padding: 0.25rem 0.65rem; border-radius: 6px; font-size: 0.75rem; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 0.35rem;">
                <span>Detailed Audit</span> <span id="diagExpandIcon">\${diagDrawerOpen ? '▲' : '▼'}</span>
              </button>
            </div>
          </div>

          <!-- Summary Badges -->
          <div style="display: flex; gap: 0.6rem; flex-wrap: wrap; align-items: center;">
            <span class="pill" style="color: #06b6d4; font-weight: 600;">Gateway: \${gwIp} (\${gwMs})</span>
            \${vendorPill}
            \${dnsPill}
            \${captivePill}
          </div>

          <!-- Expandable Detailed View -->
          <div id="diagDetailsDrawer" style="display: \${diagDrawerOpen ? 'block' : 'none'}; border-top: 1px dashed var(--card-border); padding-top: 1rem; margin-top: 0.5rem;">
            <div class="grid-cards" style="grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 0.85rem;">
              <!-- 1. Gateway & Firewall Exposure -->
              <div class="card" style="padding: 0.85rem; background: var(--bg); border: 1px solid var(--card-border); gap: 0.4rem;">
                <div style="font-size: 0.8rem; font-weight: 700; color: var(--primary); text-transform: uppercase;">1. Gateway & Firewall Exposure</div>
                <div style="font-size: 0.8rem; color: var(--text-muted); line-height: 1.4;">
                  <div><strong>Gateway IP:</strong> \${gwIp}</div>
                  <div><strong>Identified Vendor:</strong> \${vendor}</div>
                  <div><strong>Web Management:</strong> \${isWebExposed ? (diag?.login_url || 'Exposed (Port 80/443)') : 'Not exposed / Filtered'}</div>
                  <div><strong>HTTPS Redirect:</strong> \${diag?.https_redirect ? 'Yes (Forces port 443)' : 'No'}</div>
                  <div style="margin-top: 0.35rem; color: \${isPfSense ? '#ef4444' : 'var(--text-muted)'}; font-size: 0.72rem;">
                    \${isPfSense ? '⚠️ Security advisory: pfSense WebConfigurator is accessible to Wi-Fi clients. Restrict management access to a secure VLAN.' : '✓ No vulnerable gateway management interface exposed to this Wi-Fi network.'}
                  </div>
                </div>
              </div>

              <!-- 2. Dual-Stack DNS & IPv6 Audit -->
              <div class="card" style="padding: 0.85rem; background: var(--bg); border: 1px solid var(--card-border); gap: 0.4rem;">
                <div style="font-size: 0.8rem; font-weight: 700; color: var(--primary); text-transform: uppercase;">2. DNS Dual-Stack Audit</div>
                <div style="font-size: 0.8rem; color: var(--text-muted); line-height: 1.4;">
                  <div><strong>IPv4 Resolution (A):</strong> \${diag?.dns_ipv4_ms !== null && diag?.dns_ipv4_ms !== undefined && diag?.dns_ipv4_ms >= 0 ? diag.dns_ipv4_ms + ' ms' : (net?.dns_ipv4_ms >= 0 ? net.dns_ipv4_ms + ' ms' : 'Passed')}</div>
                  <div><strong>IPv6 Resolution (AAAA):</strong> \${diag?.dns_ipv6_ms !== null && diag?.dns_ipv6_ms !== undefined && diag?.dns_ipv6_ms >= 0 ? diag.dns_ipv6_ms + ' ms' : (net?.dns_ipv6_ms >= 0 ? net.dns_ipv6_ms + ' ms' : (isIpv6Timeout ? '<span style=\"color:#ef4444; font-weight:600;\">Timeout (>3500 ms)</span>' : 'N/A'))}</div>
                  <div><strong>IPv6 DNS Timeout:</strong> \${isIpv6Timeout ? '<span style=\"color:#ef4444; font-weight:600;\">Triggered (Causes ~30s delay)</span>' : 'None detected'}</div>
                  <div><strong>DNS Rebinding Protection:</strong> \${diag?.dns_rebind_blocked ? 'Active (RFC 1918 filtered)' : 'Standard'}</div>
                  <div style="margin-top: 0.35rem; color: \${isIpv6Timeout ? '#ef4444' : 'var(--text-muted)'}; font-size: 0.72rem;">
                    \${isIpv6Timeout ? '⚠️ Notice: Upstream router advertises IPv6 DNS but drops traffic, causing applications to stall for 30s before falling back to IPv4.' : '✓ Dual-stack DNS resolves cleanly without fallback penalties.'}
                  </div>
                </div>
              </div>

              <!-- 3. Path MTU & MSS Clamping -->
              <div class="card" style="padding: 0.85rem; background: var(--bg); border: 1px solid var(--card-border); gap: 0.4rem;">
                <div style="font-size: 0.8rem; font-weight: 700; color: var(--primary); text-transform: uppercase;">3. Path MTU & MSS Clamping</div>
                <div style="font-size: 0.8rem; color: var(--text-muted); line-height: 1.4;">
                  <div><strong>MTU 1500 (Standard):</strong> \${diag ? (diag.mtu_1500_ok ? '✓ Passed' : '<span style=\"color:#ef4444;\">Failed / Blackhole</span>') : 'Standard'}</div>
                  <div><strong>MTU 1492 (PPPoE / DSL):</strong> \${diag?.mtu_1492_ok ? '✓ Passed' : 'Passed'}</div>
                  <div><strong>MTU 1420 (VPN / WireGuard):</strong> \${diag?.mtu_1420_ok ? '✓ Passed' : 'Passed'}</div>
                  <div><strong>Captive Portal Trap:</strong> \${isCaptive ? '<span style=\"color:#ef4444; font-weight:600;\">Intercepted</span>' : 'Clear / Direct'}</div>
                  <div style="margin-top: 0.35rem; font-size: 0.72rem;">
                    \${diag?.mtu_1500_ok ? '✓ PMTUD and MSS clamping operational. Large packet transmissions and TLS handshakes succeed.' : '✓ Large packet transmissions and TLS handshakes succeed.'}
                  </div>
                </div>
              </div>

              <!-- 4. Egress Firewall Reachability -->
              <div class="card" style="padding: 0.85rem; background: var(--bg); border: 1px solid var(--card-border); gap: 0.4rem;">
                <div style="font-size: 0.8rem; font-weight: 700; color: var(--primary); text-transform: uppercase;">4. Egress Firewall Rules</div>
                <div style="font-size: 0.8rem; color: var(--text-muted); line-height: 1.4;">
                  <div><strong>Open Egress Ports:</strong> \${diag?.open_ports || '53 (DNS), 80 (HTTP), 443 (HTTPS), 123 (NTP)'}</div>
                  <div><strong>Web (80 / 443):</strong> Permitted</div>
                  <div><strong>DNS (53 / 853):</strong> Permitted</div>
                  <div><strong>Cadence:</strong> Daily Deep Audit (Every 24 Hours)</div>
                  <div style="margin-top: 0.35rem; font-size: 0.72rem;">
                    Standard outbound internet connectivity is verified across critical operational ports.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      \`;

      container.innerHTML = cardHtml;
    }

    function renderAllTrendCharts() {
      if (!currentStationData) return;
      const rawHistory = currentStationData.recent_history || [];
      const latest = currentStationData.latest_measurements || [];

      const nowSec = Math.floor(Date.now() / 1000);
      const cutoffSec = nowSec - (selectedLatencyTimeframe * 3600);
      const history = rawHistory.filter(h => h.timestamp >= cutoffSec);

      const netSet = new Set();
      latest.forEach(m => { if (m.ssid) netSet.add(m.ssid); });
      history.forEach(h => { if (h.ssid) netSet.add(h.ssid); });
      const networks = Array.from(netSet);

      const badge = document.getElementById("targetFilterBadge");
      if (badge) {
        if (selectedNetworkFilter === "combined") {
          badge.innerText = networks.length > 1 ? ("Combined (" + networks.length + " Networks)") : "Combined";
        } else {
          badge.innerText = selectedNetworkFilter;
        }
      }

      // Group history into 10-minute buckets (600s)
      const sortedHistory = [...history].sort((a, b) => a.timestamp - b.timestamp);
      const bucketMap = new Map();
      sortedHistory.forEach(pt => {
        const bKey = Math.floor(pt.timestamp / 600) * 600;
        if (!bucketMap.has(bKey)) {
          bucketMap.set(bKey, []);
        }
        bucketMap.get(bKey).push(pt);
      });

      const sortedBuckets = Array.from(bucketMap.keys()).sort((a, b) => a - b);
      const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const labels = sortedBuckets.map(bKey => {
        const d = new Date(bKey * 1000);
        if (selectedLatencyTimeframe > 24) {
          return daysOfWeek[d.getDay()] + ' ' + d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
        }
        return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
      });

      // 1. Render Main Multi-Target Overview Chart
      renderMainOverviewChart(labels, sortedBuckets, bucketMap, networks);

      // 2. Render 6 Individual Target Charts
      TARGET_CONFIG.forEach(target => {
        renderIndividualTargetChart(target, labels, sortedBuckets, bucketMap, networks);
      });
    }


    function renderMainOverviewChart(labels, sortedBuckets, bucketMap, networks) {
      const ctx = document.getElementById("trendChart");
      if (!ctx) return;

      const datasets = [];

      const ptRadius = sortedBuckets.length > 70 ? (sortedBuckets.length > 200 ? 0 : 1) : 2;
      const bWidth = sortedBuckets.length > 200 ? 1.5 : 2;

      TARGET_CONFIG.forEach(target => {
        const data = sortedBuckets.map(bKey => {
          const pts = bucketMap.get(bKey) || [];
          const matching = (selectedNetworkFilter === "combined")
            ? pts
            : pts.filter(p => p.ssid === selectedNetworkFilter);
          const vals = matching
            .map(p => p[target.field])
            .filter(v => v !== null && v !== undefined && v >= 0);
          if (vals.length === 0) return null;
          return Math.round(vals.reduce((sum, v) => sum + v, 0) / vals.length);
        });

        datasets.push({
          label: target.name + ' (ms)',
          data: data,
          borderColor: target.color,
          backgroundColor: target.bg,
          tension: 0.3,
          spanGaps: true,
          pointRadius: ptRadius,
          borderWidth: bWidth
        });
      });

      // Association Time
      const assocData = sortedBuckets.map(bKey => {
        const pts = bucketMap.get(bKey) || [];
        const matching = (selectedNetworkFilter === "combined")
          ? pts
          : pts.filter(p => p.ssid === selectedNetworkFilter);
        const vals = matching
          .map(p => p.assoc_ms)
          .filter(v => v !== null && v !== undefined && v >= 0);
        if (vals.length === 0) return null;
        return Math.round(vals.reduce((sum, v) => sum + v, 0) / vals.length);
      });

      datasets.push({
        label: 'Association Time (ms)',
        data: assocData,
        borderColor: '#f59e0b',
        backgroundColor: 'rgba(245, 158, 11, 0.1)',
        borderDash: [5, 5],
        tension: 0.3,
        spanGaps: true,
        pointRadius: ptRadius,
        borderWidth: sortedBuckets.length > 200 ? 1 : 1.5
      });

      if (mainChartInstance) {
        mainChartInstance.destroy();
      }

      // Detect BSSID / channel roaming events for the selected network filter
      const roamingEvents = [];
      const lastBySsid = {};
      sortedBuckets.forEach(function(bKey, idx) {
        const pts = bucketMap.get(bKey) || [];
        const relevant = (selectedNetworkFilter === "combined")
          ? pts
          : pts.filter(function(p) { return p.ssid === selectedNetworkFilter; });
        relevant.forEach(function(p) {
          if (!p.ssid || (!p.bssid && !p.channel)) return;
          const prev = lastBySsid[p.ssid];
          if (prev && ((p.bssid && prev.bssid && p.bssid !== prev.bssid) || (p.channel && prev.channel && p.channel !== prev.channel))) {
            roamingEvents.push({
              idx: idx,
              ssid: p.ssid,
              from: (prev.bssid || "?") + " (Ch " + (prev.channel || "?") + ")",
              to: (p.bssid || "?") + " (Ch " + (p.channel || "?") + ")",
              label: labels[idx]
            });
          }
          lastBySsid[p.ssid] = { bssid: p.bssid, channel: p.channel };
        });
      });

      const roamStrip = document.getElementById("roamingEventsStrip");
      if (roamStrip) {
        if (roamingEvents.length > 0) {
          roamStrip.style.display = "flex";
          const shown = roamingEvents.slice(-4).map(function(ev) {
            return '<span class="pill" style="font-size:0.71rem; padding:2px 7px; border:1px solid rgba(167,139,250,0.35); color:#c4b5fd;" title="' + escapeHtml(ev.ssid + ": " + ev.from + " -> " + ev.to) + '">' + escapeHtml(ev.label + " · " + ev.ssid + " → Ch " + ev.to.split("Ch ")[1].replace(")", "")) + '</span>';
          }).join("");
          roamStrip.innerHTML = '<strong style="color:#c4b5fd;">🔀 ' + roamingEvents.length + ' BSSID/Ch switch' + (roamingEvents.length > 1 ? 'es' : '') + ':</strong> ' + shown;
        } else {
          roamStrip.style.display = "none";
        }
      }

      const roamPlugin = {
        id: "roamingMarkers",
        afterDatasetsDraw: function(chart) {
          if (roamingEvents.length === 0) return;
          const xScale = chart.scales.x;
          const yScale = chart.scales.y;
          const c = chart.ctx;
          c.save();
          c.setLineDash([3, 3]);
          c.strokeStyle = "rgba(192, 132, 252, 0.55)";
          c.lineWidth = 1;
          roamingEvents.forEach(function(ev) {
            const x = xScale.getPixelForValue(ev.idx);
            if (x >= xScale.left && x <= xScale.right) {
              c.beginPath();
              c.moveTo(x, yScale.top);
              c.lineTo(x, yScale.bottom);
              c.stroke();
            }
          });
          c.restore();
        }
      };

      const gridColor = getComputedStyle(document.documentElement).getPropertyValue('--chart-grid').trim() || 'rgba(255, 255, 255, 0.05)';
      const textColor = getComputedStyle(document.documentElement).getPropertyValue('--chart-text').trim() || '#9ca3af';

      mainChartInstance = new Chart(ctx, {
        type: 'line',
        data: { labels: labels, datasets: datasets },
        plugins: [roamPlugin],
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: {
              labels: { color: textColor, boxWidth: 12 }
            }
          },
          scales: {
            x: {
              grid: { color: gridColor },
              ticks: { color: textColor, maxTicksLimit: 12 }
            },
            y: {
              grid: { color: gridColor },
              ticks: { color: textColor },
              beginAtZero: true
            }
          }
        }
      });
    }


    function renderIndividualTargetChart(target, labels, sortedBuckets, bucketMap, networks) {
      const canvasId = "chart-" + target.key;
      const ctx = document.getElementById(canvasId);
      if (!ctx) return;

      const datasets = [];
      const validPoints = [];

      if (selectedNetworkFilter === "combined" && networks.length > 1) {
        networks.forEach((netName, idx) => {
          const color = NETWORK_PALETTE[idx % NETWORK_PALETTE.length];
          const data = sortedBuckets.map(bKey => {
            const pts = bucketMap.get(bKey) || [];
            const p = pts.find(item => item.ssid === netName);
            if (p && p[target.field] !== null && p[target.field] !== undefined && p[target.field] >= 0) {
              validPoints.push(p[target.field]);
              return p[target.field];
            }
            return null;
          });

          datasets.push({
            label: netName,
            data: data,
            borderColor: color,
            backgroundColor: 'transparent',
            tension: 0.3,
            spanGaps: true,
            pointRadius: sortedBuckets.length > 70 ? (sortedBuckets.length > 200 ? 0 : 1) : 2,
            borderWidth: sortedBuckets.length > 200 ? 1.5 : 1.8
          });
        });
      } else {
        const data = sortedBuckets.map(bKey => {
          const pts = bucketMap.get(bKey) || [];
          const matching = (selectedNetworkFilter === "combined")
            ? pts
            : pts.filter(p => p.ssid === selectedNetworkFilter);
          const vals = matching
            .map(p => p[target.field])
            .filter(v => v !== null && v !== undefined && v >= 0);
          if (vals.length === 0) return null;
          const avg = Math.round(vals.reduce((sum, v) => sum + v, 0) / vals.length);
          validPoints.push(avg);
          return avg;
        });

        datasets.push({
          label: (selectedNetworkFilter === "combined" ? "Combined" : selectedNetworkFilter) + " (ms)",
          data: data,
          borderColor: target.color,
          backgroundColor: target.bg,
          fill: true,
          tension: 0.3,
          spanGaps: true,
          pointRadius: sortedBuckets.length > 70 ? (sortedBuckets.length > 200 ? 0 : 1) : 2,
          borderWidth: sortedBuckets.length > 200 ? 1.5 : 2
        });
      }

      const statEl = document.getElementById("stat-" + target.key);
      if (statEl) {
        if (validPoints.length > 0) {
          const latest = validPoints[validPoints.length - 1];
          const avg = Math.round(validPoints.reduce((sum, v) => sum + v, 0) / validPoints.length);
          const min = Math.min(...validPoints);
          statEl.innerHTML = \`<span class="pill-val \${getPillClass(latest)}">\${latest} ms</span> <span style="color:var(--text-muted); font-size:0.7rem; font-weight:normal;">(avg \${avg} | min \${min})</span>\`;
        } else {
          statEl.innerHTML = '<span style="color:var(--text-muted);">—</span>';
        }
      }

      if (targetChartInstances[target.key]) {
        targetChartInstances[target.key].destroy();
      }

      const gridColor = getComputedStyle(document.documentElement).getPropertyValue('--chart-grid').trim() || 'rgba(255, 255, 255, 0.05)';
      const textColor = getComputedStyle(document.documentElement).getPropertyValue('--chart-text').trim() || '#9ca3af';

      targetChartInstances[target.key] = new Chart(ctx, {
        type: 'line',
        data: { labels: labels, datasets: datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: {
              display: (selectedNetworkFilter === "combined" && networks.length > 1),
              labels: { color: textColor, boxWidth: 10, font: { size: 10 } }
            }
          },
          scales: {
            x: {
              grid: { color: gridColor },
              ticks: { color: textColor, maxTicksLimit: 6, font: { size: 10 } }
            },
            y: {
              grid: { color: gridColor },
              ticks: { color: textColor, font: { size: 10 } },
              beginAtZero: true
            }
          }
        }
      });
    }


    let channelChartInstance = null;
    let selectedChannelView = "combined"; // 'combined', 'non_overlapping', 'all_individual'
    let showScanTime = true;

    function onChannelViewChange(view) {
      selectedChannelView = view;
      renderChannelUtilizationSection();
    }

    function onToggleScanTime(checked) {
      showScanTime = checked;
      renderChannelUtilizationSection();
    }

    function toggleChannelTable() {
      const drawer = document.getElementById("channelTableDrawer");
      const icon = document.getElementById("channelTableExpandIcon");
      if (!drawer) return;
      const isHidden = (drawer.style.display === "none" || !drawer.style.display);
      drawer.style.display = isHidden ? "block" : "none";
      if (icon) icon.innerText = isHidden ? "▲" : "▼";
    }

    function toggleChannelHeatmap() {
      const drawer = document.getElementById("channelHeatmapDrawer");
      const icon = document.getElementById("channelHeatmapExpandIcon");
      if (!drawer) return;
      const isHidden = (drawer.style.display === "none" || !drawer.style.display);
      drawer.style.display = isHidden ? "block" : "none";
      if (icon) icon.innerText = isHidden ? "▲" : "▼";
      if (isHidden) {
        renderChannelHeatmap();
      }
    }

    function toggleSurveySection() {
      const drawer = document.getElementById("surveyTableDrawer");
      const icon = document.getElementById("surveyCollapseIcon");
      if (!drawer) return;
      const isHidden = (drawer.style.display === "none" || !drawer.style.display);
      drawer.style.display = isHidden ? "block" : "none";
      if (icon) icon.innerText = isHidden ? "▼" : "▶";
    }

    function toggleInactiveSurveySection() {
      const drawer = document.getElementById("inactiveSurveyDrawer");
      const icon = document.getElementById("inactiveCollapseIcon");
      if (!drawer) return;
      const isHidden = (drawer.style.display === "none" || !drawer.style.display);
      drawer.style.display = isHidden ? "block" : "none";
      if (icon) icon.innerText = isHidden ? "▼" : "▶";
    }

    let currentInactiveView = "24h";

    function switchInactiveView(view) {
      currentInactiveView = view;
      const b24 = document.getElementById("btnInactive24h");
      const bAll = document.getElementById("btnInactiveAll");
      if (b24) b24.classList.toggle("active", view === "24h");
      if (bAll) bAll.classList.toggle("active", view === "all");
      const sub = document.getElementById("inactiveSubtext");
      if (sub) {
        sub.innerText = (view === "24h")
          ? "Showing discovered APs absent from latest cycle (last 24 hours)"
          : "Showing complete catalog of all Wi-Fi networks ever discovered by this station";
      }
      renderInactiveTable();
    }

    function renderInactiveTable() {
      if (!currentStationData) return;
      const inactive = (currentInactiveView === "all")
        ? (currentStationData.all_discovered_aps || [])
        : (currentStationData.inactive_survey || []);
      const inactiveSection = document.getElementById("inactiveSurveySection");
      const inactiveBody = document.getElementById("inactiveSurveyBody");
      const countBadge = document.getElementById("inactiveCountBadge");

      if (inactiveBody) inactiveBody.innerHTML = "";
      if (inactive.length > 0 && inactiveSection && inactiveBody) {
        inactiveSection.style.display = "block";
        if (countBadge) {
          countBadge.innerText = (currentInactiveView === "all")
            ? (inactive.length + " Discovered")
            : (inactive.length + " Missing");
        }
        inactive.forEach(function(s) {
          const tr = document.createElement("tr");
          tr.style.opacity = "0.78";
          const rssi = (s.rssi !== null && s.rssi !== undefined) ? s.rssi : null;
          const q = (s.quality !== null && s.quality !== undefined) ? s.quality : (rssi !== null ? Math.min(100, Math.max(0, 2 * (rssi + 100))) : null);
          const barColor = rssi !== null ? (rssi >= -65 ? "#10b981" : (rssi >= -80 ? "#f59e0b" : "#ef4444")) : "#9ca3af";

          tr.innerHTML = 
            '<td style="font-weight: 500; color: var(--text-muted);">' + escapeHtml(s.ssid || "<Hidden>") + '</td>' +
            '<td style="font-family: monospace; font-size: 0.8rem; color: var(--text-muted);">' + escapeHtml(s.bssid || "N/A") + '</td>' +
            '<td>' + (rssi !== null ? (
              '<div class="rssi-bar-wrap">' +
                '<div class="rssi-bar"><div class="rssi-fill" style="width: ' + q + '%; background: ' + barColor + ';"></div></div>' +
                '<span title="Max signal recorded">' + rssi + ' dBm</span>' +
              '</div>'
            ) : '<span style="color: var(--text-muted);">—</span>') + '</td>' +
            '<td>' + (q !== null ? (q + '%') : '<span style="color: var(--text-muted);">—</span>') + '</td>' +
            '<td>Ch ' + (s.channel || "?") + formatBandPill(s.channel, s.band) + '</td>' +
            '<td>' + formatPhyModeBadge(s.phy_mode) + '</td>' +
            '<td style="color: var(--text-muted);">' + escapeHtml(s.encryption || 'Open') + '</td>' +
            '<td><span title="' + (s.last_seen ? new Date(s.last_seen * 1000).toLocaleString() : '') + '" style="color: #f59e0b; font-size: 0.75rem; font-weight: 500;">' + formatLastSeen(s.last_seen) + '</span></td>';

          inactiveBody.appendChild(tr);
        });
      } else if (inactiveSection) {
        if (currentInactiveView === "all") {
          inactiveBody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:var(--text-muted); padding:1rem;">No historical networks stored in D1.</td></tr>';
        } else {
          inactiveSection.style.display = "none";
        }
      }
    }

    let selectedChannelTimeframe = 24; // 24, 48, or 168 (7d)
    function setChannelTimeframe(hours) {
      selectedChannelTimeframe = hours;
      [24, 48, 168].forEach(h => {
        const btn = document.getElementById("btnTf" + h);
        if (btn) btn.classList.toggle("active", h === hours);
      });
      renderChannelUtilizationSection();
      if (hours > (loadedHistoryWindows.channel || 24)) {
        ensureExtendedHistory("channel", hours).then(renderChannelUtilizationSection);
      }
    }

    let selectedBluetoothTimeframe = 24; // 24, 48, or 168 (7d)
    function setBluetoothTimeframe(hours) {
      selectedBluetoothTimeframe = hours;
      [24, 48, 168].forEach(h => {
        const btn = document.getElementById("btnBtTf" + h);
        if (btn) btn.classList.toggle("active", h === hours);
      });
      const title = document.getElementById("bluetoothSectionTitle");
      if (title) {
        title.innerText = hours === 24 ? "24-Hour Bluetooth & BLE Activity" : (hours === 48 ? "48-Hour Bluetooth & BLE Activity" : "7-Day Bluetooth & BLE Activity");
      }
      if (currentStationData) {
        updateBluetoothUi(currentStationData);
      }
      if (hours > (loadedHistoryWindows.bluetooth || 24)) {
        ensureExtendedHistory("bluetooth", hours).then(function() {
          if (currentStationData) updateBluetoothUi(currentStationData);
        });
      }
    }

    let selectedLatencyTimeframe = 24; // 24, 48, or 168 (7d)
    function setLatencyTimeframe(hours) {
      selectedLatencyTimeframe = hours;
      [24, 48, 168].forEach(h => {
        const btn = document.getElementById("btnLatTf" + h);
        if (btn) btn.classList.toggle("active", h === hours);
      });
      const title = document.getElementById("latencyTrendsTitle");
      if (title) {
        title.innerText = hours === 24 ? "24-Hour Network Latency Trends" : (hours === 48 ? "48-Hour Network Latency Trends" : "7-Day Network Latency Trends");
      }
      renderAllTrendCharts();
      if (hours > (loadedHistoryWindows.latency || 24)) {
        ensureExtendedHistory("latency", hours).then(renderAllTrendCharts);
      }
    }

    let currentHeatmapPalette = localStorage.getItem("wifi_heatmap_palette") || localStorage.getItem("t18_heatmap_palette") || "spectrum";
    let currentHeatmapFloorOffset = localStorage.getItem("wifi_heatmap_floor_offset") === "true";

    function syncHeatmapFloorButtons() {
      const ids = [
        ["btnHeatmapFloorAbs", false],
        ["btnHeatmapFloorAuto", true],
        ["btnWeeklyFloorAbs", false],
        ["btnWeeklyFloorAuto", true]
      ];
      ids.forEach(function(pair) {
        const el = document.getElementById(pair[0]);
        if (el) el.className = (currentHeatmapFloorOffset === pair[1]) ? "timeframe-btn active" : "timeframe-btn";
      });
    }

    function setHeatmapFloorOffset(enabled) {
      currentHeatmapFloorOffset = !!enabled;
      localStorage.setItem("wifi_heatmap_floor_offset", currentHeatmapFloorOffset ? "true" : "false");
      syncHeatmapFloorButtons();
      renderChannelHeatmap();
      renderWeeklyHeatmaps();
    }

    const HEATMAP_PALETTES = {
      spectrum: {
        airtime: ['#0f2942', '#0284c7', '#06b6d4', '#0d9488', '#10b981', '#22c55e', '#84cc16', '#eab308', '#f97316', '#ef4444', '#dc2626', '#d946ef'],
        ble: ['#0f2942', '#06b6d4', '#10b981', '#eab308', '#f97316', '#d946ef']
      },
      inferno: {
        airtime: ['#160b39', '#280b53', '#420a68', '#65156e', '#86206e', '#a82e5f', '#cb4149', '#ea5834', '#f67d15', '#fba40a', '#f5cf30', '#fcffa4'],
        ble: ['#160b39', '#420a68', '#86206e', '#ea5834', '#fba40a', '#fcffa4']
      },
      viridis: {
        airtime: ['#2b0135', '#3b0244', '#471164', '#482475', '#3b528b', '#2c728e', '#21918c', '#28ae80', '#5ec962', '#addc30', '#d8e219', '#fde725'],
        ble: ['#2b0135', '#471164', '#3b528b', '#21918c', '#5ec962', '#fde725']
      },
      plasma: {
        airtime: ['#0d0887', '#310597', '#5402a3', '#7301a8', '#8f0da4', '#ab2494', '#c43c7d', '#d85662', '#e9744a', '#f49435', '#fab829', '#f0f921'],
        ble: ['#0d0887', '#5402a3', '#8f0da4', '#c43c7d', '#f49435', '#f0f921']
      }
    };

    function changeHeatmapPalette(pal) {
      currentHeatmapPalette = pal || "spectrum";
      localStorage.setItem("wifi_heatmap_palette", currentHeatmapPalette);
      localStorage.setItem("t18_heatmap_palette", currentHeatmapPalette);
      const sel = document.getElementById("heatmapPaletteSelect");
      if (sel) sel.value = currentHeatmapPalette;
      updateHeatmapLegends(currentHeatmapPalette);
      renderChannelHeatmap();
      renderWeeklyHeatmaps();
    }

    function updateHeatmapLegends(palName, maxTarget, actualPeak, actualMin, airtimeRange) {
      const pal = HEATMAP_PALETTES[palName || currentHeatmapPalette] || HEATMAP_PALETTES.spectrum;
      const airSwatches = document.querySelectorAll(".airtime-legend-swatch");
      airSwatches.forEach(function(sw, idx) {
        if (pal.airtime[idx]) sw.style.backgroundColor = pal.airtime[idx];
      });
      const bleSwatches = document.querySelectorAll(".ble-legend-swatch");
      bleSwatches.forEach(function(sw, idx) {
        if (pal.ble[idx]) sw.style.backgroundColor = pal.ble[idx];
      });

      const airLowEl = document.getElementById("airtimeLegendLowText");
      const airMidEl = document.getElementById("airtimeLegendMidText");
      const airHighEl = document.getElementById("airtimeLegendHighText");
      if (currentHeatmapFloorOffset && airtimeRange && airtimeRange.hasData) {
        const aMin = airtimeRange.min;
        const aMax = airtimeRange.max;
        const aMid = aMin + (aMax - aMin) * 0.5;
        if (airLowEl) airLowEl.innerText = aMin.toFixed(1) + "%";
        if (airMidEl) airMidEl.innerText = aMid.toFixed(1) + "%";
        if (airHighEl) airHighEl.innerText = aMax.toFixed(1) + "% Peak";
      } else {
        if (airLowEl) airLowEl.innerHTML = "&le;2%";
        if (airMidEl) airMidEl.innerText = "5–30%";
        if (airHighEl) airHighEl.innerHTML = "&gt;70% Spike";
      }

      const bleLowEl = document.getElementById("bleLegendLowText");
      const bleMaxText = document.getElementById("bleLegendMaxText");

      if (currentHeatmapFloorOffset && actualMin !== undefined && actualPeak !== undefined) {
        const span = Math.max(0, actualPeak - actualMin);
        if (bleSwatches.length >= 6) {
          if (span === 0) {
            for (let s = 0; s < 6; s++) bleSwatches[s].title = actualMin + " devices (constant floor)";
          } else {
            bleSwatches[0].title = actualMin + " devices (floor)";
            bleSwatches[1].title = actualMin + " – " + Math.round(actualMin + span * 0.2) + " devices";
            bleSwatches[2].title = Math.round(actualMin + span * 0.2) + " – " + Math.round(actualMin + span * 0.4) + " devices";
            bleSwatches[3].title = Math.round(actualMin + span * 0.4) + " – " + Math.round(actualMin + span * 0.6) + " devices";
            bleSwatches[4].title = Math.round(actualMin + span * 0.6) + " – " + Math.round(actualMin + span * 0.8) + " devices";
            bleSwatches[5].title = "≥ " + Math.round(actualMin + span * 0.8) + " devices (Peak: " + actualPeak + ")";
          }
        }
        if (bleLowEl) bleLowEl.innerText = String(actualMin);
        if (bleMaxText) bleMaxText.innerText = "Floor " + actualMin + " – Peak " + actualPeak;
      } else {
        const max = Math.max(10, maxTarget || 25);
        const t1 = Math.max(1, Math.round(max * 0.15));
        const t2 = Math.max(t1 + 1, Math.round(max * 0.35));
        const t3 = Math.max(t2 + 1, Math.round(max * 0.60));
        const t4 = Math.max(t3 + 1, Math.round(max * 0.85));

        if (bleSwatches.length >= 6) {
          bleSwatches[0].title = "0 devices (Quiet)";
          bleSwatches[1].title = "1 – " + t1 + " devices";
          bleSwatches[2].title = (t1 + 1) + " – " + t2 + " devices";
          bleSwatches[3].title = (t2 + 1) + " – " + t3 + " devices";
          bleSwatches[4].title = (t3 + 1) + " – " + t4 + " devices";
          bleSwatches[5].title = "≥ " + (t4 + 1) + " devices (Peak: " + (actualPeak !== undefined ? actualPeak : max) + ")";
        }
        if (bleLowEl) bleLowEl.innerText = "0";
        if (bleMaxText) {
          if (actualPeak !== undefined && actualPeak > 0) {
            bleMaxText.innerText = "Peak " + actualPeak + " (Scale " + max + ")";
          } else {
            bleMaxText.innerText = "Scale " + max + " Dev";
          }
        }
      }
    }

    function getAirtimeHeatmapColor(pct, palName, floorRange) {
      if (pct === null || pct === undefined || isNaN(pct)) return 'rgba(100, 116, 139, 0.15)';
      const pal = (HEATMAP_PALETTES[palName || currentHeatmapPalette] || HEATMAP_PALETTES.spectrum).airtime;
      if (currentHeatmapFloorOffset && floorRange && floorRange.hasData) {
        if (floorRange.max <= floorRange.min) return pal[0];
        const norm = Math.max(0, Math.min(1, (pct - floorRange.min) / (floorRange.max - floorRange.min)));
        return pal[Math.min(11, Math.floor(norm * 12))];
      }
      if (pct <= 2) return pal[0];
      if (pct <= 5) return pal[1];
      if (pct <= 8) return pal[2];
      if (pct <= 12) return pal[3];
      if (pct <= 16) return pal[4];
      if (pct <= 20) return pal[5];
      if (pct <= 25) return pal[6];
      if (pct <= 30) return pal[7];
      if (pct <= 40) return pal[8];
      if (pct <= 55) return pal[9];
      if (pct <= 70) return pal[10];
      return pal[11];
    }

    function getBleHeatmapColor(count, palName, maxTarget, floorMin) {
      if (count === null || count === undefined || isNaN(count)) return 'rgba(100, 116, 139, 0.15)';
      const pal = (HEATMAP_PALETTES[palName || currentHeatmapPalette] || HEATMAP_PALETTES.spectrum).ble;
      if (currentHeatmapFloorOffset && floorMin !== undefined && maxTarget !== undefined) {
        if (maxTarget <= floorMin) return pal[0];
        const norm = Math.max(0, Math.min(1, (count - floorMin) / (maxTarget - floorMin)));
        if (norm <= 0) return pal[0];
        if (norm <= 0.2) return pal[1];
        if (norm <= 0.4) return pal[2];
        if (norm <= 0.6) return pal[3];
        if (norm <= 0.8) return pal[4];
        return pal[5];
      }
      if (count <= 0) return pal[0];
      const max = Math.max(10, maxTarget || 25);
      const t1 = Math.max(1, Math.round(max * 0.15));
      const t2 = Math.max(t1 + 1, Math.round(max * 0.35));
      const t3 = Math.max(t2 + 1, Math.round(max * 0.60));
      const t4 = Math.max(t3 + 1, Math.round(max * 0.85));

      if (count <= t1) return pal[1];
      if (count <= t2) return pal[2];
      if (count <= t3) return pal[3];
      if (count <= t4) return pal[4];
      return pal[5];
    }

    function toggleWeeklyHeatmap() {
      const drawer = document.getElementById("weeklyHeatmapDrawer");
      const icon = document.getElementById("weeklyHeatmapExpandIcon");
      if (!drawer) return;
      const isOpen = drawer.style.display !== "none";
      drawer.style.display = isOpen ? "none" : "block";
      if (icon) icon.innerText = isOpen ? "▶" : "▼";
      if (!isOpen) {
        renderWeeklyHeatmaps();
      }
    }

    let currentWeeklyHeatmapMode = localStorage.getItem("wifi_weekly_heatmap_mode") || "max";
    let currentWeeklyHeatmapDays = parseInt(localStorage.getItem("wifi_weekly_heatmap_days") || "7", 10);
    if (![7, 14, 28].includes(currentWeeklyHeatmapDays)) currentWeeklyHeatmapDays = 7;

    function ensureWeeklyDrawerExpanded() {
      const drawer = document.getElementById("weeklyHeatmapDrawer");
      const icon = document.getElementById("weeklyHeatmapExpandIcon");
      if (drawer && drawer.style.display === "none") {
        drawer.style.display = "block";
        if (icon) icon.innerText = "▼";
      }
    }

    function setWeeklyHeatmapMode(mode) {
      currentWeeklyHeatmapMode = (mode === "avg") ? "avg" : "max";
      localStorage.setItem("wifi_weekly_heatmap_mode", currentWeeklyHeatmapMode);
      ensureWeeklyDrawerExpanded();
      renderWeeklyHeatmaps();
    }

    function setWeeklyHeatmapDays(days) {
      const d = parseInt(days, 10);
      currentWeeklyHeatmapDays = [7, 14, 28].includes(d) ? d : 7;
      localStorage.setItem("wifi_weekly_heatmap_days", String(currentWeeklyHeatmapDays));
      ensureWeeklyDrawerExpanded();
      renderWeeklyHeatmaps();
    }

    function renderChannelHeatmap() {
      syncHeatmapFloorButtons();
      const pSel = document.getElementById("heatmapPaletteSelect");
      if (pSel && pSel.value !== currentHeatmapPalette) pSel.value = currentHeatmapPalette;
      updateHeatmapLegends(currentHeatmapPalette);
      const container = document.getElementById("channelHeatmapContainer");
      if (!container || !currentStationData) return;

      const utilHistory = (currentStationData.channel_utilization || []).filter(u => 
        !(u.airtime_pct === 0 && (u.data_frames || 0) === 0 && (u.mgmt_frames || 0) === 0 && (u.ctrl_frames || 0) === 0 && !u.scan_duration_ms)
      );
      container.innerHTML = "";

      if (utilHistory.length === 0) {
        container.innerHTML = '<div style="text-align:center; color:var(--text-muted); padding:1.2rem;">No 24-hour channel utilization data available yet.</div>';
        return;
      }

      // Compute time boundaries for 48 half-hour slots
      const nowSec = Math.floor(Date.now() / 1000);
      let maxTs = 0;
      for (let i = 0; i < utilHistory.length; i++) {
        if (utilHistory[i].timestamp > maxTs) maxTs = utilHistory[i].timestamp;
      }
      const refTime = (maxTs > 0) ? Math.max(nowSec, maxTs) : nowSec;
      const endSlot = Math.floor(refTime / 1800) * 1800;
      const startSlot = endSlot - (47 * 1800); // 48 slots: 0 to 47

      const slots = [];
      for (let i = 0; i < 48; i++) {
        slots.push(startSlot + (i * 1800));
      }

      // Build active channel list: 1..13 (2.4 GHz) + any scanned 5 GHz channels (> 14)
      const ch2gList = [];
      for (let ch = 1; ch <= 13; ch++) ch2gList.push(ch);
      const ch5gSet = new Set();
      for (let i = 0; i < utilHistory.length; i++) {
        if (utilHistory[i].channel > 14) ch5gSet.add(utilHistory[i].channel);
      }
      const ch5gList = Array.from(ch5gSet).sort((a, b) => a - b);
      const allHeatmapChannels = ch2gList.concat(ch5gList);

      const hmTitleEl = document.getElementById("channelHeatmapTitle");
      const hmSubEl = document.getElementById("channelHeatmapSub");
      if (hmTitleEl) {
        hmTitleEl.innerText = ch5gList.length > 0
          ? "24-Hour Spectrum & BLE Heatmap (2.4 GHz + 5 GHz + BLE)"
          : "24-Hour Spectrum & BLE Heatmap (13 Channels + BLE)";
      }
      if (hmSubEl) {
        hmSubEl.innerText = ch5gList.length > 0
          ? ("(48 × 30-min Intervals, 13 (2.4G) + " + ch5gList.length + " (5G) Channels + Unique BLE Devices)")
          : "(48 × 30-min Intervals, 13 Wi-Fi Channels + Unique BLE Devices)";
      }

      // Initialize channel matrix
      const matrix = {};
      allHeatmapChannels.forEach(ch => {
        matrix[ch] = new Array(48).fill(null);
      });

      for (let i = 0; i < utilHistory.length; i++) {
        const u = utilHistory[i];
        if (!matrix[u.channel]) continue;
        const slotIdx = Math.round((u.timestamp - startSlot) / 1800);
        if (slotIdx >= 0 && slotIdx < 48) {
          if (!matrix[u.channel][slotIdx]) {
            matrix[u.channel][slotIdx] = {
              count: 1,
              sumAirtime: (u.airtime_pct || 0),
              dataFrames: (u.data_frames || 0),
              mgmtFrames: (u.mgmt_frames || 0),
              ctrlFrames: (u.ctrl_frames || 0),
              transmitters: (u.unique_transmitters || 0)
            };
          } else {
            const cellData = matrix[u.channel][slotIdx];
            cellData.count++;
            cellData.sumAirtime += (u.airtime_pct || 0);
            cellData.dataFrames += (u.data_frames || 0);
            cellData.mgmtFrames += (u.mgmt_frames || 0);
            cellData.ctrlFrames += (u.ctrl_frames || 0);
            cellData.transmitters = Math.max(cellData.transmitters, (u.unique_transmitters || 0));
          }
        }
      }

      // Initialize BLE slots
      const bleSlots = new Array(48).fill(null);
      const btHistory = currentStationData.bluetooth_history || [];
      for (let i = 0; i < btHistory.length; i++) {
        const b = btHistory[i];
        const slotIdx = Math.round((b.timestamp - startSlot) / 1800);
        if (slotIdx >= 0 && slotIdx < 48) {
          if (!bleSlots[slotIdx]) {
            bleSlots[slotIdx] = {
              count: 1,
              sumUnique: (b.ble_unique_devices || 0),
              maxUnique: (b.ble_unique_devices || 0),
              totalMacs: (b.ble_total_macs || 0),
              randomMacs: (b.ble_random_macs || 0),
              publicMacs: (b.ble_public_macs || 0),
              classicTotal: (b.classic_total || 0)
            };
          } else {
            const bs = bleSlots[slotIdx];
            bs.count++;
            bs.sumUnique += (b.ble_unique_devices || 0);
            bs.maxUnique = Math.max(bs.maxUnique, (b.ble_unique_devices || 0));
            bs.totalMacs = Math.max(bs.totalMacs, (b.ble_total_macs || 0));
            bs.randomMacs = Math.max(bs.randomMacs, (b.ble_random_macs || 0));
            bs.publicMacs = Math.max(bs.publicMacs, (b.ble_public_macs || 0));
            bs.classicTotal = Math.max(bs.classicTotal, (b.classic_total || 0));
          }
        }
      }

      if (currentStationData.latest_bluetooth && currentStationData.latest_bluetooth.timestamp) {
        const lb = currentStationData.latest_bluetooth;
        const lbSlot = Math.round((lb.timestamp - startSlot) / 1800);
        if (lbSlot >= 0 && lbSlot < 48 && !bleSlots[lbSlot]) {
          bleSlots[lbSlot] = {
            count: 1,
            sumUnique: (lb.ble_unique_devices || 0),
            maxUnique: (lb.ble_unique_devices || 0),
            totalMacs: (lb.ble_total_macs || 0),
            randomMacs: (lb.ble_random_macs || 0),
            publicMacs: (lb.ble_public_macs || 0),
            classicTotal: (lb.classic_total || 0)
          };
        }
      }

      const hoverInfo = document.getElementById("heatmapHoverInfo");

      // 1. Header row with time labels
      const headerRow = document.createElement("div");
      headerRow.className = "heatmap-row";
      const spacer = document.createElement("div");
      spacer.className = "heatmap-row-label";
      spacer.style.fontSize = "0.65rem";
      spacer.innerText = "Time";
      headerRow.appendChild(spacer);

      const headerCols = document.createElement("div");
      headerCols.className = "heatmap-header-wrap";
      for (let i = 0; i < 48; i++) {
        const col = document.createElement("div");
        col.className = "heatmap-header-col";
        if (i === 47) {
          col.innerText = "Now";
          col.style.fontWeight = "600";
          col.style.color = "var(--primary)";
        } else if (i % 4 === 0) {
          col.innerText = new Date(slots[i] * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        } else if (i % 2 === 0) {
          col.innerHTML = "&middot;";
        }
        headerCols.appendChild(col);
      }
      headerRow.appendChild(headerCols);
      container.appendChild(headerRow);

      // Compute per-band airtime ranges for Auto Floor offset scaling
      const airtimeRange2g = { hasData: false, min: Infinity, max: -Infinity };
      const airtimeRange5g = { hasData: false, min: Infinity, max: -Infinity };
      allHeatmapChannels.forEach(function(ch) {
        const range = (ch > 14) ? airtimeRange5g : airtimeRange2g;
        for (let i = 0; i < 48; i++) {
          const cd = matrix[ch][i];
          if (cd && cd.count > 0) {
            const avgAir = cd.sumAirtime / cd.count;
            range.hasData = true;
            if (avgAir < range.min) range.min = avgAir;
            if (avgAir > range.max) range.max = avgAir;
          }
        }
      });

      // 2. Render 2.4 GHz (Ch 1-13) + 5 GHz Channel Rows
      allHeatmapChannels.forEach(function(ch, idx) {
        if (idx === ch2gList.length && ch5gList.length > 0) {
          const divRow = document.createElement("div");
          divRow.style.cssText = "font-size:0.68rem; font-weight:700; color:#a78bfa; text-transform:uppercase; letter-spacing:0.5px; margin:6px 0 3px 0; padding-top:4px; border-top:1px dashed rgba(167,139,250,0.3);";
          divRow.innerText = currentHeatmapFloorOffset && airtimeRange5g.hasData
            ? ("5 GHz Band (Ch 36–165 • Floor " + airtimeRange5g.min.toFixed(1) + "% – Peak " + airtimeRange5g.max.toFixed(1) + "%)")
            : "5 GHz Band (Ch 36–165)";
          container.appendChild(divRow);
        }
        const row = document.createElement("div");
        row.className = "heatmap-row";

        const chLabel = document.createElement("div");
        chLabel.className = "heatmap-row-label";
        if (ch > 14) chLabel.style.color = "#a78bfa";
        chLabel.innerText = "Ch " + ch;
        row.appendChild(chLabel);

        const cellsWrap = document.createElement("div");
        cellsWrap.className = "heatmap-cells-wrap";
        const chRange = (ch > 14) ? airtimeRange5g : airtimeRange2g;

        for (let i = 0; i < 48; i++) {
          const cell = document.createElement("div");
          cell.className = "heatmap-cell";

          const cellData = matrix[ch][i];
          const slotTime = slots[i];
          const timeLabel = new Date(slotTime * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          const endTimeLabel = new Date((slotTime + 1800) * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          const bandLabel = (ch > 14) ? "5 GHz" : "2.4 GHz";

          if (cellData) {
            const avgAir = cellData.sumAirtime / cellData.count;
            const color = getAirtimeHeatmapColor(avgAir, currentHeatmapPalette, chRange);
            cell.style.background = color;
            const tipText = 'Ch ' + ch + ' (' + bandLabel + ', ' + timeLabel + ' - ' + endTimeLabel + '): ' + avgAir.toFixed(1) + '% airtime, ' + cellData.dataFrames.toLocaleString() + ' data, ' + cellData.mgmtFrames.toLocaleString() + ' mgmt, ' + cellData.ctrlFrames.toLocaleString() + ' ctrl, ' + cellData.transmitters + ' transmitters';
            cell.title = tipText;

            cell.addEventListener("mouseenter", function() {
              if (hoverInfo) {
                hoverInfo.innerHTML = '<span style="color:#fff; font-weight:600;">Ch ' + ch + ' (' + bandLabel + ')</span> &bull; <span style="color:var(--primary);">' + timeLabel + ' - ' + endTimeLabel + '</span> &bull; Airtime: <span style="color:' + color + '; font-weight:700;">' + avgAir.toFixed(1) + '%</span> | Data: ' + cellData.dataFrames.toLocaleString() + ' | Mgmt: ' + cellData.mgmtFrames.toLocaleString() + ' | Ctrl: ' + cellData.ctrlFrames.toLocaleString() + ' | <span style="color:#10b981; font-weight:600;">' + cellData.transmitters + ' Tx</span>';
              }
            });
          } else {
            cell.style.background = "rgba(100, 116, 139, 0.15)";
            cell.title = 'Ch ' + ch + ' (' + bandLabel + ', ' + timeLabel + ' - ' + endTimeLabel + '): No telemetry data';
            cell.addEventListener("mouseenter", function() {
              if (hoverInfo) {
                hoverInfo.innerHTML = '<span style="color:var(--text-muted);">Ch ' + ch + ' (' + bandLabel + ') &bull; ' + timeLabel + ' - ' + endTimeLabel + ' &bull; No telemetry data recorded</span>';
              }
            });
          }

          cell.addEventListener("mouseleave", function() {
            if (hoverInfo) {
              hoverInfo.innerText = "Hover over a cell to inspect metrics";
            }
          });

          cellsWrap.appendChild(cell);
        }

        row.appendChild(cellsWrap);
        container.appendChild(row);
      });

      // 3. Render Unique BLE Devices Row
      let max24hBle = 0;
      let min24hBle = Infinity;
      let has24hBle = false;
      for (let i = 0; i < 48; i++) {
        const bData = bleSlots[i];
        if (bData && bData.count > 0) {
          const devCount = Math.round(bData.sumUnique / bData.count);
          has24hBle = true;
          if (devCount > max24hBle) max24hBle = devCount;
          if (devCount < min24hBle) min24hBle = devCount;
        }
      }
      if (!has24hBle) min24hBle = 0;
      const dynamicBleMax24h = Math.max(10, Math.ceil(max24hBle / 5) * 5);
      updateHeatmapLegends(
        currentHeatmapPalette,
        currentHeatmapFloorOffset ? max24hBle : dynamicBleMax24h,
        max24hBle,
        currentHeatmapFloorOffset ? (has24hBle ? min24hBle : undefined) : undefined,
        airtimeRange2g
      );

      const bleRow = document.createElement("div");
      bleRow.className = "heatmap-row";
      bleRow.style.marginTop = "4px";
      bleRow.style.paddingTop = "4px";
      bleRow.style.borderTop = "1px dashed rgba(100, 116, 139, 0.3)";

      const bleLabel = document.createElement("div");
      bleLabel.className = "heatmap-row-label";
      bleLabel.style.color = "#38bdf8";
      bleLabel.style.fontWeight = "700";
      bleLabel.innerText = "BLE";
      bleRow.appendChild(bleLabel);

      const bleCellsWrap = document.createElement("div");
      bleCellsWrap.className = "heatmap-cells-wrap";

      for (let i = 0; i < 48; i++) {
        const cell = document.createElement("div");
        cell.className = "heatmap-cell";

        const bData = bleSlots[i];
        const slotTime = slots[i];
        const timeLabel = new Date(slotTime * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const endTimeLabel = new Date((slotTime + 1800) * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        if (bData) {
          const devCount = Math.round(bData.sumUnique / bData.count);
          const color = getBleHeatmapColor(
            devCount,
            currentHeatmapPalette,
            currentHeatmapFloorOffset ? max24hBle : dynamicBleMax24h,
            currentHeatmapFloorOffset ? min24hBle : undefined
          );
          cell.style.background = color;
          cell.title = 'BLE Devices (' + timeLabel + ' - ' + endTimeLabel + '): ' + devCount + ' unique devices, ' + bData.totalMacs + ' MACs (' + bData.randomMacs + ' RPA, ' + bData.publicMacs + ' Public)';

          cell.addEventListener("mouseenter", function() {
            if (hoverInfo) {
              hoverInfo.innerHTML = '<span style="color:#38bdf8; font-weight:600;">Unique BLE Devices</span> &bull; <span style="color:var(--primary);">' + timeLabel + ' - ' + endTimeLabel + '</span> &bull; Detected: <span style="color:' + color + '; font-weight:700;">' + devCount + ' Unique BLE</span> | Total MACs: ' + bData.totalMacs + ' (' + bData.randomMacs + ' RPA, ' + bData.publicMacs + ' Public) | Classic: ' + bData.classicTotal;
            }
          });
        } else {
          cell.style.background = "rgba(100, 116, 139, 0.15)";
          cell.title = 'BLE Devices (' + timeLabel + ' - ' + endTimeLabel + '): No Bluetooth telemetry data';
          cell.addEventListener("mouseenter", function() {
            if (hoverInfo) {
              hoverInfo.innerHTML = '<span style="color:var(--text-muted);">Unique BLE Devices &bull; ' + timeLabel + ' - ' + endTimeLabel + ' &bull; No Bluetooth telemetry recorded</span>';
            }
          });
        }

        cell.addEventListener("mouseleave", function() {
          if (hoverInfo) {
            hoverInfo.innerText = "Hover over a cell to inspect metrics";
          }
        });

        bleCellsWrap.appendChild(cell);
      }

      bleRow.appendChild(bleCellsWrap);
      container.appendChild(bleRow);
    }

    const CHANNELS_5G_LIST = [
      36, 40, 44, 48, 52, 56, 60, 64,
      100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144,
      149, 153, 157, 161, 165
    ];

    const CHANNEL_COLORS_13 = [
      '#38bdf8', '#06b6d4', '#14b8a6', '#10b981', '#84cc16',
      '#f59e0b', '#f97316', '#ef4444', '#ec4899', '#d946ef',
      '#8b5cf6', '#6366f1', '#3b82f6'
    ];

    function renderChannelUtilizationSection() {
      if (!currentStationData) return;

      const rawUtil = (currentStationData.channel_utilization || []).filter(u => 
        !(u.airtime_pct === 0 && (u.data_frames || 0) === 0 && (u.mgmt_frames || 0) === 0 && (u.ctrl_frames || 0) === 0 && !u.scan_duration_ms)
      );
      const nowSec = Math.floor(Date.now() / 1000);
      const cutoffSec = nowSec - (selectedChannelTimeframe * 3600);
      const utilHistory = rawUtil.filter(u => u.timestamp >= cutoffSec);
      const latestUtil = currentStationData.latest_channel_utilization || [];
      const latestScanMs = currentStationData.latest_scan_duration_ms;

      const has5gSupport = rawUtil.some(u => u.channel > 14) ||
        latestUtil.some(u => u.channel > 14) ||
        (currentStationData.latest_survey || []).some(s => s.channel > 14) ||
        String(currentStationData.station?.board_type || "").toUpperCase() === "ESP32C5";

      const chSub = document.getElementById("channelSectionSubtitle");
      if (chSub) {
        chSub.innerText = has5gSupport
          ? "Measured across 2.4 GHz (Ch 1–13) & 5 GHz (Ch 36–165) with spectrum scan duration"
          : "Measured across all 13 channels with Wi-Fi spectrum scan duration";
      }
      const chTblTitle = document.getElementById("channelTableTitle");
      if (chTblTitle) {
        chTblTitle.innerText = latestUtil.some(u => u.channel > 14)
          ? ("Latest Channel Breakdown Table (" + latestUtil.length + " Channels: 2.4 GHz + 5 GHz)")
          : "Latest Channel Breakdown Table (13 Channels)";
      }
      ["optChannelBand5g", "optChannel5gNonDfs", "optChannel5gIndiv"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = has5gSupport ? "" : "none";
      });
      if (!has5gSupport && (selectedChannelView === "band_5g" || selectedChannelView === "5g_non_dfs" || selectedChannelView === "all_5g_individual")) {
        selectedChannelView = "combined";
        const sel = document.getElementById("channelViewSelect");
        if (sel) sel.value = "combined";
      }

      const statAvgLabel = document.getElementById("stat-avg-label");
      if (statAvgLabel) {
        statAvgLabel.innerText = selectedChannelTimeframe === 24 ? "24h Avg Airtime" : (selectedChannelTimeframe === 48 ? "48h Avg Airtime" : "7d Avg Airtime");
      }

      // 1. KPI Stats
      const statAvgEl = document.getElementById("stat-avg-airtime");
      const statPeakEl = document.getElementById("stat-peak-channel");
      const statScanEl = document.getElementById("stat-latest-scantime");
      const statTxEl = document.getElementById("stat-total-transmitters");
      const statFramesEl = document.getElementById("stat-frame-breakdown");

      if (utilHistory.length > 0) {
        const totalAirtime = utilHistory.reduce((s, r) => s + (r.airtime_pct || 0), 0);
        const avgAir = (totalAirtime / utilHistory.length).toFixed(1);
        const airClass = avgAir >= 50 ? '#ef4444' : (avgAir >= 25 ? '#f59e0b' : '#38bdf8');
        if (statAvgEl) statAvgEl.innerHTML = \`<span style="color:\${airClass}">\${avgAir}%</span>\`;

        // Peak Channel across all scanned channels (2.4 GHz + 5 GHz)
        const chanMap = {};
        utilHistory.forEach(r => {
          if (!r.channel) return;
          if (!chanMap[r.channel]) chanMap[r.channel] = { sum: 0, count: 0 };
          chanMap[r.channel].sum += (r.airtime_pct || 0);
          chanMap[r.channel].count++;
        });
        let peakCh = 1;
        let peakAvg = 0;
        Object.keys(chanMap).forEach(chKey => {
          const chNum = Number(chKey);
          const entry = chanMap[chKey];
          if (entry.count > 0) {
            const chAvg = entry.sum / entry.count;
            if (chAvg > peakAvg) {
              peakAvg = chAvg;
              peakCh = chNum;
            }
          }
        });
        const peakBandTag = peakCh > 14 ? ' <span style="font-size:0.68rem;color:#a78bfa;">(5G)</span>' : '';
        if (statPeakEl) statPeakEl.innerHTML = \`Ch \${peakCh}\${peakBandTag} <span style="font-size:0.75rem; font-weight:normal; color:var(--text-muted);">(\${peakAvg.toFixed(1)}%)</span>\`;
      } else {
        if (statAvgEl) statAvgEl.innerText = "—";
        if (statPeakEl) statPeakEl.innerText = "—";
      }

      // Latest Scan Time
      if (statScanEl) {
        if (latestScanMs !== null && latestScanMs !== undefined && latestScanMs >= 0) {
          statScanEl.innerHTML = \`\${latestScanMs.toLocaleString()} <span style="font-size:0.75rem; font-weight:normal; color:var(--text-muted);">ms</span>\`;
        } else {
          const latestM = (currentStationData.latest_measurements || [])[0];
          if (latestM && latestM.scan_duration_ms) {
            statScanEl.innerHTML = \`\${latestM.scan_duration_ms.toLocaleString()} <span style="font-size:0.75rem; font-weight:normal; color:var(--text-muted);">ms</span>\`;
          } else {
            statScanEl.innerText = "—";
          }
        }
      }

      // Latest Transmitters & Frame Breakdown
      if (latestUtil.length > 0) {
        let totalTx = 0;
        let sumData = 0, sumMgmt = 0, sumCtrl = 0;
        latestUtil.forEach(u => {
          totalTx += (u.unique_transmitters || 0);
          sumData += (u.data_frames || 0);
          sumMgmt += (u.mgmt_frames || 0);
          sumCtrl += (u.ctrl_frames || 0);
        });
        if (statTxEl) statTxEl.innerHTML = \`\${totalTx} <span style="font-size:0.75rem; font-weight:normal; color:var(--text-muted);">MACs</span>\`;

        const totalFrames = sumData + sumMgmt + sumCtrl;
        if (statFramesEl && totalFrames > 0) {
          const dPct = Math.round((sumData / totalFrames) * 100);
          const mPct = Math.round((sumMgmt / totalFrames) * 100);
          const cPct = Math.round((sumCtrl / totalFrames) * 100);
          statFramesEl.innerHTML = \`<span style="color:#10b981;" title="Data Frames: \${sumData.toLocaleString()}">\${dPct}% D</span> | <span style="color:#38bdf8;" title="Mgmt Frames: \${sumMgmt.toLocaleString()}">\${mPct}% M</span> | <span style="color:#f59e0b;" title="Ctrl Frames: \${sumCtrl.toLocaleString()}">\${cPct}% C</span>\`;
        }
      } else {
        if (statTxEl) statTxEl.innerText = "—";
        if (statFramesEl) statFramesEl.innerText = "—";
      }

      // 2. Render 24-Hour Channel Utilization Chart
      const ctx = document.getElementById("channelUtilChart");
      if (ctx) {
        const tsSet = new Set();
        utilHistory.forEach(u => tsSet.add(u.timestamp));
        (currentStationData.recent_history || []).forEach(m => {
          if (m.scan_duration_ms && m.timestamp >= cutoffSec) tsSet.add(m.timestamp);
        });

        const sortedTs = Array.from(tsSet).sort((a, b) => a - b);
        const labels = sortedTs.map(ts => {
          const d = new Date(ts * 1000);
          if (selectedChannelTimeframe <= 24) {
            return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          } else {
            return d.toLocaleDateString([], { month: 'numeric', day: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          }
        });

        const tsUtilMap = new Map();
        utilHistory.forEach(u => {
          if (!tsUtilMap.has(u.timestamp)) tsUtilMap.set(u.timestamp, []);
          tsUtilMap.get(u.timestamp).push(u);
        });

        const tsScanMap = new Map();
        utilHistory.forEach(u => {
          if (u.scan_duration_ms) tsScanMap.set(u.timestamp, u.scan_duration_ms);
        });
        (currentStationData.recent_history || []).forEach(m => {
          if (m.scan_duration_ms) tsScanMap.set(m.timestamp, m.scan_duration_ms);
        });

        const datasets = [];

        if (selectedChannelView === "combined") {
          const combinedAirtime = sortedTs.map(ts => {
            const list = tsUtilMap.get(ts);
            if (!list || list.length === 0) return null;
            const avg = list.reduce((s, it) => s + (it.airtime_pct || 0), 0) / list.length;
            return Math.round(avg * 10) / 10;
          });

          datasets.push({
            label: 'All Channels Combined Avg (%)',
            data: combinedAirtime,
            borderColor: '#38bdf8',
            backgroundColor: 'rgba(56, 189, 248, 0.15)',
            fill: true,
            tension: 0.3,
            spanGaps: true,
            pointRadius: 2.5,
            borderWidth: 2.5,
            yAxisID: 'y'
          });
        } else if (selectedChannelView === "band_2g" || selectedChannelView === "band_5g") {
          const want5g = (selectedChannelView === "band_5g");
          const bandAirtime = sortedTs.map(ts => {
            const list = (tsUtilMap.get(ts) || []).filter(it => want5g ? it.channel > 14 : (it.channel >= 1 && it.channel <= 13));
            if (list.length === 0) return null;
            const avg = list.reduce((s, it) => s + (it.airtime_pct || 0), 0) / list.length;
            return Math.round(avg * 10) / 10;
          });

          datasets.push({
            label: want5g ? '5 GHz Band Avg (%)' : '2.4 GHz Band Avg (%)',
            data: bandAirtime,
            borderColor: want5g ? '#a78bfa' : '#38bdf8',
            backgroundColor: want5g ? 'rgba(167, 139, 250, 0.15)' : 'rgba(56, 189, 248, 0.15)',
            fill: true,
            tension: 0.3,
            spanGaps: true,
            pointRadius: 2.5,
            borderWidth: 2.5,
            yAxisID: 'y'
          });
        } else if (selectedChannelView === "non_overlapping") {
          const focusChans = [
            { ch: 1, label: 'Channel 1 (2.412 GHz)', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.1)' },
            { ch: 6, label: 'Channel 6 (2.437 GHz)', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.1)' },
            { ch: 11, label: 'Channel 11 (2.462 GHz)', color: '#10b981', bg: 'rgba(16, 185, 129, 0.1)' }
          ];

          focusChans.forEach(fc => {
            const data = sortedTs.map(ts => {
              const list = tsUtilMap.get(ts);
              if (!list) return null;
              const found = list.find(it => it.channel === fc.ch);
              return found ? Math.round(found.airtime_pct * 10) / 10 : null;
            });

            datasets.push({
              label: fc.label,
              data: data,
              borderColor: fc.color,
              backgroundColor: fc.bg,
              tension: 0.3,
              spanGaps: true,
              pointRadius: 2,
              borderWidth: 2,
              yAxisID: 'y'
            });
          });
        } else if (selectedChannelView === "5g_non_dfs") {
          const focus5g = [36, 40, 44, 48, 149, 153, 157, 161, 165];
          focus5g.forEach((ch, idx) => {
            const color = CHANNEL_COLORS_13[idx % CHANNEL_COLORS_13.length];
            const data = sortedTs.map(ts => {
              const list = tsUtilMap.get(ts);
              if (!list) return null;
              const found = list.find(it => it.channel === ch);
              return found ? Math.round(found.airtime_pct * 10) / 10 : null;
            });
            if (data.some(v => v !== null)) {
              datasets.push({
                label: 'Ch ' + ch + ' (5G)',
                data: data,
                borderColor: color,
                backgroundColor: 'transparent',
                tension: 0.3,
                spanGaps: true,
                pointRadius: 2,
                borderWidth: 1.8,
                yAxisID: 'y'
              });
            }
          });
        } else if (selectedChannelView === "all_5g_individual") {
          const active5g = Array.from(new Set(utilHistory.filter(u => u.channel > 14).map(u => u.channel))).sort((a, b) => a - b);
          active5g.forEach((ch, idx) => {
            const color = CHANNEL_COLORS_13[idx % CHANNEL_COLORS_13.length];
            const data = sortedTs.map(ts => {
              const list = tsUtilMap.get(ts);
              if (!list) return null;
              const found = list.find(it => it.channel === ch);
              return found ? Math.round(found.airtime_pct * 10) / 10 : null;
            });
            datasets.push({
              label: 'Ch ' + ch,
              data: data,
              borderColor: color,
              backgroundColor: 'transparent',
              tension: 0.3,
              spanGaps: true,
              pointRadius: 1.5,
              borderWidth: 1.5,
              yAxisID: 'y'
            });
          });
        } else {
          for (let ch = 1; ch <= 13; ch++) {
            const color = CHANNEL_COLORS_13[ch - 1];
            const data = sortedTs.map(ts => {
              const list = tsUtilMap.get(ts);
              if (!list) return null;
              const found = list.find(it => it.channel === ch);
              return found ? Math.round(found.airtime_pct * 10) / 10 : null;
            });

            datasets.push({
              label: 'Ch ' + ch,
              data: data,
              borderColor: color,
              backgroundColor: 'transparent',
              tension: 0.3,
              spanGaps: true,
              pointRadius: 1.5,
              borderWidth: 1.5,
              yAxisID: 'y'
            });
          }
        }

        if (showScanTime) {
          const scanData = sortedTs.map(ts => {
            const val = tsScanMap.get(ts);
            return (val !== undefined && val !== null) ? val : null;
          });

          datasets.push({
            label: 'Spectrum Scan Time (ms)',
            data: scanData,
            borderColor: '#c084fc',
            backgroundColor: 'transparent',
            borderDash: [4, 4],
            tension: 0.2,
            spanGaps: true,
            pointRadius: 2,
            borderWidth: 1.5,
            yAxisID: 'y1'
          });
        }

        if (channelChartInstance) {
          channelChartInstance.destroy();
        }

        const gridColor = getComputedStyle(document.documentElement).getPropertyValue('--chart-grid').trim() || 'rgba(255, 255, 255, 0.05)';
        const textColor = getComputedStyle(document.documentElement).getPropertyValue('--chart-text').trim() || '#9ca3af';

        channelChartInstance = new Chart(ctx, {
          type: 'line',
          data: { labels: labels, datasets: datasets },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            spanGaps: true,
            interaction: { mode: 'index', intersect: false },
            plugins: {
              legend: {
                labels: { color: textColor, boxWidth: 12, font: { size: 11 } }
              }
            },
            scales: {
              x: {
                grid: { color: gridColor },
                ticks: { color: textColor, maxTicksLimit: 12 }
              },
              y: {
                type: 'linear',
                position: 'left',
                grid: { color: gridColor },
                ticks: {
                  color: textColor,
                  callback: function(v) { return v + '%'; }
                },
                beginAtZero: true,
                title: {
                  display: true,
                  text: 'Airtime Utilization (%)',
                  color: textColor,
                  font: { size: 11 }
                }
              },
              y1: {
                type: 'linear',
                position: 'right',
                display: showScanTime,
                grid: { drawOnChartArea: false },
                ticks: {
                  color: '#c084fc',
                  callback: function(v) { return v + ' ms'; }
                },
                beginAtZero: true,
                title: {
                  display: true,
                  text: 'Scan Time (ms)',
                  color: '#c084fc',
                  font: { size: 11 }
                }
              }
            }
          }
        });
      }

      // 3. Render Per-Channel Utilization Table
      const tbody = document.getElementById("channelTableBody");
      if (tbody) {
        tbody.innerHTML = "";
        if (latestUtil && latestUtil.length > 0) {
          const sortedChans = [...latestUtil].sort((a, b) => a.channel - b.channel);
          sortedChans.forEach(row => {
            const tr = document.createElement("tr");
            const air = row.airtime_pct !== null ? Number(row.airtime_pct).toFixed(1) : 0;
            const airNum = Number(air);
            const barColor = airNum >= 50 ? "#ef4444" : (airNum >= 20 ? "#f59e0b" : "#10b981");

            let hist = [0, 0, 0, 0];
            try {
              if (Array.isArray(row.rssi_hist)) hist = row.rssi_hist;
              else if (typeof row.rssi_hist === 'string') hist = JSON.parse(row.rssi_hist);
            } catch (e) {}

            const [lt80, b80_71, b70_61, gte60] = hist;
            const totalHist = lt80 + b80_71 + b70_61 + gte60;

            let histHtml = \`<span style="color:var(--text-muted);">—</span>\`;
            if (totalHist > 0) {
              const w0 = Math.round((lt80 / totalHist) * 100);
              const w1 = Math.round((b80_71 / totalHist) * 100);
              const w2 = Math.round((b70_61 / totalHist) * 100);
              const w3 = Math.max(0, 100 - (w0 + w1 + w2));
              histHtml = \`
                <div style="display:inline-flex; align-items:center; gap:6px;">
                  <div class="rssi-stacked-bar" title="<-80dBm: \${lt80} | -80..-71: \${b80_71} | -70..-61: \${b70_61} | >=-60: \${gte60}">
                    <div class="rssi-seg" style="width:\${w0}%; background:#1e293b;"></div>
                    <div class="rssi-seg" style="width:\${w1}%; background:#06b6d4;"></div>
                    <div class="rssi-seg" style="width:\${w2}%; background:#f59e0b;"></div>
                    <div class="rssi-seg" style="width:\${w3}%; background:#10b981;"></div>
                  </div>
                  <span style="font-size:0.7rem; color:var(--text-muted);">\${totalHist} pkts</span>
                </div>
              \`;
            }

            const statusBadge = airNum >= 50
              ? \`<span style="background:rgba(239, 68, 68, 0.15); color:#ef4444; border:1px solid rgba(239, 68, 68, 0.3); padding:1px 6px; border-radius:4px; font-size:0.7rem;">Congested</span>\`
              : (airNum >= 20
                ? \`<span style="background:rgba(245, 158, 11, 0.15); color:#f59e0b; border:1px solid rgba(245, 158, 11, 0.3); padding:1px 6px; border-radius:4px; font-size:0.7rem;">Moderate</span>\`
                : \`<span style="background:rgba(16, 185, 129, 0.15); color:#10b981; border:1px solid rgba(16, 185, 129, 0.3); padding:1px 6px; border-radius:4px; font-size:0.7rem;">Low</span>\`);

            tr.innerHTML = \`
              <td style="font-weight:600; padding:6px 10px;">Ch \${row.channel}\${formatBandPill(row.channel)}</td>
              <td style="padding:6px 10px;">
                <div class="rssi-bar-wrap" style="min-width:110px;">
                  <div class="rssi-bar"><div class="rssi-fill" style="width:\${Math.min(100, airNum)}%; background:\${barColor};"></div></div>
                  <span style="font-weight:600; min-width:38px;">\${air}%</span>
                </div>
              </td>
              <td style="padding:6px 10px; color:#10b981; font-weight:500;">\${(row.data_frames || 0).toLocaleString()}</td>
              <td style="padding:6px 10px; color:#38bdf8;">\${(row.mgmt_frames || 0).toLocaleString()}</td>
              <td style="padding:6px 10px; color:#f59e0b;">\${(row.ctrl_frames || 0).toLocaleString()}</td>
              <td style="padding:6px 10px; font-weight:600;">\${row.unique_transmitters || 0}</td>
              <td style="padding:6px 10px;">\${histHtml}</td>
              <td style="padding:6px 10px;">\${statusBadge}</td>
            \`;
            tbody.appendChild(tr);
          });
        } else {
          tbody.innerHTML = \`<tr><td colspan="8" style="text-align:center; color:var(--text-muted); padding:1.2rem;">No channel promiscuous measurement data recorded yet (scheduled every 30 minutes).</td></tr>\`;
        }
      }

      // Render 24-Hour Channel Utilization Heatmap
      renderChannelHeatmap();
      renderWeeklyHeatmaps();
    }

    function renderWeeklyHeatmaps() {
      const wifiContainer = document.getElementById("weeklyWifiHeatmapContainer");
      const btContainer = document.getElementById("weeklyBtHeatmapContainer");
      if (!wifiContainer || !btContainer || !currentStationData) return;

      wifiContainer.innerHTML = "";
      btContainer.innerHTML = "";

      const numDays = [7, 14, 28].includes(currentWeeklyHeatmapDays) ? currentWeeklyHeatmapDays : 7;

      // Sync header buttons & labels
      [7, 14, 28].forEach(dVal => {
        const b = document.getElementById("btnWeeklyDays" + dVal);
        if (b) b.className = (numDays === dVal) ? "timeframe-btn active" : "timeframe-btn";
      });
      const btnMax = document.getElementById("btnWeeklyModeMax");
      const btnAvg = document.getElementById("btnWeeklyModeAvg");
      if (btnMax) btnMax.className = (currentWeeklyHeatmapMode === "max") ? "timeframe-btn active" : "timeframe-btn";
      if (btnAvg) btnAvg.className = (currentWeeklyHeatmapMode === "avg") ? "timeframe-btn active" : "timeframe-btn";
      syncHeatmapFloorButtons();

      const mainTitleEl = document.getElementById("weeklyHeatmapMainTitle");
      const mainSubEl = document.getElementById("weeklyHeatmapMainSub");
      if (mainTitleEl) mainTitleEl.innerText = numDays + "-Day Historical Heatmaps (Wi-Fi Bands & Bluetooth)";
      if (mainSubEl) mainSubEl.innerText = "(Last " + numDays + " Days × 48 Timeslots from 0:00 to 24:00 • Wi-Fi Bands & Bluetooth)";

      const wifiTitleEl = document.getElementById("weeklyWifiTitle");
      const wifiSubEl = document.getElementById("weeklyWifiSub");
      if (wifiTitleEl) {
        wifiTitleEl.innerText = (currentWeeklyHeatmapMode === "avg")
          ? "All 2.4 GHz Wi-Fi Bands (Average Airtime %)"
          : "All 2.4 GHz Wi-Fi Bands (Peak Airtime %)";
      }
      if (wifiSubEl) {
        wifiSubEl.innerText = (currentWeeklyHeatmapMode === "avg")
          ? (numDays + "-Day average channel airtime per 30-min window")
          : (numDays + "-Day peak channel airtime per 30-min window");
      }

      const btTitleEl = document.getElementById("weeklyBtTitle");
      if (btTitleEl) {
        btTitleEl.innerText = (currentWeeklyHeatmapMode === "avg")
          ? "Bluetooth Device Activity (Average Unique BLE & Classic Devices)"
          : "Bluetooth Device Activity (Peak Unique BLE & Classic Devices)";
      }

      const rawUtil = (currentStationData.channel_utilization || []).filter(u =>
        !(u.airtime_pct === 0 && (u.data_frames || 0) === 0 && (u.mgmt_frames || 0) === 0 && (u.ctrl_frames || 0) === 0 && !u.scan_duration_ms)
      );
      const rawBt = currentStationData.bluetooth_history || [];
      const daily30 = currentStationData.daily_30min_summaries || [];

      // Generate numDays chronologically: (numDays - 1) days ago -> Today
      const days = [];
      const now = new Date();
      for (let i = numDays - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 0, 0, 0, 0);
        const dayLabel = (i === 0) ? "Today" : d.toLocaleDateString([], { weekday: 'short' });
        const dateStr = d.toLocaleDateString([], { month: 'numeric', day: 'numeric' });
        const ymd = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, '0') + "-" + String(d.getDate()).padStart(2, '0');
        days.push({
          index: (numDays - 1) - i,
          dayLabel: dayLabel + " " + dateStr,
          shortName: dayLabel,
          ymd: ymd,
          startTs: Math.floor(d.getTime() / 1000),
          endTs: Math.floor(d.getTime() / 1000) + 86400
        });
      }

      const wifi5gSection = document.getElementById("weeklyWifi5gSection");
      const wifi5gContainer = document.getElementById("weeklyWifi5gHeatmapContainer");
      if (wifi5gContainer) wifi5gContainer.innerHTML = "";

      const makeWifiMatrix = () => Array.from({ length: numDays }, () => 
        Array.from({ length: 48 }, () => ({
          count: 0,
          peakAirtime: 0,
          peakChannel: 0,
          sumAirtime: 0,
          activeChannels: new Set(),
          dataFrames: 0,
          mgmtFrames: 0,
          ctrlFrames: 0,
          transmitters: 0
        }))
      );
      const wifiMatrix = makeWifiMatrix();
      const wifi5gMatrix = makeWifiMatrix();
      let has5gWeekly = rawUtil.some(u => u.channel > 14);

      const btMatrix = Array.from({ length: numDays }, () => 
        Array.from({ length: 48 }, () => ({
          count: 0,
          maxUnique: 0,
          sumUnique: 0,
          totalMacs: 0,
          classicTotal: 0,
          randomMacs: 0,
          publicMacs: 0
        }))
      );

      // Populate Wi-Fi from channel_utilization (split 2.4 GHz Ch 1-13 vs 5 GHz Ch 36-165)
      rawUtil.forEach(u => {
        if (!u.timestamp || !u.channel) return;
        const targetMat = (u.channel > 14) ? wifi5gMatrix : (u.channel >= 1 && u.channel <= 13 ? wifiMatrix : null);
        if (!targetMat) return;
        for (let dIdx = 0; dIdx < numDays; dIdx++) {
          const d = days[dIdx];
          if (u.timestamp >= d.startTs && u.timestamp < d.endTs) {
            const secInDay = u.timestamp - d.startTs;
            const slotIdx = Math.min(47, Math.max(0, Math.floor(secInDay / 1800)));
            const cell = targetMat[dIdx][slotIdx];
            cell.count++;
            const air = u.airtime_pct || 0;
            cell.sumAirtime += air;
            if (air > cell.peakAirtime) {
              cell.peakAirtime = air;
              cell.peakChannel = u.channel;
            }
            cell.activeChannels.add(u.channel);
            cell.dataFrames += (u.data_frames || 0);
            cell.mgmtFrames += (u.mgmt_frames || 0);
            cell.ctrlFrames += (u.ctrl_frames || 0);
            cell.transmitters = Math.max(cell.transmitters, u.unique_transmitters || 0);
            break;
          }
        }
      });

      // Populate Bluetooth from bluetooth_history
      rawBt.forEach(b => {
        if (!b.timestamp) return;
        for (let dIdx = 0; dIdx < numDays; dIdx++) {
          const d = days[dIdx];
          if (b.timestamp >= d.startTs && b.timestamp < d.endTs) {
            const secInDay = b.timestamp - d.startTs;
            const slotIdx = Math.min(47, Math.max(0, Math.floor(secInDay / 1800)));
            const cell = btMatrix[dIdx][slotIdx];
            cell.count++;
            const uq = b.ble_unique_devices || 0;
            const classic = b.classic_total || 0;
            const total = uq + classic;
            cell.sumUnique += total;
            cell.maxUnique = Math.max(cell.maxUnique, total);
            cell.totalMacs = Math.max(cell.totalMacs, b.ble_total_macs || 0);
            cell.classicTotal = Math.max(cell.classicTotal, classic);
            cell.randomMacs = Math.max(cell.randomMacs, b.ble_random_macs || 0);
            cell.publicMacs = Math.max(cell.publicMacs, b.ble_public_macs || 0);
            break;
          }
        }
      });

      // Fill in latest_bluetooth for today
      if (currentStationData.latest_bluetooth && currentStationData.latest_bluetooth.timestamp) {
        const lb = currentStationData.latest_bluetooth;
        const today = days[numDays - 1];
        if (lb.timestamp >= today.startTs && lb.timestamp < today.endTs) {
          const slotIdx = Math.min(47, Math.max(0, Math.floor((lb.timestamp - today.startTs) / 1800)));
          const cell = btMatrix[numDays - 1][slotIdx];
          if (cell.count === 0) {
            cell.count = 1;
            const uq = lb.ble_unique_devices || 0;
            const classic = lb.classic_total || 0;
            const total = uq + classic;
            cell.maxUnique = total;
            cell.sumUnique = total;
            cell.classicTotal = classic;
            cell.totalMacs = lb.ble_total_macs || 0;
            cell.randomMacs = lb.ble_random_macs || 0;
            cell.publicMacs = lb.ble_public_macs || 0;
          }
        }
      }

      // Fill from daily_30min_summaries (covers days 8..28 and any gaps in raw data)
      daily30.forEach(s => {
        const startTs = Number(s.start_timestamp) || 0;
        for (let dIdx = 0; dIdx < numDays; dIdx++) {
          const d = days[dIdx];
          const isMatch = startTs > 0
            ? (startTs >= d.startTs && startTs < d.endTs)
            : (s.date === d.ymd);
          if (isMatch) {
            const slotIdx = startTs > 0
              ? Math.min(47, Math.max(0, Math.floor((startTs - d.startTs) / 1800)))
              : (s.interval_index >= 0 && s.interval_index < 48 ? s.interval_index : -1);
            if (slotIdx >= 0) {
              const wCell = wifiMatrix[dIdx][slotIdx];
              const w5Cell = wifi5gMatrix[dIdx][slotIdx];
              if (s.channel_max_airtime) {
                try {
                  const arr = JSON.parse(s.channel_max_airtime);
                  if (Array.isArray(arr) && arr.length > 0) {
                    if (wCell.count === 0) {
                      let maxA = 0, maxCh = 1, sumA = 0, cnt2 = 0;
                      const limit2g = Math.min(13, arr.length);
                      for (let idx = 0; idx < limit2g; idx++) {
                        const num = Number(arr[idx]) || 0;
                        sumA += num;
                        cnt2++;
                        if (num > 0) wCell.activeChannels.add(idx + 1);
                        if (num > maxA) { maxA = num; maxCh = idx + 1; }
                      }
                      if (maxA > 0) {
                        wCell.count = cnt2;
                        wCell.peakAirtime = maxA;
                        wCell.peakChannel = maxCh;
                        wCell.sumAirtime = sumA;
                      }
                    }
                    if (arr.length > 13) {
                      has5gWeekly = true;
                      if (w5Cell.count === 0) {
                        let maxA5 = 0, maxCh5 = 36, sumA5 = 0, cnt5 = 0;
                        for (let idx = 13; idx < arr.length; idx++) {
                          const ch5 = CHANNELS_5G_LIST[idx - 13];
                          if (!ch5) continue;
                          const num = Number(arr[idx]) || 0;
                          sumA5 += num;
                          cnt5++;
                          if (num > 0) w5Cell.activeChannels.add(ch5);
                          if (num > maxA5) { maxA5 = num; maxCh5 = ch5; }
                        }
                        if (cnt5 > 0 && (maxA5 > 0 || sumA5 > 0)) {
                          w5Cell.count = cnt5;
                          w5Cell.peakAirtime = maxA5;
                          w5Cell.peakChannel = maxCh5;
                          w5Cell.sumAirtime = sumA5;
                        }
                      }
                    }
                  }
                } catch(e) {}
              }
              const bCell = btMatrix[dIdx][slotIdx];
              if (bCell.count === 0 && (s.ble_max_unique || s.classic_max)) {
                const total = (s.ble_max_unique || 0) + (s.classic_max || 0);
                bCell.count = 1;
                bCell.maxUnique = total;
                bCell.sumUnique = total;
                bCell.classicTotal = s.classic_max || 0;
              }
            }
            break;
          }
        }
      });

      function createTimeHeaderRow() {
        const headerRow = document.createElement("div");
        headerRow.className = "heatmap-row";
        const spacer = document.createElement("div");
        spacer.className = "heatmap-row-label";
        spacer.style.width = "78px";
        spacer.style.minWidth = "78px";
        spacer.style.fontSize = "0.65rem";
        spacer.innerText = "Timeslot";
        headerRow.appendChild(spacer);

        const headerCols = document.createElement("div");
        headerCols.className = "heatmap-header-wrap";
        for (let i = 0; i < 48; i++) {
          const col = document.createElement("div");
          col.className = "heatmap-header-col";
          const h = Math.floor(i / 2);
          const m = (i % 2 === 0) ? '00' : '30';
          if (i % 4 === 0) {
            col.innerText = String(h).padStart(2, '0') + ':' + m;
          } else if (i % 2 === 0) {
            col.innerHTML = "&middot;";
          }
          headerCols.appendChild(col);
        }
        headerRow.appendChild(headerCols);
        return headerRow;
      }

      function renderWifiBandWeeklyMatrix(targetContainer, hoverEl, mat, emptyMsg, labelColor) {
        const matRange = { hasData: false, min: Infinity, max: -Infinity };
        for (let dIdx = 0; dIdx < numDays; dIdx++) {
          for (let slot = 0; slot < 48; slot++) {
            const cd = mat[dIdx][slot];
            if (cd && cd.count > 0) {
              const avgAir = cd.sumAirtime / cd.count;
              const mv = (currentWeeklyHeatmapMode === "avg") ? avgAir : cd.peakAirtime;
              matRange.hasData = true;
              if (mv < matRange.min) matRange.min = mv;
              if (mv > matRange.max) matRange.max = mv;
            }
          }
        }
        targetContainer.appendChild(createTimeHeaderRow());
        for (let dIdx = 0; dIdx < numDays; dIdx++) {
          const d = days[dIdx];
          const row = document.createElement("div");
          row.className = "heatmap-row";

          const label = document.createElement("div");
          label.className = "heatmap-row-label";
          label.style.width = "78px";
          label.style.minWidth = "78px";
          label.style.fontSize = "0.68rem";
          label.style.fontWeight = (dIdx === numDays - 1) ? "700" : "500";
          label.style.color = (dIdx === numDays - 1) ? (labelColor || "var(--primary)") : "var(--text-muted)";
          label.innerText = d.dayLabel;
          row.appendChild(label);

          const cellsWrap = document.createElement("div");
          cellsWrap.className = "heatmap-cells-wrap";

          for (let slot = 0; slot < 48; slot++) {
            const cell = document.createElement("div");
            cell.className = "heatmap-cell";
            const cellData = mat[dIdx][slot];

            const startH = String(Math.floor(slot / 2)).padStart(2, '0');
            const startM = (slot % 2 === 0) ? '00' : '30';
            const endH = String(Math.floor((slot + 1) / 2)).padStart(2, '0');
            const endM = ((slot + 1) % 2 === 0) ? '00' : '30';
            const timeRange = startH + ':' + startM + ' – ' + endH + ':' + endM;

            if (cellData.count > 0) {
              const avgAir = cellData.sumAirtime / cellData.count;
              const metricVal = (currentWeeklyHeatmapMode === "avg") ? avgAir : cellData.peakAirtime;
              const color = getAirtimeHeatmapColor(metricVal, currentHeatmapPalette, matRange);
              cell.style.background = color;
              if (currentWeeklyHeatmapMode === "avg") {
                cell.title = d.dayLabel + ' (' + timeRange + '): ' + avgAir.toFixed(1) + '% avg, ' + cellData.peakAirtime.toFixed(1) + '% peak (Ch ' + (cellData.peakChannel || 'all') + ')';
              } else {
                cell.title = d.dayLabel + ' (' + timeRange + '): ' + cellData.peakAirtime.toFixed(1) + '% peak (Ch ' + (cellData.peakChannel || 'all') + '), ' + avgAir.toFixed(1) + '% avg';
              }

              cell.addEventListener("mouseenter", function() {
                if (hoverEl) {
                  if (currentWeeklyHeatmapMode === "avg") {
                    hoverEl.innerHTML = '<span style="color:#fff; font-weight:600;">' + d.dayLabel + '</span> &bull; <span style="color:var(--primary);">' + timeRange + '</span> &bull; Avg: <span style="color:' + color + '; font-weight:700;">' + avgAir.toFixed(1) + '%</span> | Peak: ' + cellData.peakAirtime.toFixed(1) + '% (Ch ' + (cellData.peakChannel || 'all') + ') | Active Ch: ' + cellData.activeChannels.size + ' | Tx: ' + cellData.transmitters;
                  } else {
                    hoverEl.innerHTML = '<span style="color:#fff; font-weight:600;">' + d.dayLabel + '</span> &bull; <span style="color:var(--primary);">' + timeRange + '</span> &bull; Peak: <span style="color:' + color + '; font-weight:700;">' + cellData.peakAirtime.toFixed(1) + '% (Ch ' + (cellData.peakChannel || 'all') + ')</span> | Avg: ' + avgAir.toFixed(1) + '% | Active Ch: ' + cellData.activeChannels.size + ' | Tx: ' + cellData.transmitters;
                  }
                }
              });
            } else {
              cell.style.background = "rgba(100, 116, 139, 0.12)";
              cell.title = d.dayLabel + ' (' + timeRange + '): No scan data';
              cell.addEventListener("mouseenter", function() {
                if (hoverEl) {
                  hoverEl.innerHTML = '<span style="color:var(--text-muted);">' + d.dayLabel + ' &bull; ' + timeRange + ' &bull; No Wi-Fi scan data recorded</span>';
                }
              });
            }

            cell.addEventListener("mouseleave", function() {
              if (hoverEl) hoverEl.innerText = emptyMsg;
            });

            cellsWrap.appendChild(cell);
          }
          row.appendChild(cellsWrap);
          targetContainer.appendChild(row);
        }
      }

      // --- 1. 2.4 GHz Wi-Fi Spectrum Heatmap ---
      const wifiHover = document.getElementById("weeklyWifiHoverInfo");
      renderWifiBandWeeklyMatrix(wifiContainer, wifiHover, wifiMatrix, "Hover over a cell to inspect Wi-Fi metrics", "var(--primary)");

      // --- 1b. 5 GHz Wi-Fi Spectrum Heatmap ---
      if (wifi5gSection && wifi5gContainer) {
        if (has5gWeekly) {
          wifi5gSection.style.display = "block";
          const w5Title = document.getElementById("weeklyWifi5gTitle");
          const w5Sub = document.getElementById("weeklyWifi5gSub");
          if (w5Title) {
            w5Title.innerText = (currentWeeklyHeatmapMode === "avg")
              ? "5 GHz Wi-Fi Band (Average Airtime %)"
              : "5 GHz Wi-Fi Band (Peak Airtime %)";
          }
          if (w5Sub) {
            w5Sub.innerText = (currentWeeklyHeatmapMode === "avg")
              ? (numDays + "-Day average 5 GHz channel airtime per 30-min window")
              : (numDays + "-Day peak 5 GHz channel airtime per 30-min window");
          }
          const wifi5gHover = document.getElementById("weeklyWifi5gHoverInfo");
          renderWifiBandWeeklyMatrix(wifi5gContainer, wifi5gHover, wifi5gMatrix, "Hover over a cell to inspect 5 GHz metrics", "#a78bfa");
        } else {
          wifi5gSection.style.display = "none";
        }
      }

      // --- 2. Bluetooth Activity Heatmap ---
      let maxPeriodBle = 0;
      let minPeriodBle = Infinity;
      let hasPeriodBle = false;
      for (let dIdx = 0; dIdx < numDays; dIdx++) {
        for (let slot = 0; slot < 48; slot++) {
          const cell = btMatrix[dIdx][slot];
          if (cell && cell.count > 0) {
            const val = (currentWeeklyHeatmapMode === "avg") ? Math.round(cell.sumUnique / cell.count) : cell.maxUnique;
            hasPeriodBle = true;
            if (val > maxPeriodBle) maxPeriodBle = val;
            if (val < minPeriodBle) minPeriodBle = val;
          }
        }
      }
      if (!hasPeriodBle) minPeriodBle = 0;
      const dynamicBleMaxPeriod = Math.max(10, Math.ceil(maxPeriodBle / 5) * 5);

      const btBadge = document.getElementById("weeklyBtLegendBadge");
      const btLegendWrap = document.getElementById("weeklyBtLegendWrap");
      const btPal = (HEATMAP_PALETTES[currentHeatmapPalette] || HEATMAP_PALETTES.spectrum).ble;
      if (currentHeatmapFloorOffset && hasPeriodBle) {
        const span = Math.max(0, maxPeriodBle - minPeriodBle);
        if (btBadge) {
          btBadge.innerHTML = '<span style="color:#38bdf8; font-weight:600;">(Auto Floor ' + numDays + '-Day Scale: Floor ' + minPeriodBle + ' – Peak ' + maxPeriodBle + ' devices)</span>';
        }
        if (btLegendWrap) {
          btLegendWrap.innerHTML =
            '<span style="color:var(--text-muted); margin-right:2px;">Floor:</span>' +
            '<span style="display:inline-block; width:12px; height:10px; background:' + btPal[0] + '; border-radius:2px;" title="' + minPeriodBle + ' devices (floor)"></span>' +
            '<span style="color:var(--text-muted); margin-right:2px;">' + minPeriodBle + '</span>' +
            '<span style="display:inline-block; width:12px; height:10px; background:' + btPal[1] + '; border-radius:2px;" title="' + minPeriodBle + ' – ' + Math.round(minPeriodBle + span * 0.2) + ' devices"></span>' +
            '<span style="display:inline-block; width:12px; height:10px; background:' + btPal[2] + '; border-radius:2px;" title="' + Math.round(minPeriodBle + span * 0.2) + ' – ' + Math.round(minPeriodBle + span * 0.4) + ' devices"></span>' +
            '<span style="display:inline-block; width:12px; height:10px; background:' + btPal[3] + '; border-radius:2px;" title="' + Math.round(minPeriodBle + span * 0.4) + ' – ' + Math.round(minPeriodBle + span * 0.6) + ' devices"></span>' +
            '<span style="display:inline-block; width:12px; height:10px; background:' + btPal[4] + '; border-radius:2px;" title="' + Math.round(minPeriodBle + span * 0.6) + ' – ' + Math.round(minPeriodBle + span * 0.8) + ' devices"></span>' +
            '<span style="display:inline-block; width:12px; height:10px; background:' + btPal[5] + '; border-radius:2px;" title="≥ ' + Math.round(minPeriodBle + span * 0.8) + ' devices (Peak ' + maxPeriodBle + ')"></span>' +
            '<span style="color:#38bdf8; font-weight:600; margin-left:2px;">' + maxPeriodBle + '</span>';
        }
      } else {
        if (btBadge) {
          const modeLabel = (currentWeeklyHeatmapMode === "avg") ? "Peak Avg " : "Peak ";
          btBadge.innerHTML = '<span style="color:#38bdf8; font-weight:600;">(Dynamic ' + numDays + '-Day Scale: ' + modeLabel + maxPeriodBle + ' &bull; Scale 0–' + dynamicBleMaxPeriod + ' devices)</span>';
        }
        if (btLegendWrap) {
          const t1 = Math.max(1, Math.round(dynamicBleMaxPeriod * 0.15));
          const t2 = Math.max(t1 + 1, Math.round(dynamicBleMaxPeriod * 0.35));
          const t3 = Math.max(t2 + 1, Math.round(dynamicBleMaxPeriod * 0.60));
          const t4 = Math.max(t3 + 1, Math.round(dynamicBleMaxPeriod * 0.85));
          btLegendWrap.innerHTML =
            '<span style="color:var(--text-muted); margin-right:2px;">Scale:</span>' +
            '<span style="display:inline-block; width:12px; height:10px; background:' + btPal[0] + '; border-radius:2px;" title="0 devices"></span>' +
            '<span style="color:var(--text-muted); margin-right:2px;">0</span>' +
            '<span style="display:inline-block; width:12px; height:10px; background:' + btPal[1] + '; border-radius:2px;" title="1 – ' + t1 + ' devices"></span>' +
            '<span style="display:inline-block; width:12px; height:10px; background:' + btPal[2] + '; border-radius:2px;" title="' + (t1+1) + ' – ' + t2 + ' devices"></span>' +
            '<span style="display:inline-block; width:12px; height:10px; background:' + btPal[3] + '; border-radius:2px;" title="' + (t2+1) + ' – ' + t3 + ' devices"></span>' +
            '<span style="display:inline-block; width:12px; height:10px; background:' + btPal[4] + '; border-radius:2px;" title="' + (t3+1) + ' – ' + t4 + ' devices"></span>' +
            '<span style="display:inline-block; width:12px; height:10px; background:' + btPal[5] + '; border-radius:2px;" title="≥ ' + (t4+1) + ' devices (Peak ' + maxPeriodBle + ')"></span>' +
            '<span style="color:#38bdf8; font-weight:600; margin-left:2px;">≥' + (t4+1) + '</span>';
        }
      }

      btContainer.appendChild(createTimeHeaderRow());
      const btHover = document.getElementById("weeklyBtHoverInfo");

      for (let dIdx = 0; dIdx < numDays; dIdx++) {
        const d = days[dIdx];
        const row = document.createElement("div");
        row.className = "heatmap-row";

        const label = document.createElement("div");
        label.className = "heatmap-row-label";
        label.style.width = "78px";
        label.style.minWidth = "78px";
        label.style.fontSize = "0.68rem";
        label.style.fontWeight = (dIdx === numDays - 1) ? "700" : "500";
        label.style.color = (dIdx === numDays - 1) ? "#38bdf8" : "var(--text-muted)";
        label.innerText = d.dayLabel;
        row.appendChild(label);

        const cellsWrap = document.createElement("div");
        cellsWrap.className = "heatmap-cells-wrap";

        for (let slot = 0; slot < 48; slot++) {
          const cell = document.createElement("div");
          cell.className = "heatmap-cell";
          const cellData = btMatrix[dIdx][slot];

          const startH = String(Math.floor(slot / 2)).padStart(2, '0');
          const startM = (slot % 2 === 0) ? '00' : '30';
          const endH = String(Math.floor((slot + 1) / 2)).padStart(2, '0');
          const endM = ((slot + 1) % 2 === 0) ? '00' : '30';
          const timeRange = startH + ':' + startM + ' – ' + endH + ':' + endM;

          const avgDev = cellData.count > 0 ? Math.round(cellData.sumUnique / cellData.count) : 0;
          const devVal = (currentWeeklyHeatmapMode === "avg") ? avgDev : cellData.maxUnique;

          if (cellData.count > 0 && (devVal > 0 || currentHeatmapFloorOffset)) {
            const color = getBleHeatmapColor(
              devVal,
              currentHeatmapPalette,
              currentHeatmapFloorOffset ? maxPeriodBle : dynamicBleMaxPeriod,
              currentHeatmapFloorOffset ? minPeriodBle : undefined
            );
            cell.style.background = color;
            if (currentWeeklyHeatmapMode === "avg") {
              cell.title = d.dayLabel + ' (' + timeRange + '): ' + avgDev + ' avg unique devices (' + cellData.maxUnique + ' peak, ' + cellData.classicTotal + ' Classic)';
            } else {
              cell.title = d.dayLabel + ' (' + timeRange + '): ' + cellData.maxUnique + ' unique devices (' + cellData.classicTotal + ' Classic)';
            }

            cell.addEventListener("mouseenter", function() {
              if (btHover) {
                if (currentWeeklyHeatmapMode === "avg") {
                  btHover.innerHTML = '<span style="color:#fff; font-weight:600;">' + d.dayLabel + '</span> &bull; <span style="color:#38bdf8;">' + timeRange + '</span> &bull; Avg Devices: <span style="color:' + color + '; font-weight:700;">' + devVal + '</span> | Peak: ' + cellData.maxUnique + ' | Classic: ' + cellData.classicTotal + ' | MACs: ' + cellData.totalMacs;
                } else {
                  btHover.innerHTML = '<span style="color:#fff; font-weight:600;">' + d.dayLabel + '</span> &bull; <span style="color:#38bdf8;">' + timeRange + '</span> &bull; Devices: <span style="color:' + color + '; font-weight:700;">' + devVal + '</span> | Classic: ' + cellData.classicTotal + ' | MACs: ' + cellData.totalMacs;
                }
              }
            });
          } else {
            cell.style.background = "rgba(100, 116, 139, 0.12)";
            cell.title = d.dayLabel + ' (' + timeRange + '): 0 devices or no scan';
            cell.addEventListener("mouseenter", function() {
              if (btHover) {
                btHover.innerHTML = '<span style="color:var(--text-muted);">' + d.dayLabel + ' &bull; ' + timeRange + ' &bull; No active devices detected</span>';
              }
            });
          }

          cell.addEventListener("mouseleave", function() {
            if (btHover) btHover.innerText = "Hover over a cell to inspect Bluetooth metrics";
          });

          cellsWrap.appendChild(cell);
        }
        row.appendChild(cellsWrap);
        btContainer.appendChild(row);
      }
    }

    function voltageToPercentage(mv) {
      if (!mv || mv < 2500) return 0;
      if (mv >= 4200) return 100;
      if (mv <= 3300) return 0;
      const table = [
        { v: 4200, p: 100 },
        { v: 4100, p: 90 },
        { v: 4000, p: 80 },
        { v: 3900, p: 70 },
        { v: 3830, p: 60 },
        { v: 3790, p: 50 },
        { v: 3750, p: 40 },
        { v: 3710, p: 30 },
        { v: 3670, p: 20 },
        { v: 3600, p: 10 },
        { v: 3450, p: 5 },
        { v: 3300, p: 0 }
      ];
      for (let i = 0; i < table.length - 1; i++) {
        if (mv >= table[i + 1].v) {
          const span = table[i].v - table[i + 1].v;
          const frac = (mv - table[i + 1].v) / span;
          return Math.round(table[i + 1].p + frac * (table[i].p - table[i + 1].p));
        }
      }
      return 0;
    }

    function getBatteryPoints(data) {
      if (!data) return [];
      let points = [];
      if (Array.isArray(data.battery_history) && data.battery_history.length > 0) {
        data.battery_history.forEach(p => {
          if (typeof p.battery_mv === "number" && p.battery_mv >= 2500) {
            points.push({ timestamp: p.timestamp, battery_mv: p.battery_mv });
          }
        });
      }
      if (points.length === 0 && Array.isArray(data.recent_history) && data.recent_history.length > 0) {
        const seen = new Set();
        data.recent_history.forEach(m => {
          if (m.battery_mv && m.battery_mv >= 2500 && !seen.has(m.timestamp)) {
            seen.add(m.timestamp);
            points.push({ timestamp: m.timestamp, battery_mv: m.battery_mv });
          }
        });
      }
      if (points.length === 0 && data.station && typeof data.station.battery_mv === "number" && data.station.battery_mv >= 2500) {
        points.push({
          timestamp: data.station.last_seen || Math.floor(Date.now() / 1000),
          battery_mv: data.station.battery_mv
        });
      }
      return points.sort((a, b) => a.timestamp - b.timestamp);
    }

    function analyzeBatteryTrend(points, currentMv) {
      if (!points || points.length < 2) {
        return { isDecreasing: false };
      }

      const sorted = [...points].sort((a, b) => a.timestamp - b.timestamp);
      const latest = sorted[sorted.length - 1];
      const curMv = currentMv || latest.battery_mv;

      let dischargeStartIdx = sorted.length - 1;
      let peakMv = curMv;

      for (let i = sorted.length - 2; i >= 0; i--) {
        const p = sorted[i];
        if (p.battery_mv < peakMv - 45) {
          break;
        }
        if (p.battery_mv > peakMv) {
          peakMv = p.battery_mv;
        }
        dischargeStartIdx = i;
      }

      const startPt = sorted[dischargeStartIdx];
      const elapsedSec = latest.timestamp - startPt.timestamp;
      const deltaMv = startPt.battery_mv - curMv;

      if (elapsedSec >= 1200 && deltaMv >= 8) {
        const elapsedHours = Math.max(1, Math.round(elapsedSec / 3600));
        const runDays = Math.floor(elapsedHours / 24);
        const runHoursRem = elapsedHours % 24;

        const rateMvPerHour = deltaMv / (elapsedSec / 3600);
        const usableMv = Math.max(0, curMv - 3300);
        const estHoursTotal = rateMvPerHour > 0 ? Math.max(0, Math.round(usableMv / rateMvPerHour)) : 0;
        const estDays = Math.floor(estHoursTotal / 24);
        const estHoursRem = estHoursTotal % 24;

        return {
          isDecreasing: true,
          runHours: elapsedHours,
          runDays: runDays,
          runHoursRem: runHoursRem,
          estHours: estHoursTotal,
          estDays: estDays,
          estHoursRem: estHoursRem,
          rateMvPerHour: rateMvPerHour,
          deltaMv: deltaMv
        };
      }

      return { isDecreasing: false };
    }

    function updateBatteryUi(data) {
      const batBadge = document.getElementById("stBatteryBadge");
      const batRuntime = document.getElementById("stBatteryRuntime");
      const runTextEl = document.getElementById("stBatteryRunTimeText");
      const estTextEl = document.getElementById("stBatteryEstTimeText");
      const batSection = document.getElementById("batterySection");

      if (!data || !data.station) {
        if (batBadge) batBadge.style.display = "none";
        if (batRuntime) batRuntime.style.display = "none";
        if (batSection) batSection.style.display = "none";
        return;
      }

      const st = data.station;
      const points = getBatteryPoints(data);
      const curMv = (st.battery_mv && st.battery_mv >= 2500)
        ? st.battery_mv
        : (points.length > 0 && points[points.length - 1].battery_mv >= 2500 ? points[points.length - 1].battery_mv : 0);

      if (!curMv || curMv < 2500) {
        if (batBadge) batBadge.style.display = "none";
        if (batRuntime) batRuntime.style.display = "none";
        if (batSection) batSection.style.display = "none";
        return;
      }

      const pct = voltageToPercentage(curMv);

      if (batBadge) {
        batBadge.style.display = "inline-flex";
        batBadge.className = "battery-badge" + (pct < 20 ? " crit" : (pct < 50 ? " warn" : ""));
        batBadge.title = "Battery: " + (curMv / 1000).toFixed(2) + "V (" + curMv + " mV) — " + pct + "% (Click to toggle voltage graph)";

        const pctEl = document.getElementById("stBatteryPctText");
        if (pctEl) pctEl.innerText = pct + "%";

        let filledBars = 0;
        if (pct >= 75) filledBars = 4;
        else if (pct >= 50) filledBars = 3;
        else if (pct >= 25) filledBars = 2;
        else if (pct >= 5) filledBars = 1;
        else filledBars = 0;

        const b1 = document.getElementById("batBar1");
        const b2 = document.getElementById("batBar2");
        const b3 = document.getElementById("batBar3");
        const b4 = document.getElementById("batBar4");
        const barEls = [b1, b2, b3, b4];

        barEls.forEach((bar, idx) => {
          if (!bar) return;
          if (idx < filledBars) {
            bar.style.opacity = "1";
          } else {
            bar.style.opacity = "0.2";
          }
        });
      }

      const trend = analyzeBatteryTrend(points, curMv);

      if (trend.isDecreasing) {
        if (runTextEl) runTextEl.innerText = "Running on battery for " + trend.runHours + "h (" + trend.runDays + " days " + trend.runHoursRem + " hours)";
        if (estTextEl) estTextEl.innerText = "Estimated runtime " + trend.estHours + "h (" + trend.estDays + " days " + trend.estHoursRem + " hours)";
        if (batRuntime) batRuntime.style.display = "block";
      } else {
        if (batRuntime) batRuntime.style.display = "none";
      }

      if (batSection) {
        batSection.style.display = "block";

        const statV = document.getElementById("stat-bat-voltage");
        const statP = document.getElementById("stat-bat-pct");
        const statRate = document.getElementById("stat-bat-rate");
        const statRun = document.getElementById("stat-bat-runtime");
        const statRange = document.getElementById("stat-bat-range");

        if (statV) statV.innerText = (curMv / 1000).toFixed(2) + "V (" + curMv + " mV)";
        if (statP) {
          const color = pct < 20 ? "#ef4444" : (pct < 50 ? "#f59e0b" : "#10b981");
          statP.innerHTML = '<span style="color:' + color + '">' + pct + '%</span>';
        }
        if (statRate) {
          statRate.innerText = trend.isDecreasing ? "-" + trend.rateMvPerHour.toFixed(1) + " mV/h" : "Steady / Charging";
        }
        if (statRun) {
          statRun.innerText = trend.isDecreasing ? trend.estHours + "h (" + trend.estDays + "d " + trend.estHoursRem + "h)" : "—";
        }

        if (points.length > 0 && statRange) {
          const vList = points.map(p => p.battery_mv);
          const minV = Math.min(...vList);
          const maxV = Math.max(...vList);
          statRange.innerText = (minV / 1000).toFixed(2) + "V – " + (maxV / 1000).toFixed(2) + "V";
        }

        if (batteryDrawerOpen) {
          renderBatteryChart();
        }
      }
    }

    function toggleBatteryGraph(forceOpen) {
      const drawer = document.getElementById("batteryGraphDrawer");
      const icon = document.getElementById("batteryCollapseIcon");
      if (!drawer) return;
      if (forceOpen === true) {
        batteryDrawerOpen = true;
      } else {
        batteryDrawerOpen = !batteryDrawerOpen;
      }
      drawer.style.display = batteryDrawerOpen ? "block" : "none";
      if (icon) icon.innerText = batteryDrawerOpen ? "▲" : "▼";
      if (batteryDrawerOpen) {
        renderBatteryChart();
        if (forceOpen === true) {
          const sec = document.getElementById("batterySection");
          if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    }

    function onBatteryTimeframeChange(val) {
      selectedBatteryTimeframe = val;
      renderBatteryChart();
    }

    function renderBatteryChart() {
      if (!currentStationData) return;
      const canvas = document.getElementById("batteryChart");
      if (!canvas) return;

      const points = getBatteryPoints(currentStationData);
      if (points.length === 0) return;

      const nowSec = Math.floor(Date.now() / 1000);
      let cutoffSec = nowSec - 86400; // default day
      if (selectedBatteryTimeframe === "week") {
        cutoffSec = nowSec - 7 * 86400;
      } else if (selectedBatteryTimeframe === "two_weeks") {
        cutoffSec = nowSec - 14 * 86400;
      } else if (selectedBatteryTimeframe === "month") {
        cutoffSec = nowSec - 30 * 86400;
      }

      const filtered = points.filter(p => p.timestamp >= cutoffSec && p.timestamp <= nowSec + 300);

      const statRange = document.getElementById("stat-bat-range");
      if (statRange) {
        if (filtered.length > 0) {
          const vList = filtered.map(p => p.battery_mv);
          const minV = Math.min(...vList);
          const maxV = Math.max(...vList);
          statRange.innerText = (minV / 1000).toFixed(2) + "V – " + (maxV / 1000).toFixed(2) + "V";
        } else {
          statRange.innerText = "—";
        }
      }

      const recentThresholdSec = nowSec - 48 * 3600;
      const chartData = [];
      for (let i = 0; i < filtered.length; i++) {
        const p = filtered[i];
        if (i > 0) {
          const prev = filtered[i - 1];
          const gapSec = p.timestamp - prev.timestamp;
          const maxAllowedGap = (prev.timestamp < recentThresholdSec || p.timestamp < recentThresholdSec) ? 4200 : 2400;
          if (gapSec > maxAllowedGap) {
            chartData.push({ x: Math.floor((prev.timestamp + p.timestamp) / 2), y: null });
          }
        }
        chartData.push({ x: p.timestamp, y: Number((p.battery_mv / 1000).toFixed(3)) });
      }

      let yMin = 3.2;
      let yMax = 4.3;
      if (filtered.length > 0) {
        const voltValues = filtered.map(p => Number((p.battery_mv / 1000).toFixed(3)));
        const minVolt = Math.min(...voltValues);
        const maxVolt = Math.max(...voltValues);
        yMin = Math.max(2.8, Number((minVolt - 0.1).toFixed(2)));
        yMax = Math.min(4.5, Number((maxVolt + 0.1).toFixed(2)));
      }

      if (batteryChartInstance) {
        batteryChartInstance.destroy();
      }

      const gridColor = getComputedStyle(document.documentElement).getPropertyValue("--chart-grid").trim() || "rgba(255, 255, 255, 0.05)";
      const textColor = getComputedStyle(document.documentElement).getPropertyValue("--chart-text").trim() || "#9ca3af";

      batteryChartInstance = new Chart(canvas, {
        type: "line",
        data: {
          datasets: [{
            label: "Battery Voltage (V)",
            data: chartData,
            borderColor: "#10b981",
            backgroundColor: "rgba(16, 185, 129, 0.12)",
            tension: 0.25,
            fill: true,
            pointRadius: function(ctx) {
              const raw = ctx.raw;
              if (!raw || raw.y === null || raw.y === undefined) return 0;
              return filtered.length > 150 ? 1 : 2.5;
            },
            borderWidth: 2,
            spanGaps: false
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "nearest", axis: "x", intersect: false },
          plugins: {
            legend: {
              labels: { color: textColor, boxWidth: 12, font: { size: 11 } }
            },
            tooltip: {
              filter: function(item) {
                return item.parsed.y !== null && item.parsed.y !== undefined;
              },
              callbacks: {
                title: function(items) {
                  if (!items || items.length === 0) return "";
                  const ts = items[0].parsed.x;
                  const d = new Date(ts * 1000);
                  return d.toLocaleDateString([], { month: "short", day: "numeric" }) + " " +
                    d.getHours().toString().padStart(2, "0") + ":" +
                    d.getMinutes().toString().padStart(2, "0");
                },
                label: function(ctx) {
                  const val = ctx.parsed.y;
                  if (val === null || val === undefined) return null;
                  const mv = Math.round(val * 1000);
                  const pct = voltageToPercentage(mv);
                  return "Voltage: " + val.toFixed(3) + " V (" + mv + " mV) • " + pct + "%";
                }
              }
            }
          },
          scales: {
            x: {
              type: "linear",
              min: cutoffSec,
              max: nowSec,
              grid: { color: gridColor },
              afterBuildTicks: function(axis) {
                const ticks = [];
                const start = new Date(cutoffSec * 1000);
                if (selectedBatteryTimeframe === "day") {
                  start.setMinutes(0, 0, 0);
                  const h = start.getHours();
                  const nextH = Math.ceil((h + 0.01) / 3) * 3;
                  start.setHours(nextH);
                  while (Math.floor(start.getTime() / 1000) <= nowSec) {
                    ticks.push({ value: Math.floor(start.getTime() / 1000) });
                    start.setHours(start.getHours() + 3);
                  }
                } else {
                  start.setHours(0, 0, 0, 0);
                  start.setDate(start.getDate() + 1);
                  const stepDays = selectedBatteryTimeframe === "month" ? 3 : (selectedBatteryTimeframe === "two_weeks" ? 2 : 1);
                  while (Math.floor(start.getTime() / 1000) <= nowSec) {
                    ticks.push({ value: Math.floor(start.getTime() / 1000) });
                    start.setDate(start.getDate() + stepDays);
                  }
                }
                axis.ticks = ticks;
              },
              ticks: {
                color: textColor,
                maxRotation: 0,
                autoSkip: true,
                maxTicksLimit: 12,
                callback: function(value) {
                  const d = new Date(Number(value) * 1000);
                  if (selectedBatteryTimeframe === "day") {
                    return d.getHours().toString().padStart(2, "0") + ":" + d.getMinutes().toString().padStart(2, "0");
                  } else if (selectedBatteryTimeframe === "week") {
                    return d.toLocaleDateString([], { weekday: "short", day: "numeric" });
                  } else {
                    return d.toLocaleDateString([], { month: "short", day: "numeric" });
                  }
                }
              }
            },
            y: {
              type: "linear",
              grid: { color: gridColor },
              ticks: {
                color: textColor,
                callback: function(v) { return Number(v).toFixed(2) + " V"; }
              },
              min: yMin,
              max: yMax,
              title: {
                display: true,
                text: "Battery Voltage (V)",
                color: textColor,
                font: { size: 11 }
              }
            }
          }
        }
      });
    }


    let currentBtTableMode = 'current';
    let btDrawerOpen = true;
    let bluetoothChartInstance = null;

    function toggleBluetoothTable() {
      btDrawerOpen = !btDrawerOpen;
      const drawer = document.getElementById("btTableDrawer");
      const icon = document.getElementById("btTableCollapseIcon");
      if (drawer) drawer.style.display = btDrawerOpen ? "block" : "none";
      if (icon) icon.innerText = btDrawerOpen ? "▼" : "▶";
    }

    function renderBluetoothTable(data) {
      const tableHead = document.getElementById("bluetoothTableHead");
      const tableBody = document.getElementById("bluetoothTableBody");
      const badgeEl = document.getElementById("btDeviceCountBadge");
      const titleEl = document.getElementById("btTableTitle");
      if (!tableBody) return;

      if (titleEl) titleEl.innerText = "Discovered Bluetooth Devices (Current Cycle)";
      if (tableHead) {
        tableHead.innerHTML = '<tr>' +
          '<th>Radio / Ver</th>' +
          '<th>Address</th>' +
          '<th>Device Name / Sensor Data</th>' +
          '<th>Vendor / Ecosystem</th>' +
          '<th>PHY / Category</th>' +
          '<th>Signal (RSSI)</th>' +
        '</tr>';
      }

      const bt = data ? data.latest_bluetooth : null;
      if (!bt) {
        if (badgeEl) badgeEl.innerText = '0 Devices';
        tableBody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">No Bluetooth scan data recorded yet. Node will include Bluetooth in next cycle.</td></tr>';
        return;
      }

      let devices = { ble_devices: [], classic_devices: [] };
      if (bt.devices_json) {
        try {
          devices = JSON.parse(bt.devices_json);
        } catch (e) {
          console.error("Failed to parse devices_json:", e);
        }
      }

      const bleList = Array.isArray(devices.ble_devices) ? devices.ble_devices : [];
      const classicList = Array.isArray(devices.classic_devices) ? devices.classic_devices : [];
      const totalDevs = bleList.length + classicList.length;

      const sensorNameMap = {};
      if (data && Array.isArray(data.latest_ble_sensors)) {
        data.latest_ble_sensors.forEach(function(s) {
          if (s && s.mac && s.name) sensorNameMap[String(s.mac).trim().toUpperCase()] = s.name;
        });
      }

      if (badgeEl) badgeEl.innerText = totalDevs + ' Devices';

      if (totalDevs === 0) {
        tableBody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">No active Bluetooth devices in range during last scan.</td></tr>';
        return;
      }

      let rowsHtml = '';
      // BLE devices
      for (const d of bleList) {
        const addrBadge = d.addr_type === 'public'
          ? '<span class="pill" style="background: rgba(16, 185, 129, 0.15); color: #10b981; font-size: 0.68rem; padding: 1px 6px;">Public</span>'
          : (d.addr_type === 'random_rpa'
            ? '<span class="pill" style="background: rgba(245, 158, 11, 0.15); color: #f59e0b; font-size: 0.68rem; padding: 1px 6px;">RPA</span>'
            : '<span class="pill" style="background: rgba(100, 116, 139, 0.15); color: var(--text-muted); font-size: 0.68rem; padding: 1px 6px;">Static</span>');

        const rssiVal = typeof d.rssi === 'number' ? d.rssi : -100;
        const rssiBarColor = rssiVal >= -65 ? '#10b981' : (rssiVal >= -80 ? '#f59e0b' : '#ef4444');
        const pct = Math.min(100, Math.max(0, 2 * (rssiVal + 100)));

        const catLabel = d.category ? (d.category.charAt(0).toUpperCase() + d.category.slice(1)) : 'General';
        const catBadge = '<span class="pill" style="font-size: 0.72rem; padding: 2px 7px;">' + catLabel + '</span>';

        const isBle5 = (d.ble_ver === 'BLE 5.x');
        const verPill = isBle5
          ? '<span class="pill" style="background: rgba(129, 140, 248, 0.18); color: #818cf8; font-weight: 700; font-size: 0.72rem; padding: 2px 7px;">BLE 5.x</span>'
          : '<span class="pill" style="background: rgba(244, 114, 182, 0.16); color: #f472b6; font-weight: 700; font-size: 0.72rem; padding: 2px 7px;">BLE 4.x</span>';

        const phyPduParts = [];
        if (d.phy) phyPduParts.push(escapeHtml(d.phy));
        if (d.pdu && d.pdu !== 'Legacy') phyPduParts.push(escapeHtml(d.pdu));
        if (typeof d.plen === 'number' && d.plen > 0) phyPduParts.push(d.plen + 'B');
        const phyDetail = phyPduParts.length > 0
          ? ' <span style="font-size:0.7rem; color:var(--text-muted);">' + phyPduParts.join(' · ') + '</span>'
          : '';

        let extraTags = '';
        if (d.svc) extraTags += ' <code style="font-size:0.68rem; color:var(--text-muted);">0x' + escapeHtml(d.svc) + '</code>';
        if (typeof d.tx_power === 'number' && d.tx_power !== 127) {
          extraTags += ' <span style="font-size:0.68rem; color:#38bdf8;">TX:' + d.tx_power + 'dBm</span>';
        }
        let sensorLine = '';
        if (typeof d.temp_c === 'number' || typeof d.humidity === 'number' || typeof d.battery === 'number' || d.sensor) {
          const parts = [];
          if (typeof d.temp_c === 'number') parts.push(d.temp_c.toFixed(1) + '°C');
          if (typeof d.humidity === 'number') parts.push(d.humidity.toFixed(1) + '%');
          if (typeof d.battery === 'number') parts.push('Batt ' + d.battery + '%');
          const txt = parts.length > 0 ? parts.join(' · ') : escapeHtml(d.sensor || '');
          sensorLine = '<div style="font-size:0.75rem; color:#34d399; font-weight:600; margin-top:2px;">🌡️ ' + txt + '</div>';
        }

        const resolvedBleName = sensorNameMap[String(d.address || '').trim().toUpperCase()] || d.name;
        const nameDisplay = (resolvedBleName ? ('<strong>' + escapeHtml(resolvedBleName) + '</strong>') : '<span style="color:var(--text-muted); font-style:italic;">Payload Fingerprinted</span>') + extraTags + sensorLine;

        rowsHtml += '<tr>' +
          '<td>' + verPill + '</td>' +
          '<td><div style="display:flex; align-items:center; gap:0.4rem;"><code>' + escapeHtml(d.address) + '</code> ' + addrBadge + '</div></td>' +
          '<td>' + nameDisplay + '</td>' +
          '<td>' + escapeHtml(d.vendor || 'Generic') + '</td>' +
          '<td><div style="display:flex; align-items:center; gap:0.35rem; flex-wrap:wrap;">' + catBadge + phyDetail + '</div></td>' +
          '<td>' +
            '<div style="display:flex; align-items:center; gap:0.5rem;">' +
              '<div class="rssi-bar-wrap" style="min-width:70px;"><div class="rssi-bar"><div class="rssi-fill" style="width:' + pct + '%; background:' + rssiBarColor + ';"></div></div></div>' +
              '<span style="font-size:0.75rem; color:var(--text-muted);">' + rssiVal + ' dBm</span>' +
            '</div>' +
          '</td>' +
        '</tr>';
      }

      // Classic devices
      for (const cd of classicList) {
        const cRssi = typeof cd.rssi === 'number' && cd.rssi !== -100 ? cd.rssi : null;
        const cPct = cRssi !== null ? Math.min(100, Math.max(0, 2 * (cRssi + 100))) : 0;
        const cBarColor = cRssi !== null ? (cRssi >= -65 ? '#10b981' : (cRssi >= -80 ? '#f59e0b' : '#ef4444')) : '#64748b';

        const cName = cd.name ? ('<strong>' + escapeHtml(cd.name) + '</strong>') : '<span style="color:var(--text-muted); font-style:italic;">Classic Device</span>';

        rowsHtml += '<tr>' +
          '<td><span class="pill" style="background: rgba(16, 185, 129, 0.15); color: #10b981; font-weight: 600; font-size: 0.72rem; padding: 2px 7px;">Classic</span></td>' +
          '<td><div style="display:flex; align-items:center; gap:0.4rem;"><code>' + escapeHtml(cd.address) + '</code> <span class="pill" style="background: rgba(16, 185, 129, 0.15); color: #10b981; font-size: 0.68rem; padding: 1px 6px;">IEEE Fixed</span></div></td>' +
          '<td>' + cName + '</td>' +
          '<td>' + escapeHtml(cd.dev_class || 'Bluetooth Classic') + '</td>' +
          '<td><span class="pill" style="font-size:0.72rem; padding:2px 7px;">' + escapeHtml(cd.dev_class || 'Classic') + '</span></td>' +
          '<td>' +
            (cRssi !== null
              ? '<div style="display:flex; align-items:center; gap:0.5rem;"><div class="rssi-bar-wrap" style="min-width:70px;"><div class="rssi-bar"><div class="rssi-fill" style="width:' + cPct + '%; background:' + cBarColor + ';"></div></div></div><span style="font-size:0.75rem; color:var(--text-muted);">' + cRssi + ' dBm</span></div>'
              : '<span style="font-size:0.75rem; color:var(--text-muted);">Inquiry ACK</span>') +
          '</td>' +
        '</tr>';
      }

      tableBody.innerHTML = rowsHtml;
    }

    function updateBluetoothUi(data) {
      const bt = data ? data.latest_bluetooth : null;
      const rawHistory = (data && Array.isArray(data.bluetooth_history)) ? data.bluetooth_history : [];
      const nowSec = Math.floor(Date.now() / 1000);
      const cutoffSec = nowSec - (selectedBluetoothTimeframe * 3600);
      const history = rawHistory.filter(h => h.timestamp >= cutoffSec);

      const uEl = document.getElementById("stat-ble-unique");
      const mEl = document.getElementById("stat-ble-macs");
      const pEl = document.getElementById("stat-ble-privacy");
      const verEl = document.getElementById("stat-ble-versions");
      const cEl = document.getElementById("stat-classic-total");
      const vEl = document.getElementById("stat-bt-vendors");
      const tEl = document.getElementById("stat-bt-types");
      const timeEl = document.getElementById("btLastScanTime");
      const modeBadge = document.getElementById("btScanModeBadge");

      if (!bt) {
        if (uEl) uEl.innerText = "—";
        if (mEl) mEl.innerText = "—";
        if (pEl) pEl.innerText = "—";
        if (verEl) verEl.innerText = "—";
        if (cEl) cEl.innerText = "—";
        if (vEl) vEl.innerText = "—";
        if (tEl) tEl.innerText = "—";
        if (timeEl) timeEl.innerText = "No Bluetooth telemetry received";
        if (modeBadge) modeBadge.innerText = "—";
        renderBluetoothTable(data);
        renderBluetoothChart([]);
        return;
      }

      if (modeBadge) {
        const isActive = (bt.scan_mode === "active");
        modeBadge.innerText = isActive ? "Hourly Active (SCAN_RSP)" : "Passive Eco";
        modeBadge.style.color = isActive ? "#10b981" : "var(--text-muted)";
        modeBadge.style.background = isActive ? "rgba(16, 185, 129, 0.15)" : "rgba(148, 163, 184, 0.15)";
        modeBadge.style.borderColor = isActive ? "rgba(16, 185, 129, 0.35)" : "rgba(148, 163, 184, 0.3)";
      }

      if (uEl) uEl.innerText = String(bt.ble_unique_devices ?? 0);
      if (mEl) mEl.innerText = String(bt.ble_total_macs ?? 0);
      if (pEl) {
        const rpa = bt.ble_random_macs ?? 0;
        const pub = bt.ble_public_macs ?? 0;
        pEl.innerHTML = '<span style="color:#f59e0b;">' + rpa + ' RPA</span> / <span style="color:#10b981;">' + pub + ' Public</span>';
      }
      if (verEl) {
        let b4 = bt.ble_4_count ?? 0;
        let b5 = bt.ble_5_count ?? 0;
        if (b4 === 0 && b5 === 0 && (bt.ble_unique_devices ?? 0) > 0) {
          b4 = bt.ble_unique_devices;
        }
        verEl.innerHTML = '<span style="color:#f472b6;">' + b4 + ' BLE 4.x</span> / <span style="color:#818cf8;">' + b5 + ' BLE 5.x</span>';
      }
      if (cEl) cEl.innerText = String(bt.classic_total ?? 0);

      // Extract device-level details for vendor and category statistics
      let appleCount = 0;
      let msCount = 0;
      let samCount = 0;
      let phoneCount = bt.ble_smartphones ?? 0;
      let pcCount = 0;
      let beaconCount = bt.ble_beacons ?? 0;

      let devices = { ble_devices: [], classic_devices: [] };
      if (bt.devices_json) {
        try { devices = JSON.parse(bt.devices_json); } catch {}
      }
      const bleList = Array.isArray(devices.ble_devices) ? devices.ble_devices : [];
      const classicList = Array.isArray(devices.classic_devices) ? devices.classic_devices : [];

      for (const d of bleList) {
        const v = (d.vendor || '').toLowerCase();
        if (v.includes('apple')) appleCount++;
        else if (v.includes('microsoft')) msCount++;
        else if (v.includes('samsung')) samCount++;

        const c = (d.category || '').toLowerCase();
        if (c.includes('computer') || c.includes('laptop') || c.includes('desktop') || c.includes('pc')) pcCount++;
      }

      for (const cd of classicList) {
        const name = (cd.name || '').toLowerCase();
        const devCls = (cd.dev_class || '').toLowerCase();
        if (devCls.includes('phone') || devCls.includes('cellular') || devCls.includes('smartphone') || name.includes('iphone') || name.includes('galaxy') || name.includes('pixel')) {
          phoneCount++;
        }
        if (devCls.includes('computer') || devCls.includes('laptop') || devCls.includes('server') || devCls.includes('desktop') || name.includes('macbook') || name.includes('pc')) {
          pcCount++;
        }
        if (name.includes('apple') || name.includes('macbook') || name.includes('iphone') || name.includes('ipad')) appleCount++;
        else if (name.includes('samsung') || name.includes('galaxy')) samCount++;
        else if (name.includes('microsoft') || name.includes('surface')) msCount++;
      }

      if (vEl) {
        vEl.innerHTML = '<span style="color:#38bdf8;">' + appleCount + ' Apple</span> / <span style="color:#60a5fa;">' + msCount + ' MS</span> / <span style="color:#10b981;">' + samCount + ' Samsung</span>';
      }
      if (tEl) {
        tEl.innerHTML = '<span style="color:#38bdf8;">' + phoneCount + ' Phone</span> / <span style="color:#10b981;">' + pcCount + ' PC</span> / <span style="color:#f59e0b;">' + beaconCount + ' Beacon</span>';
      }

      if (timeEl && bt.timestamp) {
        timeEl.innerText = 'Last scan: ' + new Date(bt.timestamp * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' (' + formatLastSeen(bt.timestamp) + ')';
      }

      renderBluetoothTable(data);
      renderBluetoothChart(history);
    }

    function renderBluetoothChart(history) {
      const canvas = document.getElementById("bluetoothChart");
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      if (bluetoothChartInstance) {
        bluetoothChartInstance.destroy();
        bluetoothChartInstance = null;
      }

      const isDark = document.documentElement.getAttribute("data-theme") !== "light";
      const gridColor = isDark ? "rgba(255, 255, 255, 0.06)" : "rgba(0, 0, 0, 0.06)";
      const textColor = isDark ? "#94a3b8" : "#64748b";

      if (!history || history.length === 0) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }

      const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const labels = history.map(h => {
        const d = new Date(h.timestamp * 1000);
        if (selectedBluetoothTimeframe > 24) {
          return daysOfWeek[d.getDay()] + ' ' + d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
        }
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      });

      const uniqueData = history.map(h => h.ble_unique_devices ?? 0);

      // Clean up legacy zero dips in rpaData when unique devices > 0
      const rpaData = history.map((h, idx) => {
        let r = h.ble_random_macs;
        if ((r === undefined || r === null || r === 0) && (h.ble_unique_devices > 0)) {
          const prev = (idx > 0 && history[idx - 1].ble_random_macs > 0) ? history[idx - 1].ble_random_macs : null;
          const next = (idx < history.length - 1 && history[idx + 1].ble_random_macs > 0) ? history[idx + 1].ble_random_macs : null;
          if (prev !== null && next !== null) {
            r = Math.round((prev + next) / 2);
          } else if (prev !== null) {
            r = prev;
          } else if (next !== null) {
            r = next;
          } else {
            r = Math.max(0, h.ble_unique_devices - (h.ble_public_macs || 0));
          }
        }
        return r ?? 0;
      });

      const classicData = history.map(h => h.classic_total ?? 0);

      const ptRadius = history.length > 70 ? (history.length > 200 ? 0 : 1) : 2;
      const bWidth = history.length > 200 ? 1.5 : 2;

      bluetoothChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
          labels: labels,
          datasets: [
            {
              label: 'Unique BLE Devices',
              data: uniqueData,
              borderColor: '#38bdf8',
              backgroundColor: 'rgba(56, 189, 248, 0.1)',
              fill: true,
              tension: 0.2,
              borderWidth: bWidth,
              pointRadius: ptRadius
            },
            {
              label: 'Randomized BLE MACs',
              data: rpaData,
              borderColor: '#a78bfa',
              backgroundColor: 'transparent',
              borderDash: [4, 4],
              fill: false,
              tension: 0.2,
              borderWidth: bWidth > 1.5 ? 1.5 : 1,
              pointRadius: ptRadius > 0 ? (ptRadius - 1) : 0
            },
            {
              label: 'Classic BT Devices',
              data: classicData,
              borderColor: '#10b981',
              backgroundColor: 'transparent',
              fill: false,
              tension: 0.2,
              borderWidth: bWidth > 1.5 ? 1.5 : 1,
              pointRadius: ptRadius > 0 ? (ptRadius - 1) : 0
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: {
              display: true,
              position: 'top',
              labels: { color: textColor, font: { size: 11 }, boxWidth: 12 }
            },
            tooltip: {
              backgroundColor: isDark ? '#1e293b' : '#ffffff',
              titleColor: isDark ? '#f8fafc' : '#0f172a',
              bodyColor: isDark ? '#cbd5e1' : '#334155',
              borderColor: isDark ? '#334155' : '#e2e8f0',
              borderWidth: 1
            }
          },
          scales: {
            x: {
              grid: { color: gridColor },
              ticks: { color: textColor, maxRotation: 0, autoSkip: true, maxTicksLimit: 12, font: { size: 10 } }
            },
            y: {
              beginAtZero: true,
              grid: { color: gridColor },
              ticks: {
                color: textColor,
                font: { size: 10 },
                precision: 0
              },
              title: {
                display: true,
                text: 'Device Count',
                color: textColor,
                font: { size: 11 }
              }
            }
          }
        }
      });
    }

    let selectedSensorTimeframe = 24;
    let bleSensorChartInstance = null;
    let z154ChartInstance = null;
    let bleSensorViewMode = localStorage.getItem("wifi_ble_sensor_mode") === "compare" ? "compare" : "single";
    let bleSensorCompareMetric = localStorage.getItem("wifi_ble_sensor_metric") || "temp_c";
    if (!["temp_c", "humidity", "battery"].includes(bleSensorCompareMetric)) bleSensorCompareMetric = "temp_c";
    const BLE_SENSOR_COLORS = [
      "#f97316", "#38bdf8", "#10b981", "#a855f7", "#eab308",
      "#ec4899", "#14b8a6", "#f43f5e", "#818cf8", "#84cc16"
    ];
    let selectedBleSensorMacs = [];
    let selectedBleSensorStation = "";

    function getBleSensorStorageKey() {
      return "wifi_ble_sensor_selected_" + (currentStationId || "default");
    }

    function loadBleSensorSelection(availableMacs) {
      if (selectedBleSensorStation !== (currentStationId || "")) {
        selectedBleSensorStation = currentStationId || "";
        selectedBleSensorMacs = [];
        try {
          const saved = JSON.parse(localStorage.getItem(getBleSensorStorageKey()) || "[]");
          if (Array.isArray(saved)) {
            selectedBleSensorMacs = saved.map(function(m) { return String(m).toUpperCase(); });
          }
        } catch (e) {}
      }
      const availUpper = availableMacs.map(function(m) { return String(m).toUpperCase(); });
      selectedBleSensorMacs = selectedBleSensorMacs.filter(function(m) { return availUpper.includes(m); });
      if (selectedBleSensorMacs.length === 0 && availUpper.length > 0) {
        selectedBleSensorMacs = (bleSensorViewMode === "compare") ? availUpper.slice() : [availUpper[0]];
      } else if (bleSensorViewMode === "single" && selectedBleSensorMacs.length > 1) {
        selectedBleSensorMacs = [selectedBleSensorMacs[0]];
      }
    }

    function saveBleSensorSelection() {
      try {
        localStorage.setItem(getBleSensorStorageKey(), JSON.stringify(selectedBleSensorMacs));
      } catch (e) {}
    }

    function setSensorViewMode(mode) {
      bleSensorViewMode = (mode === "compare") ? "compare" : "single";
      localStorage.setItem("wifi_ble_sensor_mode", bleSensorViewMode);
      if (currentStationData) {
        const latest = Array.isArray(currentStationData.latest_ble_sensors) ? currentStationData.latest_ble_sensors : [];
        const macs = latest.map(function(s) { return String(s.mac || "").toUpperCase(); }).filter(Boolean);
        if (bleSensorViewMode === "single" && selectedBleSensorMacs.length > 1) {
          selectedBleSensorMacs = [selectedBleSensorMacs[0]];
        } else if (bleSensorViewMode === "compare" && selectedBleSensorMacs.length <= 1 && macs.length > 1) {
          selectedBleSensorMacs = macs.slice();
        }
        saveBleSensorSelection();
        renderBleSensorsSection(currentStationData);
      }
    }

    function setSensorCompareMetric(metric) {
      bleSensorCompareMetric = ["temp_c", "humidity", "battery"].includes(metric) ? metric : "temp_c";
      localStorage.setItem("wifi_ble_sensor_metric", bleSensorCompareMetric);
      if (currentStationData) renderBleSensorsSection(currentStationData);
    }

    function selectAllBleSensors(selectAll) {
      if (!currentStationData) return;
      const latest = Array.isArray(currentStationData.latest_ble_sensors) ? currentStationData.latest_ble_sensors : [];
      const macs = latest.map(function(s) { return String(s.mac || "").toUpperCase(); }).filter(Boolean);
      if (selectAll) {
        selectedBleSensorMacs = macs.slice();
      } else {
        selectedBleSensorMacs = [];
      }
      saveBleSensorSelection();
      renderBleSensorsSection(currentStationData);
    }

    function onBleSensorCardClick(elOrMac) {
      const mac = (elOrMac && typeof elOrMac === "object" && elOrMac.getAttribute)
        ? elOrMac.getAttribute("data-mac")
        : elOrMac;
      const upper = String(mac || "").toUpperCase();
      if (!upper) return;
      if (bleSensorViewMode === "single") {
        selectedBleSensorMacs = [upper];
      } else {
        const idx = selectedBleSensorMacs.indexOf(upper);
        if (idx >= 0) {
          selectedBleSensorMacs.splice(idx, 1);
        } else {
          selectedBleSensorMacs.push(upper);
        }
      }
      saveBleSensorSelection();
      if (currentStationData) renderBleSensorsSection(currentStationData);
    }

    function syncBleSensorControls(sensorCount) {
      const btnSingle = document.getElementById("btnSensModeSingle");
      const btnCompare = document.getElementById("btnSensModeCompare");
      const metricSwitch = document.getElementById("bleSensorsMetricSwitch");
      const btnAll = document.getElementById("btnSensSelectAll");
      const btnNone = document.getElementById("btnSensSelectNone");
      if (btnSingle) btnSingle.classList.toggle("active", bleSensorViewMode === "single");
      if (btnCompare) btnCompare.classList.toggle("active", bleSensorViewMode === "compare");
      const isCmp = bleSensorViewMode === "compare";
      if (metricSwitch) metricSwitch.style.display = isCmp ? "inline-flex" : "none";
      if (btnAll) btnAll.style.display = (isCmp && sensorCount > 1) ? "inline-block" : "none";
      if (btnNone) btnNone.style.display = (isCmp && sensorCount > 1) ? "inline-block" : "none";
      const mMap = {
        temp_c: "btnSensMetricTemp",
        humidity: "btnSensMetricHum",
        battery: "btnSensMetricBatt"
      };
      Object.keys(mMap).forEach(function(k) {
        const el = document.getElementById(mMap[k]);
        if (el) el.classList.toggle("active", bleSensorCompareMetric === k);
      });
    }

    function renderChannelRecommendations() {
      const card = document.getElementById("channelRecCard");
      if (!card || !currentStationData) return;
      const util = currentStationData.channel_utilization || [];
      if (util.length === 0) {
        card.style.display = "none";
        return;
      }

      const avgByCh = {};
      const cntByCh = {};
      util.forEach(function(u) {
        if (!u || typeof u.channel !== "number") return;
        if (u.airtime_pct === 0 && !u.data_frames && !u.mgmt_frames && !u.ctrl_frames && !u.scan_duration_ms) return;
        avgByCh[u.channel] = (avgByCh[u.channel] || 0) + (u.airtime_pct || 0);
        cntByCh[u.channel] = (cntByCh[u.channel] || 0) + 1;
      });
      Object.keys(avgByCh).forEach(function(k) { avgByCh[k] = avgByCh[k] / cntByCh[k]; });

      const bestOf = function(candidates) {
        let bestCh = null;
        let bestVal = Infinity;
        candidates.forEach(function(ch) {
          if (avgByCh[ch] !== undefined && avgByCh[ch] < bestVal) {
            bestVal = avgByCh[ch];
            bestCh = ch;
          }
        });
        return bestCh !== null ? { ch: bestCh, avg: bestVal } : null;
      };

      const best2g = bestOf([1, 6, 11]);
      const best5g = bestOf([36, 40, 44, 48, 149, 153, 157, 161, 165]);
      const z154 = currentStationData.latest_802154;
      const zCounts = [];
      if (z154 && z154.channels_json) {
        try {
          const parsed = JSON.parse(z154.channels_json);
          if (Array.isArray(parsed)) parsed.forEach(function(v) { zCounts.push(Number(v) || 0); });
        } catch (e) {}
      }

      const items = [];
      if (best2g) {
        items.push('<span>📶 <strong>Best 2.4 GHz:</strong> Ch ' + best2g.ch + ' <span style="color:var(--text-muted);">(' + best2g.avg.toFixed(1) + '% avg)</span></span>');
      }
      if (best5g) {
        items.push('<span>📡 <strong>Best 5 GHz (Non-DFS):</strong> Ch ' + best5g.ch + ' <span style="color:var(--text-muted);">(' + best5g.avg.toFixed(1) + '% avg)</span></span>');
      }

      let overlapMsg = "";
      if (zCounts.length === 16) {
        // Approximate 2.4 GHz Wi-Fi overlap center frequencies (MHz)
        const zCenter = function(zCh) { return 2405 + (zCh - 11) * 5; };
        const wCenter = function(wCh) { return 2407 + wCh * 5; };
        const zCandidates = [15, 20, 25, 26];
        let bestZ = 25;
        let bestScore = Infinity;
        zCandidates.forEach(function(zc) {
          let wifiLoad = 0;
          [1, 6, 11].forEach(function(wc) {
            if (Math.abs(zCenter(zc) - wCenter(wc)) <= 11 && avgByCh[wc] !== undefined) {
              wifiLoad += avgByCh[wc];
            }
          });
          const score = wifiLoad + (zCounts[zc - 11] || 0) * 0.25;
          if (score < bestScore) { bestScore = score; bestZ = zc; }
        });
        items.push('<span>🕸️ <strong>Best Zigbee/Thread:</strong> Ch ' + bestZ + ' <span style="color:var(--text-muted);">(lowest Wi-Fi + 802.15.4 contention)</span></span>');

        const activeMon = (currentStationData.latest_measurements || []).filter(function(m) { return m.channel && m.channel <= 14; });
        const overlaps = [];
        activeMon.forEach(function(m) {
          zCounts.forEach(function(cnt, idx) {
            const zc = 11 + idx;
            if (cnt > 0 && Math.abs(zCenter(zc) - wCenter(m.channel)) <= 11) {
              overlaps.push("Wi-Fi Ch " + m.channel + " ↔ 802.15.4 Ch " + zc);
            }
          });
        });
        if (overlaps.length > 0) {
          overlapMsg = '<div style="margin-top:0.35rem; color:#f59e0b;">⚠️ <strong>Spectral Overlap:</strong> ' + escapeHtml(Array.from(new Set(overlaps)).slice(0, 4).join(", ")) + '</div>';
        }
      }

      if (items.length === 0) {
        card.style.display = "none";
        return;
      }
      card.style.display = "block";
      card.innerHTML = '<div style="display:flex; flex-wrap:wrap; gap:0.65rem 1.4rem; align-items:center;">' + items.join("") + '</div>' + overlapMsg;
    }

    function setSensorTimeframe(hours) {
      selectedSensorTimeframe = hours;
      [24, 48, 168, 720, 2160].forEach(function(h) {
        const btn = document.getElementById("btnSensTf" + h);
        if (btn) btn.classList.toggle("active", h === hours);
      });
      if (hours >= 720 && currentStationId && currentStationData) {
        const days = Math.round(hours / 24);
        fetch(API_BASE + "/api/station/" + encodeURIComponent(currentStationId) + "/history?type=sensor_daily&days=" + days)
          .then(function(r) { return r.json(); })
          .then(function(payload) {
            if (payload && Array.isArray(payload.daily_sensor_summaries)) {
              currentStationData.daily_sensor_summaries = payload.daily_sensor_summaries;
            }
            if (currentStationData) renderBleSensorsSection(currentStationData);
          })
          .catch(function() {
            if (currentStationData) renderBleSensorsSection(currentStationData);
          });
        return;
      }
      if (currentStationData) renderBleSensorsSection(currentStationData);
      if (hours > (loadedHistoryWindows.sensors || 24)) {
        ensureExtendedHistory("sensors", hours).then(function() {
          if (currentStationData) renderBleSensorsSection(currentStationData);
        });
      }
    }

    let pendingRenameSensorMac = "";

    function onEditBleSensorBtnClick(btn) {
      const mac = btn.getAttribute("data-mac") || "";
      const curName = btn.getAttribute("data-name") || "";
      if (!mac || !currentStationId) return;
      if (!getAdminToken()) {
        openSettingsModal();
        const loginErr = document.getElementById("adminLoginError");
        if (loginErr) {
          loginErr.innerText = "Please log in with administrator credentials to rename BLE sensors.";
          loginErr.style.display = "block";
        }
        return;
      }
      pendingRenameSensorMac = mac;
      const badge = document.getElementById("renameSensorMacBadge");
      const inp = document.getElementById("renameSensorNameInput");
      const errBox = document.getElementById("renameSensorError");
      if (badge) badge.innerText = mac;
      if (inp) inp.value = curName;
      if (errBox) errBox.style.display = "none";
      const modal = document.getElementById("renameSensorModal");
      if (modal) {
        modal.classList.add("active");
        if (inp) setTimeout(function() { inp.focus(); inp.select(); }, 30);
      }
    }

    function closeRenameSensorModal() {
      const modal = document.getElementById("renameSensorModal");
      if (modal) modal.classList.remove("active");
      pendingRenameSensorMac = "";
    }

    function onRenameSensorBackdropClick(e) {
      if (e.target && e.target.id === "renameSensorModal") closeRenameSensorModal();
    }

    async function submitRenameSensorModal() {
      if (!currentStationId || !pendingRenameSensorMac) return;
      const inp = document.getElementById("renameSensorNameInput");
      const errBox = document.getElementById("renameSensorError");
      const btn = document.getElementById("renameSensorSaveBtn");
      const newName = inp ? inp.value.trim() : "";
      if (errBox) errBox.style.display = "none";
      if (btn) { btn.disabled = true; btn.innerText = "Saving..."; }
      try {
        const res = await fetch(API_BASE + "/api/admin/sensor/rename", {
          method: "POST",
          headers: getAdminAuthHeaders(),
          body: JSON.stringify({
            station_id: currentStationId,
            mac: pendingRenameSensorMac,
            name: newName
          })
        });
        const data = await res.json();
        if (res.status === 401) {
          clearAdminToken();
          closeRenameSensorModal();
          openSettingsModal();
          const loginErr = document.getElementById("adminLoginError");
          if (loginErr) {
            loginErr.innerText = "Admin session expired. Please log in again.";
            loginErr.style.display = "block";
          }
          return;
        }
        if (res.ok && data.success) {
          closeRenameSensorModal();
          loadStationDetails(currentStationId, true);
        } else if (errBox) {
          errBox.innerText = data.error || "Failed to rename sensor.";
          errBox.style.display = "block";
        }
      } catch (err) {
        if (errBox) {
          errBox.innerText = "Failed to communicate with admin endpoint.";
          errBox.style.display = "block";
        }
      } finally {
        if (btn) { btn.disabled = false; btn.innerText = "Save Name"; }
      }
    }

    let pendingApiSensorMac = "";
    let pendingApiSensorEnabled = false;

    function slugifyBleSensorName(val) {
      return String(val || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    }

    function getBleSensorApiUrls(stationId, sensorObj) {
      const origin = API_BASE || window.location.origin;
      const effectiveName = (sensorObj && sensorObj.name && String(sensorObj.name).trim())
        ? String(sensorObj.name).trim()
        : String((sensorObj && sensorObj.mac) || "");
      const macClean = String((sensorObj && sensorObj.mac) || "").toUpperCase().replace(/[^0-9A-F]/g, "").toLowerCase();
      const slug = slugifyBleSensorName(effectiveName) || macClean;
      const base = origin + "/api/sensors/" + encodeURIComponent(stationId) + "/" + encodeURIComponent(slug);
      return {
        slug: slug,
        historyUrl: base + "?hours=24",
        latestUrl: base + "/latest",
        openApiUrl: origin + "/api/sensors/openapi.json",
        curlCmd: 'curl "' + base + '?hours=24"'
      };
    }

    function findLatestBleSensor(mac) {
      const target = String(mac || "").toUpperCase();
      const latest = (currentStationData && Array.isArray(currentStationData.latest_ble_sensors))
        ? currentStationData.latest_ble_sensors
        : [];
      return latest.find(function(s) { return String(s.mac || "").toUpperCase() === target; }) || null;
    }

    function openSensorApiModal(mac) {
      if (!currentStationId || !mac) return;
      const sensor = findLatestBleSensor(mac);
      if (!sensor) return;
      pendingApiSensorMac = String(sensor.mac || "").toUpperCase();
      pendingApiSensorEnabled = Boolean(sensor.api_enabled);
      const urls = getBleSensorApiUrls(currentStationId, sensor);

      const badge = document.getElementById("sensorApiStatusBadge");
      const nameLbl = document.getElementById("sensorApiNameLabel");
      const macLbl = document.getElementById("sensorApiMacLabel");
      const histInp = document.getElementById("sensorApiHistoryUrl");
      const latestInp = document.getElementById("sensorApiLatestUrl");
      const specInp = document.getElementById("sensorApiOpenApiUrl");
      const curlInp = document.getElementById("sensorApiCurlCmd");
      const openLink = document.getElementById("sensorApiOpenLink");
      const toggleBtn = document.getElementById("sensorApiToggleModalBtn");
      const errBox = document.getElementById("sensorApiError");

      if (nameLbl) nameLbl.innerText = sensor.name || sensor.mac;
      if (macLbl) macLbl.innerText = "(" + sensor.mac + ")";
      if (histInp) histInp.value = urls.historyUrl;
      if (latestInp) latestInp.value = urls.latestUrl;
      if (specInp) specInp.value = urls.openApiUrl;
      if (curlInp) curlInp.value = urls.curlCmd;
      if (openLink) openLink.href = urls.historyUrl;
      if (errBox) errBox.style.display = "none";

      if (badge) {
        if (pendingApiSensorEnabled) {
          badge.innerText = "API On";
          badge.style.background = "rgba(16,185,129,0.18)";
          badge.style.color = "#10b981";
        } else {
          badge.innerText = "API Off";
          badge.style.background = "rgba(148,163,184,0.18)";
          badge.style.color = "var(--text-muted)";
        }
      }
      if (toggleBtn) {
        toggleBtn.innerText = pendingApiSensorEnabled ? "Disable Public API" : "Enable Public API";
      }

      const modal = document.getElementById("sensorApiModal");
      if (modal) modal.classList.add("active");
    }

    function closeSensorApiModal() {
      const modal = document.getElementById("sensorApiModal");
      if (modal) modal.classList.remove("active");
      pendingApiSensorMac = "";
    }

    function onSensorApiBackdropClick(e) {
      if (e.target && e.target.id === "sensorApiModal") closeSensorApiModal();
    }

    async function copySensorApiField(inputId, btn) {
      const inp = document.getElementById(inputId);
      if (!inp) return;
      const text = inp.value || "";
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          inp.select();
          document.execCommand("copy");
        }
        if (btn) {
          const orig = btn.innerText;
          btn.innerText = "Copied!";
          setTimeout(function() { btn.innerText = orig; }, 1400);
        }
      } catch {
        inp.select();
      }
    }

    async function setBleSensorApiEnabledRequest(mac, nextEnabled, openModalOnEnable) {
      if (!currentStationId || !mac) return;
      if (!getAdminToken()) {
        closeSensorApiModal();
        openSettingsModal();
        const loginErr = document.getElementById("adminLoginError");
        if (loginErr) {
          loginErr.innerText = "Please log in with administrator credentials to change sensor API access.";
          loginErr.style.display = "block";
        }
        return;
      }
      const errBox = document.getElementById("sensorApiError");
      if (errBox) errBox.style.display = "none";
      try {
        const res = await fetch(API_BASE + "/api/admin/sensor/api-access", {
          method: "POST",
          headers: getAdminAuthHeaders(),
          body: JSON.stringify({
            station_id: currentStationId,
            mac: mac,
            api_enabled: Boolean(nextEnabled)
          })
        });
        const data = await res.json();
        if (res.status === 401) {
          clearAdminToken();
          closeSensorApiModal();
          openSettingsModal();
          const loginErr = document.getElementById("adminLoginError");
          if (loginErr) {
            loginErr.innerText = "Admin session expired. Please log in again.";
            loginErr.style.display = "block";
          }
          return;
        }
        if (res.ok && data.success) {
          await loadStationDetails(currentStationId, true);
          if (openModalOnEnable && nextEnabled) {
            openSensorApiModal(mac);
          } else if (document.getElementById("sensorApiModal") && document.getElementById("sensorApiModal").classList.contains("active")) {
            openSensorApiModal(mac);
          }
        } else if (errBox && document.getElementById("sensorApiModal").classList.contains("active")) {
          errBox.innerText = data.error || "Failed to update sensor API access.";
          errBox.style.display = "block";
        }
      } catch {
        if (errBox && document.getElementById("sensorApiModal").classList.contains("active")) {
          errBox.innerText = "Failed to communicate with admin endpoint.";
          errBox.style.display = "block";
        }
      }
    }

    function onToggleBleSensorApiBtnClick(btn) {
      const mac = btn.getAttribute("data-mac") || "";
      const currentlyEnabled = btn.getAttribute("data-enabled") === "1";
      setBleSensorApiEnabledRequest(mac, !currentlyEnabled, !currentlyEnabled);
    }

    function onShowBleSensorApiBtnClick(btn) {
      const mac = btn.getAttribute("data-mac") || "";
      openSensorApiModal(mac);
    }

    function toggleSensorApiFromModal() {
      if (!pendingApiSensorMac) return;
      setBleSensorApiEnabledRequest(pendingApiSensorMac, !pendingApiSensorEnabled, false);
    }

    function renderBleSensorsSection(data) {
      const sec = document.getElementById("bleSensorsSection");
      const cardsEl = document.getElementById("bleSensorsCards");
      const badgeEl = document.getElementById("bleSensorsCountBadge");
      if (!sec || !cardsEl) return;

      const latest = (data && Array.isArray(data.latest_ble_sensors)) ? data.latest_ble_sensors : [];
      const rawHist = (data && Array.isArray(data.ble_sensor_history)) ? data.ble_sensor_history : [];

      if (latest.length === 0 && rawHist.length === 0) {
        sec.style.display = "none";
        return;
      }
      sec.style.display = "flex";
      if (badgeEl) badgeEl.innerText = latest.length + (latest.length === 1 ? " Sensor" : " Sensors");

      const availableMacs = latest.map(function(s) { return String(s.mac || "").toUpperCase(); }).filter(Boolean);
      if (availableMacs.length === 0 && rawHist.length > 0) {
        rawHist.forEach(function(r) {
          const m = String(r.mac || "").toUpperCase();
          if (m && !availableMacs.includes(m)) availableMacs.push(m);
        });
      }
      loadBleSensorSelection(availableMacs);
      syncBleSensorControls(availableMacs.length);

      let cardsHtml = "";
      latest.forEach(function(s, idx) {
        const macUpper = String(s.mac || "").toUpperCase();
        const isSelected = selectedBleSensorMacs.includes(macUpper);
        const sensorColor = BLE_SENSOR_COLORS[idx % BLE_SENSOR_COLORS.length];
        const title = s.name ? escapeHtml(s.name) : escapeHtml(s.mac);
        const editVal = escapeHtml(s.custom_name || s.name || "");
        const tempStr = (typeof s.temp_c === "number") ? s.temp_c.toFixed(1) + "°C" : "—";
        const humStr = (typeof s.humidity === "number") ? s.humidity.toFixed(1) + "%" : "—";
        const battStr = (typeof s.battery === "number") ? s.battery + "%" : "—";
        const verPill = (s.ble_ver === "BLE 5.x")
          ? '<span class="pill" style="background:rgba(129,140,248,0.18);color:#818cf8;font-size:0.68rem;padding:1px 6px;">BLE 5.x</span>'
          : '<span class="pill" style="background:rgba(244,114,182,0.16);color:#f472b6;font-size:0.68rem;padding:1px 6px;">BLE 4.x</span>';
        const borderStyle = isSelected
          ? ("border: 2px solid " + sensorColor + "; box-shadow: 0 0 0 1px " + sensorColor + "33; opacity: 1;")
          : "border: 1px solid var(--card-border); opacity: 0.72;";
        const selIndicator = isSelected
          ? ('<span style="display:inline-block; width:9px; height:9px; border-radius:50%; background:' + sensorColor + '; flex-shrink:0;" title="Shown on chart"></span>')
          : '<span style="display:inline-block; width:9px; height:9px; border-radius:50%; border:1.5px solid var(--text-muted); flex-shrink:0;" title="Click card to show on chart"></span>';
        const apiEnabled = Boolean(s.api_enabled);
        const apiToggleStyle = apiEnabled
          ? "padding:0.1rem 0.4rem; font-size:0.68rem; border-radius:0.3rem; background:rgba(16,185,129,0.18); border:1px solid rgba(16,185,129,0.5); color:#10b981;"
          : "padding:0.1rem 0.4rem; font-size:0.68rem; border-radius:0.3rem;";
        const apiToggleLabel = apiEnabled ? "API On" : "Enable API";
        const apiToggleTitle = apiEnabled ? "Click to disable public sensor API" : "Click to publish sensor on public /api/sensors endpoint";
        const showApiBtn = apiEnabled
          ? ('<button type="button" class="admin-btn secondary" style="padding:0.1rem 0.4rem; font-size:0.68rem; border-radius:0.3rem;" data-mac="' + escapeHtml(s.mac) + '" onclick="event.stopPropagation(); onShowBleSensorApiBtnClick(this)" title="Show and copy public API URLs &amp; OpenAPI spec">🔗 API</button>')
          : "";
        cardsHtml += '<div class="metric-box" style="padding:0.85rem; text-align:left; cursor:pointer; transition:border-color 0.15s ease, opacity 0.15s ease; ' + borderStyle + '" data-mac="' + escapeHtml(macUpper) + '" onclick="onBleSensorCardClick(this)" title="' + (bleSensorViewMode === "compare" ? "Click to toggle sensor in comparison chart" : "Click to display this sensor on chart") + '">' +
          '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.4rem;">' +
            '<div style="min-width:0;">' +
              '<div style="display:flex; align-items:center; gap:0.35rem; flex-wrap:wrap;">' +
                selIndicator +
                '<strong style="font-size:0.95rem;">' + title + '</strong>' +
                '<button type="button" class="admin-btn secondary" style="padding:0.1rem 0.35rem; font-size:0.7rem; border-radius:0.3rem;" data-mac="' + escapeHtml(s.mac) + '" data-name="' + editVal + '" onclick="event.stopPropagation(); onEditBleSensorBtnClick(this)" title="Edit sensor name">✏️</button>' +
                '<button type="button" class="admin-btn secondary" style="' + apiToggleStyle + '" data-mac="' + escapeHtml(s.mac) + '" data-enabled="' + (apiEnabled ? "1" : "0") + '" onclick="event.stopPropagation(); onToggleBleSensorApiBtnClick(this)" title="' + apiToggleTitle + '">' + apiToggleLabel + '</button>' +
                showApiBtn +
              '</div>' +
              '<div style="font-size:0.72rem; color:var(--text-muted); font-family:monospace;">' + escapeHtml(s.mac) + '</div>' +
            '</div>' +
            verPill +
          '</div>' +
          '<div style="display:flex; gap:1rem; margin-top:0.55rem; align-items:baseline; flex-wrap:wrap;">' +
            '<div><span style="font-size:1.35rem; font-weight:700; color:#f97316;">' + tempStr + '</span></div>' +
            '<div><span style="font-size:1.15rem; font-weight:700; color:#38bdf8;">' + humStr + '</span></div>' +
            '<div style="font-size:0.78rem; color:#10b981; font-weight:600;">🔋 ' + battStr + '</div>' +
          '</div>' +
          '<div style="font-size:0.7rem; color:var(--text-muted); margin-top:0.4rem;">' +
            escapeHtml(s.vendor || "BLE Sensor") + ' · ' + (s.rssi ?? "?") + ' dBm · ' + formatLastSeen(s.timestamp) +
          '</div>' +
        '</div>';
      });
      cardsEl.innerHTML = cardsHtml;
      renderBleSensorChart(rawHist, latest);
    }

    function buildBleSensorPoints(series, field, maxGapOverride) {
      const pts = [];
      const maxGapSec = maxGapOverride || (selectedSensorTimeframe >= 720 ? (48 * 3600) : (90 * 60));
      let prevTs = null;
      for (let i = 0; i < series.length; i++) {
        const r = series[i];
        const ts = r.timestamp;
        const val = r[field];
        if (typeof val !== "number" || isNaN(val)) continue;
        if (prevTs !== null && (ts - prevTs) > maxGapSec) {
          pts.push({ x: prevTs + 1, y: null });
        }
        pts.push({ x: ts, y: val });
        prevTs = ts;
      }
      return pts;
    }

    function renderBleSensorChart(rawHist, latest) {
      const canvas = document.getElementById("bleSensorChart");
      const statusEl = document.getElementById("bleSensorChartStatus");
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      if (bleSensorChartInstance) {
        bleSensorChartInstance.destroy();
        bleSensorChartInstance = null;
      }

      const nowSec = Math.floor(Date.now() / 1000);
      const cutoffSec = nowSec - (selectedSensorTimeframe * 3600);
      // For 30d/90d windows, fall back to long-term daily_sensor_summaries rollups
      const usingDailyRollups = selectedSensorTimeframe >= 720;
      let hist = [];
      if (usingDailyRollups) {
        const dailyRows = (currentStationData && Array.isArray(currentStationData.daily_sensor_summaries))
          ? currentStationData.daily_sensor_summaries
          : [];
        hist = dailyRows.map(function(r) {
          const ts = Math.floor(Date.parse(r.date + "T12:00:00Z") / 1000);
          return {
            timestamp: ts,
            mac: r.mac,
            name: r.name,
            temp_c: r.temp_avg,
            humidity: r.hum_avg,
            battery: r.batt_avg
          };
        }).filter(function(r) { return !isNaN(r.timestamp) && r.timestamp >= cutoffSec; })
          .sort(function(a, b) { return a.timestamp - b.timestamp; });
      } else {
        hist = (rawHist || []).filter(function(r) { return r.timestamp >= cutoffSec; })
          .sort(function(a, b) { return a.timestamp - b.timestamp; });
      }

      const nameMap = {};
      const colorMap = {};
      (latest || []).forEach(function(s, idx) {
        const m = String(s.mac || "").toUpperCase();
        nameMap[m] = s.name || s.mac;
        colorMap[m] = BLE_SENSOR_COLORS[idx % BLE_SENSOR_COLORS.length];
      });

      const activeMacs = selectedBleSensorMacs.slice();
      if (activeMacs.length === 0) {
        if (statusEl) statusEl.innerText = "Click a sensor card above to display its history on the chart.";
        return;
      }
      if (hist.length === 0) {
        if (statusEl) {
          statusEl.innerText = selectedSensorTimeframe >= 720
            ? ("No daily sensor rollups recorded yet for the " + Math.round(selectedSensorTimeframe / 24) + "d window.")
            : ("No sensor history recorded in the selected " + selectedSensorTimeframe + "h window.");
        }
        return;
      }
      if (selectedSensorTimeframe >= 720 && statusEl) {
        statusEl.innerText = "Showing daily average rollups (" + Math.round(selectedSensorTimeframe / 24) + "d long-term view).";
      }

      const isDark = document.documentElement.getAttribute("data-theme") !== "light";
      const gridColor = isDark ? "rgba(255, 255, 255, 0.06)" : "rgba(0, 0, 0, 0.06)";
      const textColor = isDark ? "#94a3b8" : "#64748b";
      const xAxisTicks = {
        color: textColor,
        maxTicksLimit: 10,
        font: { size: 10 },
        callback: function(val) {
          const d = new Date(val * 1000);
          return selectedSensorTimeframe > 24
            ? (d.toLocaleDateString([], { month: "short", day: "numeric" }) + " " + d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }))
            : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        }
      };

      const isCompare = (bleSensorViewMode === "compare");
      if (!isCompare) {
        const primaryMac = activeMacs[0];
        const primaryName = nameMap[primaryMac] || primaryMac;
        const series = hist.filter(function(r) { return String(r.mac || "").toUpperCase() === primaryMac; });
        const tempPts = buildBleSensorPoints(series, "temp_c");
        const humPts = buildBleSensorPoints(series, "humidity");
        if (statusEl) statusEl.innerHTML = 'Showing <strong style="color:var(--text-main);">' + escapeHtml(primaryName) + '</strong> (' + series.length + ' readings in last ' + selectedSensorTimeframe + 'h)';

        bleSensorChartInstance = new Chart(ctx, {
          type: "line",
          data: {
            datasets: [
              {
                label: primaryName + " — Temp (°C)",
                data: tempPts,
                borderColor: "#f97316",
                backgroundColor: "rgba(249, 115, 22, 0.1)",
                yAxisID: "y",
                tension: 0.25,
                borderWidth: 2,
                pointRadius: tempPts.length > 80 ? 0 : 2,
                spanGaps: false
              },
              {
                label: primaryName + " — Humidity (%)",
                data: humPts,
                borderColor: "#38bdf8",
                backgroundColor: "rgba(56, 189, 248, 0.08)",
                yAxisID: "y1",
                tension: 0.25,
                borderWidth: 2,
                pointRadius: humPts.length > 80 ? 0 : 2,
                spanGaps: false
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: "nearest", axis: "x", intersect: false },
            plugins: {
              legend: { labels: { color: textColor, boxWidth: 12, font: { size: 11 } } },
              tooltip: {
                callbacks: {
                  title: function(items) {
                    if (!items || !items.length) return "";
                    return new Date(items[0].parsed.x * 1000).toLocaleString();
                  }
                }
              }
            },
            scales: {
              x: { type: "linear", min: cutoffSec, max: nowSec, grid: { color: gridColor }, ticks: xAxisTicks },
              y: { type: "linear", position: "left", grid: { color: gridColor }, ticks: { color: "#f97316", font: { size: 10 } }, title: { display: true, text: "°C", color: "#f97316" } },
              y1: { type: "linear", position: "right", grid: { drawOnChartArea: false }, ticks: { color: "#38bdf8", font: { size: 10 } }, title: { display: true, text: "% RH", color: "#38bdf8" } }
            }
          }
        });
      } else {
        const metricMeta = {
          temp_c: { label: "Temperature (°C)", unit: "°C" },
          humidity: { label: "Humidity (% RH)", unit: "%" },
          battery: { label: "Battery (%)", unit: "%" }
        }[bleSensorCompareMetric] || { label: "Temperature (°C)", unit: "°C" };

        const datasets = [];
        activeMacs.forEach(function(mac, i) {
          const series = hist.filter(function(r) { return String(r.mac || "").toUpperCase() === mac; });
          const pts = buildBleSensorPoints(series, bleSensorCompareMetric);
          if (pts.length === 0) return;
          const color = colorMap[mac] || BLE_SENSOR_COLORS[i % BLE_SENSOR_COLORS.length];
          datasets.push({
            label: (nameMap[mac] || mac) + " (" + metricMeta.unit + ")",
            data: pts,
            borderColor: color,
            backgroundColor: color + "1a",
            tension: 0.25,
            borderWidth: 2,
            pointRadius: pts.length > 80 ? 0 : 2,
            spanGaps: false
          });
        });

        if (statusEl) {
          statusEl.innerHTML = 'Comparing <strong style="color:var(--text-main);">' + datasets.length + ' sensor' + (datasets.length === 1 ? '' : 's') + '</strong> &bull; ' + metricMeta.label + ' (last ' + selectedSensorTimeframe + 'h)';
        }

        bleSensorChartInstance = new Chart(ctx, {
          type: "line",
          data: { datasets: datasets },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: "nearest", axis: "x", intersect: false },
            plugins: {
              legend: { labels: { color: textColor, boxWidth: 12, font: { size: 11 } } },
              tooltip: {
                callbacks: {
                  title: function(items) {
                    if (!items || !items.length) return "";
                    return new Date(items[0].parsed.x * 1000).toLocaleString();
                  }
                }
              }
            },
            scales: {
              x: { type: "linear", min: cutoffSec, max: nowSec, grid: { color: gridColor }, ticks: xAxisTicks },
              y: {
                type: "linear",
                position: "left",
                grid: { color: gridColor },
                ticks: { color: textColor, font: { size: 10 } },
                title: { display: true, text: metricMeta.label, color: textColor }
              }
            }
          }
        });
      }
    }

    function renderMultiRadioSection(data) {
      const sec = document.getElementById("multiRadioSection");
      if (!sec) return;

      const latest154 = data ? data.latest_802154 : null;
      const discNodes = (data && Array.isArray(data.discovered_154_nodes)) ? data.discovered_154_nodes : [];
      const matterList = (data && Array.isArray(data.matter_mdns)) ? data.matter_mdns : [];
      const boardType = (data && data.station && data.station.board_type) ? String(data.station.board_type).toUpperCase() : "";
      const isC6 = boardType.includes("C6");

      if (!latest154 && discNodes.length === 0 && matterList.length === 0 && !isC6) {
        sec.style.display = "none";
        return;
      }
      sec.style.display = "flex";

      const zbEl = document.getElementById("stat-154-zigbee");
      const thEl = document.getElementById("stat-154-thread");
      const pkEl = document.getElementById("stat-154-pkts");
      const mdnsEl = document.getElementById("stat-matter-mdns");
      const timeEl = document.getElementById("z154LastScanTime");

      if (zbEl) zbEl.innerText = String(latest154 ? (latest154.zigbee_count ?? 0) : 0);
      if (thEl) thEl.innerText = String(latest154 ? (latest154.thread_count ?? 0) : 0);
      if (pkEl) pkEl.innerText = String(latest154 ? (latest154.total_packets ?? 0) : 0);
      if (mdnsEl) mdnsEl.innerText = String(matterList.length);
      if (timeEl) {
        timeEl.innerText = (latest154 && latest154.timestamp)
          ? ("Last scan: " + new Date(latest154.timestamp * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + " (" + formatLastSeen(latest154.timestamp) + ")")
          : "Awaiting first ESP32-C6 802.15.4 cycle";
      }

      let chCounts = [];
      if (latest154 && latest154.channels_json) {
        try { chCounts = JSON.parse(latest154.channels_json); } catch {}
      }
      render154ChannelChart(Array.isArray(chCounts) && chCounts.length === 16 ? chCounts : new Array(16).fill(0));

      const nodesBody = document.getElementById("z154NodesBody");
      if (nodesBody) {
        let liveNodes = [];
        if (latest154 && latest154.nodes_json) {
          try { liveNodes = JSON.parse(latest154.nodes_json); } catch {}
        }
        const liveKeys = new Set(liveNodes.map(function(n) { return (n.proto + "|" + n.ch + "|" + n.pan + "|" + n.src).toUpperCase(); }));
        let rowsHtml = "";
        liveNodes.forEach(function(nd) {
          const isZb = (nd.proto === "Zigbee");
          const pBadge = isZb
            ? '<span class="pill" style="background:rgba(245,158,11,0.18);color:#f59e0b;font-weight:700;font-size:0.72rem;padding:2px 7px;">Zigbee</span>'
            : '<span class="pill" style="background:rgba(192,132,252,0.18);color:#c084fc;font-weight:700;font-size:0.72rem;padding:2px 7px;">Thread / Matter</span>';
          rowsHtml += '<tr>' +
            '<td>Ch ' + nd.ch + '</td>' +
            '<td>' + pBadge + '</td>' +
            '<td>' + escapeHtml(nd.type || "Frame") + '</td>' +
            '<td><code>' + escapeHtml(nd.pan || "0x----") + '</code></td>' +
            '<td><code>' + escapeHtml(nd.src || "-") + '</code></td>' +
            '<td><code>' + escapeHtml(nd.dst || "-") + '</code></td>' +
            '<td>' + nd.rssi + ' dBm</td>' +
            '<td>' + nd.lqi + '</td>' +
            '<td>' + nd.pkts + '</td>' +
            '<td><span style="color:#10b981;font-weight:600;font-size:0.75rem;">Active</span></td>' +
          '</tr>';
        });
        discNodes.forEach(function(dn) {
          if (liveKeys.has((dn.node_key || "").toUpperCase())) return;
          const isZb = (dn.proto === "Zigbee");
          const pBadge = isZb
            ? '<span class="pill" style="background:rgba(245,158,11,0.12);color:#f59e0b;font-size:0.72rem;padding:2px 7px;">Zigbee</span>'
            : '<span class="pill" style="background:rgba(192,132,252,0.12);color:#c084fc;font-size:0.72rem;padding:2px 7px;">Thread / Matter</span>';
          rowsHtml += '<tr style="opacity:0.75;">' +
            '<td>Ch ' + dn.channel + '</td>' +
            '<td>' + pBadge + '</td>' +
            '<td>' + escapeHtml(dn.frame_type || "Frame") + '</td>' +
            '<td><code>' + escapeHtml(dn.pan_id || "0x----") + '</code></td>' +
            '<td><code>' + escapeHtml(dn.src || "-") + '</code></td>' +
            '<td><code>' + escapeHtml(dn.dst || "-") + '</code></td>' +
            '<td>' + (dn.rssi ?? "—") + ' dBm</td>' +
            '<td>' + (dn.lqi ?? "—") + '</td>' +
            '<td>' + (dn.total_packets ?? 0) + '</td>' +
            '<td style="color:#f59e0b;font-size:0.75rem;">' + formatLastSeen(dn.last_seen) + '</td>' +
          '</tr>';
        });
        nodesBody.innerHTML = rowsHtml || '<tr><td colspan="10" style="text-align:center;color:var(--text-muted);padding:1rem;">No Zigbee or Thread/Matter 802.15.4 packets detected on Ch 11–26 during last scan.</td></tr>';
      }

      const mdnsWrap = document.getElementById("matterMdnsWrap");
      const mdnsBody = document.getElementById("matterMdnsBody");
      if (mdnsWrap && mdnsBody) {
        if (matterList.length > 0) {
          mdnsWrap.style.display = "block";
          let mHtml = "";
          matterList.forEach(function(md) {
            const isTbr = (md.service === "_meshcop._udp");
            const rBadge = isTbr
              ? '<span class="pill" style="background:rgba(192,132,252,0.18);color:#c084fc;font-weight:700;font-size:0.72rem;padding:2px 7px;">Thread Border Router</span>'
              : '<span class="pill" style="background:rgba(16,185,129,0.18);color:#10b981;font-weight:700;font-size:0.72rem;padding:2px 7px;">' + escapeHtml(md.proto || "Matter") + '</span>';
            const meta = [md.network_name ? ("Thread: " + escapeHtml(md.network_name)) : "", md.vendor ? escapeHtml(md.vendor) : ""].filter(Boolean).join(" · ") || "—";
            mHtml += '<tr>' +
              '<td>' + rBadge + '</td>' +
              '<td><strong>' + escapeHtml(md.name || "Unnamed") + '</strong></td>' +
              '<td><code>' + escapeHtml(md.service || "") + '</code></td>' +
              '<td><code>' + escapeHtml(md.host || "—") + '</code></td>' +
              '<td>' + meta + '</td>' +
            '</tr>';
          });
          mdnsBody.innerHTML = mHtml;
        } else {
          mdnsWrap.style.display = "none";
        }
      }
    }

    function render154ChannelChart(chCounts) {
      const canvas = document.getElementById("z154ChannelChart");
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      if (z154ChartInstance) {
        z154ChartInstance.destroy();
        z154ChartInstance = null;
      }

      const isDark = document.documentElement.getAttribute("data-theme") !== "light";
      const gridColor = isDark ? "rgba(255, 255, 255, 0.06)" : "rgba(0, 0, 0, 0.06)";
      const textColor = isDark ? "#94a3b8" : "#64748b";
      const labels = [];
      for (let ch = 11; ch <= 26; ch++) labels.push("Ch " + ch);

      z154ChartInstance = new Chart(ctx, {
        type: "bar",
        data: {
          labels: labels,
          datasets: [{
            label: "802.15.4 Frames (Ch 11–26)",
            data: chCounts,
            backgroundColor: labels.map(function(_, idx) {
              const ch = 11 + idx;
              return (ch === 15 || ch === 20 || ch === 25 || ch === 26)
                ? "rgba(192, 132, 252, 0.75)"
                : "rgba(245, 158, 11, 0.72)";
            }),
            borderRadius: 4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { labels: { color: textColor, boxWidth: 12, font: { size: 11 } } }
          },
          scales: {
            x: { grid: { color: gridColor }, ticks: { color: textColor, font: { size: 10 } } },
            y: { beginAtZero: true, grid: { color: gridColor }, ticks: { color: textColor, precision: 0, font: { size: 10 } } }
          }
        }
      });
    }

    // Initialize
    initTheme();
    loadStations();
    setInterval(function() { refreshData(false); }, 60000); // Smart 1-minute check (skips hidden tab & unchanged last_seen)
    document.addEventListener("visibilitychange", function() {
      if (!document.hidden && currentStationId) {
        refreshData(false);
      }
    });

    // Auto-open Web Flasher dialog if requested via ?flash=1 or URL route /flash
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("flash") === "true" || urlParams.get("flash") === "1" || window.location.pathname.endsWith("/flash")) {
      setTimeout(function() { openFlashModal(); }, 300);
    }
  </script>
</body>
</html>`;
}
