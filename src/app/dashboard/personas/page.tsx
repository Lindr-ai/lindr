"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Plus, Users, Pencil, Trash2, Star, Target } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PERSONA_DIMENSIONS } from "@/lib/utils";
import { PersonaRadar } from "@/components/personas/persona-radar";

interface Persona {
  id: string;
  name: string;
  description: string | null;
  dimensions: Record<string, number>;
  tolerances: Record<string, number>;
  isDefault: boolean;
  createdAt: string;
}

export default function PersonasPage() {
  const { getToken } = useAuth();
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPersonas();
  }, []);

  const fetchPersonas = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/personas`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setPersonas(data.personas);
      }
    } catch (error) {
      console.error("Error fetching personas:", error);
    } finally {
      setLoading(false);
    }
  };

  const deletePersona = async (id: string) => {
    if (!confirm("Are you sure you want to delete this persona?")) return;

    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/personas/${id}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        setPersonas((prev) => prev.filter((p) => p.id !== id));
      }
    } catch (error) {
      console.error("Error deleting persona:", error);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Personas</h1>
          <p className="text-muted-foreground">
            Define target personality profiles for your LLM endpoints.
          </p>
        </div>
        <Link href="/dashboard/personas/new">
          <Button>
            <Plus className="w-4 h-4 mr-2" />
            Create Persona
          </Button>
        </Link>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="animate-pulse">
              <CardHeader>
                <div className="h-6 bg-muted w-1/2" />
              </CardHeader>
              <CardContent>
                <div className="h-4 bg-muted w-full mb-2" />
                <div className="h-4 bg-muted w-3/4" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && personas.length === 0 && (
        <Card className="p-12 text-center">
          <Users className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
          <h3 className="text-lg font-semibold mb-2">No personas yet</h3>
          <p className="text-muted-foreground mb-4">
            Create your first persona to define how your LLM should behave.
          </p>
          <Link href="/dashboard/personas/new">
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Create Persona
            </Button>
          </Link>
        </Card>
      )}

      {/* Persona Grid */}
      {!loading && personas.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {personas.map((persona) => (
            <Card key={persona.id} className="group relative hover:border-brand-primary/30 transition-all cursor-pointer overflow-hidden">
              <Link href={`/dashboard/personas/${persona.id}`} className="block">
                <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-lg">{persona.name}</CardTitle>
                    {persona.isDefault && (
                      <Star className="w-4 h-4 text-accent-silver fill-accent-silver" />
                    )}
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
                    <Link href={`/dashboard/personas/${persona.id}/edit`}>
                      <Button variant="ghost" size="icon" className="h-8 w-8">
                        <Pencil className="w-4 h-4" />
                      </Button>
                    </Link>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        deletePersona(persona.id);
                      }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
                {persona.description && (
                  <p className="text-sm text-muted-foreground line-clamp-2">
                    {persona.description}
                  </p>
                )}
              </CardHeader>
              <CardContent>
                {/* Radar Chart Visual */}
                <div className="h-[180px] w-full mb-6 bg-muted/20 rounded-sm overflow-hidden">
                  <PersonaRadar dimensions={persona.dimensions} showLabels={false} compact className="w-full h-full" />
                </div>

                {/* Dimension Preview (Top 3) */}
                <div className="space-y-2 mb-4">
                  {PERSONA_DIMENSIONS.slice(0, 3).map((dim) => {
                    const value = Math.round(persona.dimensions[dim.id] || 0);
                    return (
                      <div key={dim.id} className="flex items-center gap-2">
                        <span className="text-[10px] uppercase font-semibold text-muted-foreground w-20 truncate">
                          {dim.label}
                        </span>
                        <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full bg-brand-primary/50 transition-all"
                            style={{ width: `${value}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-muted-foreground w-6 text-right">
                          {value}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-border/50">
                  <Badge variant="outline" className="text-[10px] px-1.5 h-5">
                    {Object.keys(persona.dimensions).length} dimensions
                  </Badge>
                  <Link
                    href={`/dashboard/personas/${persona.id}`}
                    className="text-xs font-medium text-muted-foreground hover:text-brand-primary transition-colors flex items-center gap-1"
                  >
                    View Details <Target className="w-3 h-3" />
                  </Link>
                </div>
              </CardContent>
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
