import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";
import Image from "next/image";

interface LogoMarkProps {
  className?: string;
  showWordmark?: boolean;
}

export function LogoMark({ className, showWordmark = true }: LogoMarkProps) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white">
        <Image
          src="/brand/eventflow-icon.png"
          alt={`${siteConfig.name} logo`}
          width={36}
          height={36}
          priority
          className="h-9 w-9 object-contain"
        />
      </span>
      {showWordmark && (
        <div className="min-w-0">
          <p className="truncate text-[15px] font-bold leading-none text-foreground">
            {siteConfig.name}
          </p>
          <p className="mt-1 truncate text-2xs font-semibold tracking-[0.08em] text-muted-foreground">
            {siteConfig.chineseName}
          </p>
        </div>
      )}
    </div>
  );
}
