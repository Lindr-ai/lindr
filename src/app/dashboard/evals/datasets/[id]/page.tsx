"use client";

import { useState, useEffect, use } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  Database,
  ChevronDown,
  ChevronRight,
  FlaskConical,
  Search,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import type { Dataset, DatasetPrompt } from "@/types/evals";

export default function DatasetDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { getToken } = useAuth();
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedPromptId, setExpandedPromptId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const fetchDataset = async () => {
      try {
        const token = await getToken();
        const res = await fetch(`${API_URL}/v1/datasets/${id}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const data = await res.json();
          setDataset(data.dataset);
        }
      } catch (error) {
        console.error("Error fetching dataset:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchDataset();
  }, [id, getToken]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!dataset) {
    return (
      <div className="p-12 text-center">
        <Database className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
        <h3 className="text-lg font-semibold mb-2">Dataset not found</h3>
        <Link href="/dashboard/evals?tab=datasets">
          <Button variant="outline">Back to Datasets</Button>
        </Link>
      </div>
    );
  }

  const prompts = dataset.prompts || [];
  const categories = [...new Set(prompts.map((p) => p.category).filter(Boolean))];

  const filteredPrompts = prompts.filter((prompt) => {
    if (!search) return true;
    const searchLower = search.toLowerCase();
    return (
      prompt.id.toLowerCase().includes(searchLower) ||
      prompt.category?.toLowerCase().includes(searchLower) ||
      prompt.messages.some((m) =>
        m.content.toLowerCase().includes(searchLower)
      )
    );
  });

  return (
    <div className="space-y-8">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link
          href="/dashboard/evals?tab=datasets"
          className="hover:text-foreground flex items-center gap-1"
        >
          <ChevronLeft className="w-4 h-4" /> Datasets
        </Link>
        <span>/</span>
        <span className="text-foreground font-medium">{dataset.name}</span>
      </div>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">{dataset.name}</h1>
          {dataset.description && (
            <p className="text-muted-foreground">{dataset.description}</p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <Link href={`/dashboard/evals/new?datasetId=${dataset.id}`}>
            <Button>
              <FlaskConical className="w-4 h-4 mr-2" />
              Use in Evaluation
            </Button>
          </Link>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">{dataset.promptCount}</p>
            <p className="text-sm text-muted-foreground">Total Prompts</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">{categories.length}</p>
            <p className="text-sm text-muted-foreground">Categories</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">
              {new Date(dataset.createdAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })}
            </p>
            <p className="text-sm text-muted-foreground">Created</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-bold">
              {new Date(dataset.updatedAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })}
            </p>
            <p className="text-sm text-muted-foreground">Updated</p>
          </CardContent>
        </Card>
      </div>

      {/* Categories */}
      {categories.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm text-muted-foreground">Categories:</span>
          {categories.map((cat) => (
            <Badge key={cat} variant="outline">
              {cat}
            </Badge>
          ))}
        </div>
      )}

      {/* Prompts List */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Prompts</CardTitle>
            <div className="relative w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search prompts..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filteredPrompts.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">
              {search ? "No prompts match your search" : "No prompts in this dataset"}
            </p>
          ) : (
            <div className="space-y-2">
              {filteredPrompts.map((prompt) => {
                const isExpanded = expandedPromptId === prompt.id;
                const firstMessage = prompt.messages[0];

                return (
                  <div
                    key={prompt.id}
                    className="border border-border/50 rounded-sm overflow-hidden"
                  >
                    <button
                      onClick={() =>
                        setExpandedPromptId(isExpanded ? null : prompt.id)
                      }
                      className="w-full px-4 py-3 flex items-center justify-between hover:bg-muted/30 transition-colors text-left"
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <span className="font-mono text-sm text-muted-foreground">
                          {prompt.id}
                        </span>
                        {prompt.category && (
                          <Badge variant="outline" className="text-xs">
                            {prompt.category}
                          </Badge>
                        )}
                        <span className="text-sm text-muted-foreground truncate">
                          {firstMessage?.content.slice(0, 60)}
                          {(firstMessage?.content.length ?? 0) > 60 ? "..." : ""}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          {prompt.messages.length} message
                          {prompt.messages.length !== 1 ? "s" : ""}
                        </span>
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="px-4 py-3 bg-muted/20 border-t border-border/50 space-y-3">
                        {prompt.messages.map((message, i) => (
                          <div key={i} className="space-y-1">
                            <div className="flex items-center gap-2">
                              <Badge
                                variant={
                                  message.role === "user"
                                    ? "default"
                                    : message.role === "assistant"
                                    ? "secondary"
                                    : "outline"
                                }
                                className="text-xs"
                              >
                                {message.role}
                              </Badge>
                            </div>
                            <p className="text-sm whitespace-pre-wrap pl-2 border-l-2 border-border">
                              {message.content}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
