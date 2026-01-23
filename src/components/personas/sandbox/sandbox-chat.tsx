"use client";

import { useState, useRef, useEffect } from "react";
import { Send, User, Bot, Sparkles, AlertCircle, Loader2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

interface Message {
  role: "user" | "assistant";
  content: string;
  analysis?: any;
  drift?: number;
}

interface SandboxChatProps {
  personaId: string;
  monitorId: string;
  onAnalysisUpdate?: (analysis: any, drift: number) => void;
}

export function SandboxChat({ personaId, monitorId, onAnalysisUpdate }: SandboxChatProps) {
  const { getToken } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || !monitorId || isLoading) return;

    const userMessage: Message = { role: "user", content: input };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/personas/${personaId}/sandbox`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: input,
          monitorId,
          messages: [...messages, userMessage].map(m => ({ role: m.role, content: m.content }))
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const assistantMessage: Message = {
          role: "assistant",
          content: data.content,
          analysis: data.analysis,
          drift: data.drift,
        };
        setMessages((prev) => [...prev, assistantMessage]);
        onAnalysisUpdate?.(data.analysis, data.drift);
      } else {
        const err = await res.json();
        throw new Error(err.error || "Failed to get response");
      }
    } catch (error) {
      console.error("Sandbox chat error:", error);
      // Add error message to chat
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[600px] border border-border/50 bg-card/30 rounded-sm overflow-hidden">
      {/* Messages */}
      <div 
        ref={scrollRef}
        className="flex-1 p-4 overflow-y-auto space-y-6"
      >
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-50">
            <Sparkles className="w-12 h-12 text-brand-primary" />
            <div className="space-y-1">
              <p className="font-medium">Sandbox Session Started</p>
              <p className="text-sm max-w-[280px]">
                Send a message to see how this persona responds and track its personality drift in real-time.
              </p>
            </div>
          </div>
        )}

        {messages.map((msg, i) => (
          <div
            key={i}
            className={cn(
              "flex flex-col gap-2",
              msg.role === "user" ? "items-end" : "items-start"
            )}
          >
            <div className="flex items-center gap-2">
              {msg.role === "assistant" && <Bot className="w-4 h-4 text-brand-primary" />}
              <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                {msg.role === "user" ? "You" : "Persona"}
              </span>
              {msg.role === "user" && <User className="w-4 h-4 text-muted-foreground" />}
            </div>
            
            <div
              className={cn(
                "max-w-[85%] p-3 text-sm rounded-sm",
                msg.role === "user"
                  ? "bg-brand-primary text-primary-foreground rounded-tr-none"
                  : "bg-muted/50 border border-border/50 rounded-tl-none"
              )}
            >
              {msg.content}
            </div>

            {msg.role === "assistant" && msg.drift !== undefined && (
              <div className="flex items-center gap-2 mt-1">
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[10px] py-0 h-4",
                    msg.drift > 30 ? "text-drift-critical border-drift-critical/30" :
                    msg.drift > 15 ? "text-drift-warning border-drift-warning/30" :
                    "text-drift-healthy border-drift-healthy/30"
                  )}
                >
                  Drift: {Math.round(msg.drift)}%
                </Badge>
              </div>
            )}
          </div>
        ))}

        {isLoading && (
          <div className="flex flex-col items-start gap-2">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-brand-primary" />
              <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                Persona
              </span>
            </div>
            <div className="bg-muted/30 p-4 rounded-sm rounded-tl-none border border-border/50 flex items-center gap-3">
              <Loader2 className="w-4 h-4 animate-spin text-brand-primary" />
              <span className="text-sm italic text-muted-foreground">Thinking...</span>
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="p-4 bg-background/50 border-t border-border/50">
        <div className="flex gap-2">
          <Input
            placeholder={monitorId ? "Type a message..." : "Select a monitor to start chatting"}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={!monitorId || isLoading}
            onKeyDown={(e) => e.key === "Enter" && handleSend()}
            className="bg-background border-border/50 focus:ring-brand-primary/20"
          />
          <Button 
            onClick={handleSend} 
            disabled={!monitorId || isLoading || !input.trim()}
            className="bg-brand-primary hover:bg-brand-primary/90"
          >
            <Send className="w-4 h-4" />
          </Button>
        </div>
        {!monitorId && (
          <p className="text-[10px] text-drift-warning mt-2 flex items-center gap-1">
            <AlertCircle className="w-3 h-3" /> Please select an active monitor in the sidebar to begin.
          </p>
        )}
      </div>
    </div>
  );
}
