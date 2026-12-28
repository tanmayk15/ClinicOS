import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-xs font-semibold transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b6b64]",
  {
    variants: {
      variant: {
        default: "bg-[#0b6b64] text-white hover:bg-[#07524c]",
        secondary: "bg-[#edf2f1] text-[#112220] hover:bg-[#dbe4e1]",
        outline:
          "border border-[#c2d1cc] bg-white text-[#324946] hover:border-[#0b6b64] hover:bg-[#e3f2ee] hover:text-[#07524c]",
        ghost: "bg-transparent text-[#324946] hover:bg-[#edf2f1] hover:text-[#112220]",
        destructive:
          "border border-[#f4c6c2] bg-[#fdeceb] text-[#8b261d] hover:bg-[#f9dcd9]",
      },
      size: {
        default: "h-9 px-3.5 text-[13px]",
        sm: "h-7.5 px-2.5 text-xs",
        xs: "h-7 px-2 text-[11.5px]",
        icon: "h-7 w-7 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { buttonVariants };
