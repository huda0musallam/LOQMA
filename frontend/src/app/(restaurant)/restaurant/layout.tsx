import type { ReactNode } from 'react';
import { RestaurantNavigation } from '../../_components/RestaurantNavigation';

/** Restaurant pages use a focused dashboard shell without public navigation. */
export default function RestaurantLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <>
      <RestaurantNavigation />
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
    </>
  );
}
