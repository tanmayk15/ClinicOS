import * as React from "react";
import { cn } from "@/lib/utils";

const baseControl =
  "w-full rounded-md border border-[#c2d1cc] bg-white px-2.5 text-[13px] font-normal text-[#112220] transition-colors placeholder:text-[#718581] hover:border-[#9bb3ac] focus:border-[#0b6b64] focus:outline-none focus:ring-3 focus:ring-[#0b6b64]/20 disabled:cursor-not-allowed disabled:bg-[#ebf1ef] disabled:text-[#536664]";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type = "text", ...props }, ref) => (
  <input
    ref={ref}
    type={type}
    className={cn(baseControl, "h-[34px]", className)}
    {...props}
  />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(baseControl, "min-h-[60px] resize-y py-1.5 leading-snug", className)}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(baseControl, "h-[34px] cursor-pointer pr-8", className)}
    {...props}
  />
));
Select.displayName = "Select";
