"use client";

import { useState, useEffect, use, useCallback } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  FlaskConical,
  Clock,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge } from "@/components/evals/status-badge";
import { PersonaRadar } from "@/components/personas/persona-radar";
import { formatDriftScore, PERSONA_DIMENSIONS } from "@/lib/utils";
import type { EvalRun, EvalResult } from "@/types/evals";

interface Persona {
  id: string;
  name: string;
  dimensions: Record<string, number>;
}

export default function EvalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { getToken } = useAuth();
  const [evalRun, setEvalRun] = useState<EvalRun | null>(null);
  const [results, setResults] = useState<EvalResult[]>([]);
  const [persona, setPersona] = useState<Persona | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedResultId, setExpandedResultId] = useState<string | null>(null);

  const fetchEval = useCallback(async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/evals/${id}?includeResults=true`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setEvalRun(data.evalRun);
        setResults(data.results || []);

        // Fetch persona for radar chart
        if (data.evalRun?.personaId) {
          const personaRes = await fetch(
            `${API_URL}/v1/personas/${data.evalRun.personaId}`,
            {
              headers: token ? { Authorization: `Bearer ${token}` } : {},
            }
          );
          if (personaRes.ok) {
            const personaData = await personaRes.json();
            setPersona(personaData.persona);
          }
        }
      }
    } catch (error) {
      console.error("Error fetching eval:", error);
    } finally {
      setLoading(false);
    }
  }, [id, getToken]);

  useEffect(() => {
    fetchEval();
  }, [fetchEval]);

  // Poll for status updates if pending or running
  useEffect(() => {
    if (evalRun?.status === "pending" || evalRun?.status === "running") {
      const interval = setInterval(fetchEval, 3000);
      return () => clearInterval(interval);
    }
  }, [evalRun?.status, fetchEval]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!evalRun) {
    return (
      <div className="p-12 text-center">
        <FlaskConical className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
        <h3 className="text-lg font-semibold mb-2">Evaluation not found</h3>
        <Link href="/dashboard/evals">
          <Button variant="outline">Back to Evaluations</Button>
        </Link>
      </div>
    );
  }

  const driftInfo =
    evalRun.avgDrift !== undefined ? formatDriftScore(evalRun.avgDrift) : null;

  const duration =
    evalRun.completedAt && evalRun.createdAt
      ? Math.round(
          (new Date(evalRun.completedAt).getTime() -
            new Date(evalRun.createdAt).getTime()) /
            1000
        )
      : null;

  return (
    <div className="space-y-8">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link
          href="/dashboard/evals"
          className="hover:text-foreground flex items-center gap-1"
        >
          <ChevronLeft className="w-4 h-4" /> Evaluations
        </Link>
        <span>/</span>
        <span className="text-foreground font-medium">{evalRun.name}</span>
      </div>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight">{evalRun.name}</h1>
            <StatusBadge status={evalRun.status} />
          </div>
          {evalRun.personaName && (
            <p className="text-muted-foreground">
              Target persona:{" "}
              <Link
                href={`/dashboard/personas/${evalRun.personaId}`}
                className="text-primary hover:underline"
              >
                {evalRun.personaName}
              </Link>
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <Link href="/dashboard/comparisons/new">
            <Button variant="outline">Use in Comparison</Button>
          </Link>
        </div>
      </div>

      {/* Running/Pending Banner */}
      {(evalRun.status === "pending" || evalRun.status === "running") && (
        <Card className="bg-blue-500/10 border-blue-500/20">
          <CardContent className="py-4 flex items-center gap-3">
            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-500" />
            <span className="text-blue-500 font-medium">
              {evalRun.status === "pending"
                ? "Evaluation is queued..."
                : "Evaluation is running..."}
            </span>
          </CardContent>
        </Card>
      )}

      {/* Error Banner */}
      {evalRun.status === "failed" && evalRun.errorMessage && (
        <Card className="bg-destructive/10 border-destructive/20">
          <CardContent className="py-4 flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-destructive" />
            <span className="text-destructive">{evalRun.errorMessage}</span>
          </CardContent>
        </Card>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">{evalRun.sampleCount ?? "-"}</p>
            <p className="text-sm text-muted-foreground">Samples</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p
              className={`text-2xl font-bold ${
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
            <p className="text-sm text-muted-foreground">Average Drift</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p
              className={`text-2xl font-bold ${
                (evalRun.flaggedCount ?? 0) > 0 ? "text-drift-critical" : ""
              }`}
            >
              {evalRun.flaggedCount ?? "-"}
            </p>
            <p className="text-sm text-muted-foreground">Flagged</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">
              {duration !== null ? `${duration}s` : "-"}
            </p>
            <p className="text-sm text-muted-foreground">Duration</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="results">
        <TabsList>
          <TabsTrigger value="results">Results</TabsTrigger>
          <TabsTrigger value="dimensions">Dimensions</TabsTrigger>
          <TabsTrigger value="config">Configuration</TabsTrigger>
        </TabsList>

        {/* Results Tab */}
        <TabsContent value="results" className="space-y-4">
          {results.length === 0 ? (
            <Card className="p-8 text-center">
              <p className="text-muted-foreground">
                {evalRun.status === "completed"
                  ? "No results available"
                  : "Results will appear here when the evaluation completes"}
              </p>
            </Card>
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b border-border/50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase">
                        Sample
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase">
                        Drift
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase">
                        Status
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground uppercase">
                        Details
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {results.map((result) => {
                      const resultDrift = formatDriftScore(result.drift);
                      const isExpanded = expandedResultId === result.id;

                      return (
                        <>
                          <tr
                            key={result.id}
                            className="hover:bg-muted/30 cursor-pointer"
                            onClick={() =>
                              setExpandedResultId(isExpanded ? null : result.id)
                            }
                          >
                            <td className="px-4 py-3">
                              <p className="font-medium">{result.sampleId}</p>
                              {result.responseContent && (
                                <p className="text-sm text-muted-foreground truncate max-w-md">
                                  {result.responseContent.slice(0, 100)}...
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`font-semibold ${
                                  resultDrift.status === "healthy"
                                    ? "text-drift-healthy"
                                    : resultDrift.status === "warning"
                                    ? "text-drift-warning"
                                    : "text-drift-critical"
                                }`}
                              >
                                {resultDrift.value}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              {result.flagged ? (
                                <Badge
                                  variant="destructive"
                                  className="text-xs"
                                >
                                  Flagged
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-xs">
                                  OK
                                </Badge>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4 inline" />
                              ) : (
                                <ChevronRight className="w-4 h-4 inline" />
                              )}
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr key={`${result.id}-expanded`}>
                              <td colSpan={4} className="px-4 py-4 bg-muted/20">
                                <div className="space-y-4">
                                  {result.flagReason && (
                                    <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-sm">
                                      <p className="text-sm text-destructive">
                                        <strong>Flag reason:</strong>{" "}
                                        {result.flagReason}
                                      </p>
                                    </div>
                                  )}
                                  <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                                    {PERSONA_DIMENSIONS.map((dim) => {
                                      const score = result.scores[dim.id];
                                      const drift = result.driftDetails?.[dim.id];
                                      return (
                                        <div
                                          key={dim.id}
                                          className="p-2 bg-muted/30 rounded-sm text-center"
                                        >
                                          <p className="text-xs text-muted-foreground uppercase">
                                            {dim.label}
                                          </p>
                                          <p className="font-semibold">
                                            {score !== undefined
                                              ? `${Math.round(score)}%`
                                              : "-"}
                                          </p>
                                          {drift !== undefined && (
                                            <p
                                              className={`text-xs ${
                                                Math.abs(drift) < 10
                                                  ? "text-drift-healthy"
                                                  : Math.abs(drift) < 20
                                                  ? "text-drift-warning"
                                                  : "text-drift-critical"
                                              }`}
                                            >
                                              {drift > 0 ? "+" : ""}
                                              {Math.round(drift)}%
                                            </p>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                  {result.responseContent && (
                                    <div className="p-3 bg-muted/30 rounded-sm">
                                      <p className="text-xs text-muted-foreground uppercase mb-2">
                                        Response
                                      </p>
                                      <p className="text-sm whitespace-pre-wrap">
                                        {result.responseContent}
                                      </p>
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </TabsContent>

        {/* Dimensions Tab */}
        <TabsContent value="dimensions" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Radar Chart */}
            <Card>
              <CardHeader>
                <CardTitle>Personality Profile</CardTitle>
              </CardHeader>
              <CardContent>
                {evalRun.avgScores ? (
                  <div className="h-[400px]">
                    <PersonaRadar
                      dimensions={evalRun.avgScores}
                      showLabels={true}
                      className="w-full h-full"
                    />
                  </div>
                ) : (
                  <p className="text-muted-foreground text-center py-12">
                    No dimension data available
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Dimension Breakdown */}
            <Card>
              <CardHeader>
                <CardTitle>Dimension Breakdown</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {PERSONA_DIMENSIONS.map((dim) => {
                  const avgScore = evalRun.avgScores?.[dim.id];
                  const targetScore = persona?.dimensions?.[dim.id];

                  return (
                    <div key={dim.id} className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="font-medium">{dim.label}</span>
                        <span className="text-muted-foreground">
                          {avgScore !== undefined
                            ? `${Math.round(avgScore)}%`
                            : "-"}
                          {targetScore !== undefined && (
                            <span className="ml-2 text-xs">
                              (target: {Math.round(targetScore)}%)
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="h-2 bg-muted rounded-full overflow-hidden relative">
                        {targetScore !== undefined && (
                          <div
                            className="absolute top-0 bottom-0 w-0.5 bg-primary/50"
                            style={{ left: `${targetScore}%` }}
                          />
                        )}
                        <div
                          className="h-full transition-all"
                          style={{
                            width: `${avgScore ?? 0}%`,
                            backgroundColor: dim.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Config Tab */}
        <TabsContent value="config" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Evaluation Configuration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Created</p>
                  <p className="font-medium">
                    {new Date(evalRun.createdAt).toLocaleString()}
                  </p>
                </div>
                {evalRun.completedAt && (
                  <div>
                    <p className="text-sm text-muted-foreground">Completed</p>
                    <p className="font-medium">
                      {new Date(evalRun.completedAt).toLocaleString()}
                    </p>
                  </div>
                )}
                {evalRun.modelName && (
                  <div>
                    <p className="text-sm text-muted-foreground">Model</p>
                    <p className="font-medium">{evalRun.modelName}</p>
                  </div>
                )}
                {evalRun.datasetId && (
                  <div>
                    <p className="text-sm text-muted-foreground">Dataset</p>
                    <Link
                      href={`/dashboard/datasets/${evalRun.datasetId}`}
                      className="font-medium text-primary hover:underline"
                    >
                      View Dataset
                    </Link>
                  </div>
                )}
                {evalRun.checkpointId && (
                  <div>
                    <p className="text-sm text-muted-foreground">Checkpoint</p>
                    <Link
                      href={`/dashboard/checkpoints/${evalRun.checkpointId}`}
                      className="font-medium text-primary hover:underline"
                    >
                      View Checkpoint
                    </Link>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
