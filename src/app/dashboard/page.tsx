"use client";

import { useState, useEffect } from "react";
import { Activity, Users, Radio, Bell, TrendingUp, TrendingDown, ArrowRight, Check, FlaskConical, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { cn } from "@/lib/utils";

const GETTING_STARTED_DISMISSED_KEY = "lindr_getting_started_dismissed";

export default function DashboardPage() {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [gettingStartedDismissed, setGettingStartedDismissed] = useState(false);

  useEffect(() => {
    // Check if Getting Started was dismissed
    const dismissed = localStorage.getItem(GETTING_STARTED_DISMISSED_KEY);
    if (dismissed === "true") {
      setGettingStartedDismissed(true);
    }
  }, []);

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      fetchDashboardData();
    }
  }, [isLoaded, isSignedIn]);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const token = await getToken();
      const headers: HeadersInit = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(`${API_URL}/v1/analytics/stats`, {
        headers,
      });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (error) {
      console.error("Error fetching dashboard data:", error);
    } finally {
      setLoading(false);
    }
  };

  const dismissGettingStarted = () => {
    localStorage.setItem(GETTING_STARTED_DISMISSED_KEY, "true");
    setGettingStartedDismissed(true);
  };

  // Calculate overall brand voice health
  const calculateOverallHealth = () => {
    if (!data?.personaHealth?.length) return null;
    const totalHealth = data.personaHealth.reduce((acc: number, p: any) => acc + p.health, 0);
    return Math.round(totalHealth / data.personaHealth.length);
  };

  const overallHealth = calculateOverallHealth();
  const monitorsWithIssues = data?.personaHealth?.filter((p: any) => p.status !== "healthy")?.length ?? 0;

  // Check if setup is incomplete
  const setupIncomplete = !loading && (
    (data?.stats?.monitors ?? 0) === 0 ||
    (data?.stats?.activePersonas ?? 0) === 0
  );

  const showGettingStarted = setupIncomplete && !gettingStartedDismissed;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Overview</h1>
          <p className="text-muted-foreground">
            Monitor your AI's brand voice consistency.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground bg-muted/50 px-3 py-1.5 rounded-sm border border-border/50">
          <div className="w-2 h-2 rounded-full bg-drift-healthy animate-pulse" />
          Gateway Operational
        </div>
      </div>

      {/* Brand Voice Health Summary */}
      {!loading && overallHealth !== null && (
        <div className="border border-border/50 bg-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold flex items-center gap-2">
              <Activity className="w-4 h-4 text-muted-foreground" />
              Brand Voice Health
            </h2>
            <Link
              href="/dashboard/personas"
              className="text-xs text-muted-foreground hover:text-primary transition-colors flex items-center gap-1"
            >
              Configure <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="flex items-end gap-4">
            <div className="flex-1">
              <div className="h-3 bg-muted rounded-full overflow-hidden">
                <div
                  className={cn(
                    "h-full transition-all duration-500",
                    overallHealth >= 80 ? "bg-drift-healthy" :
                    overallHealth >= 60 ? "bg-drift-warning" : "bg-drift-critical"
                  )}
                  style={{ width: `${overallHealth}%` }}
                />
              </div>
            </div>
            <div className="text-right">
              <span className={cn(
                "text-2xl font-bold",
                overallHealth >= 80 ? "text-drift-healthy" :
                overallHealth >= 60 ? "text-drift-warning" : "text-drift-critical"
              )}>
                {overallHealth}%
              </span>
              <span className="text-muted-foreground text-sm ml-1">consistent</span>
            </div>
          </div>
          {monitorsWithIssues > 0 && (
            <p className="text-xs text-muted-foreground mt-2">
              {monitorsWithIssues} monitor{monitorsWithIssues > 1 ? "s" : ""} with drift issues
            </p>
          )}
        </div>
      )}

      {/* Recent Alerts - Full Width, Prominent */}
      <div className="border border-border/50 bg-card">
        <div className="p-4 border-b border-border/50 flex items-center justify-between">
          <h2 className="font-semibold flex items-center gap-2">
            <Bell className="w-4 h-4 text-muted-foreground" />
            Recent Alerts
            {!loading && data?.stats?.openAlerts > 0 && (
              <span className="ml-2 px-2 py-0.5 text-xs font-bold bg-drift-critical/20 text-drift-critical rounded-full">
                {data.stats.openAlerts}
              </span>
            )}
          </h2>
          <Link href="/dashboard/monitoring?tab=alerts" className="text-xs text-muted-foreground hover:text-primary transition-colors flex items-center gap-1">
            View all <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
        <div className="divide-y divide-border/50">
          {loading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="p-4 animate-pulse">
                <div className="h-4 bg-muted w-3/4 mb-2 rounded" />
                <div className="h-3 bg-muted w-1/2 rounded" />
              </div>
            ))
          ) : data?.recentAlerts?.length > 0 ? (
            data.recentAlerts.slice(0, 5).map((alert: any) => (
              <div key={alert.id} className="p-4 hover:bg-muted/50 transition-colors">
                <div className="flex items-start justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <div
                      className={cn(
                        "w-2 h-2 rounded-full",
                        alert.severity === "critical" ? "bg-drift-critical shadow-[0_0_8px_rgba(239,68,68,0.5)]" :
                        alert.severity === "warning" ? "bg-drift-warning" : "bg-drift-healthy"
                      )}
                    />
                    <span className="text-sm font-medium">{alert.title}</span>
                  </div>
                  <span className="text-[10px] text-muted-foreground uppercase font-mono">
                    {formatRelativeTime(new Date(alert.createdAt))}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground flex items-center gap-2 ml-4">
                  <span className="truncate max-w-[200px]">{alert.monitorName}</span>
                  {alert.personaName && (
                    <>
                      <span className="text-muted-foreground/50">&middot;</span>
                      <span className="truncate max-w-[200px]">{alert.personaName}</span>
                    </>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="p-12 text-center text-muted-foreground text-sm">
              <Bell className="w-8 h-8 mx-auto mb-3 opacity-30" />
              <p>No recent alerts. Your AI is on-brand.</p>
            </div>
          )}
        </div>
      </div>

      {/* Two Column Layout: Stats + Getting Started */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Quick Stats */}
        <div className="border border-border/50 bg-card p-6">
          <h3 className="font-semibold mb-4">Quick Stats</h3>
          <div className="space-y-4">
            <Link href="/dashboard/monitoring" className="flex items-center justify-between group">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-muted rounded-sm group-hover:bg-primary/10 transition-colors">
                  <Radio className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
                <span className="text-sm text-muted-foreground group-hover:text-foreground transition-colors">Active Monitors</span>
              </div>
              {loading ? (
                <div className="h-6 w-8 bg-muted animate-pulse rounded" />
              ) : (
                <span className="text-lg font-bold">{data?.stats?.monitors ?? 0}</span>
              )}
            </Link>

            <Link href="/dashboard/personas" className="flex items-center justify-between group">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-muted rounded-sm group-hover:bg-primary/10 transition-colors">
                  <Users className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
                <span className="text-sm text-muted-foreground group-hover:text-foreground transition-colors">Brand Voices</span>
              </div>
              {loading ? (
                <div className="h-6 w-8 bg-muted animate-pulse rounded" />
              ) : (
                <span className="text-lg font-bold">{data?.stats?.activePersonas ?? 0}</span>
              )}
            </Link>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-muted rounded-sm">
                  <Activity className="w-4 h-4 text-muted-foreground" />
                </div>
                <span className="text-sm text-muted-foreground">Messages Today</span>
              </div>
              {loading ? (
                <div className="h-6 w-12 bg-muted animate-pulse rounded" />
              ) : (
                <span className="text-lg font-bold">{data?.stats?.requestsToday?.toLocaleString() ?? 0}</span>
              )}
            </div>

            <Link href="/dashboard/monitoring?tab=alerts" className="flex items-center justify-between group">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-muted rounded-sm group-hover:bg-primary/10 transition-colors">
                  <Bell className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
                <span className="text-sm text-muted-foreground group-hover:text-foreground transition-colors">Open Alerts</span>
              </div>
              {loading ? (
                <div className="h-6 w-8 bg-muted animate-pulse rounded" />
              ) : (
                <span className={cn(
                  "text-lg font-bold",
                  (data?.stats?.openAlerts ?? 0) > 0 && "text-drift-critical"
                )}>
                  {data?.stats?.openAlerts ?? 0}
                </span>
              )}
            </Link>
          </div>
        </div>

        {/* Getting Started - Dismissible */}
        {showGettingStarted ? (
          <div className="border border-border/50 bg-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold">Getting Started</h3>
              <button
                onClick={dismissGettingStarted}
                className="text-muted-foreground hover:text-foreground transition-colors p-1 hover:bg-muted rounded-sm"
                title="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div className={cn(
                "flex items-center gap-3 p-3 rounded-sm border transition-all",
                (data?.stats?.activePersonas ?? 0) > 0
                  ? "border-drift-healthy/30 bg-drift-healthy/5"
                  : "border-primary/30 bg-primary/5"
              )}>
                <div className={cn(
                  "w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold",
                  (data?.stats?.activePersonas ?? 0) > 0
                    ? "bg-drift-healthy text-black"
                    : "bg-primary text-black"
                )}>
                  {(data?.stats?.activePersonas ?? 0) > 0 ? <Check className="w-3 h-3" /> : "1"}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium">Create a brand voice</p>
                  <p className="text-xs text-muted-foreground">Define how your AI should sound</p>
                </div>
                {(data?.stats?.activePersonas ?? 0) === 0 && (
                  <Link href="/dashboard/personas" className="text-xs text-primary font-medium hover:underline">
                    Create
                  </Link>
                )}
              </div>

              <div className={cn(
                "flex items-center gap-3 p-3 rounded-sm border transition-all",
                (data?.stats?.monitors ?? 0) > 0
                  ? "border-drift-healthy/30 bg-drift-healthy/5"
                  : (data?.stats?.activePersonas ?? 0) > 0
                    ? "border-primary/30 bg-primary/5"
                    : "border-border/50 opacity-60"
              )}>
                <div className={cn(
                  "w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold",
                  (data?.stats?.monitors ?? 0) > 0
                    ? "bg-drift-healthy text-black"
                    : (data?.stats?.activePersonas ?? 0) > 0
                      ? "bg-primary text-black"
                      : "bg-muted text-muted-foreground"
                )}>
                  {(data?.stats?.monitors ?? 0) > 0 ? <Check className="w-3 h-3" /> : "2"}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium">Connect your first monitor</p>
                  <p className="text-xs text-muted-foreground">Start tracking your AI's responses</p>
                </div>
                {(data?.stats?.monitors ?? 0) === 0 && (data?.stats?.activePersonas ?? 0) > 0 && (
                  <Link href="/dashboard/monitoring" className="text-xs text-primary font-medium hover:underline">
                    Connect
                  </Link>
                )}
              </div>

              <div className="flex items-center gap-3 p-3 rounded-sm border border-drift-healthy/30 bg-drift-healthy/5">
                <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold bg-drift-healthy text-black">
                  <Check className="w-3 h-3" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium">Try an analysis</p>
                  <p className="text-xs text-muted-foreground">Use the playground to test</p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Brand Voice Details when Getting Started is dismissed or complete */
          <div className="border border-border/50 bg-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold flex items-center gap-2">
                <Users className="w-4 h-4 text-muted-foreground" />
                Brand Voice Health
              </h3>
              <Link href="/dashboard/personas" className="text-xs text-muted-foreground hover:text-primary transition-colors">
                Manage
              </Link>
            </div>
            <div className="space-y-4">
              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="space-y-2">
                    <div className="h-3 bg-muted w-full rounded animate-pulse" />
                    <div className="h-2 bg-muted w-full rounded animate-pulse" />
                  </div>
                ))
              ) : data?.personaHealth?.length > 0 ? (
                data.personaHealth.map((persona: any) => (
                  <div key={persona.name} className="group">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium group-hover:text-primary transition-colors">{persona.name}</span>
                      <span
                        className={cn(
                          "text-xs font-bold font-mono",
                          persona.status === "healthy" ? "text-drift-healthy" :
                          persona.status === "warning" ? "text-drift-warning" : "text-drift-critical"
                        )}
                      >
                        {persona.health}%
                      </span>
                    </div>
                    <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                      <div
                        className={cn(
                          "h-full transition-all duration-500",
                          persona.status === "healthy" ? "bg-drift-healthy" :
                          persona.status === "warning" ? "bg-drift-warning" : "bg-drift-critical"
                        )}
                        style={{ width: `${persona.health}%` }}
                      />
                    </div>
                  </div>
                ))
              ) : (
                <div className="flex flex-col items-center justify-center py-8 text-center opacity-50">
                  <Users className="w-8 h-8 text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground">No brand voices yet</p>
                  <Link href="/dashboard/personas" className="text-xs text-primary mt-2 hover:underline">
                    Create one
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Playground Promo Card */}
      <Link
        href="/dashboard/playground"
        className="block border border-border/50 bg-gradient-to-r from-primary/5 to-amber-500/5 hover:from-primary/10 hover:to-amber-500/10 transition-all p-6 group"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-primary/10 rounded-sm group-hover:bg-primary/20 transition-colors">
              <Sparkles className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold group-hover:text-primary transition-colors">Try the Playground</h3>
              <p className="text-sm text-muted-foreground">Paste any text and see its personality profile instantly</p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
        </div>
      </Link>
    </div>
  );
}

// Helper function to format relative time
function formatRelativeTime(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}
