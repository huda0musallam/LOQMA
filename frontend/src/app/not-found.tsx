import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'الصفحة غير موجودة' };

export default function NotFound() {
  return (
    <div className="grid max-w-2xl justify-items-start gap-4 py-12">
      <p className="font-mono text-xl text-muted-foreground">404</p>
      <h1 className="text-[32px] md:text-5xl">الصفحة غير موجودة</h1>
      <p>الصفحة التي تبحث عنها غير موجودة أو تم نقلها.</p>
      <Link href="/">العودة إلى الصفحة الرئيسية</Link>
    </div>
  );
}
