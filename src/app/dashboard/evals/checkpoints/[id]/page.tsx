"use client";

import { useState, useEffect, use } from "react";
import Link from "next/link";
import { ChevronLeft, GitBranch, FlaskConical, Cpu, Clock } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrainingMethodBadge } from "@/components/checkpoints/training-method-badge";
import { StatusBadge } from "@/components/evals/status-badge";
import { formatDriftScore } from "@/lib/utils";
import type { Checkpoint, EvalRun } from "@/types/evals";

export default function CheckpointDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { getToken } = useAuth();
  const [checkpoint, setCheckpoint] = useState<Checkpoint | null>(null);
  const [evalRuns, setEvalRuns] = useState<EvalRun[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCheckpoint = async () => {
      try {
        const token = await getToken();
        const res = await fetch(
          `${API_URL}/v1/checkpoints/${id}?includeEvalRuns=true`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          }
        );
        if (res.ok) {
          const data = await res.json();
          setCheckpoint(data.checkpoint);
          setEvalRuns(data.evalRuns || []);
        }
      } catch (error) {
        console.error("Error fetching checkpoint:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchCheckpoint();
  }, [id, getToken]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!checkpoint) {
    return (
      <div className="p-12 text-center">
        <GitBranch className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
        <h3 className="text-lg font-semibold mb-2">Checkpoint not found</h3>
        <Link href="/dashboard/evals?tab=checkpoints">
          <Button variant="outline">Back to Checkpoints</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link
          href="/dashboard/evals?tab=checkpoints"
          className="hover:text-foreground flex items-center gap-1"
        >
          <ChevronLeft className="w-4 h-4" /> Checkpoints
        </Link>
        <span>/</span>
        <span className="text-foreground font-medium">{checkpoint.name}</span>
      </div>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight">
              {checkpoint.name}
            </h1>
            <TrainingMethodBadge method={checkpoint.trainingMethod} />
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Cpu className="w-4 h-4" />
            <span className="font-mono">{checkpoint.modelBase}</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Link href={`/dashboard/evals/new?checkpointId=${checkpoint.id}`}>
            <Button>
              <FlaskConical className="w-4 h-4 mr-2" />
              Run Evaluation
            </Button>
          </Link>
        </div>
      </div>

      {/* Info Card */}
      <Card>
        <CardHeader>
          <CardTitle>Checkpoint Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <p className="text-sm text-muted-foreground">Model Base</p>
              <p className="font-mono font-medium">{checkpoint.modelBase}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Training Method</p>
              <div className="mt-1">
                <TrainingMethodBadge method={checkpoint.trainingMethod} />
                {!checkpoint.trainingMethod && (
                  <span className="text-muted-foreground">Not specified</span>
                )}
              </div>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Created</p>
              <p className="font-medium">
                {new Date(checkpoint.createdAt).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Evaluations</p>
              <p className="font-medium">{evalRuns.length}</p>
            </div>
          </div>

          {checkpoint.notes && (
            <div className="pt-4 border-t border-border/50">
              <p className="text-sm text-muted-foreground mb-2">Notes</p>
              <p className="text-sm whitespace-pre-wrap">{checkpoint.notes}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Associated Evals */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Associated Evaluations</CardTitle>
            <Link href={`/dashboard/evals/new?checkpointId=${checkpoint.id}`}>
              <Button variant="outline" size="sm">
                <FlaskConical className="w-4 h-4 mr-2" />
                New Eval
              </Button>
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          {evalRuns.length === 0 ? (
            <div className="text-center py-8">
              <FlaskConical className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
              <p className="text-muted-foreground">
                No evaluations yet for this checkpoint.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {evalRuns.map((evalRun) => {
                const driftInfo =
                  evalRun.avgDrift !== undefined
                    ? formatDriftScore(evalRun.avgDrift)
                    : null;

                return (
                  <Link
                    key={evalRun.id}
                    href={`/dashboard/evals/${evalRun.id}`}
                    className="flex items-center justify-between p-3 rounded-sm border border-border/50 hover:border-primary/30 hover:bg-muted/30 transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <StatusBadge status={evalRun.status} size="sm" />
                      <span className="font-medium">{evalRun.name}</span>
                    </div>
                    <div className="flex items-center gap-4 text-sm">
                      {driftInfo && (
                        <span
                          className={`font-semibold ${
                            driftInfo.status === "healthy"
                              ? "text-drift-healthy"
                              : driftInfo.status === "warning"
                              ? "text-drift-warning"
                              : "text-drift-critical"
                          }`}
                        >
                          {driftInfo.value} drift
                        </span>
                      )}
                      <span className="text-muted-foreground flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(evalRun.createdAt).toLocaleDateString(
                          undefined,
                          {
                            month: "short",
                            day: "numeric",
                          }
                        )}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
