'use client';

import Link from 'next/link';

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Error boundary for every route below the root layout. Shows a generic message only:
 * in production Next.js strips server error details, and we never display raw errors.
 */
export default function ErrorPage({ reset }: ErrorPageProps) {
  return (
    <div className="grid max-w-2xl justify-items-start gap-4 py-12" role="alert">
      <h1 className="text-[32px] md:text-5xl">حدث خطأ</h1>
      <p>تعذر عرض هذه الصفحة. حاول مجدداً أو عد إلى الصفحة الرئيسية.</p>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          className="min-h-11 cursor-pointer rounded-control bg-primary px-4 py-2 font-semibold text-primary-foreground transition-colors hover:bg-brand-slate/90"
          onClick={reset}
        >
          حاول مجدداً
        </button>
        <Link href="/">العودة إلى الصفحة الرئيسية</Link>
      </div>
    </div>
  );
}
