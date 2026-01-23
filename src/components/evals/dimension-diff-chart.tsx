import { PERSONA_DIMENSIONS } from "@/lib/utils";
import type { DimensionDiff } from "@/types/evals";

interface DimensionDiffChartProps {
  diff: Record<string, DimensionDiff>;
  className?: string;
}

export function DimensionDiffChart({ diff, className }: DimensionDiffChartProps) {
  return (
    <div className={className}>
      <div className="space-y-3">
        {PERSONA_DIMENSIONS.map((dim) => {
          const dimDiff = diff[dim.id];
          if (!dimDiff) return null;

          // Values are already in 0-100 scale
          const baselinePercent = Math.round(dimDiff.baselineAvg);
          const candidatePercent = Math.round(dimDiff.candidateAvg);
          const deltaPercent = Math.round(dimDiff.delta);

          const directionColor =
            dimDiff.direction === "toward_target"
              ? "text-drift-healthy"
              : dimDiff.direction === "away_from_target"
              ? "text-drift-critical"
              : "text-muted-foreground";

          const barColor =
            dimDiff.direction === "toward_target"
              ? "bg-drift-healthy"
              : dimDiff.direction === "away_from_target"
              ? "bg-drift-critical"
              : "bg-muted-foreground";

          return (
            <div key={dim.id} className="space-y-1">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">{dim.label}</span>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">
                    {baselinePercent}% → {candidatePercent}%
                  </span>
                  <span className={`font-semibold ${directionColor}`}>
                    {deltaPercent > 0 ? "+" : ""}
                    {deltaPercent}%
                  </span>
                </div>
              </div>
              <div className="relative h-3 bg-muted rounded-full overflow-hidden">
                {/* Baseline bar */}
                <div
                  className="absolute top-0 left-0 h-full bg-muted-foreground/30 transition-all"
                  style={{ width: `${baselinePercent}%` }}
                />
                {/* Candidate bar */}
                <div
                  className={`absolute top-0 left-0 h-full transition-all ${barColor}`}
                  style={{ width: `${candidatePercent}%`, opacity: 0.7 }}
                />
                {/* Baseline marker */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-foreground"
                  style={{ left: `${baselinePercent}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex items-center justify-center gap-6 mt-6 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 bg-muted-foreground/30 rounded-sm" />
          <span>Baseline</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 bg-drift-healthy/70 rounded-sm" />
          <span>Improved</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 bg-drift-critical/70 rounded-sm" />
          <span>Regressed</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-0.5 h-3 bg-foreground" />
          <span>Baseline marker</span>
        </div>
      </div>
    </div>
  );
}
