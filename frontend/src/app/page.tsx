import { APP_DESCRIPTION, APP_NAME } from '@/config/site';
import { ApiStatus } from './_components/ApiStatus';

/** Foundation page: confirms the frontend renders in Arabic/RTL and can reach the API. */
export default function HomePage() {
  return (
    <div className="grid gap-6">
      <h1 className="text-[32px] leading-[1.35] md:text-5xl">{APP_NAME}</h1>
      <p className="max-w-[60ch] text-lg leading-[1.7] text-muted-foreground md:text-xl">
        {APP_DESCRIPTION}
      </p>
      <p className="max-w-[60ch] text-muted-foreground">
        المشروع في مرحلة البنية الأساسية. تُبنى صفحات المنصة لاحقاً ضمن مهام فريق التطوير.
      </p>
      <ApiStatus />
    </div>
  );
}
