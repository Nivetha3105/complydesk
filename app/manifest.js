export default function manifest() {
  return {
    name: 'ComplyDesk',
    short_name: 'ComplyDesk',
    description: 'AICTE Approval Workflow & Compliance Monitoring (demo prototype)',
    start_url: '/',
    display: 'standalone',
    background_color: '#FAF7F2',
    theme_color: '#F4A300',
    icons: [
      {
        src: '/icons/icon-192.svg',
        sizes: '192x192',
        type: 'image/svg+xml',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.svg',
        sizes: '512x512',
        type: 'image/svg+xml',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-512.svg',
        sizes: '512x512',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
    ],
  };
}
