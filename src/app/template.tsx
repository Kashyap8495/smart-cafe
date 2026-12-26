import { ViewTransition } from 'react';

/** Re-made on every move to another page, which lets the old page fade out and the new one fade in. */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      <div>{children}</div>
    </ViewTransition>
  );
}
