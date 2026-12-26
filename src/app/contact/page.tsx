import { SiteFooter } from '@/components/landing/site-footer';
import { SiteHeader } from '@/components/landing/site-header';
import { Visit } from '@/components/landing/visit';

export const metadata = { title: 'Contact us' };

export default function ContactPage() {
  return (
    <>
      <SiteHeader />
      <main><Visit title="Contact us" heading="h1" /></main>
      <SiteFooter />
    </>
  );
}
