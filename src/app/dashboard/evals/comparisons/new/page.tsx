"use client";

import { useState, useEffect, Suspense, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save, Loader2, ArrowRight } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusBadge } from "@/components/evals/status-badge";
import { formatDriftScore } from "@/lib/utils";
import type { EvalRun } from "@/types/evals";

function NewComparisonForm() {
  const { getToken } = useAuth();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [baselineEvalId, setBaselineEvalId] = useState("");
  const [candidateEvalId, setCandidateEvalId] = useState("");

  // Evals data
  const [evalRuns, setEvalRuns] = useState<EvalRun[]>([]);
  const [loadingEvals, setLoadingEvals] = useState(true);

  const fetchEvals = useCallback(async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/evals?status=completed`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setEvalRuns(data.evalRuns || []);
      }
    } catch (err) {
      console.error("Error fetching evals:", err);
    } finally {
      setLoadingEvals(false);
    }
  }, [getToken]);

  useEffect(() => {
    fetchEvals();
  }, [fetchEvals]);

  const baselineEval = evalRuns.find((e) => e.id === baselineEvalId);
  const candidateEval = evalRuns.find((e) => e.id === candidateEvalId);

  // Filter candidate evals to same persona as baseline
  const candidateOptions = baselineEval
    ? evalRuns.filter(
        (e) => e.personaId === baselineEval.personaId && e.id !== baselineEvalId
      )
    : evalRuns;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!baselineEvalId) {
      setError("Baseline evaluation is required");
      return;
    }
    if (!candidateEvalId) {
      setError("Candidate evaluation is required");
      return;
    }

    setSaving(true);

    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/comparisons`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name: name.trim() || undefined,
          baselineEvalId,
          candidateEvalId,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        router.push(`/dashboard/evals/comparisons/${data.comparison.id}`);
      } else {
        const data = await res.json();
        setError(data.error || "Failed to create comparison");
      }
    } catch (err) {
      console.error("Error creating comparison:", err);
      setError("Failed to create comparison");
    } finally {
      setSaving(false);
    }
  };

  const renderEvalPreview = (evalRun: EvalRun | undefined, label: string) => {
    if (!evalRun) return null;

    const driftInfo =
      evalRun.avgDrift !== undefined
        ? formatDriftScore(evalRun.avgDrift)
        : null;

    return (
      <Card className="bg-muted/20">
        <CardContent className="pt-4">
          <p className="text-xs text-muted-foreground uppercase mb-2">
            {label}
          </p>
          <p className="font-semibold mb-2">{evalRun.name}</p>
          <div className="flex items-center gap-3 text-sm">
            <StatusBadge status={evalRun.status} size="sm" />
            {driftInfo && (
              <span
                className={`font-medium ${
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
            <span className="text-muted-foreground">
              {evalRun.sampleCount} samples
            </span>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/dashboard/evals?tab=comparisons">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold">New Comparison</h1>
          <p className="text-muted-foreground">
            Compare two evaluations to get a deployment recommendation.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-sm text-destructive text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Name (optional) */}
        <Card>
          <CardHeader>
            <CardTitle>Comparison Details</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <Label htmlFor="name">Name (optional)</Label>
              <Input
                id="name"
                placeholder="e.g., v2.0 vs v2.1 Comparison"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                A name will be auto-generated if not provided.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Eval Selection */}
        <Card>
          <CardHeader>
            <CardTitle>Select Evaluations</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {loadingEvals ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            ) : evalRuns.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-muted-foreground mb-4">
                  No completed evaluations available for comparison.
                </p>
                <Link href="/dashboard/evals/new">
                  <Button variant="outline">Run an Evaluation First</Button>
                </Link>
              </div>
            ) : (
              <>
                {/* Baseline */}
                <div className="space-y-2">
                  <Label>Baseline Evaluation *</Label>
                  <Select
                    value={baselineEvalId}
                    onValueChange={(v) => {
                      setBaselineEvalId(v);
                      // Reset candidate if it's no longer valid
                      if (candidateEvalId) {
                        const newBaseline = evalRuns.find((e) => e.id === v);
                        const currentCandidate = evalRuns.find(
                          (e) => e.id === candidateEvalId
                        );
                        if (
                          newBaseline &&
                          currentCandidate &&
                          newBaseline.personaId !== currentCandidate.personaId
                        ) {
                          setCandidateEvalId("");
                        }
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select baseline evaluation" />
                    </SelectTrigger>
                    <SelectContent>
                      {evalRuns.map((evalRun) => (
                        <SelectItem key={evalRun.id} value={evalRun.id}>
                          {evalRun.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {renderEvalPreview(baselineEval, "Baseline")}
                </div>

                {/* Arrow */}
                <div className="flex justify-center">
                  <ArrowRight className="w-6 h-6 text-muted-foreground" />
                </div>

                {/* Candidate */}
                <div className="space-y-2">
                  <Label>Candidate Evaluation *</Label>
                  <Select
                    value={candidateEvalId}
                    onValueChange={setCandidateEvalId}
                    disabled={!baselineEvalId}
                  >
                    <SelectTrigger>
                      <SelectValue
                        placeholder={
                          baselineEvalId
                            ? candidateOptions.length === 0
                              ? "No matching evaluations (same persona)"
                              : "Select candidate evaluation"
                            : "Select baseline first"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {candidateOptions.map((evalRun) => (
                        <SelectItem key={evalRun.id} value={evalRun.id}>
                          {evalRun.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {renderEvalPreview(candidateEval, "Candidate")}
                  {baselineEvalId && candidateOptions.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                      No other completed evaluations with the same persona.{" "}
                      <Link
                        href="/dashboard/evals/new"
                        className="text-primary hover:underline"
                      >
                        Run another evaluation
                      </Link>
                    </p>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="flex items-center justify-end gap-4">
          <Link href="/dashboard/evals?tab=comparisons">
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </Link>
          <Button
            type="submit"
            disabled={saving || !baselineEvalId || !candidateEvalId}
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Creating...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                Create Comparison
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}

export default function NewComparisonPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center p-12">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      }
    >
      <NewComparisonForm />
    </Suspense>
  );
}
