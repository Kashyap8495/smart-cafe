import { MenuBrowser } from '@/components/landing/menu-browser';
import { PageHero } from '@/components/landing/page-hero';
import { SiteFooter } from '@/components/landing/site-footer';
import { SiteHeader } from '@/components/landing/site-header';
import { publicMenu } from '@/modules/menu/public';

export const metadata = { title: 'Menu' };
export const revalidate = 300;

export default async function MenuPage() {
  const sections = await publicMenu();
  return (
    <>
      <SiteHeader />
      <main>
        <PageHero note="Cooked fresh, every evening" title="Our menu" text="Pick a category, or search for your favourite." photo="/photos/pizza.webp" />
        <div className="mx-auto min-h-[60dvh] max-w-[88rem] px-5 py-8 sm:px-8 lg:px-14">
          {sections.length === 0 ? (
            <p className="text-lg text-muted-foreground">The menu is not available right now. Please call us and we will tell you what is cooking.</p>
          ) : (
            <MenuBrowser sections={sections} />
          )}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
