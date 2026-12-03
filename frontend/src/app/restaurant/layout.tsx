import type { ReactNode } from 'react';
import { RestaurantNavigation } from '../_components/RestaurantNavigation';

export default function RestaurantDonationsLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <>
      <RestaurantNavigation />
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
    </>
  );
}
