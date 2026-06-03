"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Users,
  FileText,
  BarChart2,
  Settings,
  LogOut,
  CircleDollarSign,
  ClipboardList,
  Menu,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "./ui/badge";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/loans", label: "Loans", icon: FileText },
  { href: "/loan-management", label: "Loan Management", icon: ClipboardList },
  { href: "/reports", label: "Reports", icon: BarChart2, roles: ["MANAGER", "ADMIN"] },
  { href: "/admin", label: "Admin", icon: Settings, roles: ["ADMIN"] },
];

export function Nav() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const role = (session?.user as any)?.role;
  const branchName = (session?.user as any)?.branchName;
  const [open, setOpen] = useState(false);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Lock body scroll while the mobile drawer is open.
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const items = navItems.filter((item) => !item.roles || item.roles.includes(role));

  return (
    <>
      {/* Mobile top bar (hidden on lg+) */}
      <header className="lg:hidden sticky top-0 z-40 flex items-center justify-between bg-zinc-900 px-4 py-3 text-white">
        <div className="flex items-center gap-2">
          <CircleDollarSign className="h-6 w-6 text-amber-400" />
          <div>
            <div className="text-sm font-bold leading-tight">AMS Gold Loans</div>
            {branchName && <div className="text-xs text-zinc-400">{branchName}</div>}
          </div>
        </div>
        <button
          aria-label="Open menu"
          onClick={() => setOpen(true)}
          className="rounded-md p-2 hover:bg-zinc-800"
        >
          <Menu className="h-6 w-6" />
        </button>
      </header>

      {/* Backdrop for mobile drawer */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setOpen(false)}
          aria-hidden
        />
      )}

      {/* Sidebar: static on lg+, slide-over drawer on mobile */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-60 flex-col bg-zinc-900 text-white transition-transform duration-200 ease-in-out",
          "lg:static lg:z-auto lg:min-h-screen lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        <div className="flex items-center justify-between border-b border-zinc-700 p-5">
          <div className="flex items-center gap-2">
            <CircleDollarSign className="h-6 w-6 text-amber-400" />
            <div>
              <div className="text-sm font-bold">AMS Gold Loans</div>
              <div className="text-xs text-zinc-400">{branchName}</div>
            </div>
          </div>
          <button
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            className="rounded-md p-1 hover:bg-zinc-800 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {items.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                pathname.startsWith(href)
                  ? "bg-amber-500 text-white"
                  : "text-zinc-300 hover:bg-zinc-800 hover:text-white"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </Link>
          ))}
        </nav>

        <div className="border-t border-zinc-700 p-3">
          <div className="mb-1 px-3 py-2 text-xs text-zinc-400">
            {session?.user?.name}
            <Badge variant="secondary" className="ml-2 text-[10px]">
              {role}
            </Badge>
          </div>
          <button
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            Log Out
          </button>
        </div>
      </aside>
    </>
  );
}
