"use client";

import { useState, useEffect, use, useCallback, useRef } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  Play,
  Download,
  RefreshCw,
  Upload,
  FileText,
  CheckCircle,
  XCircle,
  Clock,
  AlertTriangle,
  Shield,
  Eye,
  Copy,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PersonaRadar } from "@/components/personas/persona-radar";
import { PERSONA_DIMENSIONS } from "@/lib/utils";

const statusColors: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  sampling: "bg-blue-500/20 text-blue-500",
  annotating: "bg-orange-500/20 text-orange-500",
  analyzing: "bg-purple-500/20 text-purple-500",
  completed: "bg-green-500/20 text-green-500",
  failed: "bg-red-500/20 text-red-500",
};

const bannerColors: Record<string, { bg: string; text: string; bar: string }> = {
  sampling: { bg: "bg-blue-500/10 border-blue-500/20", text: "text-blue-500", bar: "bg-blue-500" },
  annotating: { bg: "bg-orange-500/10 border-orange-500/20", text: "text-orange-500", bar: "bg-orange-500" },
  analyzing: { bg: "bg-purple-500/10 border-purple-500/20", text: "text-purple-500", bar: "bg-purple-500" },
};

const sourceColors: Record<string, string> = {
  llm: "bg-blue-500/20 text-blue-500",
  human: "bg-green-500/20 text-green-500",
  synthetic: "bg-purple-500/20 text-purple-500",
  edge_case: "bg-orange-500/20 text-orange-500",
};

const TIMELINE_STEPS = ["draft", "sampling", "annotating", "analyzing", "completed"];

export default function ValidationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { getToken } = useAuth();

  // Core state
  const [study, setStudy] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("overview");
  const [starting, setStarting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);

  // Samples tab state
  const [samples, setSamples] = useState<any[]>([]);
  const [samplesLoading, setSamplesLoading] = useState(false);
  const [sourceFilter, setSourceFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const samplesLoaded = useRef(false);

  // Annotations tab state
  const [annotatorData, setAnnotatorData] = useState<any>(null);
  const [annotatorsLoading, setAnnotatorsLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Analysis tab state
  const [analysisResults, setAnalysisResults] = useState<any>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);

  // Fetch study data
  const fetchStudy = useCallback(async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/validation/${id}?includeStats=true`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setStudy(data.study ?? data);
      }
    } catch (error) {
      console.error("Error fetching study:", error);
    } finally {
      setLoading(false);
    }
  }, [id, getToken]);

  useEffect(() => {
    fetchStudy();
  }, [fetchStudy]);

  // Poll when in active state
  useEffect(() => {
    if (study && ["sampling", "annotating", "analyzing"].includes(study.status)) {
      const interval = setInterval(fetchStudy, 5000);
      return () => clearInterval(interval);
    }
  }, [study?.status, fetchStudy]);

  // Lazy-load samples when tab is selected
  useEffect(() => {
    if (activeTab === "samples" && !samplesLoaded.current) {
      fetchSamples();
    }
  }, [activeTab]);

  // Lazy-load annotator data
  useEffect(() => {
    if (activeTab === "annotations" && !annotatorData) {
      fetchAnnotators();
    }
  }, [activeTab]);

  // Lazy-load analysis
  useEffect(() => {
    if (activeTab === "analysis" && !analysisResults) {
      fetchAnalysis();
    }
  }, [activeTab]);

  const fetchSamples = async () => {
    setSamplesLoading(true);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/validation/${id}?includeSamples=true`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setSamples(data.samples ?? data.study?.samples ?? []);
        samplesLoaded.current = true;
      }
    } catch (error) {
      console.error("Error fetching samples:", error);
    } finally {
      setSamplesLoading(false);
    }
  };

  const fetchAnnotators = async () => {
    setAnnotatorsLoading(true);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/validation/${id}/annotations?format=annotators`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setAnnotatorData(data);
      }
    } catch (error) {
      console.error("Error fetching annotators:", error);
    } finally {
      setAnnotatorsLoading(false);
    }
  };

  const fetchAnalysis = async () => {
    setAnalysisLoading(true);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/validation/${id}/analysis`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setAnalysisResults(data);
      }
    } catch (error) {
      console.error("Error fetching analysis:", error);
    } finally {
      setAnalysisLoading(false);
    }
  };

  const startSampling = async () => {
    setStarting(true);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/validation/${id}/run`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) fetchStudy();
    } catch (error) {
      console.error("Error starting sampling:", error);
    } finally {
      setStarting(false);
    }
  };

  const runAnalysis = async () => {
    setAnalyzing(true);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/validation/${id}/analysis`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        const data = await res.json();
        setAnalysisResults(data);
        fetchStudy();
      }
    } catch (error) {
      console.error("Error running analysis:", error);
    } finally {
      setAnalyzing(false);
    }
  };

  const downloadAnnotations = async (format: string) => {
    try {
      const token = await getToken();
      const res = await fetch(
        `${API_URL}/v1/validation/${id}/annotations?format=${format}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        const ext = format === "batch" ? "json" : format === "instructions" ? "md" : format === "gold_standard" ? "json" : "csv";
        a.download = `validation-${id}-${format}.${ext}`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (error) {
      console.error("Error downloading:", error);
    }
  };

  const handleImport = async (file: File) => {
    setImporting(true);
    setImportResult(null);
    try {
      const token = await getToken();
      const formData = new FormData();
      formData.append("file", file);
      formData.append("platform", annConfig?.platform ?? "prolific");
      const res = await fetch(`${API_URL}/v1/validation/${id}/annotations`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        setImportResult(data);
        fetchStudy();
        fetchAnnotators();
      }
    } catch (error) {
      console.error("Error importing:", error);
    } finally {
      setImporting(false);
    }
  };

  const downloadExport = async (format: string, type?: string) => {
    try {
      const token = await getToken();
      let url = `${API_URL}/v1/validation/${id}/export?format=${format}`;
      if (type) url += `&type=${type}`;
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        const extMap: Record<string, string> = { markdown: "md", latex: "tex", json: "json", csv: "csv", all: "zip" };
        a.download = `validation-${id}-${type ? `${type}.` : ""}${extMap[format] ?? format}`;
        a.click();
        URL.revokeObjectURL(blobUrl);
      }
    } catch (error) {
      console.error("Error exporting:", error);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!study) {
    return (
      <div className="p-12 text-center">
        <h3 className="text-lg font-semibold mb-2">Study not found</h3>
        <Link href="/dashboard/validation">
          <Button variant="outline">Back to Validation Studies</Button>
        </Link>
      </div>
    );
  }

  const cfg = study.config ?? {};
  const targets = cfg.targetSamples ?? study.targetSamples ?? {};
  const llmConfig = cfg.llmConfig ?? study.config ?? {};
  const annConfig = cfg.annotationConfig ?? study.annotationConfig ?? {};
  const totalTarget = (targets.llm ?? 0) + (targets.human ?? 0) + (targets.synthetic ?? 0) + (targets.edgeCases ?? 0);
  const progress = study.progress ?? {};
  const stats = study.stats ?? {};
  const banner = bannerColors[study.status];

  // Filtered samples
  const filteredSamples = samples.filter((s: any) => {
    if (sourceFilter !== "all" && s.source !== sourceFilter) return false;
    if (statusFilter !== "all" && s.annotationStatus !== statusFilter) return false;
    return true;
  });

  return (
    <div className="space-y-8">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link
          href="/dashboard/validation"
          className="hover:text-foreground flex items-center gap-1"
        >
          <ChevronLeft className="w-4 h-4" /> Validation Studies
        </Link>
        <span>/</span>
        <span className="text-foreground font-medium">{study.name}</span>
      </div>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight">{study.name}</h1>
            <Badge className={statusColors[study.status] ?? statusColors.draft}>
              {study.status}
            </Badge>
          </div>
          {study.description && (
            <p className="text-muted-foreground">{study.description}</p>
          )}
        </div>
        <div className="flex items-center gap-3">
          {study.status === "draft" && (
            <Button onClick={startSampling} disabled={starting}>
              {starting ? (
                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Play className="w-4 h-4 mr-2" />
              )}
              Start Sampling
            </Button>
          )}
          {study.status === "annotating" && (
            <Button onClick={runAnalysis} disabled={analyzing || (stats.annotatedSamples ?? 0) < 10}>
              {analyzing ? (
                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Play className="w-4 h-4 mr-2" />
              )}
              Run Analysis
            </Button>
          )}
          {study.status === "completed" && (
            <Button onClick={() => downloadExport("all")}>
              <Download className="w-4 h-4 mr-2" />
              Export Results
            </Button>
          )}
          {study.status === "failed" && (
            <Button variant="outline" onClick={startSampling} disabled={starting}>
              <RefreshCw className="w-4 h-4 mr-2" />
              Retry
            </Button>
          )}
        </div>
      </div>

      {/* Status Banner */}
      {banner && (
        <Card className={`${banner.bg} border`}>
          <CardContent className="py-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div className={`animate-spin rounded-full h-5 w-5 border-b-2 ${banner.bar.replace("bg-", "border-")}`} />
                <span className={`${banner.text} font-medium`}>
                  {study.status === "sampling" && "Generating samples..."}
                  {study.status === "annotating" && "Collecting annotations..."}
                  {study.status === "analyzing" && "Running analysis..."}
                </span>
              </div>
              {study.status === "sampling" && totalTarget > 0 && (
                <span className={`${banner.text} font-bold`}>
                  {Math.round(((progress.samplesGenerated ?? 0) / totalTarget) * 100)}%
                </span>
              )}
            </div>
            <div className={`h-2 ${banner.bar}/20 rounded-full overflow-hidden`}>
              <div
                className={`h-full ${banner.bar} transition-all duration-500`}
                style={{
                  width: study.status === "sampling" && totalTarget > 0
                    ? `${Math.round(((progress.samplesGenerated ?? 0) / totalTarget) * 100)}%`
                    : study.status === "annotating" && (progress.samplesGenerated ?? 0) > 0
                    ? `${Math.round(((progress.samplesAnnotated ?? 0) / (progress.samplesGenerated ?? 1)) * 100)}%`
                    : "50%",
                }}
              />
            </div>
            <div className="flex justify-between text-sm text-muted-foreground mt-2">
              {study.status === "sampling" && (
                <span>{(progress.samplesGenerated ?? 0).toLocaleString()} / {totalTarget.toLocaleString()} samples</span>
              )}
              {study.status === "annotating" && (
                <span>{(progress.samplesAnnotated ?? 0).toLocaleString()} / {(progress.samplesGenerated ?? 0).toLocaleString()} annotated</span>
              )}
              {study.status === "analyzing" && <span>Processing results...</span>}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">{(stats.totalSamples ?? progress.samplesGenerated ?? 0).toLocaleString()}</p>
            <p className="text-sm text-muted-foreground">Total Samples</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">{(stats.annotatedSamples ?? progress.samplesAnnotated ?? 0).toLocaleString()}</p>
            <p className="text-sm text-muted-foreground">Annotated</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">{(stats.totalAnnotations ?? 0).toLocaleString()}</p>
            <p className="text-sm text-muted-foreground">Total Annotations</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex gap-1 text-xs">
              {stats.bySource ? (
                Object.entries(stats.bySource as Record<string, number>).map(([source, count]) => (
                  <Badge key={source} variant="outline" className="text-xs">
                    {source}: {(count as number).toLocaleString()}
                  </Badge>
                ))
              ) : (
                <span className="text-2xl font-bold">-</span>
              )}
            </div>
            <p className="text-sm text-muted-foreground mt-1">By Source</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">
              {(stats.totalSamples ?? 0) > 0
                ? `${Math.round(((stats.annotatedSamples ?? 0) / (stats.totalSamples ?? 1)) * 100)}%`
                : "-"}
            </p>
            <p className="text-sm text-muted-foreground">Completion</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="samples">Samples</TabsTrigger>
          <TabsTrigger value="annotations">Annotations</TabsTrigger>
          <TabsTrigger value="analysis">Analysis</TabsTrigger>
          <TabsTrigger value="export">Export</TabsTrigger>
        </TabsList>

        {/* ===== OVERVIEW TAB ===== */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Progress Timeline */}
            <Card>
              <CardHeader>
                <CardTitle>Study Progress</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {TIMELINE_STEPS.map((step, i) => {
                    const currentIdx = TIMELINE_STEPS.indexOf(study.status === "failed" ? "draft" : study.status);
                    const stepIdx = i;
                    const isCompleted = stepIdx < currentIdx;
                    const isCurrent = stepIdx === currentIdx;
                    return (
                      <div key={step} className="flex items-center gap-3">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                            isCompleted
                              ? "bg-green-500 text-white"
                              : isCurrent
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {isCompleted ? <CheckCircle className="w-4 h-4" /> : i + 1}
                        </div>
                        <div className="flex-1">
                          <p className={`font-medium capitalize ${isCurrent ? "text-primary" : isCompleted ? "text-foreground" : "text-muted-foreground"}`}>
                            {step}
                          </p>
                        </div>
                        {isCurrent && study.status !== "completed" && (
                          <div className="animate-pulse w-2 h-2 rounded-full bg-primary" />
                        )}
                      </div>
                    );
                  })}
                  {study.status === "failed" && (
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full flex items-center justify-center bg-red-500 text-white">
                        <XCircle className="w-4 h-4" />
                      </div>
                      <p className="font-medium text-red-500">Failed</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Sample Distribution */}
            <Card>
              <CardHeader>
                <CardTitle>Sample Distribution</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {[
                    { key: "llm", label: "LLM Generated", color: "bg-blue-500", target: targets.llm ?? 0 },
                    { key: "human", label: "Human Written", color: "bg-green-500", target: targets.human ?? 0 },
                    { key: "synthetic", label: "Synthetic", color: "bg-purple-500", target: targets.synthetic ?? 0 },
                    { key: "edgeCases", label: "Edge Cases", color: "bg-orange-500", target: targets.edgeCases ?? 0 },
                  ].map(({ key, label, color, target }) => {
                    const actual = stats.bySource?.[key] ?? stats.bySource?.[key.replace(/([A-Z])/g, "_$1").toLowerCase()] ?? 0;
                    const pct = totalTarget > 0 ? Math.round((target / totalTarget) * 100) : 0;
                    return (
                      <div key={key}>
                        <div className="flex justify-between text-sm mb-1">
                          <span>{label}</span>
                          <span className="text-muted-foreground">{actual} / {target}</span>
                        </div>
                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                          <div className={`h-full ${color} transition-all`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Annotation Progress */}
            <Card>
              <CardHeader>
                <CardTitle>Annotation Progress</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {[
                    { label: "Annotated", value: stats.annotatedSamples ?? 0, color: "bg-green-500" },
                    { label: "Pending", value: (stats.totalSamples ?? 0) - (stats.annotatedSamples ?? 0) - (stats.flaggedSamples ?? 0), color: "bg-muted-foreground" },
                    { label: "Flagged", value: stats.flaggedSamples ?? 0, color: "bg-yellow-500" },
                  ].map(({ label, value, color }) => {
                    const total = stats.totalSamples ?? 1;
                    return (
                      <div key={label} className="flex items-center gap-3">
                        <div className={`w-3 h-3 rounded-full ${color}`} />
                        <span className="text-sm flex-1">{label}</span>
                        <span className="text-sm font-medium">{Math.max(0, value)}</span>
                        <span className="text-xs text-muted-foreground w-12 text-right">
                          {total > 0 ? `${Math.round((Math.max(0, value) / total) * 100)}%` : "0%"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Configuration Summary */}
            <Card>
              <CardHeader>
                <CardTitle>Configuration</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {llmConfig?.models && (
                  <div>
                    <p className="text-sm text-muted-foreground mb-1">Models</p>
                    <div className="flex flex-wrap gap-1">
                      {llmConfig.models.map((m: any, i: number) => (
                        <Badge key={i} variant="outline">{m.displayName ?? m.model}</Badge>
                      ))}
                    </div>
                  </div>
                )}
                {llmConfig?.temperatures && (
                  <div>
                    <p className="text-sm text-muted-foreground mb-1">Temperatures</p>
                    <div className="flex flex-wrap gap-1">
                      {llmConfig.temperatures.map((t: number, i: number) => (
                        <Badge key={i} variant="secondary">{t}</Badge>
                      ))}
                    </div>
                  </div>
                )}
                {llmConfig?.systemPrompts && (
                  <div>
                    <p className="text-sm text-muted-foreground mb-1">System Prompts</p>
                    <div className="flex flex-wrap gap-1">
                      {llmConfig.systemPrompts.map((p: any, i: number) => (
                        <Badge key={i} variant="secondary">{p.name}</Badge>
                      ))}
                    </div>
                  </div>
                )}
                {annConfig?.platform && (
                  <div className="border-t border-border pt-3">
                    <p className="text-sm text-muted-foreground mb-1">Annotation</p>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <span className="text-muted-foreground">Platform</span>
                      <span className="capitalize">{annConfig.platform}</span>
                      <span className="text-muted-foreground">Annotators/sample</span>
                      <span>{annConfig.annotatorsPerSample}</span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ===== SAMPLES TAB ===== */}
        <TabsContent value="samples" className="space-y-6">
          {/* Filters */}
          <div className="flex flex-wrap gap-3">
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="all">All Sources</option>
              <option value="llm">LLM</option>
              <option value="human">Human</option>
              <option value="synthetic">Synthetic</option>
              <option value="edge_case">Edge Case</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="flagged">Flagged</option>
            </select>
            <span className="text-sm text-muted-foreground self-center">
              {filteredSamples.length} sample{filteredSamples.length !== 1 ? "s" : ""}
            </span>
          </div>

          {samplesLoading ? (
            <div className="flex items-center justify-center p-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            </div>
          ) : filteredSamples.length === 0 ? (
            <Card className="p-12 text-center">
              <p className="text-muted-foreground">
                {samples.length === 0
                  ? "No samples generated yet. Start sampling to begin."
                  : "No samples match the current filters."}
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredSamples.slice(0, 50).map((sample: any, idx: number) => (
                <Card key={sample.id ?? idx}>
                  <CardContent className="p-4">
                    <div className="flex items-start gap-4">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm line-clamp-3 mb-2">
                          {sample.text?.slice(0, 200) ?? sample.content?.slice(0, 200) ?? "No text"}
                          {(sample.text?.length ?? sample.content?.length ?? 0) > 200 && "..."}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <Badge className={sourceColors[sample.source] ?? "bg-muted text-muted-foreground"}>
                            {sample.source}
                          </Badge>
                          {sample.model && (
                            <Badge variant="outline" className="text-xs">
                              {sample.model} @ {sample.temperature}
                            </Badge>
                          )}
                          {sample.annotationStatus && (
                            <Badge variant={sample.annotationStatus === "completed" ? "default" : "outline"} className="text-xs">
                              {sample.annotationStatus} ({sample.annotationCount ?? 0})
                            </Badge>
                          )}
                          {sample.isGoldStandard && (
                            <Badge variant="outline" className="text-xs">
                              <Shield className="w-3 h-3 mr-1" /> Gold
                            </Badge>
                          )}
                          {sample.isAttentionCheck && (
                            <Badge variant="outline" className="text-xs">
                              <Eye className="w-3 h-3 mr-1" /> Attention
                            </Badge>
                          )}
                          {sample.isDuplicate && (
                            <Badge variant="outline" className="text-xs">
                              <Copy className="w-3 h-3 mr-1" /> Duplicate
                            </Badge>
                          )}
                        </div>
                      </div>
                      {sample.lindrScores && (
                        <div className="w-24 h-24 flex-shrink-0">
                          <PersonaRadar dimensions={sample.lindrScores} compact showLabels={false} className="w-full h-full" />
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
              {filteredSamples.length > 50 && (
                <p className="text-sm text-muted-foreground text-center py-4">
                  Showing 50 of {filteredSamples.length} samples
                </p>
              )}
            </div>
          )}
        </TabsContent>

        {/* ===== ANNOTATIONS TAB ===== */}
        <TabsContent value="annotations" className="space-y-6">
          {/* Export Section */}
          <Card>
            <CardHeader>
              <CardTitle>Export for Annotation</CardTitle>
              <CardDescription>Download samples in formats ready for annotation platforms</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-3">
                <Button variant="outline" onClick={() => downloadAnnotations("batch")}>
                  <Download className="w-4 h-4 mr-2" />
                  Download Batch (JSON)
                </Button>
                <Button variant="outline" onClick={() => downloadAnnotations("csv")}>
                  <Download className="w-4 h-4 mr-2" />
                  Download CSV
                </Button>
                <Button variant="outline" onClick={() => downloadAnnotations("instructions")}>
                  <FileText className="w-4 h-4 mr-2" />
                  Download Instructions
                </Button>
                <Button variant="outline" onClick={() => downloadAnnotations("gold_standard")}>
                  <Shield className="w-4 h-4 mr-2" />
                  Generate Gold Standards
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Import Section */}
          <Card>
            <CardHeader>
              <CardTitle>Import Annotations</CardTitle>
              <CardDescription>Upload completed annotations from your annotation platform</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleImport(file);
                }}
              />
              <div
                className="border-2 border-dashed border-border rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files[0];
                  if (file) handleImport(file);
                }}
              >
                <Upload className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  {importing ? "Importing..." : "Drop CSV file here or click to upload"}
                </p>
              </div>
              {importResult && (
                <div className="p-3 bg-green-500/10 border border-green-500/20 rounded-md">
                  <p className="text-sm text-green-600">
                    Imported {importResult.newAnnotations ?? importResult.count ?? 0} new annotations.
                    {importResult.aggregated && ` Aggregation complete.`}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Annotator Quality */}
          <Card>
            <CardHeader>
              <CardTitle>Annotator Quality</CardTitle>
            </CardHeader>
            <CardContent>
              {annotatorsLoading ? (
                <div className="flex items-center justify-center p-8">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" />
                </div>
              ) : annotatorData?.annotators?.length > 0 ? (
                <div className="space-y-4">
                  {/* Quality tier summary */}
                  <div className="flex flex-wrap gap-3">
                    {["high", "medium", "low", "excluded"].map((tier) => {
                      const count = annotatorData.annotators.filter((a: any) => a.qualityTier === tier).length;
                      const colors: Record<string, string> = {
                        high: "bg-green-500/20 text-green-500",
                        medium: "bg-yellow-500/20 text-yellow-500",
                        low: "bg-orange-500/20 text-orange-500",
                        excluded: "bg-red-500/20 text-red-500",
                      };
                      return (
                        <Badge key={tier} className={colors[tier]}>
                          {tier}: {count}
                        </Badge>
                      );
                    })}
                  </div>

                  {/* Annotator table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border">
                          <th className="text-left py-2 px-3 font-medium text-muted-foreground">ID</th>
                          <th className="text-right py-2 px-3 font-medium text-muted-foreground">Annotations</th>
                          <th className="text-right py-2 px-3 font-medium text-muted-foreground">Attention Acc</th>
                          <th className="text-right py-2 px-3 font-medium text-muted-foreground">Gold Corr</th>
                          <th className="text-right py-2 px-3 font-medium text-muted-foreground">Consensus</th>
                          <th className="text-center py-2 px-3 font-medium text-muted-foreground">Tier</th>
                          <th className="text-center py-2 px-3 font-medium text-muted-foreground">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {annotatorData.annotators.map((a: any) => (
                          <tr
                            key={a.id}
                            className={`border-b border-border/50 ${
                              a.blocked ? "bg-red-500/5" : a.flagged ? "bg-yellow-500/5" : ""
                            }`}
                          >
                            <td className="py-2 px-3 font-mono text-xs">{a.id?.slice(0, 12) ?? "-"}</td>
                            <td className="py-2 px-3 text-right">{a.totalAnnotations ?? 0}</td>
                            <td className="py-2 px-3 text-right">
                              {a.attentionAccuracy != null ? `${(a.attentionAccuracy * 100).toFixed(0)}%` : "-"}
                            </td>
                            <td className="py-2 px-3 text-right">
                              {a.goldCorrelation != null ? a.goldCorrelation.toFixed(2) : "-"}
                            </td>
                            <td className="py-2 px-3 text-right">
                              {a.consensusAgreement != null ? a.consensusAgreement.toFixed(2) : "-"}
                            </td>
                            <td className="py-2 px-3 text-center">
                              <Badge
                                variant="outline"
                                className={
                                  a.qualityTier === "high"
                                    ? "text-green-500"
                                    : a.qualityTier === "medium"
                                    ? "text-yellow-500"
                                    : a.qualityTier === "low"
                                    ? "text-orange-500"
                                    : "text-red-500"
                                }
                              >
                                {a.qualityTier ?? "unknown"}
                              </Badge>
                            </td>
                            <td className="py-2 px-3 text-center">
                              {a.blocked ? (
                                <Badge className="bg-red-500/20 text-red-500">Blocked</Badge>
                              ) : a.flagged ? (
                                <Badge className="bg-yellow-500/20 text-yellow-500">Flagged</Badge>
                              ) : (
                                <Badge variant="outline">Active</Badge>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-8">
                  No annotator data available yet. Import annotations to see quality metrics.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===== ANALYSIS TAB ===== */}
        <TabsContent value="analysis" className="space-y-6">
          {analysisLoading ? (
            <div className="flex items-center justify-center p-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            </div>
          ) : analysisResults ? (
            <div className="space-y-6">
              {/* Overall Assessment */}
              <Card>
                <CardHeader>
                  <CardTitle>Overall Assessment</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="flex items-center gap-3">
                      {analysisResults.meetsMinimumCriteria ? (
                        <CheckCircle className="w-6 h-6 text-green-500" />
                      ) : (
                        <XCircle className="w-6 h-6 text-red-500" />
                      )}
                      <span className="font-medium">Meets Minimum Criteria</span>
                    </div>
                    <div className="flex items-center gap-3">
                      {analysisResults.meetsTargetCriteria ? (
                        <CheckCircle className="w-6 h-6 text-green-500" />
                      ) : (
                        <XCircle className="w-6 h-6 text-red-500" />
                      )}
                      <span className="font-medium">Meets Target Criteria</span>
                    </div>
                  </div>
                  {analysisResults.recommendations?.length > 0 && (
                    <div>
                      <p className="text-sm font-medium text-muted-foreground mb-2">Recommendations</p>
                      <ul className="list-disc list-inside space-y-1 text-sm">
                        {analysisResults.recommendations.map((r: string, i: number) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {analysisResults.limitations?.length > 0 && (
                    <div>
                      <p className="text-sm font-medium text-muted-foreground mb-2">Limitations</p>
                      <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                        {analysisResults.limitations.map((l: string, i: number) => (
                          <li key={i}>{l}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Convergent Validity */}
              {analysisResults.convergentValidity && (
                <Card>
                  <CardHeader>
                    <CardTitle>Convergent Validity (Human-Lindr Correlation)</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="text-center">
                      <p className="text-4xl font-bold">
                        {analysisResults.convergentValidity.overallCorrelation?.toFixed(3) ?? "-"}
                      </p>
                      <p className="text-sm text-muted-foreground">Overall Pearson Correlation</p>
                    </div>
                    {analysisResults.convergentValidity.perDimension && (
                      <div className="space-y-2">
                        {PERSONA_DIMENSIONS.map((dim) => {
                          const val = analysisResults.convergentValidity.perDimension[dim.id];
                          if (val == null) return null;
                          const width = Math.abs(val) * 100;
                          const color = val >= 0.7 ? "bg-green-500" : val >= 0.4 ? "bg-yellow-500" : "bg-red-500";
                          return (
                            <div key={dim.id} className="flex items-center gap-3">
                              <span className="text-sm w-32 text-right">{dim.label}</span>
                              <div className="flex-1 h-4 bg-muted rounded-full overflow-hidden">
                                <div className={`h-full ${color} transition-all`} style={{ width: `${width}%` }} />
                              </div>
                              <span className="text-sm w-12 font-mono">{val.toFixed(2)}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {analysisResults.convergentValidity.interpretation && (
                      <p className="text-sm text-muted-foreground">{analysisResults.convergentValidity.interpretation}</p>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Test-Retest Reliability (ICC) */}
              {analysisResults.testRetestReliability && (
                <Card>
                  <CardHeader>
                    <CardTitle>Test-Retest Reliability (ICC)</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                      {PERSONA_DIMENSIONS.map((dim) => {
                        const icc = analysisResults.testRetestReliability.perDimension?.[dim.id];
                        if (icc == null) return null;
                        const interpret = icc >= 0.75 ? "excellent" : icc >= 0.6 ? "good" : icc >= 0.4 ? "fair" : "poor";
                        const colors: Record<string, string> = {
                          excellent: "text-green-500",
                          good: "text-blue-500",
                          fair: "text-yellow-500",
                          poor: "text-red-500",
                        };
                        return (
                          <div key={dim.id} className="text-center p-2">
                            <p className="text-xs text-muted-foreground mb-1">{dim.label}</p>
                            <p className="text-lg font-bold">{icc.toFixed(2)}</p>
                            <Badge variant="outline" className={`text-xs ${colors[interpret]}`}>
                              {interpret}
                            </Badge>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Inter-Annotator Agreement */}
              {analysisResults.interAnnotatorAgreement && (
                <Card>
                  <CardHeader>
                    <CardTitle>Inter-Annotator Agreement</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 gap-6">
                      <div className="text-center">
                        <p className="text-3xl font-bold">
                          {analysisResults.interAnnotatorAgreement.krippendorffsAlpha?.toFixed(3) ?? "-"}
                        </p>
                        <p className="text-sm text-muted-foreground">Krippendorff&apos;s Alpha</p>
                        {analysisResults.interAnnotatorAgreement.alphaInterpretation && (
                          <p className="text-xs text-muted-foreground mt-1">
                            {analysisResults.interAnnotatorAgreement.alphaInterpretation}
                          </p>
                        )}
                      </div>
                      <div className="text-center">
                        <p className="text-3xl font-bold">
                          {analysisResults.interAnnotatorAgreement.fleissKappa?.toFixed(3) ?? "-"}
                        </p>
                        <p className="text-sm text-muted-foreground">Fleiss&apos; Kappa</p>
                        {analysisResults.interAnnotatorAgreement.kappaInterpretation && (
                          <p className="text-xs text-muted-foreground mt-1">
                            {analysisResults.interAnnotatorAgreement.kappaInterpretation}
                          </p>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Factor Analysis */}
              {analysisResults.factorAnalysis && (
                <Card>
                  <CardHeader>
                    <CardTitle>Factor Analysis</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      {[
                        { key: "cfi", label: "CFI", threshold: 0.9 },
                        { key: "rmsea", label: "RMSEA", threshold: 0.08, lowerIsBetter: true },
                        { key: "srmr", label: "SRMR", threshold: 0.08, lowerIsBetter: true },
                        { key: "tli", label: "TLI", threshold: 0.9 },
                      ].map(({ key, label, threshold, lowerIsBetter }) => {
                        const val = analysisResults.factorAnalysis.fitIndices?.[key];
                        if (val == null) return null;
                        const pass = lowerIsBetter ? val <= threshold : val >= threshold;
                        return (
                          <div key={key} className="text-center">
                            <p className="text-sm text-muted-foreground mb-1">{label}</p>
                            <p className={`text-2xl font-bold ${pass ? "text-green-500" : "text-red-500"}`}>
                              {val.toFixed(3)}
                            </p>
                            <Badge variant="outline" className={pass ? "text-green-500" : "text-red-500"}>
                              {pass ? "Pass" : "Fail"} ({lowerIsBetter ? "≤" : "≥"} {threshold})
                            </Badge>
                          </div>
                        );
                      })}
                    </div>
                    {analysisResults.factorAnalysis.factorLoadings && (
                      <div className="mt-4 border-t border-border pt-4">
                        <p className="text-sm font-medium text-muted-foreground mb-2">Factor Loadings</p>
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                          {PERSONA_DIMENSIONS.map((dim) => {
                            const loading = analysisResults.factorAnalysis.factorLoadings[dim.id];
                            if (loading == null) return null;
                            return (
                              <div key={dim.id} className="text-center p-2 bg-muted/30 rounded-md">
                                <p className="text-xs text-muted-foreground">{dim.label}</p>
                                <p className="font-mono font-medium">{loading.toFixed(2)}</p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Discriminant Validity */}
              {analysisResults.discriminantValidity && (
                <Card>
                  <CardHeader>
                    <CardTitle>Discriminant Validity</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-3 gap-6">
                      <div className="text-center">
                        <p className="text-2xl font-bold">
                          {analysisResults.discriminantValidity.maxInterDimensionCorrelation?.toFixed(2) ?? "-"}
                        </p>
                        <p className="text-sm text-muted-foreground">Max Inter-Dimension Correlation</p>
                      </div>
                      <div className="text-center">
                        <p className="text-2xl font-bold">
                          {analysisResults.discriminantValidity.htmtSummary ?? "-"}
                        </p>
                        <p className="text-sm text-muted-foreground">HTMT Ratios</p>
                      </div>
                      <div className="text-center">
                        {analysisResults.discriminantValidity.pass ? (
                          <CheckCircle className="w-8 h-8 text-green-500 mx-auto" />
                        ) : (
                          <XCircle className="w-8 h-8 text-red-500 mx-auto" />
                        )}
                        <p className="text-sm text-muted-foreground mt-1">
                          {analysisResults.discriminantValidity.pass ? "Pass" : "Fail"}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Signal Analysis */}
              {analysisResults.signalAnalysis && (
                <Card>
                  <CardHeader>
                    <CardTitle>Signal Analysis</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {["embedding", "lexical", "classifier", "syntactic"].map((signal) => {
                        const data = analysisResults.signalAnalysis[signal];
                        if (!data) return null;
                        return (
                          <div key={signal} className="flex items-center gap-4">
                            <span className="text-sm w-24 font-medium capitalize">{signal}</span>
                            <div className="flex-1 h-3 bg-muted rounded-full overflow-hidden">
                              <div
                                className="h-full bg-primary transition-all"
                                style={{ width: `${Math.abs(data.correlation ?? 0) * 100}%` }}
                              />
                            </div>
                            <span className="text-sm font-mono w-16">r={data.correlation?.toFixed(2) ?? "-"}</span>
                            <span className="text-xs text-muted-foreground w-24">
                              ablation: {data.ablationImpact != null ? `${(data.ablationImpact * 100).toFixed(1)}%` : "-"}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          ) : (
            <Card className="p-12 text-center">
              <AlertTriangle className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">No Analysis Results</h3>
              <p className="text-muted-foreground mb-4">
                Run analysis once you have at least 10 annotated samples.
              </p>
              <Button
                onClick={runAnalysis}
                disabled={analyzing || (stats.annotatedSamples ?? 0) < 10}
              >
                {analyzing ? (
                  <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Play className="w-4 h-4 mr-2" />
                )}
                Run Analysis
              </Button>
              {(stats.annotatedSamples ?? 0) < 10 && (
                <p className="text-xs text-muted-foreground mt-2">
                  {stats.annotatedSamples ?? 0} / 10 minimum annotated samples
                </p>
              )}
            </Card>
          )}
        </TabsContent>

        {/* ===== EXPORT TAB ===== */}
        <TabsContent value="export" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Export Results</CardTitle>
              <CardDescription>
                Download validation study results in various formats
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <Button
                  variant="outline"
                  className="h-auto py-4 flex flex-col items-center gap-2"
                  onClick={() => downloadExport("markdown")}
                  disabled={study.status !== "completed"}
                >
                  <FileText className="w-5 h-5" />
                  <span className="text-sm">Markdown Report</span>
                  <span className="text-xs text-muted-foreground">.md</span>
                </Button>
                <Button
                  variant="outline"
                  className="h-auto py-4 flex flex-col items-center gap-2"
                  onClick={() => downloadExport("latex")}
                  disabled={study.status !== "completed"}
                >
                  <FileText className="w-5 h-5" />
                  <span className="text-sm">LaTeX Tables</span>
                  <span className="text-xs text-muted-foreground">.tex</span>
                </Button>
                <Button
                  variant="outline"
                  className="h-auto py-4 flex flex-col items-center gap-2"
                  onClick={() => downloadExport("json")}
                  disabled={study.status !== "completed"}
                >
                  <Download className="w-5 h-5" />
                  <span className="text-sm">Results JSON</span>
                  <span className="text-xs text-muted-foreground">.json</span>
                </Button>
                <Button
                  variant="outline"
                  className="h-auto py-4 flex flex-col items-center gap-2"
                  onClick={() => downloadExport("csv", "samples")}
                  disabled={study.status !== "completed"}
                >
                  <Download className="w-5 h-5" />
                  <span className="text-sm">Sample Data CSV</span>
                  <span className="text-xs text-muted-foreground">.csv</span>
                </Button>
                <Button
                  variant="outline"
                  className="h-auto py-4 flex flex-col items-center gap-2"
                  onClick={() => downloadExport("csv", "correlation")}
                  disabled={study.status !== "completed"}
                >
                  <Download className="w-5 h-5" />
                  <span className="text-sm">Correlation Matrix</span>
                  <span className="text-xs text-muted-foreground">.csv</span>
                </Button>
                <Button
                  variant="outline"
                  className="h-auto py-4 flex flex-col items-center gap-2"
                  onClick={() => downloadExport("all")}
                  disabled={study.status !== "completed"}
                >
                  <Download className="w-5 h-5" />
                  <span className="text-sm font-semibold">All Formats</span>
                  <span className="text-xs text-muted-foreground">.zip</span>
                </Button>
              </div>
              {study.status !== "completed" && (
                <p className="text-sm text-muted-foreground">
                  Export is available after the study is completed.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Preview */}
          {analysisResults?.markdownReport && (
            <Card>
              <CardHeader>
                <CardTitle>Report Preview</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="prose prose-sm dark:prose-invert max-w-none">
                  <pre className="whitespace-pre-wrap text-sm">{analysisResults.markdownReport}</pre>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
