"use client";

import { CopyButton } from "@/components/ui/copy-button";

interface CodeSnippetProps {
  code: string;
  language?: string;
}

export function CodeSnippet({ code }: CodeSnippetProps) {
  return (
    <div className="relative">
      <pre className="p-4 bg-muted/50 border border-border/50 overflow-x-auto text-xs font-mono leading-relaxed">
        <code>{code}</code>
      </pre>
      <div className="absolute top-2 right-2">
        <CopyButton value={code} />
      </div>
    </div>
  );
}
