import { cn } from "@/lib/utils";
import { Loader2, CheckCircle, XCircle, Clock } from "lucide-react";

type EvalStatus = "pending" | "running" | "completed" | "failed";

interface StatusBadgeProps {
  status: EvalStatus;
  className?: string;
  showIcon?: boolean;
  size?: "sm" | "md";
}

const statusConfig: Record<
  EvalStatus,
  {
    label: string;
    icon: typeof Clock;
    className: string;
    iconClassName?: string;
  }
> = {
  pending: {
    label: "Pending",
    icon: Clock,
    className: "bg-muted text-muted-foreground border-border",
  },
  running: {
    label: "Running",
    icon: Loader2,
    className: "bg-blue-500/10 text-blue-500 border-blue-500/20",
    iconClassName: "animate-spin",
  },
  completed: {
    label: "Completed",
    icon: CheckCircle,
    className: "bg-drift-healthy/10 text-drift-healthy border-drift-healthy/20",
  },
  failed: {
    label: "Failed",
    icon: XCircle,
    className: "bg-drift-critical/10 text-drift-critical border-drift-critical/20",
  },
};

export function StatusBadge({
  status,
  className,
  showIcon = true,
  size = "md",
}: StatusBadgeProps) {
  const config = statusConfig[status];
  const Icon = config.icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-sm border font-medium",
        size === "sm" ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-xs",
        config.className,
        className
      )}
    >
      {showIcon && (
        <Icon
          className={cn(
            size === "sm" ? "w-3 h-3" : "w-3.5 h-3.5",
            config.iconClassName
          )}
        />
      )}
      {config.label}
    </span>
  );
}
