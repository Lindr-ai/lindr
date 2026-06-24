"use client";

import { useState, useEffect, use, useCallback } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  Play,
  Pause,
  Download,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PersonaRadar } from "@/components/personas/persona-radar";
import { PERSONA_DIMENSIONS } from "@/lib/utils";

interface ExperimentAnalytics {
  experimentId: string;
  totalSamples: number;
  validSamples: number;
  invalidSamples: number;
  invalidRate: number;
  modelProfiles: Array<{
    model: string;
    provider: string;
    sampleCount: number;
    validSampleCount: number;
    dimensions: Record<string, { mean: number; std: number; count: number }>;
    signalAgreement: Record<string, number>;
  }>;
  modelComparisons: Array<{
    modelA: string;
    modelB: string;
    cosineSimilarity: number;
    euclideanDistance: number;
    dimensionDeltas: Record<
      string,
      {
        delta: number;
        percentDelta: number;
        effectSize: number;
        significant: boolean;
      }
    >;
  }>;
  overallFingerprint: Record<string, number>;
  varianceDecomposition: {
    total: number;
    modelPercent: number;
    temperaturePercent: number;
    systemPromptPercent: number;
    contextLengthPercent: number;
    promptPercent: number;
    residualPercent: number;
  };
}

interface ResearchExperiment {
  id: string;
  name: string;
  description: string | null;
  status: "draft" | "running" | "paused" | "completed" | "failed";
  config: {
    models: Array<{ provider: string; model: string; displayName?: string }>;
    variables: {
      temperatures?: number[];
      systemPrompts?: Array<{ name: string }>;
      contextLengths?: Array<{ name: string }>;
    };
    samplesPerCondition: number;
  };
  progress: {
    totalSamples: number;
    completedSamples: number;
    failedSamples: number;
    currentCondition?: string;
  } | null;
  createdAt: string;
  completedAt: string | null;
}

const statusColors: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  running: "bg-blue-500/20 text-blue-500",
  paused: "bg-yellow-500/20 text-yellow-500",
  completed: "bg-green-500/20 text-green-500",
  failed: "bg-red-500/20 text-red-500",
};

export default function ExperimentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { getToken } = useAuth();
  const [experiment, setExperiment] = useState<ResearchExperiment | null>(null);
  const [analytics, setAnalytics] = useState<ExperimentAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);

  const fetchExperiment = useCallback(async () => {
    try {
      const token = await getToken();
      const res = await fetch(
        `${API_URL}/v1/research/${id}?includeAnalytics=true`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
      if (res.ok) {
        const data = await res.json();
        setExperiment(data.experiment);
        setAnalytics(data.analytics);
      }
    } catch (error) {
      console.error("Error fetching experiment:", error);
    } finally {
      setLoading(false);
    }
  }, [id, getToken]);

  useEffect(() => {
    fetchExperiment();
  }, [fetchExperiment]);

  // Poll for updates if running
  useEffect(() => {
    if (experiment?.status === "running") {
      const interval = setInterval(fetchExperiment, 5000);
      return () => clearInterval(interval);
    }
  }, [experiment?.status, fetchExperiment]);

  const startExperiment = async () => {
    setStarting(true);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/research/${id}/run`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        fetchExperiment();
      }
    } catch (error) {
      console.error("Error starting experiment:", error);
    } finally {
      setStarting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!experiment) {
    return (
      <div className="p-12 text-center">
        <h3 className="text-lg font-semibold mb-2">Experiment not found</h3>
        <Link href="/dashboard/research">
          <Button variant="outline">Back to Research</Button>
        </Link>
      </div>
    );
  }

  const progress = experiment.progress;
  const progressPercent = progress
    ? Math.round((progress.completedSamples / progress.totalSamples) * 100)
    : 0;

  return (
    <div className="space-y-8">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link
          href="/dashboard/research"
          className="hover:text-foreground flex items-center gap-1"
        >
          <ChevronLeft className="w-4 h-4" /> Research
        </Link>
        <span>/</span>
        <span className="text-foreground font-medium">{experiment.name}</span>
      </div>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight">
              {experiment.name}
            </h1>
            <Badge className={statusColors[experiment.status]}>
              {experiment.status}
            </Badge>
          </div>
          {experiment.description && (
            <p className="text-muted-foreground">{experiment.description}</p>
          )}
        </div>
        <div className="flex items-center gap-3">
          {experiment.status === "draft" && (
            <Button onClick={startExperiment} disabled={starting}>
              {starting ? (
                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Play className="w-4 h-4 mr-2" />
              )}
              Start Experiment
            </Button>
          )}
          {experiment.status === "completed" && analytics && (
            <Button variant="outline">
              <Download className="w-4 h-4 mr-2" />
              Export Data
            </Button>
          )}
        </div>
      </div>

      {/* Running Banner */}
      {experiment.status === "running" && progress && (
        <Card className="bg-blue-500/10 border-blue-500/20">
          <CardContent className="py-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-500" />
                <span className="text-blue-500 font-medium">
                  Experiment is running...
                </span>
              </div>
              <span className="text-blue-500 font-bold">{progressPercent}%</span>
            </div>
            <div className="h-2 bg-blue-500/20 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-500 transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex justify-between text-sm text-muted-foreground mt-2">
              <span>
                {progress.completedSamples.toLocaleString()} /{" "}
                {progress.totalSamples.toLocaleString()} samples
              </span>
              {progress.failedSamples > 0 && (
                <span className="text-red-500">
                  {progress.failedSamples} failed
                </span>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">
              {experiment.config.models.length}
            </p>
            <p className="text-sm text-muted-foreground">Models</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">
              {analytics?.validSamples?.toLocaleString() ?? "-"}
            </p>
            <p className="text-sm text-muted-foreground">Valid Samples</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold text-red-500">
              {analytics?.invalidSamples ?? "-"}
            </p>
            <p className="text-sm text-muted-foreground">Invalid</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">
              {analytics?.modelComparisons.length ?? "-"}
            </p>
            <p className="text-sm text-muted-foreground">Comparisons</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">
              {analytics
                ? `${Math.round((1 - analytics.invalidRate) * 100)}%`
                : "-"}
            </p>
            <p className="text-sm text-muted-foreground">Success Rate</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="fingerprints">
        <TabsList>
          <TabsTrigger value="fingerprints">Model Fingerprints</TabsTrigger>
          <TabsTrigger value="variance">Variance Analysis</TabsTrigger>
          <TabsTrigger value="comparisons">Model Comparisons</TabsTrigger>
          <TabsTrigger value="config">Configuration</TabsTrigger>
        </TabsList>

        {/* Fingerprints Tab */}
        <TabsContent value="fingerprints" className="space-y-6">
          {analytics?.modelProfiles && analytics.modelProfiles.length > 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {analytics.modelProfiles.map((profile) => (
                <Card key={profile.model}>
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      <span className="truncate">
                        {profile.model.split("/").pop()}
                      </span>
                      <Badge variant="outline">{profile.provider}</Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[300px]">
                      <PersonaRadar
                        dimensions={Object.fromEntries(
                          Object.entries(profile.dimensions).map(([k, v]) => [
                            k,
                            v.mean,
                          ])
                        )}
                        showLabels={true}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="mt-4 text-sm text-muted-foreground text-center">
                      {profile.validSampleCount.toLocaleString()} samples
                    </div>
                  </CardContent>
                </Card>
              ))}

              {/* Overall Fingerprint */}
              {analytics.overallFingerprint && (
                <Card className="lg:col-span-2">
                  <CardHeader>
                    <CardTitle>Overall Fingerprint (All Models)</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[400px]">
                      <PersonaRadar
                        dimensions={analytics.overallFingerprint}
                        showLabels={true}
                        className="w-full h-full"
                      />
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          ) : (
            <Card className="p-12 text-center">
              <p className="text-muted-foreground">
                {experiment.status === "draft"
                  ? "Start the experiment to generate model fingerprints"
                  : "Waiting for results..."}
              </p>
            </Card>
          )}
        </TabsContent>

        {/* Variance Tab */}
        <TabsContent value="variance" className="space-y-6">
          {analytics?.varianceDecomposition ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Variance Decomposition</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Which factors contribute most to personality variation?
                  </p>
                </CardHeader>
                <CardContent className="space-y-4">
                  {[
                    { key: "model", label: "Model Choice", color: "bg-blue-500" },
                    { key: "temperature", label: "Temperature", color: "bg-orange-500" },
                    { key: "systemPrompt", label: "System Prompt", color: "bg-purple-500" },
                    { key: "contextLength", label: "Context Length", color: "bg-green-500" },
                    { key: "prompt", label: "Prompt Content", color: "bg-pink-500" },
                    { key: "residual", label: "Residual (Noise)", color: "bg-gray-500" },
                  ].map(({ key, label, color }) => {
                    const percent =
                      analytics.varianceDecomposition[
                        `${key}Percent` as keyof typeof analytics.varianceDecomposition
                      ];
                    return (
                      <div key={key} className="space-y-1">
                        <div className="flex justify-between text-sm">
                          <span className="font-medium">{label}</span>
                          <span className="text-muted-foreground">
                            {typeof percent === "number"
                              ? `${percent.toFixed(1)}%`
                              : "-"}
                          </span>
                        </div>
                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                          <div
                            className={`h-full ${color} transition-all`}
                            style={{
                              width: `${typeof percent === "number" ? percent : 0}%`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Key Insights</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {analytics.varianceDecomposition.modelPercent > 30 && (
                    <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-md">
                      <p className="text-sm">
                        <strong>Model choice</strong> accounts for{" "}
                        {analytics.varianceDecomposition.modelPercent.toFixed(1)}%
                        of personality variance. Different models have distinct
                        "personalities."
                      </p>
                    </div>
                  )}
                  {analytics.varianceDecomposition.temperaturePercent > 15 && (
                    <div className="p-3 bg-orange-500/10 border border-orange-500/20 rounded-md">
                      <p className="text-sm">
                        <strong>Temperature</strong> causes{" "}
                        {analytics.varianceDecomposition.temperaturePercent.toFixed(1)}%
                        of variance. Higher temperatures increase personality
                        variability.
                      </p>
                    </div>
                  )}
                  {analytics.varianceDecomposition.systemPromptPercent > 10 && (
                    <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-md">
                      <p className="text-sm">
                        <strong>System prompts</strong> influence{" "}
                        {analytics.varianceDecomposition.systemPromptPercent.toFixed(1)}%
                        of variance. Framing affects perceived personality.
                      </p>
                    </div>
                  )}
                  {analytics.varianceDecomposition.residualPercent > 40 && (
                    <div className="p-3 bg-muted border border-border rounded-md">
                      <p className="text-sm">
                        <strong>
                          {analytics.varianceDecomposition.residualPercent.toFixed(1)}%
                        </strong>{" "}
                        of variance is unexplained. This represents inherent
                        personality instability or measurement noise.
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          ) : (
            <Card className="p-12 text-center">
              <p className="text-muted-foreground">
                {experiment.status === "draft"
                  ? "Start the experiment to compute variance analysis"
                  : "Waiting for results..."}
              </p>
            </Card>
          )}
        </TabsContent>

        {/* Comparisons Tab */}
        <TabsContent value="comparisons" className="space-y-6">
          {analytics?.modelComparisons && analytics.modelComparisons.length > 0 ? (
            <div className="space-y-4">
              {analytics.modelComparisons.map((comparison, idx) => (
                <Card key={idx}>
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      <span>
                        {comparison.modelA.split("/").pop()} vs{" "}
                        {comparison.modelB.split("/").pop()}
                      </span>
                      <Badge
                        variant={
                          comparison.cosineSimilarity > 0.9
                            ? "outline"
                            : comparison.cosineSimilarity > 0.7
                            ? "secondary"
                            : "destructive"
                        }
                      >
                        {(comparison.cosineSimilarity * 100).toFixed(1)}% similar
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                      {PERSONA_DIMENSIONS.map((dim) => {
                        const delta = comparison.dimensionDeltas[dim.id];
                        if (!delta) return null;
                        return (
                          <div
                            key={dim.id}
                            className={`p-2 rounded-sm text-center ${
                              delta.significant
                                ? "bg-yellow-500/10 border border-yellow-500/20"
                                : "bg-muted/30"
                            }`}
                          >
                            <p className="text-xs text-muted-foreground uppercase">
                              {dim.label}
                            </p>
                            <p
                              className={`font-semibold ${
                                Math.abs(delta.delta) > 10
                                  ? "text-yellow-500"
                                  : ""
                              }`}
                            >
                              {delta.delta > 0 ? "+" : ""}
                              {delta.delta.toFixed(1)}
                            </p>
                            {delta.significant && (
                              <p className="text-xs text-yellow-500">sig.</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Card className="p-12 text-center">
              <p className="text-muted-foreground">
                {experiment.status === "draft"
                  ? "Start the experiment to generate model comparisons"
                  : analytics?.modelProfiles?.length === 1
                  ? "Need at least 2 models for comparison"
                  : "Waiting for results..."}
              </p>
            </Card>
          )}
        </TabsContent>

        {/* Config Tab */}
        <TabsContent value="config" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Experiment Configuration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Created</p>
                  <p className="font-medium">
                    {new Date(experiment.createdAt).toLocaleString()}
                  </p>
                </div>
                {experiment.completedAt && (
                  <div>
                    <p className="text-sm text-muted-foreground">Completed</p>
                    <p className="font-medium">
                      {new Date(experiment.completedAt).toLocaleString()}
                    </p>
                  </div>
                )}
                <div>
                  <p className="text-sm text-muted-foreground">
                    Samples per Condition
                  </p>
                  <p className="font-medium">
                    {experiment.config.samplesPerCondition}
                  </p>
                </div>
              </div>

              <div className="border-t border-border pt-4">
                <p className="text-sm text-muted-foreground mb-2">Models</p>
                <div className="flex flex-wrap gap-2">
                  {experiment.config.models.map((model, idx) => (
                    <Badge key={idx} variant="outline">
                      {model.displayName ?? model.model}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="border-t border-border pt-4">
                <p className="text-sm text-muted-foreground mb-2">Temperatures</p>
                <div className="flex flex-wrap gap-2">
                  {experiment.config.variables.temperatures?.map((temp, idx) => (
                    <Badge key={idx} variant="secondary">
                      {temp}
                    </Badge>
                  ))}
                </div>
              </div>

              {experiment.config.variables.systemPrompts && (
                <div className="border-t border-border pt-4">
                  <p className="text-sm text-muted-foreground mb-2">
                    System Prompts
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {experiment.config.variables.systemPrompts.map(
                      (prompt, idx) => (
                        <Badge key={idx} variant="secondary">
                          {prompt.name}
                        </Badge>
                      )
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
