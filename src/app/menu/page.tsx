import { DishCard } from '@/components/landing/dish-card';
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
      <main className="mx-auto min-h-[60dvh] max-w-[88rem] px-5 py-10 sm:px-8 lg:px-14">
        <h1 className="font-display text-4xl font-semibold sm:text-5xl">Our menu</h1>
        {sections.length === 0 ? (
          <p className="mt-6 text-lg text-muted-foreground">The menu is not available right now. Please call us and we will tell you what is cooking.</p>
        ) : (
          <>
            <nav aria-label="Menu categories" className="sticky top-[4.25rem] z-20 -mx-5 mt-4 flex gap-2 overflow-x-auto bg-background px-5 py-3 sm:mx-0 sm:px-0">
              {sections.map((s) => <a key={s.id} href={`#c-${s.id}`} className="shrink-0 rounded-full border bg-card px-4 py-2 text-sm font-semibold hover:bg-accent">{s.name}</a>)}
            </nav>
            {sections.map((s) => (
              <section key={s.id} id={`c-${s.id}`} className="scroll-mt-36 pt-10">
                <h2 className="font-display text-3xl font-semibold">{s.name}</h2>
                {s.description && <p className="mt-1 text-muted-foreground">{s.description}</p>}
                <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {s.dishes.map((d) => <li key={d.id}><DishCard dish={d} /></li>)}
                </ul>
              </section>
            ))}
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
