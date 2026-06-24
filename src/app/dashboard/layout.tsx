"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useUser } from "@/lib/auth";
import { UserButton, OrganizationSwitcher } from "@/components/auth";
import {
  Users,
  Radio,
  Settings,
  LayoutDashboard,
  Folder,
  FlaskConical,
  Microscope,
  ClipboardCheck,
} from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const navigationSections = [
  {
    title: null,
    items: [
      { name: "Overview", href: "/dashboard", icon: LayoutDashboard },
      { name: "Monitoring", href: "/dashboard/monitoring", icon: Radio },
      { name: "Brand Voices", href: "/dashboard/personas", icon: Users },
      { name: "Evals", href: "/dashboard/evals", icon: FlaskConical },
      { name: "Research", href: "/dashboard/research", icon: Microscope },
      { name: "Validation", href: "/dashboard/validation", icon: ClipboardCheck },
      { name: "Projects", href: "/dashboard/projects", icon: Folder },
    ],
  },
  {
    title: null,
    items: [{ name: "Settings", href: "/dashboard/settings", icon: Settings }],
  },
];

// Admin functionality removed for open-source version

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  useUser(); // Keep hook call for consistency

  return (
    <div className="min-h-screen bg-background flex">
      {/* Sidebar */}
      <aside className="w-64 border-r border-border/50 bg-sidebar flex flex-col">
        {/* Logo - with Shine Effect */}
        <div className="h-16 flex items-center px-6 border-b border-border/50">
          <Link href="/dashboard" className="flex items-center gap-2 group">
            <div className="w-8 h-8 flex items-center justify-center rounded-sm overflow-hidden transition-transform duration-200 group-hover:scale-110 group-hover:rotate-12">
              <Image src="/logo.png" alt="Lindr" width={32} height={32} className="object-contain" />
            </div>
            <span className="text-lg font-semibold tracking-tight text-foreground group-hover:text-primary transition-colors">Lindr</span>
          </Link>
        </div>

        {/* Org Switcher */}
        <div className="px-4 py-4 border-b border-border/50">
          <OrganizationSwitcher />
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-4 overflow-y-auto">
          {navigationSections.map((section, sectionIndex) => (
            <div key={sectionIndex} className="space-y-1">
              {section.title && (
                <div className="px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  {section.title}
                </div>
              )}
              {section.items.map((item) => {
                const isActive =
                  pathname === item.href ||
                  (item.href !== "/dashboard" && pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-sm transition-all duration-200",
                      isActive
                        ? "bg-primary/10 text-primary border border-primary/20 shadow-[0_0_10px_-3px_var(--primary)]"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted hover:border-border border border-transparent"
                    )}
                  >
                    <item.icon
                      className={cn("w-4 h-4", isActive && "text-primary")}
                    />
                    {item.name}
                  </Link>
                );
              })}
            </div>
          ))}

        </nav>

        {/* User & Theme Toggle */}
        <div className="p-4 border-t border-border/50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <UserButton />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate text-foreground">Account</p>
              <p className="text-xs text-muted-foreground">Open Source</p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto bg-background/50">
        <div className="p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
