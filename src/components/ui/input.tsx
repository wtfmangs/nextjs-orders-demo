import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const field =
  "h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none transition-[color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive";

export const Input = ({ className, ...props }: ComponentProps<"input">) => <input className={cn(field, className)} {...props} />;

/** Native <select>: keyboard and screen-reader support for free, works without JavaScript. */
export const NativeSelect = ({ className, ...props }: ComponentProps<"select">) => (
  <select className={cn(field, "pr-8", className)} {...props} />
);

export const Label = ({ className, ...props }: ComponentProps<"label">) => (
  <label className={cn("text-sm font-medium leading-none", className)} {...props} />
);
