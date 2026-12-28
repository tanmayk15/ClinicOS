import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-semibold leading-tight whitespace-nowrap",
  {
    variants: {
      variant: {
        neutral: "bg-[#edf2f1] text-[#415552]",
        success: "bg-[#e6f4ed] text-[#125c3e]",
        info: "bg-[#e4f1f8] text-[#104e6e]",
        warning: "bg-[#fef4df] text-[#7a4b0b]",
        danger: "bg-[#fdeceb] text-[#8b261d]",
        outline: "border border-[#c2d1cc] bg-white text-[#324946]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
