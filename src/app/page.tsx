import { Landing } from '@/components/landing/landing';
import { REVIEWS } from '@/config/reviews';
import { publicMenu } from '@/modules/menu/public';

/** Served from cache and rebuilt at most every five minutes, so menu edits show up without a deploy. */
export const revalidate = 300;

export default async function Home() {
  const dishes = (await publicMenu()).flatMap((s) => s.dishes).filter((d) => d.available);
  const popular = [...dishes.filter((d) => d.featured), ...dishes.filter((d) => !d.featured)].slice(0, 8);
  // Sample reviews are placeholders: never show them on a live site.
  const reviews = REVIEWS.filter((r) => !r.sample || process.env.APP_ENV === 'development');
  return <Landing popular={popular} reviews={reviews} />;
}
