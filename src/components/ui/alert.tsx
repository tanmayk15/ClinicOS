import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { cn } from "@/lib/utils";

const alertVariants = cva(
  "flex items-center justify-between gap-2.5 rounded-md border px-3 py-2 text-[12.5px] font-medium",
  {
    variants: {
      variant: {
        danger: "border-[#f4c6c2] bg-[#fdeceb] text-[#8b261d]",
        success: "border-[#bde3cf] bg-[#e6f4ed] text-[#125c3e]",
        neutral: "border-[#dbe4e1] bg-[#f7faf9] text-[#324946]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {
  onDismiss?: () => void;
  dismissLabel?: string;
}

export function Alert({
  className,
  variant = "neutral",
  onDismiss,
  dismissLabel = "Dismiss message",
  children,
  ...props
}: AlertProps) {
  const Icon = variant === "danger" ? AlertCircle : variant === "success" ? CheckCircle2 : null;
  return (
    <div className={cn(alertVariants({ variant }), className)} {...props}>
      <span className="flex min-w-0 items-center gap-2">
        {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
        <span>{children}</span>
      </span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded text-current opacity-70 transition hover:bg-black/5 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
