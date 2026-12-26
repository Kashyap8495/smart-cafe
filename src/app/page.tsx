import { Landing } from '@/components/landing/landing';

/** Fully static: no database or cookies, so it is served from the CDN instantly. */
export default function Home() {
  return <Landing />;
}
