"use client";

import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
} from "recharts";
import { PERSONA_DIMENSIONS } from "@/lib/utils";

interface PersonaRadarProps {
  dimensions: Record<string, number>;
  className?: string;
  showLabels?: boolean;
  compact?: boolean;
}

export function PersonaRadar({ dimensions, className, showLabels = true, compact = false }: PersonaRadarProps) {
  // Dimensions are already in 0-100 scale
  const data = PERSONA_DIMENSIONS.map((dim) => ({
    subject: dim.label,
    value: dimensions[dim.id] || 0,
    fullMark: 100,
  }));

  const gridColor = "rgba(255, 255, 255, 0.15)";
  const labelColor = "rgba(255, 255, 255, 0.5)";
  const brandColor = "#D4A853";

  return (
    <div className={className}>
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart cx="50%" cy="50%" outerRadius={compact ? "65%" : "70%"} data={data}>
          <PolarGrid
            stroke={gridColor}
            strokeWidth={1}
            gridType="polygon"
          />
          {showLabels && (
            <PolarAngleAxis
              dataKey="subject"
              tick={{ fill: labelColor, fontSize: compact ? 8 : 10 }}
              tickLine={false}
            />
          )}
          {!showLabels && (
            <PolarAngleAxis
              dataKey="subject"
              tick={false}
              axisLine={{ stroke: gridColor, strokeWidth: 1 }}
            />
          )}
          <PolarRadiusAxis
            angle={90}
            domain={[0, 100]}
            tick={false}
            axisLine={false}
            tickCount={5}
          />
          <Radar
            name="Persona"
            dataKey="value"
            stroke={brandColor}
            strokeWidth={compact ? 1.5 : 2}
            fill={brandColor}
            fillOpacity={0.25}
            dot={!compact}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
