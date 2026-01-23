"use client";

import { Check, Key, Radio, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

interface OnboardingProgressProps {
  currentStep: 1 | 2 | 3;
  completedSteps: number[];
}

const steps = [
  { id: 1, label: "API Key", icon: Key },
  { id: 2, label: "Connect", icon: Radio },
  { id: 3, label: "First Request", icon: Zap },
];

export function OnboardingProgress({ currentStep, completedSteps }: OnboardingProgressProps) {
  return (
    <div className="flex items-center justify-center gap-2 sm:gap-4 mb-6">
      {steps.map((step, index) => {
        const isCompleted = completedSteps.includes(step.id);
        const isCurrent = step.id === currentStep;
        const Icon = step.icon;

        return (
          <div key={step.id} className="flex items-center gap-2 sm:gap-4">
            <div
              className={cn(
                "flex items-center gap-2",
                isCompleted && "text-drift-healthy",
                isCurrent && !isCompleted && "text-brand-primary",
                !isCurrent && !isCompleted && "text-muted-foreground"
              )}
            >
              <div
                className={cn(
                  "w-8 h-8 rounded-full flex items-center justify-center transition-colors",
                  isCompleted && "bg-drift-healthy text-black",
                  isCurrent && !isCompleted && "bg-brand-primary text-black",
                  !isCurrent && !isCompleted && "bg-muted"
                )}
              >
                {isCompleted ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Icon className="w-4 h-4" />
                )}
              </div>
              <span className="text-sm font-medium hidden sm:block">{step.label}</span>
            </div>
            {index < steps.length - 1 && (
              <div
                className={cn(
                  "h-0.5 w-6 sm:w-12",
                  isCompleted ? "bg-drift-healthy" : "bg-muted"
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
