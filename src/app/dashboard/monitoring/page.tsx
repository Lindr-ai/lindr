"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Plus,
  Radio,
  Pencil,
  Trash2,
  Bell,
  Check,
  AlertTriangle,
  Info,
  X,
  FileText,
  Search,
  Filter,
  ChevronRight,
  BarChart3,
  TrendingUp,
  TrendingDown,
  Loader2,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SessionDetailDrawer } from "@/components/dashboard/session-detail-drawer";

// Types
interface Persona {
  id: string;
  name: string;
}

interface Monitor {
  id: string;
  name: string;
  providerType: string;
  personaId: string | null;
  persona: Persona | null;
  endpointUrl: string | null;
  model: string | null;
  isActive: boolean;
  samplingRate: number;
  requestCount: number;
  lastActiveAt: string | null;
  createdAt: string;
}

interface Alert {
  id: string;
  alertType: string;
  severity: "info" | "warning" | "critical";
  title: string;
  message: string | null;
  dimensions: string[] | null;
  acknowledged: boolean;
  acknowledgedAt: string | null;
  createdAt: string;
  monitor?: { name: string } | null;
  persona?: { name: string } | null;
}

interface Session {
  id: string;
  monitorName: string;
  personaName: string | null;
  driftScore: number | null;
  flagged: boolean;
  tokenCount: number;
  latencyMs: number;
  createdAt: string;
  requestPreview: string;
  responsePreview: string;
}

type TimeRange = "7d" | "30d" | "90d";

interface OverviewStats {
  totalRequests: number;
  avgDriftScore: number | null;
  alertsTriggered: number;
  monitorsActive: number;
}

interface DimensionComparison {
  dimension: string;
  label: string;
  target: number;
  actual: number;
  trend: "up" | "down" | "stable";
  change: number;
}

interface MonitorStats {
  monitorId: string;
  monitorName: string;
  providerType: string;
  requestCount: number;
  avgDriftScore: number | null;
  maxDriftScore: number | null;
  alertCount: number;
}

interface AnalyticsData {
  stats: OverviewStats;
  dimensions: DimensionComparison[];
  monitors: MonitorStats[];
}

const PROVIDER_LABELS: Record<string, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google AI",
  azure: "Azure OpenAI",
  "self-hosted": "Self-Hosted",
};

function formatRelativeTime(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

function MonitoringPageContent() {
  const { getToken } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();

  const activeTab = searchParams.get("tab") || "monitors";

  // Monitors state
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [monitorsLoading, setMonitorsLoading] = useState(true);

  // Alerts state
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [alertFilter, setAlertFilter] = useState<"all" | "unacknowledged">("all");

  // Sessions state
  const [sessions, setSessions] = useState<Session[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionSearch, setSessionSearch] = useState("");
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Analytics state
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [timeRange, setTimeRange] = useState<TimeRange>("7d");

  const handleTabChange = (tab: string) => {
    const params = new URLSearchParams(searchParams);
    if (tab === "monitors") {
      params.delete("tab");
    } else {
      params.set("tab", tab);
    }
    const query = params.toString();
    router.push(`/dashboard/monitoring${query ? `?${query}` : ""}`);
  };

  // Fetch monitors
  useEffect(() => {
    const fetchMonitors = async () => {
      try {
        const token = await getToken();
        const res = await fetch(`${API_URL}/v1/monitors`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const data = await res.json();
          setMonitors(data.monitors || []);
        }
      } catch (error) {
        console.error("Error fetching monitors:", error);
      } finally {
        setMonitorsLoading(false);
      }
    };
    fetchMonitors();
  }, [getToken]);

  // Fetch alerts when tab is active
  useEffect(() => {
    if (activeTab !== "alerts" || alerts.length > 0) return;
    const fetchAlerts = async () => {
      try {
        const token = await getToken();
        const res = await fetch(`${API_URL}/v1/alerts`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const data = await res.json();
          setAlerts(data.alerts || []);
        }
      } catch (error) {
        console.error("Error fetching alerts:", error);
      } finally {
        setAlertsLoading(false);
      }
    };
    fetchAlerts();
  }, [activeTab, getToken, alerts.length]);

  // Fetch sessions when tab is active
  useEffect(() => {
    if (activeTab !== "sessions" || sessions.length > 0) return;
    const fetchSessions = async () => {
      try {
        const token = await getToken();
        const res = await fetch(`${API_URL}/v1/sessions`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const data = await res.json();
          setSessions(data.sessions || []);
        }
      } catch (error) {
        console.error("Error fetching sessions:", error);
      } finally {
        setSessionsLoading(false);
      }
    };
    fetchSessions();
  }, [activeTab, getToken, sessions.length]);

  // Fetch analytics when tab is active
  useEffect(() => {
    if (activeTab !== "analytics") return;
    const fetchAnalytics = async () => {
      setAnalyticsLoading(true);
      try {
        const token = await getToken();
        const res = await fetch(`${API_URL}/v1/analytics?range=${timeRange}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const data = await res.json();
          setAnalyticsData(data);
        }
      } catch (error) {
        console.error("Error fetching analytics:", error);
      } finally {
        setAnalyticsLoading(false);
      }
    };
    fetchAnalytics();
  }, [activeTab, getToken, timeRange]);

  // Monitor actions
  const toggleMonitor = async (id: string, isActive: boolean) => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/monitors/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ isActive }),
      });
      if (res.ok) {
        setMonitors((prev) => prev.map((m) => (m.id === id ? { ...m, isActive } : m)));
      }
    } catch (error) {
      console.error("Error toggling monitor:", error);
    }
  };

  const deleteMonitor = async (id: string) => {
    if (!confirm("Are you sure you want to delete this monitor?")) return;
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/monitors/${id}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        setMonitors((prev) => prev.filter((m) => m.id !== id));
      }
    } catch (error) {
      console.error("Error deleting monitor:", error);
    }
  };

  // Alert actions
  const acknowledgeAlert = async (id: string) => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/alerts/${id}`, {
        method: "PATCH",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        setAlerts((prev) =>
          prev.map((a) => (a.id === id ? { ...a, acknowledged: true, acknowledgedAt: new Date().toISOString() } : a))
        );
      }
    } catch (error) {
      console.error("Error acknowledging alert:", error);
    }
  };

  const acknowledgeAll = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/alerts/acknowledge-all`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        setAlerts((prev) =>
          prev.map((a) => ({ ...a, acknowledged: true, acknowledgedAt: new Date().toISOString() }))
        );
      }
    } catch (error) {
      console.error("Error acknowledging all alerts:", error);
    }
  };

  // Helpers
  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case "critical":
        return <X className="w-4 h-4" />;
      case "warning":
        return <AlertTriangle className="w-4 h-4" />;
      default:
        return <Info className="w-4 h-4" />;
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case "critical":
        return "bg-drift-critical text-white";
      case "warning":
        return "bg-drift-warning text-white";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  const getDriftStatus = (score: number): "healthy" | "warning" | "critical" => {
    if (score > 0.3) return "critical";
    if (score > 0.15) return "warning";
    return "healthy";
  };

  // Computed values
  const filteredAlerts = alerts.filter((alert) => {
    if (alertFilter === "unacknowledged") return !alert.acknowledged;
    return true;
  });

  const unacknowledgedCount = alerts.filter((a) => !a.acknowledged).length;

  const filteredSessions = sessions.filter(
    (s) =>
      s.requestPreview.toLowerCase().includes(sessionSearch.toLowerCase()) ||
      s.responsePreview.toLowerCase().includes(sessionSearch.toLowerCase()) ||
      s.monitorName.toLowerCase().includes(sessionSearch.toLowerCase())
  );

  // Tab header configs
  const tabHeaders: Record<string, { title: string; description: string }> = {
    monitors: {
      title: "Monitors",
      description: "Track LLM endpoints and monitor for personality drift.",
    },
    alerts: {
      title: "Alerts",
      description: "Monitor personality drift and system events.",
    },
    sessions: {
      title: "Sessions",
      description: "View individual LLM requests and their personality analysis.",
    },
    analytics: {
      title: "Analytics",
      description: "Track personality trends and monitor performance.",
    },
  };

  const currentHeader = tabHeaders[activeTab] || tabHeaders.monitors;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{currentHeader.title}</h1>
          <p className="text-muted-foreground">{currentHeader.description}</p>
        </div>
        {activeTab === "monitors" && (
          <Link href="/dashboard/monitoring/new">
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Add Monitor
            </Button>
          </Link>
        )}
        {activeTab === "alerts" && unacknowledgedCount > 0 && (
          <Button variant="outline" onClick={acknowledgeAll}>
            <Check className="w-4 h-4 mr-2" />
            Acknowledge All ({unacknowledgedCount})
          </Button>
        )}
        {activeTab === "analytics" && (
          <div className="flex items-center gap-2">
            <Button
              variant={timeRange === "7d" ? "default" : "outline"}
              size="sm"
              onClick={() => setTimeRange("7d")}
            >
              7 days
            </Button>
            <Button
              variant={timeRange === "30d" ? "default" : "outline"}
              size="sm"
              onClick={() => setTimeRange("30d")}
            >
              30 days
            </Button>
            <Button
              variant={timeRange === "90d" ? "default" : "outline"}
              size="sm"
              onClick={() => setTimeRange("90d")}
            >
              90 days
            </Button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList>
          <TabsTrigger value="monitors" className="gap-2">
            <Radio className="w-4 h-4" />
            Monitors
          </TabsTrigger>
          <TabsTrigger value="alerts" className="gap-2">
            <Bell className="w-4 h-4" />
            Alerts
            {unacknowledgedCount > 0 && (
              <Badge variant="critical" className="ml-1 h-5 px-1.5">
                {unacknowledgedCount}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="sessions" className="gap-2">
            <FileText className="w-4 h-4" />
            Sessions
          </TabsTrigger>
          <TabsTrigger value="analytics" className="gap-2">
            <BarChart3 className="w-4 h-4" />
            Analytics
          </TabsTrigger>
        </TabsList>

        {/* Monitors Tab */}
        <TabsContent value="monitors" className="space-y-4 mt-4">
          {monitorsLoading && (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <Card key={i} className="animate-pulse">
                  <CardContent className="p-6">
                    <div className="h-6 bg-muted w-1/3 mb-2" />
                    <div className="h-4 bg-muted w-1/2" />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {!monitorsLoading && monitors.length === 0 && (
            <Card className="p-12 text-center">
              <Radio className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">No monitors yet</h3>
              <p className="text-muted-foreground mb-4">
                Connect your first LLM endpoint to start monitoring.
              </p>
              <Link href="/dashboard/monitoring/new">
                <Button>
                  <Plus className="w-4 h-4 mr-2" />
                  Add Monitor
                </Button>
              </Link>
            </Card>
          )}

          {!monitorsLoading && monitors.length > 0 && (
            <div className="space-y-4">
              {monitors.map((monitor) => (
                <Card
                  key={monitor.id}
                  className="group hover:border-brand-primary/30 transition-all cursor-pointer overflow-hidden"
                  onClick={() => router.push(`/dashboard/monitoring/${monitor.id}`)}
                >
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-4">
                        <div
                          className={`w-3 h-3 mt-1.5 rounded-full ${
                            monitor.isActive ? "bg-drift-healthy" : "bg-muted-foreground"
                          }`}
                        />
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="font-semibold">{monitor.name}</h3>
                            <Badge variant="outline">
                              {PROVIDER_LABELS[monitor.providerType] || monitor.providerType}
                            </Badge>
                            {monitor.model && <Badge variant="secondary">{monitor.model}</Badge>}
                          </div>
                          {monitor.persona && (
                            <p className="text-sm text-muted-foreground mb-2">
                              Persona: {monitor.persona.name}
                            </p>
                          )}
                          <div className="flex items-center gap-4 text-xs text-muted-foreground">
                            <span>{monitor.requestCount.toLocaleString()} requests</span>
                            <span>Sampling: {Math.round(monitor.samplingRate * 100)}%</span>
                            {monitor.lastActiveAt && (
                              <span>Last active: {new Date(monitor.lastActiveAt).toLocaleDateString()}</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-4" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">
                            {monitor.isActive ? "Active" : "Paused"}
                          </span>
                          <Switch
                            checked={monitor.isActive}
                            onCheckedChange={(checked) => toggleMonitor(monitor.id, checked)}
                          />
                        </div>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => router.push(`/dashboard/monitoring/${monitor.id}/edit`)}
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive"
                            onClick={() => deleteMonitor(monitor.id)}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Alerts Tab */}
        <TabsContent value="alerts" className="space-y-4 mt-4">
          {/* Alert Filter Tabs */}
          <div className="flex items-center gap-2 border-b border-border/50 pb-4">
            <button
              onClick={() => setAlertFilter("all")}
              className={`px-3 py-1.5 text-sm font-medium rounded-sm transition-colors ${
                alertFilter === "all"
                  ? "bg-primary/10 text-primary border border-primary/20"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              All Alerts ({alerts.length})
            </button>
            <button
              onClick={() => setAlertFilter("unacknowledged")}
              className={`px-3 py-1.5 text-sm font-medium rounded-sm transition-colors ${
                alertFilter === "unacknowledged"
                  ? "bg-primary/10 text-primary border border-primary/20"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              Unacknowledged ({unacknowledgedCount})
            </button>
          </div>

          {alertsLoading && (
            <Card className="p-12 text-center text-muted-foreground">Loading alerts...</Card>
          )}

          {!alertsLoading && filteredAlerts.length === 0 && (
            <Card className="p-12 text-center">
              <Bell className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">No alerts</h3>
              <p className="text-muted-foreground">
                {alertFilter === "unacknowledged"
                  ? "All alerts have been acknowledged."
                  : "Your personas are performing within tolerance."}
              </p>
            </Card>
          )}

          {!alertsLoading && filteredAlerts.length > 0 && (
            <div className="space-y-4">
              {filteredAlerts.map((alert) => (
                <Card key={alert.id} className={alert.acknowledged ? "opacity-60" : ""}>
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-4">
                        <div
                          className={`w-8 h-8 flex items-center justify-center ${getSeverityColor(alert.severity)}`}
                        >
                          {getSeverityIcon(alert.severity)}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="font-semibold">{alert.title}</h3>
                            <Badge
                              variant={
                                alert.severity === "critical"
                                  ? "critical"
                                  : alert.severity === "warning"
                                  ? "warning"
                                  : "secondary"
                              }
                            >
                              {alert.severity}
                            </Badge>
                          </div>
                          {alert.message && (
                            <p className="text-sm text-muted-foreground mb-2">{alert.message}</p>
                          )}
                          <div className="flex items-center gap-4 text-xs text-muted-foreground">
                            {alert.monitor && <span>{alert.monitor.name}</span>}
                            {alert.persona && (
                              <>
                                <span>&middot;</span>
                                <span>{alert.persona.name}</span>
                              </>
                            )}
                            <span>&middot;</span>
                            <span>{formatRelativeTime(new Date(alert.createdAt))}</span>
                          </div>
                          {alert.dimensions && alert.dimensions.length > 0 && (
                            <div className="flex items-center gap-2 mt-2">
                              {alert.dimensions.map((dim) => (
                                <Badge key={dim} variant="outline" className="text-xs">
                                  {dim}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      {!alert.acknowledged ? (
                        <Button variant="ghost" size="sm" onClick={() => acknowledgeAlert(alert.id)}>
                          <Check className="w-4 h-4 mr-1" />
                          Acknowledge
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Acknowledged {alert.acknowledgedAt && formatRelativeTime(new Date(alert.acknowledgedAt))}
                        </span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Sessions Tab */}
        <TabsContent value="sessions" className="space-y-4 mt-4">
          {/* Search */}
          <div className="flex items-center gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search sessions..."
                value={sessionSearch}
                onChange={(e) => setSessionSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Button variant="outline">
              <Filter className="w-4 h-4 mr-2" />
              Filters
            </Button>
          </div>

          {sessionsLoading && (
            <Card className="p-12 text-center text-muted-foreground">Loading sessions...</Card>
          )}

          {!sessionsLoading && filteredSessions.length === 0 && (
            <Card className="p-12 text-center">
              <FileText className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">No sessions found</h3>
              <p className="text-muted-foreground">
                {sessionSearch
                  ? "Try adjusting your search query."
                  : "Sessions will appear here once your monitors start receiving traffic."}
              </p>
            </Card>
          )}

          {!sessionsLoading && filteredSessions.length > 0 && (
            <div className="space-y-3">
              {filteredSessions.map((session) => {
                const status = session.driftScore !== null ? getDriftStatus(session.driftScore) : null;
                return (
                  <Card
                    key={session.id}
                    className="hover:bg-muted/30 transition-colors cursor-pointer"
                    onClick={() => {
                      setSelectedSessionId(session.id);
                      setDrawerOpen(true);
                    }}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-2">
                            <span className="text-sm font-medium">{session.monitorName}</span>
                            {session.personaName && (
                              <>
                                <span className="text-muted-foreground">&middot;</span>
                                <span className="text-sm text-muted-foreground">{session.personaName}</span>
                              </>
                            )}
                            {session.flagged && <Badge variant="critical">Flagged</Badge>}
                          </div>
                          <div className="space-y-1 mb-3">
                            <p className="text-sm truncate">
                              <span className="text-muted-foreground">User: </span>
                              {session.requestPreview}
                            </p>
                            <p className="text-sm truncate">
                              <span className="text-muted-foreground">AI: </span>
                              {session.responsePreview}
                            </p>
                          </div>
                          <div className="flex items-center gap-4 text-xs text-muted-foreground">
                            <span
                              className={`font-medium ${
                                status === "healthy"
                                  ? "text-drift-healthy"
                                  : status === "warning"
                                  ? "text-drift-warning"
                                  : status === "critical"
                                  ? "text-drift-critical"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {session.driftScore === null
                                ? "Drift: Pending"
                                : `Drift: ${Math.round(session.driftScore)}%`}
                            </span>
                            <span>{session.tokenCount} tokens</span>
                            <span>{session.latencyMs}ms</span>
                            <span>{formatRelativeTime(new Date(session.createdAt))}</span>
                          </div>
                        </div>
                        <ChevronRight className="w-5 h-5 text-muted-foreground" />
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          <SessionDetailDrawer sessionId={selectedSessionId} open={drawerOpen} onOpenChange={setDrawerOpen} />
        </TabsContent>

        {/* Analytics Tab */}
        <TabsContent value="analytics" className="space-y-4 mt-4">
          {analyticsLoading && (
            <div className="flex items-center justify-center min-h-[400px]">
              <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
            </div>
          )}

          {!analyticsLoading && analyticsData && (
            <>
              {/* Stats Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card>
                  <CardContent className="p-6">
                    <div className="text-2xl font-bold mb-1">
                      {analyticsData.stats.totalRequests.toLocaleString()}
                    </div>
                    <div className="text-sm text-muted-foreground">Total Requests</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center gap-2">
                      <div className="text-2xl font-bold">
                        {analyticsData.stats.avgDriftScore !== null
                          ? `${Math.round(analyticsData.stats.avgDriftScore)}%`
                          : "N/A"}
                      </div>
                      {analyticsData.stats.avgDriftScore !== null && (
                        <Badge
                          variant={
                            analyticsData.stats.avgDriftScore <= 10
                              ? "success"
                              : analyticsData.stats.avgDriftScore <= 20
                              ? "warning"
                              : "critical"
                          }
                        >
                          {analyticsData.stats.avgDriftScore <= 10
                            ? "Healthy"
                            : analyticsData.stats.avgDriftScore <= 20
                            ? "Moderate"
                            : "High"}
                        </Badge>
                      )}
                    </div>
                    <div className="text-sm text-muted-foreground">Avg Drift Score</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-6">
                    <div className="text-2xl font-bold mb-1">{analyticsData.stats.alertsTriggered}</div>
                    <div className="text-sm text-muted-foreground">Alerts Triggered</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-6">
                    <div className="text-2xl font-bold mb-1">{analyticsData.stats.monitorsActive}</div>
                    <div className="text-sm text-muted-foreground">Active Monitors</div>
                  </CardContent>
                </Card>
              </div>

              {/* Dimension Performance */}
              <Card>
                <CardHeader>
                  <CardTitle>Dimension Performance</CardTitle>
                  <CardDescription>
                    Compare target vs actual scores across personality dimensions.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {analyticsData.dimensions.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      No dimension data available for this period.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {analyticsData.dimensions.map((dim) => {
                        const isWithinTolerance = Math.abs(dim.actual - dim.target) <= 15;
                        return (
                          <div key={dim.dimension} className="space-y-2">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium w-32">{dim.label}</span>
                                <Badge variant={isWithinTolerance ? "success" : "warning"}>
                                  {isWithinTolerance ? "On Target" : "Drifting"}
                                </Badge>
                              </div>
                              <div className="flex items-center gap-4 text-sm">
                                <span className="text-muted-foreground">Target: {dim.target}%</span>
                                <span className="font-medium">Current: {dim.actual}%</span>
                                <span
                                  className={`flex items-center gap-1 ${
                                    dim.trend === "up"
                                      ? "text-drift-warning"
                                      : dim.trend === "down"
                                      ? "text-drift-healthy"
                                      : "text-muted-foreground"
                                  }`}
                                >
                                  {dim.trend === "up" ? (
                                    <TrendingUp className="w-3 h-3" />
                                  ) : dim.trend === "down" ? (
                                    <TrendingDown className="w-3 h-3" />
                                  ) : null}
                                  {dim.change}%
                                </span>
                              </div>
                            </div>
                            <div className="relative h-2 bg-muted">
                              <div
                                className="absolute top-0 bottom-0 w-0.5 bg-muted-foreground z-10"
                                style={{ left: `${dim.target}%` }}
                              />
                              <div
                                className={`absolute top-0 left-0 h-full transition-all ${
                                  isWithinTolerance ? "bg-drift-healthy" : "bg-drift-warning"
                                }`}
                                style={{ width: `${dim.actual}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Monitor Performance */}
              <Card>
                <CardHeader>
                  <CardTitle>Performance by Monitor</CardTitle>
                  <CardDescription>Compare drift scores across different LLM endpoints.</CardDescription>
                </CardHeader>
                <CardContent>
                  {analyticsData.monitors.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      No monitor data available for this period.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {analyticsData.monitors.map((monitor) => {
                        const avgDrift = monitor.avgDriftScore ?? 0;
                        return (
                          <div
                            key={monitor.monitorId}
                            className="flex items-center justify-between p-4 border border-border/50"
                          >
                            <div>
                              <div className="font-medium">{monitor.monitorName}</div>
                              <div className="text-sm text-muted-foreground">
                                {monitor.requestCount.toLocaleString()} requests
                              </div>
                            </div>
                            <div className="text-right">
                              <div
                                className={`font-medium ${
                                  avgDrift <= 10
                                    ? "text-drift-healthy"
                                    : avgDrift <= 20
                                    ? "text-drift-warning"
                                    : "text-drift-critical"
                                }`}
                              >
                                {Math.round(avgDrift)}% avg drift
                              </div>
                              <Badge
                                variant={
                                  avgDrift <= 10
                                    ? "success"
                                    : avgDrift <= 20
                                    ? "warning"
                                    : "critical"
                                }
                              >
                                {avgDrift <= 10 ? "Healthy" : avgDrift <= 20 ? "Moderate" : "High Drift"}
                              </Badge>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}

          {!analyticsLoading && !analyticsData && (
            <Card className="p-12 text-center">
              <BarChart3 className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">No analytics data</h3>
              <p className="text-muted-foreground">
                Analytics will appear once your monitors start receiving traffic.
              </p>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function MonitoringPage() {
  return (
    <Suspense fallback={<div className="animate-pulse">Loading...</div>}>
      <MonitoringPageContent />
    </Suspense>
  );
}
