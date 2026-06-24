"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Microscope, Plus, Play, Pause, CheckCircle, XCircle, Clock } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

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

const statusConfig = {
  draft: { color: "bg-muted text-muted-foreground", icon: Clock, label: "Draft" },
  running: { color: "bg-blue-500/20 text-blue-500", icon: Play, label: "Running" },
  paused: { color: "bg-yellow-500/20 text-yellow-500", icon: Pause, label: "Paused" },
  completed: { color: "bg-green-500/20 text-green-500", icon: CheckCircle, label: "Completed" },
  failed: { color: "bg-red-500/20 text-red-500", icon: XCircle, label: "Failed" },
};

export default function ResearchPage() {
  const { getToken } = useAuth();
  const [experiments, setExperiments] = useState<ResearchExperiment[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchExperiments = useCallback(async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/research`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setExperiments(data.experiments);
      }
    } catch (error) {
      console.error("Error fetching experiments:", error);
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    fetchExperiments();
  }, [fetchExperiments]);

  // Poll for updates if any experiment is running
  useEffect(() => {
    const hasRunning = experiments.some((e) => e.status === "running");
    if (hasRunning) {
      const interval = setInterval(fetchExperiments, 5000);
      return () => clearInterval(interval);
    }
  }, [experiments, fetchExperiments]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Research</h1>
          <p className="text-muted-foreground mt-1">
            LLM personality stability experiments
          </p>
        </div>
        <Link href="/dashboard/research/new">
          <Button>
            <Plus className="w-4 h-4 mr-2" />
            New Experiment
          </Button>
        </Link>
      </div>

      {/* Stats Overview */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">{experiments.length}</p>
            <p className="text-sm text-muted-foreground">Total Experiments</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold text-blue-500">
              {experiments.filter((e) => e.status === "running").length}
            </p>
            <p className="text-sm text-muted-foreground">Running</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold text-green-500">
              {experiments.filter((e) => e.status === "completed").length}
            </p>
            <p className="text-sm text-muted-foreground">Completed</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">
              {experiments.reduce(
                (sum, e) => sum + (e.progress?.completedSamples ?? 0),
                0
              ).toLocaleString()}
            </p>
            <p className="text-sm text-muted-foreground">Total Samples</p>
          </CardContent>
        </Card>
      </div>

      {/* Experiments List */}
      {experiments.length === 0 ? (
        <Card className="p-12 text-center">
          <Microscope className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
          <h3 className="text-lg font-semibold mb-2">No experiments yet</h3>
          <p className="text-muted-foreground mb-4">
            Create your first personality research experiment to start measuring LLM personality stability.
          </p>
          <Link href="/dashboard/research/new">
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Create Experiment
            </Button>
          </Link>
        </Card>
      ) : (
        <div className="grid gap-4">
          {experiments.map((experiment) => {
            const status = statusConfig[experiment.status];
            const StatusIcon = status.icon;
            const progress = experiment.progress;
            const progressPercent = progress
              ? Math.round((progress.completedSamples / progress.totalSamples) * 100)
              : 0;

            return (
              <Link key={experiment.id} href={`/dashboard/research/${experiment.id}`}>
                <Card className="hover:bg-muted/30 transition-colors cursor-pointer">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="text-lg font-semibold truncate">{experiment.name}</h3>
                          <Badge className={status.color}>
                            <StatusIcon className="w-3 h-3 mr-1" />
                            {status.label}
                          </Badge>
                        </div>
                        {experiment.description && (
                          <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                            {experiment.description}
                          </p>
                        )}
                        <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
                          <span>
                            {experiment.config.models.length} model{experiment.config.models.length !== 1 ? "s" : ""}
                          </span>
                          <span>•</span>
                          <span>
                            {experiment.config.variables.temperatures?.length ?? 4} temperatures
                          </span>
                          <span>•</span>
                          <span>
                            {experiment.config.samplesPerCondition} samples/condition
                          </span>
                        </div>
                      </div>

                      {/* Progress */}
                      {progress && experiment.status !== "draft" && (
                        <div className="text-right">
                          <p className="text-2xl font-bold">{progressPercent}%</p>
                          <p className="text-sm text-muted-foreground">
                            {progress.completedSamples.toLocaleString()} / {progress.totalSamples.toLocaleString()}
                          </p>
                          {progress.failedSamples > 0 && (
                            <p className="text-sm text-red-500">
                              {progress.failedSamples} failed
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Progress Bar */}
                    {progress && experiment.status === "running" && (
                      <div className="mt-4">
                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all duration-500"
                            style={{ width: `${progressPercent}%` }}
                          />
                        </div>
                        {progress.currentCondition && (
                          <p className="text-xs text-muted-foreground mt-1">
                            Current: {progress.currentCondition}
                          </p>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
