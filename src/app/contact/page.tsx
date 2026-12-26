import { PageHero } from '@/components/landing/page-hero';
import { SiteFooter } from '@/components/landing/site-footer';
import { SiteHeader } from '@/components/landing/site-header';
import { Visit } from '@/components/landing/visit';

export const metadata = { title: 'Contact us' };

export default function ContactPage() {
  return (
    <>
      <SiteHeader />
      <main>
        <PageHero title="Contact us" text="Call us, or drop by. We are on VIP Road in Vesu." photo="/photos/cafe-interior.webp" />
        <Visit title="Find us" />
      </main>
      <SiteFooter />
    </>
  );
}
