import { APP_NAME } from '@/config/site';

export function Footer() {
  return (
    <footer className="border-t border-border bg-card text-sm text-muted-foreground">
      <div className="mx-auto max-w-content px-4 py-6 md:px-6 lg:px-10">
        <p>
          © {new Date().getFullYear()} {APP_NAME}
        </p>
      </div>
    </footer>
  );
}
