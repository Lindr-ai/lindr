import { cn } from "@/lib/utils";
import { CheckCircle, AlertCircle, XCircle } from "lucide-react";

type Recommendation = "ship" | "review" | "reject";

interface RecommendationBadgeProps {
  recommendation: Recommendation;
  className?: string;
  size?: "sm" | "md" | "lg";
  showDescription?: boolean;
}

const recommendationConfig: Record<
  Recommendation,
  {
    label: string;
    description: string;
    icon: typeof CheckCircle;
    className: string;
  }
> = {
  ship: {
    label: "Ship",
    description: "Personality is within tolerance. Safe to deploy.",
    icon: CheckCircle,
    className: "bg-drift-healthy/10 text-drift-healthy border-drift-healthy/20",
  },
  review: {
    label: "Review",
    description: "Mixed results. Manual review recommended before deploy.",
    icon: AlertCircle,
    className: "bg-drift-warning/10 text-drift-warning border-drift-warning/20",
  },
  reject: {
    label: "Reject",
    description: "Significant personality drift detected. Do not deploy.",
    icon: XCircle,
    className: "bg-drift-critical/10 text-drift-critical border-drift-critical/20",
  },
};

export function RecommendationBadge({
  recommendation,
  className,
  size = "md",
  showDescription = false,
}: RecommendationBadgeProps) {
  const config = recommendationConfig[recommendation];
  const Icon = config.icon;

  const sizeClasses = {
    sm: "px-2 py-0.5 text-xs",
    md: "px-3 py-1.5 text-sm",
    lg: "px-4 py-2 text-base",
  };

  const iconSizes = {
    sm: "w-3.5 h-3.5",
    md: "w-4 h-4",
    lg: "w-5 h-5",
  };

  if (showDescription) {
    return (
      <div
        className={cn(
          "flex items-start gap-3 rounded-sm border p-4",
          config.className,
          className
        )}
      >
        <Icon className={cn("w-6 h-6 mt-0.5 flex-shrink-0")} />
        <div className="space-y-1">
          <p className="font-semibold">{config.label}</p>
          <p className="text-sm opacity-80">{config.description}</p>
        </div>
      </div>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-sm border font-semibold uppercase tracking-wide",
        sizeClasses[size],
        config.className,
        className
      )}
    >
      <Icon className={iconSizes[size]} />
      {config.label}
    </span>
  );
}
