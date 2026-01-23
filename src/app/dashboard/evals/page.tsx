"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Plus,
  FlaskConical,
  Trash2,
  Users,
  Clock,
  GitCompare,
  Database,
  GitBranch,
  FileText,
  Cpu,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge } from "@/components/evals/status-badge";
import { RecommendationBadge } from "@/components/evals/recommendation-badge";
import { TrainingMethodBadge } from "@/components/checkpoints/training-method-badge";
import { formatDriftScore } from "@/lib/utils";
import type { EvalRun, Comparison, Dataset, Checkpoint } from "@/types/evals";

type FilterStatus = "all" | "pending" | "running" | "completed" | "failed";

function EvalsPageContent() {
  const { getToken } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();

  const activeTab = searchParams.get("tab") || "runs";

  // Eval runs state
  const [evalRuns, setEvalRuns] = useState<EvalRun[]>([]);
  const [evalLoading, setEvalLoading] = useState(true);
  const [filter, setFilter] = useState<FilterStatus>("all");

  // Comparisons state
  const [comparisons, setComparisons] = useState<Comparison[]>([]);
  const [comparisonsLoading, setComparisonsLoading] = useState(true);

  // Datasets state
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [datasetsLoading, setDatasetsLoading] = useState(true);

  // Checkpoints state
  const [checkpoints, setCheckpoints] = useState<Checkpoint[]>([]);
  const [checkpointsLoading, setCheckpointsLoading] = useState(true);

  const handleTabChange = (tab: string) => {
    const params = new URLSearchParams(searchParams);
    if (tab === "runs") {
      params.delete("tab");
    } else {
      params.set("tab", tab);
    }
    const query = params.toString();
    router.push(`/dashboard/evals${query ? `?${query}` : ""}`);
  };

  // Fetch eval runs
  useEffect(() => {
    const fetchEvalRuns = async () => {
      try {
        const token = await getToken();
        const res = await fetch(`${API_URL}/v1/evals`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const data = await res.json();
          setEvalRuns(data.evalRuns || []);
        }
      } catch (error) {
        console.error("Error fetching evals:", error);
      } finally {
        setEvalLoading(false);
      }
    };
    fetchEvalRuns();
  }, [getToken]);

  // Fetch comparisons when tab is active
  useEffect(() => {
    if (activeTab !== "comparisons" || comparisons.length > 0) return;
    const fetchComparisons = async () => {
      try {
        const token = await getToken();
        const res = await fetch(`${API_URL}/v1/comparisons`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const data = await res.json();
          setComparisons(data.comparisons || []);
        }
      } catch (error) {
        console.error("Error fetching comparisons:", error);
      } finally {
        setComparisonsLoading(false);
      }
    };
    fetchComparisons();
  }, [activeTab, getToken, comparisons.length]);

  // Fetch datasets when tab is active
  useEffect(() => {
    if (activeTab !== "datasets" || datasets.length > 0) return;
    const fetchDatasets = async () => {
      try {
        const token = await getToken();
        const res = await fetch(`${API_URL}/v1/datasets`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const data = await res.json();
          setDatasets(data.datasets || []);
        }
      } catch (error) {
        console.error("Error fetching datasets:", error);
      } finally {
        setDatasetsLoading(false);
      }
    };
    fetchDatasets();
  }, [activeTab, getToken, datasets.length]);

  // Fetch checkpoints when tab is active
  useEffect(() => {
    if (activeTab !== "checkpoints" || checkpoints.length > 0) return;
    const fetchCheckpoints = async () => {
      try {
        const token = await getToken();
        const res = await fetch(`${API_URL}/v1/checkpoints`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const data = await res.json();
          setCheckpoints(data.checkpoints || []);
        }
      } catch (error) {
        console.error("Error fetching checkpoints:", error);
      } finally {
        setCheckpointsLoading(false);
      }
    };
    fetchCheckpoints();
  }, [activeTab, getToken, checkpoints.length]);

  // Delete handlers
  const deleteEvalRun = async (id: string) => {
    if (!confirm("Are you sure you want to delete this evaluation?")) return;
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/evals/${id}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        setEvalRuns((prev) => prev.filter((e) => e.id !== id));
      }
    } catch (error) {
      console.error("Error deleting eval:", error);
    }
  };

  const deleteComparison = async (id: string) => {
    if (!confirm("Are you sure you want to delete this comparison?")) return;
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/comparisons/${id}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        setComparisons((prev) => prev.filter((c) => c.id !== id));
      }
    } catch (error) {
      console.error("Error deleting comparison:", error);
    }
  };

  const deleteDataset = async (id: string) => {
    if (!confirm("Are you sure you want to delete this dataset?")) return;
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/datasets/${id}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        setDatasets((prev) => prev.filter((d) => d.id !== id));
      }
    } catch (error) {
      console.error("Error deleting dataset:", error);
    }
  };

  const deleteCheckpoint = async (id: string) => {
    if (!confirm("Are you sure you want to delete this checkpoint?")) return;
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/checkpoints/${id}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        setCheckpoints((prev) => prev.filter((c) => c.id !== id));
      } else {
        const data = await res.json();
        alert(data.error || "Failed to delete checkpoint");
      }
    } catch (error) {
      console.error("Error deleting checkpoint:", error);
    }
  };

  // Computed values
  const filteredEvals =
    filter === "all"
      ? evalRuns
      : evalRuns.filter((e) => e.status === filter);

  const filterTabs: { label: string; value: FilterStatus; count: number }[] = [
    { label: "All", value: "all", count: evalRuns.length },
    { label: "Pending", value: "pending", count: evalRuns.filter((e) => e.status === "pending").length },
    { label: "Running", value: "running", count: evalRuns.filter((e) => e.status === "running").length },
    { label: "Completed", value: "completed", count: evalRuns.filter((e) => e.status === "completed").length },
    { label: "Failed", value: "failed", count: evalRuns.filter((e) => e.status === "failed").length },
  ];

  const countDimensions = (diff: Record<string, { direction: string }>) => {
    let improved = 0;
    let regressed = 0;
    let unchanged = 0;
    Object.values(diff).forEach((d) => {
      if (d.direction === "toward_target") improved++;
      else if (d.direction === "away_from_target") regressed++;
      else unchanged++;
    });
    return { improved, regressed, unchanged };
  };

  // Tab header configs
  const tabHeaders: Record<string, { title: string; description: string; buttonText: string; buttonHref: string }> = {
    runs: {
      title: "Evaluations",
      description: "Run batch evaluations to measure personality drift against your personas.",
      buttonText: "Run Evaluation",
      buttonHref: "/dashboard/evals/new",
    },
    comparisons: {
      title: "Comparisons",
      description: "Compare model evaluations and get deployment recommendations.",
      buttonText: "New Comparison",
      buttonHref: "/dashboard/evals/comparisons/new",
    },
    datasets: {
      title: "Datasets",
      description: "Create reusable prompt collections for batch evaluations.",
      buttonText: "Create Dataset",
      buttonHref: "/dashboard/evals/datasets/new",
    },
    checkpoints: {
      title: "Checkpoints",
      description: "Track model versions and fine-tuning iterations.",
      buttonText: "Register Checkpoint",
      buttonHref: "/dashboard/evals/checkpoints/new",
    },
  };

  const currentHeader = tabHeaders[activeTab] || tabHeaders.runs;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{currentHeader.title}</h1>
          <p className="text-muted-foreground">{currentHeader.description}</p>
        </div>
        <Link href={currentHeader.buttonHref}>
          <Button>
            <Plus className="w-4 h-4 mr-2" />
            {currentHeader.buttonText}
          </Button>
        </Link>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList>
          <TabsTrigger value="runs" className="gap-2">
            <FlaskConical className="w-4 h-4" />
            Runs
          </TabsTrigger>
          <TabsTrigger value="comparisons" className="gap-2">
            <GitCompare className="w-4 h-4" />
            Comparisons
          </TabsTrigger>
          <TabsTrigger value="datasets" className="gap-2">
            <Database className="w-4 h-4" />
            Datasets
          </TabsTrigger>
          <TabsTrigger value="checkpoints" className="gap-2">
            <GitBranch className="w-4 h-4" />
            Checkpoints
          </TabsTrigger>
        </TabsList>

        {/* Runs Tab */}
        <TabsContent value="runs" className="space-y-4 mt-4">
          {/* Filter Tabs */}
          <div className="flex items-center gap-2 border-b border-border/50 pb-4">
            {filterTabs.map((tab) => (
              <button
                key={tab.value}
                onClick={() => setFilter(tab.value)}
                className={`px-3 py-1.5 text-sm font-medium rounded-sm transition-colors ${
                  filter === tab.value
                    ? "bg-primary/10 text-primary border border-primary/20"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                }`}
              >
                {tab.label}
                {tab.count > 0 && (
                  <span className="ml-1.5 text-xs opacity-70">({tab.count})</span>
                )}
              </button>
            ))}
          </div>

          {/* Loading State */}
          {evalLoading && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <Card key={i} className="animate-pulse">
                  <CardHeader>
                    <div className="h-6 bg-muted w-1/2 rounded" />
                  </CardHeader>
                  <CardContent>
                    <div className="h-4 bg-muted w-full mb-2 rounded" />
                    <div className="h-4 bg-muted w-3/4 rounded" />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Empty State */}
          {!evalLoading && evalRuns.length === 0 && (
            <Card className="p-12 text-center">
              <FlaskConical className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">No evaluations yet</h3>
              <p className="text-muted-foreground mb-4">
                Run your first evaluation to measure personality drift.
              </p>
              <Link href="/dashboard/evals/new">
                <Button>
                  <Plus className="w-4 h-4 mr-2" />
                  Run Evaluation
                </Button>
              </Link>
            </Card>
          )}

          {/* Filtered Empty State */}
          {!evalLoading && evalRuns.length > 0 && filteredEvals.length === 0 && (
            <Card className="p-8 text-center">
              <p className="text-muted-foreground">
                No evaluations with status &ldquo;{filter}&rdquo;
              </p>
            </Card>
          )}

          {/* Eval Grid */}
          {!evalLoading && filteredEvals.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredEvals.map((evalRun) => {
                const driftInfo = evalRun.avgDrift !== undefined
                  ? formatDriftScore(evalRun.avgDrift)
                  : null;

                return (
                  <Card
                    key={evalRun.id}
                    className="group relative hover:border-brand-primary/30 transition-all"
                  >
                    <Link href={`/dashboard/evals/${evalRun.id}`} className="block">
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between">
                          <div className="space-y-1 flex-1 min-w-0">
                            <CardTitle className="text-lg truncate">
                              {evalRun.name}
                            </CardTitle>
                            <StatusBadge status={evalRun.status} size="sm" />
                          </div>
                          <div
                            className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive"
                              onClick={(e) => {
                                e.preventDefault();
                                deleteEvalRun(evalRun.id);
                              }}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        {evalRun.personaName && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Users className="w-4 h-4" />
                            <span className="truncate">{evalRun.personaName}</span>
                          </div>
                        )}

                        <div className="grid grid-cols-3 gap-2">
                          <div className="text-center p-2 bg-muted/30 rounded-sm">
                            <p className="text-lg font-semibold">
                              {evalRun.sampleCount ?? "-"}
                            </p>
                            <p className="text-[10px] text-muted-foreground uppercase">
                              Samples
                            </p>
                          </div>
                          <div className="text-center p-2 bg-muted/30 rounded-sm">
                            <p
                              className={`text-lg font-semibold ${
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
                            <p className="text-[10px] text-muted-foreground uppercase">
                              Drift
                            </p>
                          </div>
                          <div className="text-center p-2 bg-muted/30 rounded-sm">
                            <p
                              className={`text-lg font-semibold ${
                                (evalRun.flaggedCount ?? 0) > 0 ? "text-drift-critical" : ""
                              }`}
                            >
                              {evalRun.flaggedCount ?? "-"}
                            </p>
                            <p className="text-[10px] text-muted-foreground uppercase">
                              Flagged
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 text-xs text-muted-foreground pt-2 border-t border-border/50">
                          <Clock className="w-3 h-3" />
                          {new Date(evalRun.createdAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </div>
                      </CardContent>
                    </Link>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Comparisons Tab */}
        <TabsContent value="comparisons" className="space-y-4 mt-4">
          {comparisonsLoading && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2].map((i) => (
                <Card key={i} className="animate-pulse">
                  <CardHeader>
                    <div className="h-6 bg-muted w-1/2 rounded" />
                  </CardHeader>
                  <CardContent>
                    <div className="h-4 bg-muted w-full mb-2 rounded" />
                    <div className="h-4 bg-muted w-3/4 rounded" />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {!comparisonsLoading && comparisons.length === 0 && (
            <Card className="p-12 text-center">
              <GitCompare className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">No comparisons yet</h3>
              <p className="text-muted-foreground mb-4">
                Compare two evaluations to get a ship/review/reject recommendation.
              </p>
              <Link href="/dashboard/evals/comparisons/new">
                <Button>
                  <Plus className="w-4 h-4 mr-2" />
                  New Comparison
                </Button>
              </Link>
            </Card>
          )}

          {!comparisonsLoading && comparisons.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {comparisons.map((comparison) => {
                const counts = countDimensions(comparison.diff);
                // overallImprovement is already a percentage (0-100 scale)
                const improvementPercent = Math.round(comparison.overallImprovement);

                return (
                  <Card
                    key={comparison.id}
                    className="group relative hover:border-brand-primary/30 transition-all"
                  >
                    <Link href={`/dashboard/evals/comparisons/${comparison.id}`} className="block">
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between">
                          <div className="space-y-2">
                            <CardTitle className="text-lg">
                              {comparison.name || "Untitled Comparison"}
                            </CardTitle>
                            <RecommendationBadge recommendation={comparison.recommendation} size="md" />
                          </div>
                          <div
                            className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive"
                              onClick={(e) => {
                                e.preventDefault();
                                deleteComparison(comparison.id);
                              }}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div
                          className={`text-center p-3 rounded-sm ${
                            improvementPercent > 0
                              ? "bg-drift-healthy/10"
                              : improvementPercent < 0
                              ? "bg-drift-critical/10"
                              : "bg-muted/30"
                          }`}
                        >
                          <p
                            className={`text-2xl font-bold ${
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
                          <p className="text-xs text-muted-foreground">Overall Improvement</p>
                        </div>

                        <div className="flex items-center justify-center gap-4 text-sm">
                          <span className="text-drift-healthy">{counts.improved} improved</span>
                          <span className="text-drift-critical">{counts.regressed} regressed</span>
                          <span className="text-muted-foreground">{counts.unchanged} unchanged</span>
                        </div>

                        <div className="flex items-center gap-2 text-xs text-muted-foreground pt-2 border-t border-border/50">
                          <Clock className="w-3 h-3" />
                          {new Date(comparison.createdAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </div>
                      </CardContent>
                    </Link>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Datasets Tab */}
        <TabsContent value="datasets" className="space-y-4 mt-4">
          {datasetsLoading && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <Card key={i} className="animate-pulse">
                  <CardHeader>
                    <div className="h-6 bg-muted w-1/2 rounded" />
                  </CardHeader>
                  <CardContent>
                    <div className="h-4 bg-muted w-full mb-2 rounded" />
                    <div className="h-4 bg-muted w-3/4 rounded" />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {!datasetsLoading && datasets.length === 0 && (
            <Card className="p-12 text-center">
              <Database className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">No datasets yet</h3>
              <p className="text-muted-foreground mb-4">
                Create your first dataset to use in batch evaluations.
              </p>
              <Link href="/dashboard/evals/datasets/new">
                <Button>
                  <Plus className="w-4 h-4 mr-2" />
                  Create Dataset
                </Button>
              </Link>
            </Card>
          )}

          {!datasetsLoading && datasets.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {datasets.map((dataset) => (
                <Card
                  key={dataset.id}
                  className="group relative hover:border-brand-primary/30 transition-all"
                >
                  <Link href={`/dashboard/evals/datasets/${dataset.id}`} className="block">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between">
                        <div className="space-y-1 flex-1 min-w-0">
                          <CardTitle className="text-lg truncate">{dataset.name}</CardTitle>
                          {dataset.description && (
                            <p className="text-sm text-muted-foreground line-clamp-2">
                              {dataset.description}
                            </p>
                          )}
                        </div>
                        <div
                          className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive"
                            onClick={(e) => {
                              e.preventDefault();
                              deleteDataset(dataset.id);
                            }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-muted-foreground" />
                        <Badge variant="outline">{dataset.promptCount} prompts</Badge>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-muted-foreground pt-2 border-t border-border/50">
                        <Clock className="w-3 h-3" />
                        Created{" "}
                        {new Date(dataset.createdAt).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </div>
                    </CardContent>
                  </Link>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Checkpoints Tab */}
        <TabsContent value="checkpoints" className="space-y-4 mt-4">
          {checkpointsLoading && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <Card key={i} className="animate-pulse">
                  <CardHeader>
                    <div className="h-6 bg-muted w-1/2 rounded" />
                  </CardHeader>
                  <CardContent>
                    <div className="h-4 bg-muted w-full mb-2 rounded" />
                    <div className="h-4 bg-muted w-3/4 rounded" />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {!checkpointsLoading && checkpoints.length === 0 && (
            <Card className="p-12 text-center">
              <GitBranch className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">No checkpoints yet</h3>
              <p className="text-muted-foreground mb-4">
                Register your first model checkpoint to track fine-tuning iterations.
              </p>
              <Link href="/dashboard/evals/checkpoints/new">
                <Button>
                  <Plus className="w-4 h-4 mr-2" />
                  Register Checkpoint
                </Button>
              </Link>
            </Card>
          )}

          {!checkpointsLoading && checkpoints.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {checkpoints.map((checkpoint) => (
                <Card
                  key={checkpoint.id}
                  className="group relative hover:border-brand-primary/30 transition-all"
                >
                  <Link href={`/dashboard/evals/checkpoints/${checkpoint.id}`} className="block">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between">
                        <div className="space-y-1 flex-1 min-w-0">
                          <CardTitle className="text-lg truncate">{checkpoint.name}</CardTitle>
                          <TrainingMethodBadge method={checkpoint.trainingMethod} />
                        </div>
                        <div
                          className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive"
                            onClick={(e) => {
                              e.preventDefault();
                              deleteCheckpoint(checkpoint.id);
                            }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="flex items-center gap-2 text-sm">
                        <Cpu className="w-4 h-4 text-muted-foreground" />
                        <span className="font-mono">{checkpoint.modelBase}</span>
                      </div>

                      {checkpoint.notes && (
                        <p className="text-sm text-muted-foreground line-clamp-2">
                          {checkpoint.notes}
                        </p>
                      )}

                      <div className="flex items-center gap-2 text-xs text-muted-foreground pt-2 border-t border-border/50">
                        <Clock className="w-3 h-3" />
                        {new Date(checkpoint.createdAt).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </div>
                    </CardContent>
                  </Link>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function EvalsPage() {
  return (
    <Suspense fallback={<div className="animate-pulse">Loading...</div>}>
      <EvalsPageContent />
    </Suspense>
  );
}
