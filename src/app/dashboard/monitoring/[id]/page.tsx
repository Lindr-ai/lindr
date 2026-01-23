"use client";

import { useState, useEffect, use } from "react";
import Link from "next/link";
import {
  Radio,
  ChevronLeft,
  Pencil,
  Code,
  Terminal,
  Settings,
  Activity,
  Copy,
  Info
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CopyButton } from "@/components/ui/copy-button";
import { cn } from "@/lib/utils";

interface Monitor {
  id: string;
  name: string;
  providerType: string;
  personaId: string | null;
  persona: { name: string } | null;
  model: string | null;
  isActive: boolean;
  samplingRate: number;
  requestCount: number;
}

const PROVIDER_LABELS: Record<string, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google AI",
  azure: "Azure OpenAI",
  "self-hosted": "Self-Hosted",
};

export default function MonitorDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { getToken } = useAuth();
  const [monitor, setMonitor] = useState<Monitor | null>(null);
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedKey, setSelectedKey] = useState<string>("<YOUR_API_KEY>");

  useEffect(() => {
    fetchMonitor();
    fetchApiKeys();
  }, [id]);

  const fetchMonitor = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/monitors/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setMonitor(data.monitor);
      }
    } catch (error) {
      console.error("Error fetching monitor:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchApiKeys = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/api-keys`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setApiKeys(data.apiKeys || []);
        if (data.apiKeys?.length > 0 && data.apiKeys[0].keyPrefix) {
          // Note: Real key is only shown once on creation, but we show the prefix here
          setSelectedKey(`${data.apiKeys[0].keyPrefix}...`);
        }
      }
    } catch (error) {
      console.error("Error fetching API keys:", error);
    }
  };

  const getGatewayUrl = () => {
    // Gateway is on the API server, not the frontend
    return `${API_URL}/v1/gateway/chat/completions`;
  };

  const snippets = {
    curl: `curl -X POST "${getGatewayUrl()}" \\
  -H "Content-Type: application/json" \\
  -H "X-Lindr-API-Key: ${selectedKey}" \\
  -H "X-Lindr-Monitor-Id: ${id}" \\
  -d '{
    "model": "${monitor?.model || "gpt-4"}",
    "messages": [{"role": "user", "content": "Hello!"}]
  }'`,
    node: `const response = await fetch("${getGatewayUrl()}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-Lindr-API-Key": "${selectedKey}",
    "X-Lindr-Monitor-Id": "${id}"
  },
  body: JSON.stringify({
    model: "${monitor?.model || "gpt-4"}",
    messages: [{ role: "user", content: "Hello!" }]
  })
});`,
    python: `import requests

url = "${getGatewayUrl()}"
headers = {
    "X-Lindr-API-Key": "${selectedKey}",
    "X-Lindr-Monitor-Id": "${id}"
}
data = {
    "model": "${monitor?.model || "gpt-4"}",
    "messages": [{"role": "user", "content": "Hello!"}]
}

response = requests.post(url, headers=headers, json=data)`
  };

  if (loading) return (
    <div className="flex-1 flex items-center justify-center p-12">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
    </div>
  );

  if (!monitor) return <div className="p-12 text-center">Monitor not found.</div>;

  return (
    <div className="space-y-8">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link href="/dashboard/monitoring" className="hover:text-foreground transition-colors flex items-center gap-1">
          <ChevronLeft className="w-4 h-4" /> Monitors
        </Link>
        <span>/</span>
        <span className="text-foreground font-medium">{monitor.name}</span>
      </div>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight">{monitor.name}</h1>
            <Badge variant={monitor.isActive ? "healthy" : "secondary"}>
              {monitor.isActive ? "Active" : "Paused"}
            </Badge>
          </div>
          <p className="text-muted-foreground flex items-center gap-2">
            {PROVIDER_LABELS[monitor.providerType]} &middot; {monitor.model || "Universal"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href={`/dashboard/monitoring/${monitor.id}/edit`}>
            <Button variant="outline">
              <Pencil className="w-4 h-4 mr-2" /> Edit Monitor
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Stats & Info */}
        <div className="lg:col-span-1 space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Activity className="w-4 h-4 text-muted-foreground" />
                Performance Stats
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between items-end">
                <span className="text-sm text-muted-foreground">Total Requests</span>
                <span className="text-lg font-bold">{monitor.requestCount.toLocaleString()}</span>
              </div>
              <div className="flex justify-between items-end">
                <span className="text-sm text-muted-foreground">Sampling Rate</span>
                <span className="text-lg font-bold">{Math.round(monitor.samplingRate * 100)}%</span>
              </div>
              <div className="pt-4 border-t border-border/50">
                <span className="text-xs text-muted-foreground">Attached Persona</span>
                <div className="mt-2 flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-brand-primary" />
                  <span className="text-sm font-medium">{monitor.persona?.name || "None"}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-muted/30 border-dashed">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Info className="w-4 h-4 text-muted-foreground" />
                Monitor ID
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between p-2 bg-background rounded border border-border/50">
                <code className="text-[10px] font-mono">{monitor.id}</code>
                <CopyButton value={monitor.id} className="h-6 w-6" />
              </div>
              <p className="text-[10px] text-muted-foreground mt-2">
                Use this ID in your X-Lindr-Monitor-Id header.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Integration Guide */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="border-brand-primary/20 bg-brand-primary/[0.01]">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Code className="w-5 h-5 text-brand-primary" />
                Integration Guide
              </CardTitle>
              <CardDescription>
                Swap your LLM provider URL for the Lindr Gateway to start monitoring.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="curl">
                <div className="flex items-center justify-between mb-4">
                  <TabsList>
                    <TabsTrigger value="curl" className="gap-2">
                      <Terminal className="w-3 h-3" /> cURL
                    </TabsTrigger>
                    <TabsTrigger value="node" className="gap-2">
                      <Code className="w-3 h-3" /> Node.js
                    </TabsTrigger>
                    <TabsTrigger value="python" className="gap-2">
                      <Code className="w-3 h-3" /> Python
                    </TabsTrigger>
                  </TabsList>
                </div>

                <div className="relative group">
                  <div className="absolute top-3 right-3 z-20">
                    {/* Copy button for the current active tab */}
                    <TabsContent value="curl" className="m-0"><CopyButton value={snippets.curl} variant="secondary" /></TabsContent>
                    <TabsContent value="node" className="m-0"><CopyButton value={snippets.node} variant="secondary" /></TabsContent>
                    <TabsContent value="python" className="m-0"><CopyButton value={snippets.python} variant="secondary" /></TabsContent>
                  </div>

                  <TabsContent value="curl" className="m-0">
                    <pre className="p-4 bg-slate-950 text-slate-100 rounded-sm overflow-x-auto text-xs leading-relaxed font-mono">
                      {snippets.curl}
                    </pre>
                  </TabsContent>
                  <TabsContent value="node" className="m-0">
                    <pre className="p-4 bg-slate-950 text-slate-100 rounded-sm overflow-x-auto text-xs leading-relaxed font-mono">
                      {snippets.node}
                    </pre>
                  </TabsContent>
                  <TabsContent value="python" className="m-0">
                    <pre className="p-4 bg-slate-950 text-slate-100 rounded-sm overflow-x-auto text-xs leading-relaxed font-mono">
                      {snippets.python}
                    </pre>
                  </TabsContent>
                </div>
              </Tabs>

              <div className="mt-6 p-4 bg-muted/50 rounded-sm space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Pro Tips</h4>
                <ul className="text-xs space-y-2 text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <div className="mt-1 w-1 h-1 rounded-full bg-brand-primary flex-shrink-0" />
                    This example is for testing your connection. For systematic personality evaluation, use{" "}
                    <Link href="/dashboard/evals" className="text-brand-primary hover:underline">Batch Evals</Link> with a{" "}
                    <Link href="/dashboard/evals/datasets" className="text-brand-primary hover:underline">Dataset</Link>.
                  </li>
                  <li className="flex items-start gap-2">
                    <div className="mt-1 w-1 h-1 rounded-full bg-brand-primary flex-shrink-0" />
                    Our gateway is fully compatible with OpenAI and Anthropic SDKs (just override the baseURL).
                  </li>
                  <li className="flex items-start gap-2">
                    <div className="mt-1 w-1 h-1 rounded-full bg-brand-primary flex-shrink-0" />
                    Sensitive data in headers is never logged; only personality drift is analyzed.
                  </li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
