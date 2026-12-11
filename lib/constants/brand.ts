/**
 * Single source of truth for application branding.
 * Update here to rebrand names, credits and logo paths.
 */
export const BRAND = {
  name: 'NB Projects',
  productName: 'NB Projects ERP',
  driverAppName: 'NB Projects Driver App',
  tagline: 'Enterprise Resource Planning System',
  developer: 'NB Projects',
  logo: '/logo.png',
  themeColor: '#0ea5e9',
  get copyright() {
    return `© ${new Date().getFullYear()} ${this.developer}. All rights reserved.`
  },
} as const
