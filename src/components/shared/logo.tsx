import Image from 'next/image';
import { BRAND } from '@/config/brand';
import { cn } from '@/lib/utils';

/**
 * The café's own logo. `full` carries the name and line, for large spots;
 * `mark` is just the chilli and flame, which stays readable when small.
 */
export function Logo({ variant = 'mark', size, className, alt = BRAND.name }: { variant?: 'full' | 'mark'; size: number; className?: string; alt?: string }) {
  return <Image src={variant === 'full' ? '/brand/logo.png' : '/brand/mark.png'} alt={alt} width={size} height={size} unoptimized priority className={cn('shrink-0 rounded-full', className)} />;
}
