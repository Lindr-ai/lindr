'use client';

import { useCallback, useRef } from 'react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

interface LikertScaleProps {
  dimension: { id: string; label: string; description: string };
  value: number | null | undefined;
  onChange: (value: number | null) => void;
}

const SCALE_POINTS = [1, 2, 3, 4, 5, 6, 7] as const;

export function LikertScale({ dimension, value, onChange }: LikertScaleProps) {
  const groupRef = useRef<HTMLDivElement>(null);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (value === null || value === undefined) {
          onChange(1);
        } else if (value < 7) {
          onChange(value + 1);
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (value === null || value === undefined) {
          onChange(7);
        } else if (value > 1) {
          onChange(value - 1);
        }
      }
    },
    [value, onChange]
  );

  const isSelected = (point: number) => value === point;
  const isCantTell = value === null;

  return (
    <div className="space-y-2 py-3">
      <div className="flex items-center gap-2">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="font-medium text-sm cursor-help border-b border-dotted border-muted-foreground/50">
                {dimension.label}
              </span>
            </TooltipTrigger>
            <TooltipContent side="top" className="max-w-xs">
              <p>{dimension.description}</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>

      <div className="flex items-center gap-2">
        <div
          ref={groupRef}
          role="radiogroup"
          aria-label={`${dimension.label} rating`}
          className="flex items-center gap-1.5 flex-1"
          onKeyDown={handleKeyDown}
        >
          <span className="text-xs text-muted-foreground w-16 text-right shrink-0">Very Low</span>

          {SCALE_POINTS.map((point) => (
            <button
              key={point}
              type="button"
              role="radio"
              aria-checked={isSelected(point)}
              aria-label={`${dimension.label}: ${point}`}
              tabIndex={isSelected(point) || (value === undefined && point === 1) ? 0 : -1}
              onClick={() => onChange(point)}
              className={`
                w-9 h-9 rounded-full text-sm font-medium transition-all
                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2
                ${
                  isSelected(point)
                    ? 'bg-primary text-primary-foreground shadow-sm scale-110'
                    : 'bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground'
                }
              `}
            >
              {point}
            </button>
          ))}

          <span className="text-xs text-muted-foreground w-16 shrink-0">Very High</span>
        </div>

        <button
          type="button"
          role="radio"
          aria-checked={isCantTell}
          aria-label={`${dimension.label}: Can't tell`}
          onClick={() => onChange(null)}
          className={`
            px-2.5 h-9 rounded-full text-xs font-medium transition-all whitespace-nowrap
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2
            ${
              isCantTell
                ? 'bg-secondary text-secondary-foreground shadow-sm'
                : 'bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground'
            }
          `}
        >
          Can&apos;t tell
        </button>
      </div>
    </div>
  );
}
