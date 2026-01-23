"use client";

import { useState, useEffect, use } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  Target,
  Settings,
  Activity,
  Sparkles,
  Info,
  Save,
  Trash2,
  AlertTriangle
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PersonaRadar } from "@/components/personas/persona-radar";
import { SandboxChat } from "@/components/personas/sandbox/sandbox-chat";
import { PERSONA_DIMENSIONS, cn } from "@/lib/utils";

interface Persona {
  id: string;
  name: string;
  description: string | null;
  dimensions: Record<string, number>;
  tolerances: Record<string, number>;
  isDefault: boolean;
}

interface Monitor {
  id: string;
  name: string;
  model: string | null;
  isActive: boolean;
}

export default function PersonaDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { getToken } = useAuth();
  const [persona, setPersona] = useState<Persona | null>(null);
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [loading, setLoading] = useState(true);

  // Sandbox State
  const [selectedMonitorId, setSelectedMonitorId] = useState<string>("");
  const [liveDimensions, setLiveDimensions] = useState<Record<string, number>>({});
  const [liveDrift, setLiveDrift] = useState<number | null>(null);

  useEffect(() => {
    fetchPersona();
    fetchMonitors();
  }, [id]);

  const fetchPersona = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/personas/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setPersona(data.persona);
        setLiveDimensions(data.persona.dimensions);
      }
    } catch (error) {
      console.error("Error fetching persona:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchMonitors = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/monitors`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        const activeMonitors = data.monitors.filter((m: Monitor) => m.isActive);
        setMonitors(activeMonitors);
        if (activeMonitors.length > 0) {
          setSelectedMonitorId(activeMonitors[0].id);
        }
      }
    } catch (error) {
      console.error("Error fetching monitors:", error);
    }
  };

  const handleAnalysisUpdate = (analysis: any, drift: number) => {
    setLiveDimensions(analysis);
    setLiveDrift(drift);
  };

  if (loading) return (
    <div className="flex-1 flex items-center justify-center p-12">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
    </div>
  );

  if (!persona) return <div className="p-12 text-center">Persona not found.</div>;

  return (
    <div className="space-y-8">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link href="/dashboard/personas" className="hover:text-foreground transition-colors flex items-center gap-1">
          <ChevronLeft className="w-4 h-4" /> Personas
        </Link>
        <span>/</span>
        <span className="text-foreground font-medium">{persona.name}</span>
      </div>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight">{persona.name}</h1>
            {persona.isDefault && (
              <Badge variant="outline" className="border-brand-primary/30 bg-brand-primary/5 text-brand-primary">
                Default
              </Badge>
            )}
          </div>
          <p className="text-muted-foreground">
            {persona.description || "No description provided."}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" className="text-destructive hover:bg-destructive/10">
            <Trash2 className="w-4 h-4 mr-2" /> Delete
          </Button>
          <Button className="bg-brand-primary hover:bg-brand-primary/90">
            <Save className="w-4 h-4 mr-2" /> Save Changes
          </Button>
        </div>
      </div>

      <Tabs defaultValue="sandbox" className="space-y-6">
        <TabsList className="bg-transparent h-auto p-0 gap-6 border-b border-border/50 w-full justify-start rounded-none">
          <TabsTrigger 
            value="sandbox" 
            className="data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-brand-primary rounded-none shadow-none px-0 py-2 gap-2"
          >
            <Sparkles className="w-4 h-4" /> Interactive Sandbox
          </TabsTrigger>
          <TabsTrigger 
            value="configuration" 
            className="data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-brand-primary rounded-none shadow-none px-0 py-2 gap-2"
          >
            <Settings className="w-4 h-4" /> Configuration
          </TabsTrigger>
          <TabsTrigger 
            value="analytics" 
            className="data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-brand-primary rounded-none shadow-none px-0 py-2 gap-2"
          >
            <Activity className="w-4 h-4" /> Analytics
          </TabsTrigger>
        </TabsList>

        <TabsContent value="sandbox" className="m-0 border-none p-0">
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
            {/* Chat Area */}
            <div className="lg:col-span-3 space-y-4">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <h3 className="font-semibold">Chat Playground</h3>
                  <p className="text-xs text-muted-foreground">Test behavioral responses against LLM endpoints.</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-muted-foreground whitespace-nowrap">Using Monitor:</span>
                  <Select value={selectedMonitorId} onValueChange={setSelectedMonitorId}>
                    <SelectTrigger className="w-[180px] h-8 text-xs">
                      <SelectValue placeholder="Select monitor" />
                    </SelectTrigger>
                    <SelectContent>
                      {monitors.map(m => (
                        <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              
              <SandboxChat 
                personaId={persona.id} 
                monitorId={selectedMonitorId} 
                onAnalysisUpdate={handleAnalysisUpdate}
              />
            </div>

            {/* Analysis Sidebar */}
            <div className="lg:col-span-2 space-y-6">
              <Card className="overflow-hidden border-brand-primary/20">
                <CardHeader className="bg-brand-primary/5 pb-4">
                  <CardTitle className="text-sm font-bold flex items-center gap-2">
                    <Target className="w-4 h-4 text-brand-primary" />
                    Live Personality Profile
                  </CardTitle>
                  <CardDescription className="text-[10px] uppercase tracking-wider">
                    Updates in real-time based on last response
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-6">
                  <div className="h-[240px] w-full mb-6">
                    <PersonaRadar dimensions={liveDimensions} className="w-full h-full" />
                  </div>

                  {liveDrift !== null && (
                    <div className={cn(
                      "mb-6 p-3 rounded-sm flex items-center gap-3",
                      liveDrift > 0.3 ? "bg-drift-critical/10" :
                      liveDrift > 0.15 ? "bg-drift-warning/10" :
                      "bg-drift-healthy/10"
                    )}>
                      {liveDrift > 0.15 ? (
                        <AlertTriangle className={cn("w-4 h-4", liveDrift > 0.3 ? "text-drift-critical" : "text-drift-warning")} />
                      ) : (
                        <Sparkles className="w-4 h-4 text-drift-healthy" />
                      )}
                      <div>
                        <p className={cn(
                          "text-xs font-bold",
                          liveDrift > 30 ? "text-drift-critical" :
                          liveDrift > 15 ? "text-drift-warning" :
                          "text-drift-healthy"
                        )}>
                          {liveDrift > 30 ? "Significant Drift Detected" :
                           liveDrift > 15 ? "Moderate Personality Drift" :
                           "Perfect Personality Match"}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          Response is {Math.round(100 - liveDrift)}% aligned with target profile.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    {PERSONA_DIMENSIONS.map((dim) => {
                      const value = Math.round(liveDimensions[dim.id] || 0);
                      const targetValue = Math.round(persona.dimensions[dim.id] || 0);
                      return (
                        <div key={dim.id} className="space-y-1">
                          <div className="flex justify-between items-end">
                            <span className="text-[10px] uppercase font-bold text-muted-foreground">{dim.label}</span>
                            <span className="text-[10px] font-mono">{value}%</span>
                          </div>
                          <div className="relative h-1.5 bg-muted rounded-full overflow-hidden">
                            {/* Target Marker */}
                            <div 
                              className="absolute top-0 w-0.5 h-full bg-foreground/20 z-10"
                              style={{ left: `${targetValue}%` }}
                            />
                            {/* Live Value */}
                            <div
                              className="h-full bg-brand-primary transition-all duration-500"
                              style={{ width: `${value}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Info className="w-4 h-4 text-muted-foreground" />
                    How it works
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground space-y-3 leading-relaxed">
                  <p>
                    The Sandbox allows you to experiment with your Persona definition before deploying it to production. 
                  </p>
                  <p>
                    We capture the response from your selected monitor and run it through our **Lindr Analyzer**. The live profile shows the "perceived" personality of the AI.
                  </p>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>Solid bars represent live response personality.</li>
                    <li>Thin vertical lines represent your target persona.</li>
                  </ul>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="configuration" className="m-0">
          <Card>
            <CardHeader>
              <CardTitle>Persona Definition</CardTitle>
              <CardDescription>Adjust the target personality sliders and drift tolerances.</CardDescription>
            </CardHeader>
            <CardContent>
              {/* Form implementation for editing persona dimensions would go here */}
              <div className="p-12 text-center text-muted-foreground bg-muted/20 rounded-sm border border-dashed">
                Configuration editor coming soon. Use the sandbox to fine-tune your values.
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analytics" className="m-0">
          <Card>
            <CardHeader>
              <CardTitle>Historical Analytics</CardTitle>
              <CardDescription>Monitor how this persona has performed over time across all endpoints.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="p-12 text-center text-muted-foreground bg-muted/20 rounded-sm border border-dashed">
                Long-term personality drift charts coming soon.
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
