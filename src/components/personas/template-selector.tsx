"use client";

import { useState, useEffect, useCallback } from "react";
import { Loader2, Headset, TrendingUp, ShieldCheck, Settings, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export interface PersonaTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  dimensions: Record<string, number>;
  tolerances: { global?: number };
  marketContext?: string;
}

interface TemplateSelectorProps {
  getToken: () => Promise<string | null>;
  onSelectTemplate: (template: PersonaTemplate) => void;
  selectedTemplateId?: string;
}

const CategoryIcon = ({ category }: { category: string }) => {
  const iconClass = "w-4 h-4";
  switch (category) {
    case "customer_experience":
      return <Headset className={iconClass} />;
    case "revenue_sales":
      return <TrendingUp className={iconClass} />;
    case "regulated_industries":
      return <ShieldCheck className={iconClass} />;
    case "internal_operations":
      return <Settings className={iconClass} />;
    default:
      return null;
  }
};

const CATEGORY_LABELS: Record<string, string> = {
  customer_experience: "Customer Experience",
  revenue_sales: "Revenue & Sales",
  regulated_industries: "Regulated Industries",
  internal_operations: "Internal Operations",
};

export function TemplateSelector({
  getToken,
  onSelectTemplate,
  selectedTemplateId,
}: TemplateSelectorProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [templates, setTemplates] = useState<PersonaTemplate[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>("customer_experience");

  const fetchTemplates = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const token = await getToken();
      const { API_URL } = await import("@/lib/api");
      const response = await fetch(`${API_URL}/v1/personas/templates`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!response.ok) {
        throw new Error("Failed to fetch templates");
      }

      const data = await response.json();
      setTemplates(data.templates || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-4 text-sm text-muted-foreground">
        Failed to load templates.{" "}
        <button onClick={fetchTemplates} className="underline">
          Retry
        </button>
      </div>
    );
  }

  const categories = ["customer_experience", "revenue_sales", "regulated_industries", "internal_operations"];
  const filteredTemplates = templates.filter((t) => t.category === activeCategory);

  return (
    <div className="space-y-4">
      {/* Category Tabs */}
      <div className="flex flex-wrap gap-2">
        {categories.map((category) => {
          const isActive = activeCategory === category;
          const count = templates.filter((t) => t.category === category).length;

          return (
            <button
              key={category}
              type="button"
              onClick={() => setActiveCategory(category)}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              )}
            >
              <CategoryIcon category={category} />
              <span>{CATEGORY_LABELS[category]}</span>
              <span className={cn("px-1 rounded text-[10px]", isActive ? "bg-primary-foreground/20" : "bg-background")}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Template Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {filteredTemplates.map((template) => {
          const isSelected = selectedTemplateId === template.id;

          return (
            <button
              key={template.id}
              type="button"
              onClick={() => onSelectTemplate(template)}
              className={cn(
                "relative text-left p-3 rounded-lg border transition-all",
                isSelected
                  ? "border-primary bg-primary/5 ring-1 ring-primary"
                  : "border-border hover:border-primary/50"
              )}
            >
              {isSelected && (
                <div className="absolute top-2 right-2">
                  <Check className="w-3.5 h-3.5 text-primary" />
                </div>
              )}

              <h4 className="font-medium text-sm pr-5">{template.name}</h4>
              <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                {template.description}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
