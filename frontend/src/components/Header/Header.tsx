import Link from 'next/link';
import { APP_NAME } from '@/config/site';
import { NavLinks } from './NavLinks';

/** Foundation header. DESIGN.md §6 describes the full public Navbar that replaces it. */
export function Header() {
  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background">
      <div className="mx-auto flex min-h-(--header-height) max-w-content flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 md:px-6 lg:px-10">
        <Link href="/" className="text-xl font-bold text-foreground no-underline">
          {APP_NAME}
        </Link>
        <nav aria-label="القائمة الرئيسية">
          <NavLinks />
        </nav>
      </div>
    </header>
  );
}
