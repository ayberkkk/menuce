import { cn } from "@/lib/utils";

export function Logo({ className, withSlogan }: { className?: string; withSlogan?: boolean }) {
  return (
    <div className={cn("flex flex-col items-center leading-none", className)}>
      <span className="font-semibold tracking-tight">
        Menü<span className="text-primary">ce</span>
      </span>
      {withSlogan && (
        <span className="mt-2 text-sm font-normal text-muted-foreground">Menün cebinde.</span>
      )}
    </div>
  );
}
