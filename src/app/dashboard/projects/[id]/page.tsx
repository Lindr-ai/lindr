"use client";

import { useState, useEffect, use } from "react";
import { ChevronLeft, Folder, Radio, Users, Plus, LayoutGrid, FileText } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Link from "next/link";

interface Project {
  id: string;
  name: string;
  description: string | null;
}

export default function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { getToken } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [monitors, setMonitors] = useState<any[]>([]);
  const [personas, setPersonas] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchProjectData();
  }, [id]);

  const fetchProjectData = async () => {
    try {
      setLoading(true);
      const token = await getToken();
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};

      const [pRes, mRes, perRes] = await Promise.all([
        fetch(`${API_URL}/v1/projects/${id}`, { headers }),
        fetch(`${API_URL}/v1/monitors?projectId=${id}`, { headers }),
        fetch(`${API_URL}/v1/personas?projectId=${id}`, { headers }),
      ]);

      if (pRes.ok) {
        const pData = await pRes.json();
        setProject(pData.project);
      }
      if (mRes.ok) {
        const mData = await mRes.json();
        setMonitors(mData.monitors);
      }
      if (perRes.ok) {
        const perData = await perRes.json();
        setPersonas(perData.personas);
      }
    } catch (error) {
      console.error("Error fetching project data:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return (
    <div className="flex-1 flex items-center justify-center p-12">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
    </div>
  );

  if (!project) return <div className="p-12 text-center">Project not found.</div>;

  return (
    <div className="space-y-8">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link href="/dashboard/projects" className="hover:text-foreground transition-colors flex items-center gap-1">
          <ChevronLeft className="w-4 h-4" /> Projects
        </Link>
        <span>/</span>
        <span className="text-foreground font-medium">{project.name}</span>
      </div>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-brand-primary/10 rounded-sm text-brand-primary">
              <Folder className="w-6 h-6" />
            </div>
            <h1 className="text-3xl font-bold tracking-tight">{project.name}</h1>
          </div>
          <p className="text-muted-foreground">{project.description || "Project Workspace"}</p>
        </div>
        <div className="flex items-center gap-3">
          <Link href={`/dashboard/monitors/new?projectId=${project.id}`}>
            <Button variant="outline" size="sm">
              <Plus className="w-4 h-4 mr-2" /> Add Monitor
            </Button>
          </Link>
          <Link href={`/dashboard/personas/new?projectId=${project.id}`}>
            <Button className="bg-brand-primary" size="sm">
              <Plus className="w-4 h-4 mr-2" /> New Persona
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="p-4 flex flex-col items-center justify-center text-center space-y-1">
          <Radio className="w-5 h-5 text-muted-foreground" />
          <span className="text-2xl font-bold">{monitors.length}</span>
          <span className="text-[10px] uppercase font-bold text-muted-foreground">Monitors</span>
        </Card>
        <Card className="p-4 flex flex-col items-center justify-center text-center space-y-1">
          <Users className="w-5 h-5 text-muted-foreground" />
          <span className="text-2xl font-bold">{personas.length}</span>
          <span className="text-[10px] uppercase font-bold text-muted-foreground">Personas</span>
        </Card>
        <Card className="p-4 flex flex-col items-center justify-center text-center space-y-1">
          <FileText className="w-5 h-5 text-muted-foreground" />
          <span className="text-2xl font-bold">0</span>
          <span className="text-[10px] uppercase font-bold text-muted-foreground">Active Alerts</span>
        </Card>
        <Card className="p-4 flex flex-col items-center justify-center text-center space-y-1">
          <LayoutGrid className="w-5 h-5 text-muted-foreground" />
          <span className="text-2xl font-bold">100%</span>
          <span className="text-[10px] uppercase font-bold text-muted-foreground">Health</span>
        </Card>
      </div>

      <Tabs defaultValue="monitors" className="space-y-6">
        <TabsList className="bg-transparent h-auto p-0 gap-6 border-b border-border/50 w-full justify-start rounded-none">
          <TabsTrigger 
            value="monitors" 
            className="data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-brand-primary rounded-none shadow-none px-0 py-2 gap-2"
          >
            <Radio className="w-4 h-4" /> Monitors ({monitors.length})
          </TabsTrigger>
          <TabsTrigger 
            value="personas" 
            className="data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-brand-primary rounded-none shadow-none px-0 py-2 gap-2"
          >
            <Users className="w-4 h-4" /> Personas ({personas.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="monitors" className="m-0 border-none p-0">
          {monitors.length === 0 ? (
            <div className="p-12 text-center border border-dashed rounded-sm">
              <Radio className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-20" />
              <p className="text-muted-foreground">No monitors in this project yet.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {monitors.map(m => (
                <Card key={m.id} className="hover:border-brand-primary/30 transition-all">
                  <Link href={`/dashboard/monitors/${m.id}`}>
                    <CardHeader className="p-4">
                      <CardTitle className="text-sm">{m.name}</CardTitle>
                      <CardDescription className="text-xs uppercase">{m.providerType} &middot; {m.model}</CardDescription>
                    </CardHeader>
                  </Link>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="personas" className="m-0 border-none p-0">
          {personas.length === 0 ? (
            <div className="p-12 text-center border border-dashed rounded-sm">
              <Users className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-20" />
              <p className="text-muted-foreground">No personas in this project yet.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {personas.map(p => (
                <Card key={p.id} className="hover:border-brand-primary/30 transition-all">
                  <Link href={`/dashboard/personas/${p.id}`}>
                    <CardHeader className="p-4">
                      <CardTitle className="text-sm">{p.name}</CardTitle>
                      <CardDescription className="text-xs line-clamp-1">{p.description || "Persona Profile"}</CardDescription>
                    </CardHeader>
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
