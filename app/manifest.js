import Link from 'next/link';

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
        src: '/icons/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ],
  };
}
