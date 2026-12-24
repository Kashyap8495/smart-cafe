'use client';

import { Download, Printer, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function InvoiceActions({ pdf, shareText }: { pdf: string; shareText: string }) {
  return (
    <div className="mb-3 flex flex-wrap justify-end gap-2 print:hidden">
      <Button variant="outline" onClick={() => window.print()}><Printer /> Print</Button>
      <Button asChild variant="outline"><a href={pdf}><Download /> PDF</a></Button>
      <Button asChild><a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer"><Share2 /> WhatsApp</a></Button>
    </div>
  );
}
