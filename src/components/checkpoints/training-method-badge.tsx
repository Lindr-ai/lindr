import { cn } from "@/lib/utils";

type TrainingMethod = "lora" | "full" | "dpo" | "rlhf" | "other";

interface TrainingMethodBadgeProps {
  method?: TrainingMethod;
  className?: string;
}

const methodConfig: Record<
  TrainingMethod,
  { label: string; className: string }
> = {
  lora: {
    label: "LoRA",
    className: "bg-purple-500/10 text-purple-500 border-purple-500/20",
  },
  full: {
    label: "Full Fine-tune",
    className: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  },
  dpo: {
    label: "DPO",
    className: "bg-green-500/10 text-green-500 border-green-500/20",
  },
  rlhf: {
    label: "RLHF",
    className: "bg-orange-500/10 text-orange-500 border-orange-500/20",
  },
  other: {
    label: "Other",
    className: "bg-muted text-muted-foreground border-border",
  },
};

export function TrainingMethodBadge({
  method,
  className,
}: TrainingMethodBadgeProps) {
  if (!method) return null;

  const config = methodConfig[method] || methodConfig.other;

  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded-sm border text-xs font-medium",
        config.className,
        className
      )}
    >
      {config.label}
    </span>
  );
}
