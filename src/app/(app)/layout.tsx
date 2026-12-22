import { PackageIcon } from "lucide-react";
import { Suspense, type ReactNode } from "react";
import { LiveUpdates } from "@/components/live-updates";
import { NavLinks } from "@/components/nav-links";
import { Skeleton } from "@/components/ui/skeleton";
import { UserMenu } from "./user-menu";

/** Shell for every signed-in page: sidebar on desktop, top bar on phones. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-4 border-b bg-sidebar p-3 md:sticky md:top-0 md:h-svh md:w-60 md:border-r md:border-b-0 md:p-4">
        <div className="flex items-center justify-between gap-2 px-1 md:px-2">
          <span className="flex items-center gap-2 font-semibold">
            <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <PackageIcon className="size-4" />
            </span>
            Orders
          </span>
          <LiveUpdates />
        </div>
        <NavLinks />
        <div className="mt-auto hidden md:block">
          <Suspense fallback={<Skeleton className="h-12" />}>
            <UserMenu />
          </Suspense>
        </div>
      </aside>
      <main className="flex-1 p-4 md:p-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-6">{children}</div>
      </main>
    </div>
  );
}
