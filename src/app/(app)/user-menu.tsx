import { LogOutIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { logout } from "../login/actions";

export async function UserMenu() {
  const user = await requireUser();
  return (
    <div className="flex items-center gap-2 rounded-md border bg-background p-2">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold" aria-hidden>
        {user.name.split(" ").map((part) => part[0]).join("")}
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="truncate font-medium">{user.name}</p>
        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
      </div>
      <form action={logout}>
        <Button variant="ghost" size="icon" type="submit" aria-label="Sign out" title="Sign out">
          <LogOutIcon />
        </Button>
      </form>
    </div>
  );
}
