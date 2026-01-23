"use client";

import { useState, useEffect, use } from "react";
import Link from "next/link";
import { ChevronLeft, GitCompare, ArrowRight, FlaskConical } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RecommendationBadge } from "@/components/evals/recommendation-badge";
import { StatusBadge } from "@/components/evals/status-badge";
import { DimensionDiffChart } from "@/components/evals/dimension-diff-chart";
import { formatDriftScore, PERSONA_DIMENSIONS } from "@/lib/utils";
import type { Comparison, EvalRun, DimensionDiff } from "@/types/evals";

interface ComparisonDetail {
  comparison: Comparison;
  baselineRun: EvalRun;
  candidateRun: EvalRun;
  summary: {
    improvedDimensions: string[];
    regressedDimensions: string[];
    unchangedDimensions: string[];
  };
}

export default function ComparisonDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { getToken } = useAuth();
  const [data, setData] = useState<ComparisonDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchComparison = async () => {
      try {
        const token = await getToken();
        const res = await fetch(`${API_URL}/v1/comparisons/${id}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const result = await res.json();
          setData(result);
        }
      } catch (error) {
        console.error("Error fetching comparison:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchComparison();
  }, [id, getToken]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-12 text-center">
        <GitCompare className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
        <h3 className="text-lg font-semibold mb-2">Comparison not found</h3>
        <Link href="/dashboard/evals?tab=comparisons">
          <Button variant="outline">Back to Comparisons</Button>
        </Link>
      </div>
    );
  }

  const { comparison, baselineRun, candidateRun, summary } = data;
  // overallImprovement is already a percentage (0-100 scale)
  const improvementPercent = Math.round(comparison.overallImprovement);

  const getDimensionLabel = (dimId: string) => {
    return PERSONA_DIMENSIONS.find((d) => d.id === dimId)?.label || dimId;
  };

  const renderEvalCard = (evalRun: EvalRun, label: string) => {
    const driftInfo =
      evalRun.avgDrift !== undefined
        ? formatDriftScore(evalRun.avgDrift)
        : null;

    return (
      <Card className="flex-1">
        <CardHeader className="pb-3">
          <p className="text-xs text-muted-foreground uppercase">{label}</p>
          <CardTitle className="text-lg">{evalRun.name}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2">
            <StatusBadge status={evalRun.status} size="sm" />
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <p className="text-muted-foreground">Samples</p>
              <p className="font-semibold">{evalRun.sampleCount ?? "-"}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Avg Drift</p>
              <p
                className={`font-semibold ${
                  driftInfo
                    ? driftInfo.status === "healthy"
                      ? "text-drift-healthy"
                      : driftInfo.status === "warning"
                      ? "text-drift-warning"
                      : "text-drift-critical"
                    : ""
                }`}
              >
                {driftInfo ? driftInfo.value : "-"}
              </p>
            </div>
          </div>
          <Link
            href={`/dashboard/evals/${evalRun.id}`}
            className="text-sm text-primary hover:underline"
          >
            View Details →
          </Link>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-8">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link
          href="/dashboard/evals?tab=comparisons"
          className="hover:text-foreground flex items-center gap-1"
        >
          <ChevronLeft className="w-4 h-4" /> Comparisons
        </Link>
        <span>/</span>
        <span className="text-foreground font-medium">
          {comparison.name || "Comparison"}
        </span>
      </div>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">
            {comparison.name || "Model Comparison"}
          </h1>
          <p className="text-muted-foreground">
            Comparing {baselineRun.name} vs {candidateRun.name}
          </p>
        </div>
      </div>

      {/* Recommendation Hero */}
      <RecommendationBadge
        recommendation={comparison.recommendation}
        size="lg"
        showDescription
      />

      {/* Overall Improvement */}
      <Card>
        <CardContent className="py-6">
          <div className="flex items-center justify-center gap-8">
            <div className="text-center">
              <p
                className={`text-4xl font-bold ${
                  improvementPercent > 0
                    ? "text-drift-healthy"
                    : improvementPercent < 0
                    ? "text-drift-critical"
                    : ""
                }`}
              >
                {improvementPercent > 0 ? "+" : ""}
                {improvementPercent}%
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                Overall Improvement Toward Target
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Eval Comparison Cards */}
      <div className="flex items-center gap-4">
        {renderEvalCard(baselineRun, "Baseline")}
        <ArrowRight className="w-8 h-8 text-muted-foreground flex-shrink-0" />
        {renderEvalCard(candidateRun, "Candidate")}
      </div>

      {/* Dimension Diff Chart */}
      <Card>
        <CardHeader>
          <CardTitle>Dimension-by-Dimension Comparison</CardTitle>
        </CardHeader>
        <CardContent>
          <DimensionDiffChart diff={comparison.diff} />
        </CardContent>
      </Card>

      {/* Summary Lists */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Improved */}
        <Card className="border-drift-healthy/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-drift-healthy flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-drift-healthy" />
              Improved ({summary.improvedDimensions.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {summary.improvedDimensions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No dimensions improved
              </p>
            ) : (
              <ul className="space-y-1">
                {summary.improvedDimensions.map((dimId) => {
                  const diff = comparison.diff[dimId];
                  return (
                    <li
                      key={dimId}
                      className="flex items-center justify-between text-sm"
                    >
                      <span>{getDimensionLabel(dimId)}</span>
                      <span className="text-drift-healthy font-medium">
                        +{Math.round(diff?.delta || 0)}%
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Regressed */}
        <Card className="border-drift-critical/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-drift-critical flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-drift-critical" />
              Regressed ({summary.regressedDimensions.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {summary.regressedDimensions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No dimensions regressed
              </p>
            ) : (
              <ul className="space-y-1">
                {summary.regressedDimensions.map((dimId) => {
                  const diff = comparison.diff[dimId];
                  return (
                    <li
                      key={dimId}
                      className="flex items-center justify-between text-sm"
                    >
                      <span>{getDimensionLabel(dimId)}</span>
                      <span className="text-drift-critical font-medium">
                        {Math.round(diff?.delta || 0)}%
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Unchanged */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-muted-foreground flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-muted-foreground" />
              Unchanged ({summary.unchangedDimensions.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {summary.unchangedDimensions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                All dimensions changed
              </p>
            ) : (
              <ul className="space-y-1 text-sm text-muted-foreground">
                {summary.unchangedDimensions.map((dimId) => (
                  <li key={dimId}>{getDimensionLabel(dimId)}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
