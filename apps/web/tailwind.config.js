// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
//
// Copyright 2026 TLU-OpenCoreSQN (https://github.com/TLU-OpenCoreSQN/dx-desk)
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: 'var(--color-background)',
        surface: {
          DEFAULT: 'var(--color-surface)',
          muted: 'var(--color-surface-muted)',
          hover: 'var(--color-surface-hover)',
          card: 'var(--color-surface-card)',
          sidebar: 'var(--color-surface-sidebar)',
          warm: 'var(--color-surface-warm, var(--color-surface-muted))',
        },
        content: {
          DEFAULT: 'var(--color-content)',
          muted: 'var(--color-content-muted)',
          subtle: 'var(--color-content-subtle)',
        },
        edge: {
          DEFAULT: 'var(--color-edge)',
          subtle: 'var(--color-edge-subtle)',
          strong: 'var(--color-edge-strong)',
          control: 'var(--color-edge-control)',
        },
        primary: {
          DEFAULT: 'var(--color-primary)',
          hover: 'var(--color-primary-hover)',
          active: 'var(--color-primary-active)',
          tint: 'var(--color-primary-tint)',
          border: 'var(--color-primary-border)',
          text: 'var(--color-primary-text)',
          ink: 'var(--color-primary-ink)',
        },
        // Solid fills that carry white labels in both light and dark mode.
        action: {
          success: 'var(--color-action-success)',
          'success-hover': 'var(--color-action-success-hover)',
          danger: 'var(--color-action-danger)',
          'danger-hover': 'var(--color-action-danger-hover)',
          warning: 'var(--color-action-warning)',
          pending: 'var(--color-action-pending)',
        },
        state: {
          hover: 'var(--color-state-hover)',
          selected: 'var(--color-state-selected)',
          'selected-edge': 'var(--color-state-selected-edge)',
          'disabled-bg': 'var(--color-state-disabled-bg)',
          'disabled-text': 'var(--color-state-disabled-text)',
        },
        ring: 'var(--color-ring)',
        status: {
          success: 'var(--color-status-success)',
          'success-bg': 'var(--color-status-success-bg)',
          'success-border': 'var(--color-status-success-border)',
          'success-solid': 'var(--color-status-success-solid)',
          warning: 'var(--color-status-warning)',
          'warning-bg': 'var(--color-status-warning-bg)',
          'warning-border': 'var(--color-status-warning-border)',
          'warning-solid': 'var(--color-status-warning-solid)',
          danger: 'var(--color-status-danger)',
          'danger-bg': 'var(--color-status-danger-bg)',
          'danger-border': 'var(--color-status-danger-border)',
          'danger-solid': 'var(--color-status-danger-solid)',
          info: 'var(--color-status-info)',
          'info-bg': 'var(--color-status-info-bg)',
          'info-border': 'var(--color-status-info-border)',
          'info-solid': 'var(--color-status-info-solid)',
          pending: 'var(--color-status-pending)',
          'pending-bg': 'var(--color-status-pending-bg)',
          'pending-border': 'var(--color-status-pending-border)',
          'pending-solid': 'var(--color-status-pending-solid)',
          neutral: 'var(--color-status-neutral)',
          'neutral-bg': 'var(--color-status-neutral-bg)',
          'neutral-border': 'var(--color-status-neutral-border)',
          'neutral-solid': 'var(--color-status-neutral-solid)',
        },
        // Legacy backward compatibility mappings
        success: {
          DEFAULT: 'var(--color-status-success)',
          hover: 'var(--color-success-hover)',
          tint: 'var(--color-status-success-bg)',
          border: 'var(--color-status-success-border)',
        },
        warning: {
          DEFAULT: 'var(--color-status-warning)',
          hover: 'var(--amber-600)',
          tint: 'var(--color-status-warning-bg)',
          border: 'var(--color-status-warning-border)',
        },
        danger: {
          DEFAULT: 'var(--color-status-danger)',
          hover: 'var(--color-danger-hover)',
          tint: 'var(--color-status-danger-bg)',
          border: 'var(--color-status-danger-border)',
        },
        info: {
          DEFAULT: 'var(--color-status-info)',
          hover: 'var(--blue-700)',
          tint: 'var(--color-status-info-bg)',
          border: 'var(--color-status-info-border)',
        },
        purple: {
          DEFAULT: 'var(--color-status-pending)',
          hover: 'var(--violet-600)',
          tint: 'var(--color-status-pending-bg)',
          border: 'var(--color-status-pending-border)',
        },
        navy: {
          50: '#deeef8',
          100: '#c5e2f3',
          200: '#9bc8e8',
          300: '#64a7da',
          400: '#3488cb',
          500: '#0a78be',
          600: '#08639e',
          700: '#07507f',
          800: '#08436a',
          900: '#0c3858',
          950: '#07243b',
        },
      },
      borderRadius: {
        xs: 'var(--radius-xs, 2px)',
        sm: 'var(--radius-sm, 4px)',
        DEFAULT: 'var(--radius-md, 6px)',
        md: 'var(--radius-md, 6px)',
        lg: 'var(--radius-lg, 8px)',
        xl: 'var(--radius-xl, 12px)',
        '2xl': 'var(--radius-2xl, 16px)',
        full: 'var(--radius-full, 9999px)',
      },
      // Two elevation levels only; cards and panels use borders (DESIGN.md).
      boxShadow: {
        raised: 'var(--shadow-raised)',
        overlay: 'var(--shadow-overlay)',
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
        mono: ['var(--font-mono)'],
      },
    },
  },
  plugins: [],
};
