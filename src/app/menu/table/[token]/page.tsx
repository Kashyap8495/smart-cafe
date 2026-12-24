import type { Metadata } from 'next';
import { CustomerApp } from '@/components/customer/app';

export const metadata: Metadata = { title: 'Menu', robots: { index: false } };

export default async function TableMenuPage({ params }: { params: Promise<{ token: string }> }) {
  return <CustomerApp token={(await params).token} />;
}
