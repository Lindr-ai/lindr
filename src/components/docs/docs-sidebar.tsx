"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { 
  BookOpen, 
  Zap, 
  Shield, 
  Cpu, 
  Code2, 
  Activity, 
  Settings, 
  Lock,
  ChevronRight
} from "lucide-react";

export const DOCS_STRUCTURE = [
  {
    title: "Welcome",
    items: [
      { title: "Introduction", href: "/docs", icon: BookOpen },
      { title: "The Trust Protocol", href: "/docs/trust-protocol", icon: Shield },
      { title: "Core Philosophy", href: "/docs/philosophy", icon: Zap },
    ],
  },
  {
    title: "The Lindr Engine",
    items: [
      { title: "Analysis Methodology", href: "/docs/methodology", icon: Cpu },
      { title: "Ensemble Pipeline", href: "/docs/ensemble-pipeline", icon: Activity },
      { title: "Drift Detection Math", href: "/docs/drift-math", icon: Settings },
    ],
  },
  {
    title: "Integration",
    items: [
      { title: "Quickstart", href: "/docs/quickstart", icon: Zap },
      { title: "Gateway Specification", href: "/docs/gateway-spec", icon: Code2 },
      { title: "Security & Privacy", href: "/docs/security", icon: Lock },
    ],
  },
  {
    title: "Reference",
    items: [
      { title: "Webhook Events", href: "/docs/webhooks", icon: Code2 },
    ],
  },
];

export function DocsSidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-64 flex-shrink-0 hidden lg:block sticky top-20 h-[calc(100vh-5rem)] overflow-y-auto pr-6">
      <div className="space-y-8">
        {DOCS_STRUCTURE.map((section) => (
          <div key={section.title} className="space-y-3">
            <h4 className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 px-3">
              {section.title}
            </h4>
            <nav className="space-y-1">
              {section.items.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "group flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-sm transition-all",
                      isActive 
                        ? "bg-orange-500/10 text-orange-400 border border-orange-500/20" 
                        : "text-slate-400 hover:text-white hover:bg-slate-800/50 border border-transparent"
                    )}
                  >
                    <item.icon className={cn("w-4 h-4 transition-colors", isActive ? "text-orange-400" : "text-slate-500 group-hover:text-slate-300")} />
                    {item.title}
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}
      </div>
    </aside>
  );
}
