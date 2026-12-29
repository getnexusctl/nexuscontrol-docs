import { defineConfig } from 'vitepress'

export default defineConfig({
  title: 'NexusControl Docs',
  description: 'Official technical documentation for the NexusControl Linux VPS control plane.',
  appearance: 'dark',

  // Default root base path (ready for a custom domain such as docs.nexusctl.org).
  // If deploying to https://<org>.github.io/<repo-name>/, change this to:
  // base: '/<repo-name>/',
  base: '/',

  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ['meta', { name: 'theme-color', media: '(prefers-color-scheme: light)', content: '#FAFAFA' }],
    ['meta', { name: 'theme-color', media: '(prefers-color-scheme: dark)', content: '#09090B' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: 'NexusControl Docs' }],
    ['meta', { property: 'og:title', content: 'NexusControl Docs — Precision Infrastructure Documentation' }],
    [
      'meta',
      {
        property: 'og:description',
        content: 'Official technical documentation for the NexusControl Linux VPS control plane.'
      }
    ],
    // Offline-safe progressive typography matching NexusControl frontend (Inter + JetBrains Mono)
    ['link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }],
    [
      'link',
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap'
      }
    ]
  ],

  srcExclude: ['_TEMPLATE.md', 'README.md'],
  lastUpdated: true,
  cleanUrls: true,

  markdown: {
    config: (md) => {
      // Prevent Vue from interpolating Go/Docker template syntax (e.g. {{json .}}) inside inline code spans.
      const defaultCodeInline = md.renderer.rules.code_inline
      md.renderer.rules.code_inline = (tokens, idx, options, env, self) => {
        tokens[idx].attrSet('v-pre', '')
        return defaultCodeInline
          ? defaultCodeInline(tokens, idx, options, env, self)
          : self.renderToken(tokens, idx, options)
      }
    }
  },

  themeConfig: {
    logo: {
      light: '/logo-light.svg',
      dark: '/logo-dark.svg',
      alt: 'NexusControl'
    },

    search: {
      provider: 'local'
    },

    outline: {
      level: [2, 3]
    },

    nav: [
      { text: 'Home', link: '/' },
      { text: 'Quickstart', link: '/00-getting-started/01-installation-and-auth' },
      { text: 'nexusctl.com', link: 'https://nexusctl.com' }
    ],

    sidebar: [
      {
        text: 'Getting Started',
        collapsed: false,
        items: [
          {
            text: 'Installation, Login & Auth',
            link: '/00-getting-started/01-installation-and-auth'
          },
          {
            text: 'Navigation & Spotlight',
            link: '/00-getting-started/02-navigation-and-spotlight'
          }
        ]
      },
      {
        text: 'Core Monitoring',
        collapsed: false,
        items: [
          {
            text: 'Overview & Telemetry',
            link: '/01-core-monitoring/01-overview'
          },
          {
            text: 'Audit Log',
            link: '/01-core-monitoring/02-audit-log'
          }
        ]
      },
      {
        text: 'Docker Platform',
        collapsed: false,
        items: [
          {
            text: 'Docker Core & Containers',
            link: '/02-docker-platform/01-docker-core'
          },
          {
            text: 'Stacks, Images, Volumes & Networks',
            link: '/02-docker-platform/02-docker-workloads'
          },
          {
            text: 'Registries, Env Profiles & Configs',
            link: '/02-docker-platform/03-docker-registries-env-configs'
          },
          {
            text: 'Activity, Schedules & Daemon Settings',
            link: '/02-docker-platform/04-docker-activity-schedules-settings'
          }
        ]
      },
      {
        text: 'Deployments',
        collapsed: false,
        items: [
          {
            text: 'Web Apps Hub',
            link: '/03-deployments/01-web-apps-hub'
          },
          {
            text: 'App Manager (PaaS & Systemd)',
            link: '/03-deployments/02-app-manager'
          },
          {
            text: 'Git Deployments (CI/CD)',
            link: '/03-deployments/03-git-deployments'
          }
        ]
      },
      {
        text: 'Web, Network & Security',
        collapsed: false,
        items: [
          {
            text: 'Domains & Nginx Proxy',
            link: '/04-web-network-security/01-domains-and-proxy'
          },
          {
            text: 'SSL & Certificates',
            link: '/04-web-network-security/02-ssl-certificates'
          },
          {
            text: 'Firewall & Shield',
            link: '/04-web-network-security/03-firewall-and-shield'
          },
          {
            text: 'Zero Trust VPN (WireGuard)',
            link: '/04-web-network-security/04-zero-trust-vpn'
          }
        ]
      },
      {
        text: 'Databases',
        collapsed: false,
        items: [
          {
            text: 'PostgreSQL',
            link: '/05-databases/01-postgresql'
          },
          {
            text: 'MySQL / MariaDB',
            link: '/05-databases/02-mysql-mariadb'
          },
          {
            text: 'Redis Cache',
            link: '/05-databases/03-redis'
          }
        ]
      },
      {
        text: 'Storage & Automation',
        collapsed: false,
        items: [
          {
            text: 'File Manager & Editor',
            link: '/06-storage-automation/01-file-manager'
          },
          {
            text: 'Backups & Cloud Sync',
            link: '/06-storage-automation/02-backups-and-cloud-sync'
          },
          {
            text: 'Cron & Systemd Tasks',
            link: '/06-storage-automation/03-cron-and-tasks'
          }
        ]
      },
      {
        text: 'Terminal & Administration',
        collapsed: false,
        items: [
          {
            text: 'Web Terminal',
            link: '/07-terminal-admin/01-web-terminal'
          },
          {
            text: 'Users & Roles',
            link: '/07-terminal-admin/02-users-and-roles'
          },
          {
            text: 'Notifications & Alerts',
            link: '/07-terminal-admin/03-notifications-and-alerts'
          },
          {
            text: 'Optimization Wizard',
            link: '/07-terminal-admin/04-optimization-wizard'
          },
          {
            text: 'System Settings & Self-Updater',
            link: '/07-terminal-admin/05-system-settings'
          },
          {
            text: 'License & Billing',
            link: '/07-terminal-admin/06-license-and-billing'
          }
        ]
      }
    ],

    footer: {
      message: 'Official technical documentation for NexusControl by <a href="https://xusworks.com/?utm_source=nexusctl-docs&utm_medium=footer">Xusworks</a>.',
      copyright: 'Copyright © NexusControl'
    }
  }
})
