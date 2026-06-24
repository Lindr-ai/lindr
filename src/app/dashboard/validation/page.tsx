"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { ClipboardCheck, Plus, Clock, Play, Loader2, CheckCircle, XCircle } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const statusConfig: Record<string, { color: string; icon: any; label: string }> = {
  draft: { color: "bg-muted text-muted-foreground", icon: Clock, label: "Draft" },
  sampling: { color: "bg-blue-500/20 text-blue-500", icon: Play, label: "Sampling" },
  annotating: { color: "bg-orange-500/20 text-orange-500", icon: Loader2, label: "Annotating" },
  analyzing: { color: "bg-purple-500/20 text-purple-500", icon: Loader2, label: "Analyzing" },
  completed: { color: "bg-green-500/20 text-green-500", icon: CheckCircle, label: "Completed" },
  failed: { color: "bg-red-500/20 text-red-500", icon: XCircle, label: "Failed" },
};

export default function ValidationPage() {
  const { getToken } = useAuth();
  const [studies, setStudies] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchStudies = useCallback(async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/validation`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setStudies(data.studies ?? []);
      }
    } catch (error) {
      console.error("Error fetching validation studies:", error);
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    fetchStudies();
  }, [fetchStudies]);

  // Poll for updates when any study is in an active state
  useEffect(() => {
    const hasActive = studies.some((s) =>
      ["sampling", "annotating", "analyzing"].includes(s.status)
    );
    if (hasActive) {
      const interval = setInterval(fetchStudies, 5000);
      return () => clearInterval(interval);
    }
  }, [studies, fetchStudies]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  const activeCount = studies.filter((s) =>
    ["sampling", "annotating", "analyzing"].includes(s.status)
  ).length;
  const completedCount = studies.filter((s) => s.status === "completed").length;
  const totalSamples = studies.reduce((sum, s) => sum + (s.sampleCount ?? 0), 0);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Validation Studies</h1>
          <p className="text-muted-foreground mt-1">
            Human annotation validation for Lindr personality scoring
          </p>
        </div>
        <Link href="/dashboard/validation/new">
          <Button>
            <Plus className="w-4 h-4 mr-2" />
            New Study
          </Button>
        </Link>
      </div>

      {/* Stats Overview */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">{studies.length}</p>
            <p className="text-sm text-muted-foreground">Total Studies</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold text-blue-500">{activeCount}</p>
            <p className="text-sm text-muted-foreground">Active</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold text-green-500">{completedCount}</p>
            <p className="text-sm text-muted-foreground">Completed</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">{totalSamples.toLocaleString()}</p>
            <p className="text-sm text-muted-foreground">Total Samples</p>
          </CardContent>
        </Card>
      </div>

      {/* Studies List */}
      {studies.length === 0 ? (
        <Card className="p-12 text-center">
          <ClipboardCheck className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
          <h3 className="text-lg font-semibold mb-2">No validation studies yet</h3>
          <p className="text-muted-foreground mb-4">
            Create your first validation study to start measuring Lindr scoring accuracy against human annotations.
          </p>
          <Link href="/dashboard/validation/new">
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Create Study
            </Button>
          </Link>
        </Card>
      ) : (
        <div className="grid gap-4">
          {studies.map((study) => {
            const status = statusConfig[study.status] ?? statusConfig.draft;
            const StatusIcon = status.icon;
            const targets = study.config?.targetSamples ?? study.targetSamples ?? {};
            const totalTarget =
              (targets.llm ?? 0) + (targets.human ?? 0) + (targets.synthetic ?? 0) + (targets.edgeCases ?? 0);
            const progress = study.progress ?? {};
            const samplingPercent = totalTarget > 0
              ? Math.round(((progress.samplesGenerated ?? 0) / totalTarget) * 100)
              : 0;
            const annotationPercent = (progress.samplesGenerated ?? 0) > 0
              ? Math.round(((progress.samplesAnnotated ?? 0) / (progress.samplesGenerated ?? 1)) * 100)
              : 0;

            return (
              <Link key={study.id} href={`/dashboard/validation/${study.id}`}>
                <Card className="hover:bg-muted/30 transition-colors cursor-pointer">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="text-lg font-semibold truncate">{study.name}</h3>
                          <Badge className={status.color}>
                            <StatusIcon className="w-3 h-3 mr-1" />
                            {status.label}
                          </Badge>
                        </div>
                        {study.description && (
                          <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                            {study.description}
                          </p>
                        )}
                        <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
                          {targets.llm > 0 && <span>{targets.llm} LLM</span>}
                          {targets.human > 0 && (
                            <>
                              <span>·</span>
                              <span>{targets.human} Human</span>
                            </>
                          )}
                          {targets.synthetic > 0 && (
                            <>
                              <span>·</span>
                              <span>{targets.synthetic} Synthetic</span>
                            </>
                          )}
                          {targets.edgeCases > 0 && (
                            <>
                              <span>·</span>
                              <span>{targets.edgeCases} Edge</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Progress Bars */}
                    {study.status !== "draft" && (
                      <div className="mt-4 space-y-3">
                        <div>
                          <div className="flex justify-between text-xs text-muted-foreground mb-1">
                            <span>Sampling</span>
                            <span>{samplingPercent}%</span>
                          </div>
                          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                            <div
                              className="h-full bg-blue-500 transition-all duration-500"
                              style={{ width: `${samplingPercent}%` }}
                            />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-xs text-muted-foreground mb-1">
                            <span>Annotation</span>
                            <span>{annotationPercent}%</span>
                          </div>
                          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                            <div
                              className="h-full bg-orange-500 transition-all duration-500"
                              style={{ width: `${annotationPercent}%` }}
                            />
                          </div>
                        </div>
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
