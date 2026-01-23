"use client";

import { useState, useEffect } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription
} from "@/components/ui/sheet";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Clock, Database, Cpu, Activity, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@/lib/utils";

interface SessionDetailDrawerProps {
  sessionId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SessionDetailDrawer({
  sessionId,
  open,
  onOpenChange
}: SessionDetailDrawerProps) {
  const { getToken } = useAuth();
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open && sessionId) {
      fetchSessionDetails(sessionId);
    }
  }, [open, sessionId]);

  const fetchSessionDetails = async (id: string) => {
    try {
      setLoading(true);
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/sessions/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setSession(data);
      }
    } catch (error) {
      console.error("Error fetching session details:", error);
    } finally {
      setLoading(false);
    }
  };

  const getDriftStatus = (score: number) => {
    // Drift score is on 0-100 scale (e.g., 30 means 30% drift)
    if (score > 30) return { label: "Critical Drift", color: "text-drift-critical", bg: "bg-drift-critical/10" };
    if (score > 15) return { label: "Warning", color: "text-drift-warning", bg: "bg-drift-warning/10" };
    return { label: "Healthy", color: "text-drift-healthy", bg: "bg-drift-healthy/10" };
  };

  const getConfidenceDisplay = (level: string) => {
    const styles: Record<string, { color: string; label: string }> = {
      high: { color: "text-emerald-400", label: "High" },
      medium: { color: "text-amber-400", label: "Medium" },
      low: { color: "text-red-400", label: "Low" },
    };
    return styles[level] || styles.low;
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-2xl w-full p-0 flex flex-col">
        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
          </div>
        ) : session ? (
          <>
            <div className="p-6 border-b border-border/50">
              <SheetHeader className="space-y-4">
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {session.id}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {new Date(session.createdAt).toLocaleString()}
                  </span>
                </div>
                <div className="space-y-1">
                  <SheetTitle className="text-xl font-bold flex items-center gap-2">
                    {session.monitorName}
                    {session.flagged && (
                      <AlertTriangle className="w-5 h-5 text-drift-critical" />
                    )}
                  </SheetTitle>
                  <SheetDescription>
                    Persona: <span className="text-foreground font-medium">{session.personaName || "Unassigned"}</span>
                  </SheetDescription>
                </div>

                <div className="grid grid-cols-3 gap-4 py-2">
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase text-muted-foreground font-semibold flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Latency
                    </span>
                    <p className="text-sm font-medium">{session.latencyMs}ms</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase text-muted-foreground font-semibold flex items-center gap-1">
                      <Database className="w-3 h-3" /> Tokens
                    </span>
                    <p className="text-sm font-medium">{session.tokenCount}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase text-muted-foreground font-semibold flex items-center gap-1">
                      <Activity className="w-3 h-3" /> Drift Score
                    </span>
                    <p className={cn(
                      "text-sm font-bold",
                      session.driftScore === null ? "text-muted-foreground" : getDriftStatus(session.driftScore).color
                    )}>
                      {session.driftScore === null ? "N/A" : `${Math.round(session.driftScore)}%`}
                    </p>
                  </div>
                </div>
              </SheetHeader>
            </div>

            <Tabs defaultValue="conversation" className="flex-1 flex flex-col min-h-0">
              <div className="px-6 border-b border-border/50 flex-shrink-0">
                <TabsList className="bg-transparent h-12 w-full justify-start gap-6 rounded-none p-0">
                  <TabsTrigger
                    value="conversation"
                    className="data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none shadow-none px-0 h-12"
                  >
                    Conversation
                  </TabsTrigger>
                  <TabsTrigger
                    value="analysis"
                    className="data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none shadow-none px-0 h-12"
                  >
                    Drift Analysis
                  </TabsTrigger>
                  <TabsTrigger
                    value="raw"
                    className="data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none shadow-none px-0 h-12"
                  >
                    Raw JSON
                  </TabsTrigger>
                </TabsList>
              </div>

              <div className="flex-1 overflow-y-auto min-h-0">
                <TabsContent value="conversation" className="m-0 p-6">
                  <div className="space-y-6">
                    {/* User Prompt */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary">User</Badge>
                      </div>
                      <div className="p-4 bg-muted/50 rounded-sm text-sm leading-relaxed whitespace-pre-wrap">
                        {session.requestPayload?.messages?.[session.requestPayload.messages.length - 1]?.content || 
                         session.requestPayload?.prompt || 
                         "No prompt content available"}
                      </div>
                    </div>

                    {/* AI Response */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Badge className="bg-brand-primary text-primary-foreground">Lindr Guarded AI</Badge>
                      </div>
                      <div className="p-4 border border-border/50 rounded-sm text-sm leading-relaxed whitespace-pre-wrap">
                        {session.responsePayload?.content || "No response content available"}
                      </div>
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="analysis" className="m-0 p-6">
                  {session.personalityScores ? (
                    <TooltipProvider>
                      <div className="space-y-6">
                        {/* Warnings for analysis quality */}
                        {session.warnings && session.warnings.length > 0 && (
                          <Alert variant="warning">
                            <AlertTriangle className="h-4 w-4" />
                            <AlertDescription>
                              {session.warnings.map((w: string, i: number) => (
                                <p key={i}>{w}</p>
                              ))}
                            </AlertDescription>
                          </Alert>
                        )}

                        <div className={cn(
                          "p-4 rounded-sm flex items-center gap-3",
                          getDriftStatus(session.driftScore || 0).bg
                        )}>
                          {session.driftScore > 15 ? (
                            <AlertTriangle className={cn("w-5 h-5", getDriftStatus(session.driftScore).color)} />
                          ) : (
                            <CheckCircle2 className="w-5 h-5 text-drift-healthy" />
                          )}
                          <div>
                            <p className={cn("font-semibold text-sm", getDriftStatus(session.driftScore || 0).color)}>
                              {getDriftStatus(session.driftScore || 0).label}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Aggregate personality drift is {Math.round(session.driftScore || 0)}% from target.
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4">
                          {Object.entries(session.personalityScores).map(([dim, score]: [string, any]) => {
                            const drift = session.driftDetails?.[dim] || 0;
                            const confidence = session.confidence?.[dim];
                            const confidenceLevel = typeof confidence === 'object' ? confidence?.level : confidence;
                            const signalAgreement = typeof confidence === 'object' ? confidence?.signalAgreement : null;
                            const confDisplay = getConfidenceDisplay(confidenceLevel || 'low');

                            return (
                              <div key={dim} className="space-y-2">
                                <div className="flex justify-between items-end">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-sm font-medium capitalize">{dim}</span>
                                    {confidenceLevel && (
                                      <Tooltip>
                                        <TooltipTrigger asChild>
                                          <Info className="w-3.5 h-3.5 text-muted-foreground cursor-help" />
                                        </TooltipTrigger>
                                        <TooltipContent side="top">
                                          <div className="text-xs space-y-1">
                                            <p>Confidence: <span className={confDisplay.color}>{confDisplay.label}</span></p>
                                            {signalAgreement !== null && (
                                              <p className="text-zinc-400">Signal agreement: {Math.round(signalAgreement * 100)}%</p>
                                            )}
                                          </div>
                                        </TooltipContent>
                                      </Tooltip>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs text-muted-foreground">
                                      Score: {Math.round(score as number)}%
                                    </span>
                                    {drift > 10 && (
                                      <Badge variant="outline" className="text-[10px] text-drift-warning border-drift-warning/30 bg-drift-warning/5">
                                        Drift: {Math.round(drift)}%
                                      </Badge>
                                    )}
                                  </div>
                                </div>
                                <div className="h-2 bg-muted rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-brand-primary transition-all"
                                    style={{ width: `${score}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </TooltipProvider>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-center space-y-2">
                      <Cpu className="w-12 h-12 text-muted-foreground/30" />
                      <h3 className="font-medium">Analysis Pending</h3>
                      <p className="text-sm text-muted-foreground max-w-[240px]">
                        The personality analysis for this session is still being processed.
                      </p>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="raw" className="m-0 p-6">
                  <div className="space-y-6 font-mono text-xs">
                    <div className="space-y-2">
                      <h4 className="text-muted-foreground font-semibold uppercase text-[10px]">Request Payload</h4>
                      <pre className="p-4 bg-black/5 rounded-sm overflow-x-auto">
                        {JSON.stringify(session.requestPayload, null, 2)}
                      </pre>
                    </div>
                    <div className="space-y-2">
                      <h4 className="text-muted-foreground font-semibold uppercase text-[10px]">Response Payload</h4>
                      <pre className="p-4 bg-black/5 rounded-sm overflow-x-auto">
                        {JSON.stringify(session.responsePayload, null, 2)}
                      </pre>
                    </div>
                  </div>
                </TabsContent>
              </div>
            </Tabs>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-muted-foreground">
            Session not found.
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
