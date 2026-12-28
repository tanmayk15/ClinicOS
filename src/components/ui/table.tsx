import * as React from "react";
import { cn } from "@/lib/utils";

export function Table({
  className,
  label,
  ...props
}: React.TableHTMLAttributes<HTMLTableElement> & { label?: string }) {
  return (
    <div
      className="table-wrap"
      role="region"
      aria-label={label ?? "Data table"}
      tabIndex={0}
    >
      <table
        className={cn("w-full border-separate border-spacing-0 text-left text-[12.5px]", className)}
        {...props}
      />
    </div>
  );
}

export function TableHeader({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("sticky top-0 z-10", className)} {...props} />;
}

export function TableBody({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn(className)} {...props} />;
}

export function TableRow({ className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn("transition-colors hover:bg-[#f7faf9]", className)}
      {...props}
    />
  );
}

export function TableHead({ className, ...props }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn(
        "border-b border-[#dbe4e1] bg-[#f7faf9] px-3 py-2 text-[10.5px] font-bold tracking-[0.05em] text-[#536664] uppercase whitespace-nowrap",
        className,
      )}
      {...props}
    />
  );
}

export function TableCell({ className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn("border-b border-[#dbe4e1] px-3 py-2 align-middle", className)}
      {...props}
    />
  );
}
