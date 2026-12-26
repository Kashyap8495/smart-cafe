import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Smokey Chilly',
    short_name: 'Smokey Chilly',
    description: 'Order at your table and run the café',
    start_url: '/',
    display: 'standalone',
    background_color: '#FAF7F2',
    theme_color: '#263A29',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Owner dashboard', url: '/admin' },
      { name: 'Kitchen display', url: '/kitchen' },
      { name: 'Staff', url: '/staff' },
    ],
  };
}
