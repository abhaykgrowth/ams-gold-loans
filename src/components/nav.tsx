"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import {
  LayoutDashboard,
  Users,
  FileText,
  BarChart2,
  Settings,
  LogOut,
  CircleDollarSign,
  ClipboardList,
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

  return (
    <aside className="w-60 min-h-screen bg-zinc-900 text-white flex flex-col">
      <div className="p-5 border-b border-zinc-700">
        <div className="flex items-center gap-2">
          <CircleDollarSign className="h-6 w-6 text-amber-400" />
          <div>
            <div className="font-bold text-sm">AMS Gold Loans</div>
            <div className="text-xs text-zinc-400">{branchName}</div>
          </div>
        </div>
      </div>
      <nav className="flex-1 p-3 space-y-1">
        {navItems
          .filter((item) => !item.roles || item.roles.includes(role))
          .map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
                pathname.startsWith(href)
                  ? "bg-amber-500 text-white"
                  : "text-zinc-300 hover:bg-zinc-800 hover:text-white"
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          ))}
      </nav>
      <div className="p-3 border-t border-zinc-700">
        <div className="px-3 py-2 text-xs text-zinc-400 mb-1">
          {session?.user?.name}
          <Badge variant="secondary" className="ml-2 text-[10px]">{role}</Badge>
        </div>
        <button
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="flex items-center gap-3 px-3 py-2 rounded-md text-sm text-zinc-300 hover:bg-zinc-800 hover:text-white w-full transition-colors"
        >
          <LogOut className="h-4 w-4" />
          Log Out
        </button>
      </div>
    </aside>
  );
}
