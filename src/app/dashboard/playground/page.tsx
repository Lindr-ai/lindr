"use client";

import { useState, useRef, useEffect } from "react";
import {
  Send,
  User,
  Bot,
  Sparkles,
  Loader2,
  AlertCircle,
  Settings2,
  Target,
  Activity,
  ChevronDown,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn, PERSONA_DIMENSIONS } from "@/lib/utils";
import { PersonaRadar } from "@/components/personas/persona-radar";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  analysis?: Record<string, number>;
  drift?: number;
  confidence?: string;
}

interface Monitor {
  id: string;
  name: string;
  model: string | null;
  providerType: string;
  isActive: boolean;
  personaId: string | null;
}

interface Persona {
  id: string;
  name: string;
  dimensions: Record<string, number>;
}

export default function PlaygroundPage() {
  const { getToken } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  // Selectors
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [selectedMonitorId, setSelectedMonitorId] = useState<string>("");
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>("");
  const [loadingData, setLoadingData] = useState(true);

  // Live analysis state
  const [liveAnalysis, setLiveAnalysis] = useState<Record<string, number> | null>(null);
  const [liveDrift, setLiveDrift] = useState<number | null>(null);
  const [liveConfidence, setLiveConfidence] = useState<string | null>(null);
  const [targetDimensions, setTargetDimensions] = useState<Record<string, number> | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Fetch monitors and personas on mount
  useEffect(() => {
    fetchData();
  }, []);

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const fetchData = async () => {
    try {
      const token = await getToken();
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};

      const [monitorsRes, personasRes] = await Promise.all([
        fetch(`${API_URL}/v1/monitors`, { headers }),
        fetch(`${API_URL}/v1/personas`, { headers }),
      ]);

      if (monitorsRes.ok) {
        const data = await monitorsRes.json();
        const activeMonitors = (data.monitors || []).filter((m: Monitor) => m.isActive);
        setMonitors(activeMonitors);
        // Auto-select first monitor
        if (activeMonitors.length > 0 && !selectedMonitorId) {
          setSelectedMonitorId(activeMonitors[0].id);
          // If monitor has attached persona, select it
          if (activeMonitors[0].personaId) {
            setSelectedPersonaId(activeMonitors[0].personaId);
          }
        }
      }

      if (personasRes.ok) {
        const data = await personasRes.json();
        setPersonas(data.personas || []);
      }
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoadingData(false);
    }
  };

  // When monitor changes, check if it has an attached persona
  useEffect(() => {
    const monitor = monitors.find((m) => m.id === selectedMonitorId);
    if (monitor?.personaId && !selectedPersonaId) {
      setSelectedPersonaId(monitor.personaId);
    }
  }, [selectedMonitorId, monitors]);

  // Update target dimensions when persona changes
  useEffect(() => {
    const persona = personas.find((p) => p.id === selectedPersonaId);
    setTargetDimensions(persona?.dimensions || null);
  }, [selectedPersonaId, personas]);

  const selectedMonitor = monitors.find((m) => m.id === selectedMonitorId);
  const selectedPersona = personas.find((p) => p.id === selectedPersonaId);

  const handleSend = async () => {
    if (!input.trim() || !selectedMonitorId || isLoading) return;

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: input,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/playground`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          monitorId: selectedMonitorId,
          personaId: selectedPersonaId || undefined,
          message: input,
          messages: [...messages, userMessage].map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const assistantMessage: Message = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: data.content,
          analysis: data.analysis,
          drift: data.drift,
          confidence: data.confidence,
        };
        setMessages((prev) => [...prev, assistantMessage]);

        // Update live analysis
        setLiveAnalysis(data.analysis);
        setLiveDrift(data.drift);
        setLiveConfidence(data.confidence);
        if (data.targetDimensions) {
          setTargetDimensions(data.targetDimensions);
        }
      } else {
        const err = await res.json();
        console.error("Playground error:", err);
        // Add error message
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content: `Error: ${err.error || "Failed to get response"}${err.details ? `\n\n${err.details}` : ""}`,
          },
        ]);
      }
    } catch (error) {
      console.error("Playground error:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const clearChat = () => {
    setMessages([]);
    setLiveAnalysis(null);
    setLiveDrift(null);
    setLiveConfidence(null);
  };

  const getDriftStatus = (drift: number) => {
    if (drift > 30) return { label: "Critical", color: "text-drift-critical", bg: "bg-drift-critical" };
    if (drift > 15) return { label: "Warning", color: "text-drift-warning", bg: "bg-drift-warning" };
    return { label: "Healthy", color: "text-drift-healthy", bg: "bg-drift-healthy" };
  };

  if (loadingData) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)]">
      {/* Header with selectors */}
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-border/50">
        <div className="flex items-center gap-3">
          <Sparkles className="w-6 h-6 text-brand-primary" />
          <h1 className="text-xl font-bold">Playground</h1>
        </div>

        <div className="flex items-center gap-3">
          {/* Monitor Selector */}
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-muted-foreground" />
            <Select value={selectedMonitorId} onValueChange={setSelectedMonitorId}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Select monitor" />
              </SelectTrigger>
              <SelectContent>
                {monitors.length === 0 ? (
                  <SelectItem value="_none" disabled>
                    No active monitors
                  </SelectItem>
                ) : (
                  monitors.map((monitor) => (
                    <SelectItem key={monitor.id} value={monitor.id}>
                      <div className="flex items-center gap-2">
                        <span>{monitor.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {monitor.model || monitor.providerType}
                        </span>
                      </div>
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          {/* Persona Selector */}
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-muted-foreground" />
            <Select value={selectedPersonaId || "_none"} onValueChange={(v) => setSelectedPersonaId(v === "_none" ? "" : v)}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="No persona (optional)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_none">No persona</SelectItem>
                {personas.map((persona) => (
                  <SelectItem key={persona.id} value={persona.id}>
                    {persona.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {messages.length > 0 && (
            <Button variant="ghost" size="sm" onClick={clearChat}>
              Clear
            </Button>
          )}
        </div>
      </div>

      {/* Main content area */}
      <div className="flex-1 flex gap-4 pt-4 min-h-0">
        {/* Chat area - 75% */}
        <div className="w-3/4 flex flex-col min-h-0">
          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto pr-4 space-y-4">
            {messages.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-brand-primary/10 flex items-center justify-center">
                  <Sparkles className="w-8 h-8 text-brand-primary" />
                </div>
                <div className="space-y-2 max-w-md">
                  <h2 className="text-xl font-semibold">Personality Playground</h2>
                  <p className="text-muted-foreground">
                    Chat with your LLM and see real-time personality analysis.
                    {selectedPersona
                      ? ` Comparing against "${selectedPersona.name}" persona.`
                      : " Select a persona to track drift from target."}
                  </p>
                </div>
                {!selectedMonitorId && (
                  <div className="flex items-center gap-2 text-sm text-drift-warning">
                    <AlertCircle className="w-4 h-4" />
                    Select a monitor to start chatting
                  </div>
                )}
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  "flex gap-3",
                  msg.role === "user" ? "justify-end" : "justify-start"
                )}
              >
                {msg.role === "assistant" && (
                  <div className="w-8 h-8 rounded-full bg-brand-primary/10 flex items-center justify-center flex-shrink-0">
                    <Bot className="w-4 h-4 text-brand-primary" />
                  </div>
                )}

                <div
                  className={cn(
                    "max-w-[80%] rounded-lg px-4 py-3",
                    msg.role === "user"
                      ? "bg-brand-primary text-primary-foreground"
                      : "bg-muted/50 border border-border/50"
                  )}
                >
                  <p className="text-sm whitespace-pre-wrap">{msg.content}</p>

                  {msg.role === "assistant" && msg.drift !== undefined && msg.drift !== null && (
                    <div className="mt-2 pt-2 border-t border-border/30">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px]",
                          getDriftStatus(msg.drift).color,
                          "border-current/30"
                        )}
                      >
                        Drift: {Math.round(msg.drift)}%
                      </Badge>
                    </div>
                  )}
                </div>

                {msg.role === "user" && (
                  <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                    <User className="w-4 h-4 text-muted-foreground" />
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-brand-primary/10 flex items-center justify-center flex-shrink-0">
                  <Bot className="w-4 h-4 text-brand-primary" />
                </div>
                <div className="bg-muted/50 border border-border/50 rounded-lg px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-brand-primary" />
                    <span className="text-sm text-muted-foreground">Analyzing...</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Input area */}
          <div className="pt-4 border-t border-border/50 mt-4">
            <div className="flex gap-2">
              <Input
                ref={inputRef}
                placeholder={
                  selectedMonitorId
                    ? "Type a message..."
                    : "Select a monitor to start chatting"
                }
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={!selectedMonitorId || isLoading}
                className="flex-1"
              />
              <Button
                onClick={handleSend}
                disabled={!selectedMonitorId || isLoading || !input.trim()}
              >
                <Send className="w-4 h-4" />
              </Button>
            </div>
            {selectedMonitor && (
              <p className="text-[10px] text-muted-foreground mt-2">
                Using {selectedMonitor.name} ({selectedMonitor.model || selectedMonitor.providerType})
              </p>
            )}
          </div>
        </div>

        {/* Analytics panel - 25% */}
        <div className="w-1/4 flex flex-col gap-4 min-h-0 overflow-y-auto">
          {/* Live Personality Profile */}
          <Card className="flex-shrink-0">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-brand-primary" />
                Live Personality Profile
              </CardTitle>
            </CardHeader>
            <CardContent>
              {liveAnalysis ? (
                <div className="h-[200px]">
                  <PersonaRadar dimensions={liveAnalysis} showLabels={false} compact />
                </div>
              ) : (
                <div className="h-[200px] flex items-center justify-center text-muted-foreground text-sm text-center">
                  <p>Send a message to see personality analysis</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Drift Status */}
          {selectedPersona && (
            <Card className="flex-shrink-0">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Target className="w-4 h-4 text-muted-foreground" />
                  Drift from {selectedPersona.name}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {liveDrift !== null ? (
                  <div
                    className={cn(
                      "p-3 rounded-sm flex items-center gap-3",
                      getDriftStatus(liveDrift).bg + "/10"
                    )}
                  >
                    <div
                      className={cn(
                        "w-10 h-10 rounded-full flex items-center justify-center",
                        getDriftStatus(liveDrift).bg + "/20"
                      )}
                    >
                      <span className={cn("text-lg font-bold", getDriftStatus(liveDrift).color)}>
                        {Math.round(liveDrift)}%
                      </span>
                    </div>
                    <div>
                      <p className={cn("text-sm font-semibold", getDriftStatus(liveDrift).color)}>
                        {getDriftStatus(liveDrift).label}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {Math.round(100 - liveDrift)}% aligned with target
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    No drift data yet
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Dimension Breakdown */}
          <Card className="flex-1 min-h-0 flex flex-col">
            <CardHeader className="pb-2 flex-shrink-0">
              <CardTitle className="text-sm font-semibold">Dimension Scores</CardTitle>
              {liveConfidence && (
                <p className="text-[10px] text-muted-foreground">
                  Confidence: {liveConfidence}
                </p>
              )}
            </CardHeader>
            <CardContent className="flex-1 overflow-y-auto">
              {liveAnalysis ? (
                <div className="space-y-3">
                  {PERSONA_DIMENSIONS.map((dim) => {
                    const value = Math.round(liveAnalysis[dim.id] || 0);
                    const target = targetDimensions ? Math.round(targetDimensions[dim.id] || 0) : null;

                    return (
                      <div key={dim.id} className="space-y-1">
                        <div className="flex justify-between items-end">
                          <span className="text-[10px] uppercase font-semibold text-muted-foreground">
                            {dim.label}
                          </span>
                          <span className="text-[10px] font-mono">
                            {value}%
                            {target !== null && (
                              <span className="text-muted-foreground ml-1">
                                (target: {target}%)
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="relative h-1.5 bg-muted rounded-full overflow-hidden">
                          {target !== null && (
                            <div
                              className="absolute top-0 w-0.5 h-full bg-foreground/30 z-10"
                              style={{ left: `${target}%` }}
                            />
                          )}
                          <div
                            className="h-full bg-brand-primary transition-all duration-500"
                            style={{ width: `${value}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="h-full flex items-center justify-center text-muted-foreground text-sm">
                  <p>No analysis data</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
