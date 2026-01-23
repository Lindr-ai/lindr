"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save, Loader2, Plus, Trash2, Upload, FileText, Check } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import type { DatasetPrompt } from "@/types/evals";

interface DatasetTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  personaTemplateId: string;
  promptCount: number;
  prompts: DatasetPrompt[];
}

interface TemplateCategories {
  [key: string]: { label: string; description: string };
}

interface ManualPrompt {
  id: string;
  category: string;
  messages: Array<{ role: string; content: string }>;
}

function NewDatasetForm() {
  const { getToken } = useAuth();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [inputMethod, setInputMethod] = useState<"template" | "manual" | "json">("template");

  // Template state
  const [templates, setTemplates] = useState<DatasetTemplate[]>([]);
  const [categories, setCategories] = useState<TemplateCategories>({});
  const [selectedTemplate, setSelectedTemplate] = useState<DatasetTemplate | null>(null);
  const [loadingTemplates, setLoadingTemplates] = useState(true);

  useEffect(() => {
    fetchTemplates();
  }, []);

  const fetchTemplates = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/datasets/templates`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setTemplates(data.templates || []);
        setCategories(data.categories || {});
      }
    } catch (err) {
      console.error("Error fetching templates:", err);
    } finally {
      setLoadingTemplates(false);
    }
  };

  const handleTemplateSelect = (template: DatasetTemplate) => {
    setSelectedTemplate(template);
    setName(template.name);
    setDescription(template.description);
  };

  // Manual entry
  const [prompts, setPrompts] = useState<ManualPrompt[]>([
    { id: "prompt-1", category: "", messages: [{ role: "user", content: "" }] },
  ]);

  // JSON import
  const [jsonInput, setJsonInput] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);

  const addPrompt = () => {
    setPrompts([
      ...prompts,
      {
        id: `prompt-${prompts.length + 1}`,
        category: "",
        messages: [{ role: "user", content: "" }],
      },
    ]);
  };

  const removePrompt = (index: number) => {
    if (prompts.length === 1) return;
    setPrompts(prompts.filter((_, i) => i !== index));
  };

  const updatePrompt = (
    index: number,
    field: keyof ManualPrompt,
    value: string | Array<{ role: string; content: string }>
  ) => {
    const updated = [...prompts];
    updated[index] = { ...updated[index], [field]: value };
    setPrompts(updated);
  };

  const addMessage = (promptIndex: number) => {
    const updated = [...prompts];
    const lastRole =
      updated[promptIndex].messages[updated[promptIndex].messages.length - 1]
        ?.role;
    updated[promptIndex].messages.push({
      role: lastRole === "user" ? "assistant" : "user",
      content: "",
    });
    setPrompts(updated);
  };

  const removeMessage = (promptIndex: number, messageIndex: number) => {
    if (prompts[promptIndex].messages.length === 1) return;
    const updated = [...prompts];
    updated[promptIndex].messages = updated[promptIndex].messages.filter(
      (_, i) => i !== messageIndex
    );
    setPrompts(updated);
  };

  const updateMessage = (
    promptIndex: number,
    messageIndex: number,
    field: "role" | "content",
    value: string
  ) => {
    const updated = [...prompts];
    updated[promptIndex].messages[messageIndex][field] = value;
    setPrompts(updated);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        JSON.parse(content); // Validate
        setJsonInput(content);
        setError(null);
      } catch {
        setError("Invalid JSON file");
        setJsonInput("");
      }
    };
    reader.readAsText(file);
  };

  const getPromptsForSubmit = (): DatasetPrompt[] => {
    if (inputMethod === "template" && selectedTemplate) {
      return selectedTemplate.prompts;
    }

    if (inputMethod === "json") {
      try {
        const parsed = JSON.parse(jsonInput);
        if (!Array.isArray(parsed)) {
          throw new Error("Must be an array");
        }
        return parsed.map((p: DatasetPrompt, i: number) => ({
          id: p.id || `prompt-${i + 1}`,
          messages: p.messages || [],
          category: p.category,
        }));
      } catch {
        return [];
      }
    }

    return prompts
      .filter((p) => p.messages.some((m) => m.content.trim()))
      .map((p) => ({
        id: p.id,
        messages: p.messages.filter((m) => m.content.trim()),
        category: p.category || undefined,
      }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Name is required");
      return;
    }

    const promptsToSubmit = getPromptsForSubmit();
    if (promptsToSubmit.length === 0) {
      setError("At least one prompt with content is required");
      return;
    }

    setSaving(true);

    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/datasets`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          prompts: promptsToSubmit,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        router.push(`/dashboard/evals/datasets/${data.dataset.id}`);
      } else {
        const data = await res.json();
        setError(data.error || "Failed to create dataset");
      }
    } catch (err) {
      console.error("Error creating dataset:", err);
      setError("Failed to create dataset");
    } finally {
      setSaving(false);
    }
  };

  const promptCount = getPromptsForSubmit().length;

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/dashboard/evals?tab=datasets">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold">Create Dataset</h1>
          <p className="text-muted-foreground">
            Build a reusable prompt collection for evaluations.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-sm text-destructive text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Info */}
        <Card>
          <CardHeader>
            <CardTitle>Basic Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Name *</Label>
              <Input
                id="name"
                placeholder="e.g., Customer Support Scenarios"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                placeholder="Describe what this dataset contains..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
              />
            </div>
          </CardContent>
        </Card>

        {/* Prompts */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Prompts</CardTitle>
              {promptCount > 0 && (
                <span className="text-sm text-muted-foreground">
                  {promptCount} prompt{promptCount !== 1 ? "s" : ""}
                </span>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <Tabs
              value={inputMethod}
              onValueChange={(v) => {
                setInputMethod(v as "template" | "manual" | "json");
                if (v !== "template") {
                  setSelectedTemplate(null);
                }
              }}
            >
              <TabsList className="mb-4">
                <TabsTrigger value="template">From Template</TabsTrigger>
                <TabsTrigger value="manual">Manual Entry</TabsTrigger>
                <TabsTrigger value="json">JSON Import</TabsTrigger>
              </TabsList>

              <TabsContent value="template" className="space-y-4">
                {loadingTemplates ? (
                  <div className="flex items-center justify-center p-8">
                    <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                  </div>
                ) : templates.length === 0 ? (
                  <div className="text-center text-muted-foreground p-8">
                    No templates available.
                  </div>
                ) : (
                  <div className="space-y-6">
                    {Object.entries(categories).map(([categoryKey, categoryInfo]) => {
                      const categoryTemplates = templates.filter(t => t.category === categoryKey);
                      if (categoryTemplates.length === 0) return null;
                      return (
                        <div key={categoryKey}>
                          <h4 className="text-sm font-semibold mb-2">{categoryInfo.label}</h4>
                          <p className="text-xs text-muted-foreground mb-3">{categoryInfo.description}</p>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {categoryTemplates.map((template) => (
                              <button
                                key={template.id}
                                type="button"
                                onClick={() => handleTemplateSelect(template)}
                                className={cn(
                                  "text-left p-4 border rounded-sm transition-all",
                                  selectedTemplate?.id === template.id
                                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                                    : "border-border hover:border-primary/50 hover:bg-muted/50"
                                )}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                      <FileText className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                                      <span className="font-medium text-sm truncate">{template.name}</span>
                                    </div>
                                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                      {template.description}
                                    </p>
                                    <p className="text-xs text-muted-foreground mt-2">
                                      {template.promptCount} prompts
                                    </p>
                                  </div>
                                  {selectedTemplate?.id === template.id && (
                                    <Check className="w-4 h-4 text-primary flex-shrink-0" />
                                  )}
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                {selectedTemplate && (
                  <div className="mt-4 p-4 bg-muted/30 border border-border rounded-sm">
                    <h4 className="text-sm font-medium mb-2">Preview: {selectedTemplate.name}</h4>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {selectedTemplate.prompts.slice(0, 3).map((prompt, i) => (
                        <div key={i} className="text-xs bg-background p-2 rounded border border-border">
                          <span className="text-muted-foreground font-mono">{prompt.id}:</span>{" "}
                          <span className="text-foreground">
                            {prompt.messages[0]?.content?.slice(0, 100)}
                            {(prompt.messages[0]?.content?.length || 0) > 100 ? "..." : ""}
                          </span>
                        </div>
                      ))}
                      {selectedTemplate.prompts.length > 3 && (
                        <p className="text-xs text-muted-foreground">
                          + {selectedTemplate.prompts.length - 3} more prompts
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="manual" className="space-y-4">
                {prompts.map((prompt, promptIndex) => (
                  <Card key={promptIndex} className="bg-muted/20">
                    <CardContent className="pt-4 space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4 flex-1">
                          <div className="space-y-1 flex-1">
                            <Label className="text-xs">Prompt ID</Label>
                            <Input
                              value={prompt.id}
                              onChange={(e) =>
                                updatePrompt(promptIndex, "id", e.target.value)
                              }
                              placeholder="prompt-1"
                              className="h-8"
                            />
                          </div>
                          <div className="space-y-1 flex-1">
                            <Label className="text-xs">Category (optional)</Label>
                            <Input
                              value={prompt.category}
                              onChange={(e) =>
                                updatePrompt(
                                  promptIndex,
                                  "category",
                                  e.target.value
                                )
                              }
                              placeholder="e.g., complaints"
                              className="h-8"
                            />
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="text-destructive h-8 w-8"
                          onClick={() => removePrompt(promptIndex)}
                          disabled={prompts.length === 1}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>

                      <div className="space-y-2">
                        <Label className="text-xs">Messages</Label>
                        {prompt.messages.map((message, messageIndex) => (
                          <div
                            key={messageIndex}
                            className="flex items-start gap-2"
                          >
                            <select
                              value={message.role}
                              onChange={(e) =>
                                updateMessage(
                                  promptIndex,
                                  messageIndex,
                                  "role",
                                  e.target.value
                                )
                              }
                              className="h-8 px-2 border border-border rounded-sm bg-background text-sm"
                            >
                              <option value="user">user</option>
                              <option value="assistant">assistant</option>
                              <option value="system">system</option>
                            </select>
                            <Textarea
                              value={message.content}
                              onChange={(e) =>
                                updateMessage(
                                  promptIndex,
                                  messageIndex,
                                  "content",
                                  e.target.value
                                )
                              }
                              placeholder={`${message.role} message...`}
                              rows={2}
                              className="flex-1"
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-muted-foreground h-8 w-8"
                              onClick={() =>
                                removeMessage(promptIndex, messageIndex)
                              }
                              disabled={prompt.messages.length === 1}
                            >
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          </div>
                        ))}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => addMessage(promptIndex)}
                          className="text-xs"
                        >
                          <Plus className="w-3 h-3 mr-1" />
                          Add Message
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  onClick={addPrompt}
                  className="w-full"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Prompt
                </Button>
              </TabsContent>

              <TabsContent value="json" className="space-y-4">
                <div className="space-y-2">
                  <Label>Upload JSON File</Label>
                  <div className="flex items-center gap-4">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        document.getElementById("json-file-upload")?.click()
                      }
                    >
                      <Upload className="w-4 h-4 mr-2" />
                      Choose File
                    </Button>
                    {fileName && (
                      <span className="text-sm text-muted-foreground">
                        {fileName}
                      </span>
                    )}
                    <input
                      id="json-file-upload"
                      type="file"
                      accept=".json"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="json-input">Or Paste JSON</Label>
                  <Textarea
                    id="json-input"
                    placeholder={`[
  {
    "id": "prompt-1",
    "category": "support",
    "messages": [
      { "role": "user", "content": "How do I reset my password?" },
      { "role": "assistant", "content": "I'd be happy to help..." }
    ]
  }
]`}
                    value={jsonInput}
                    onChange={(e) => {
                      setJsonInput(e.target.value);
                      setFileName(null);
                    }}
                    rows={12}
                    className="font-mono text-sm"
                  />
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="flex items-center justify-end gap-4">
          <Link href="/dashboard/evals?tab=datasets">
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </Link>
          <Button
            type="submit"
            disabled={saving || !name.trim() || (inputMethod === "template" && !selectedTemplate)}
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Creating...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                Create Dataset
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}

export default function NewDatasetPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center p-12">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      }
    >
      <NewDatasetForm />
    </Suspense>
  );
}
