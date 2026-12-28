"use client";
import { MessagesSquare, UsersRound, CalendarDays, LogOut } from "lucide-react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Brand } from "../brand";
import { logout } from "@/app/login/actions";
import type { Role } from "@/lib/queries/access";
export function Nav({ name, role }: { name: string; role: Role }) {
  const path = usePathname();
  return (
    <aside className="sidebar">
      <Brand />
      <nav>
        {role !== "service" && (
          <Link
            aria-current={path === "/leads" ? "page" : undefined}
            href="/leads"
          >
            <UsersRound />
            Leads
          </Link>
        )}
        <Link
          aria-current={path === "/conversations" ? "page" : undefined}
          href="/conversations"
        >
          <MessagesSquare />
          Conversations
        </Link>
        <Link
          aria-current={path === "/bookings" ? "page" : undefined}
          href="/bookings"
        >
          <CalendarDays />
          Bookings
        </Link>
      </nav>
      <div className="account">
        <span className="avatar">{name.slice(0, 1).toUpperCase()}</span>
        <div>
          <strong>{name}</strong>
          <small>{role}</small>
        </div>
        <form action={logout}>
          <button title="Sign out" aria-label="Sign out">
            <LogOut size={18} />
          </button>
        </form>
      </div>
    </aside>
  );
}
