"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BookOpenText,
  ChartNoAxesCombined,
  CircleHelp,
  FileText,
  Handshake,
  Inbox,
  MessageSquareText,
  Settings2,
  SlidersHorizontal,
  Users,
} from "lucide-react";

const groups = [
  {
    title: "Ерөнхий",
    links: [{ href: "/admin", label: "Хянах самбар", icon: ChartNoAxesCombined }],
  },
  {
    title: "Агуулга",
    links: [
      { href: "/admin/content", label: "Контент", icon: Settings2 },
      { href: "/admin/posts", label: "Нийтлэл", icon: FileText },
      { href: "/admin/content/faq", label: "FAQ", icon: CircleHelp },
    ],
  },
  {
    title: "Хүсэлтүүд",
    links: [
      { href: "/admin/requests", label: "Үнийн санал", icon: Inbox },
      { href: "/admin/contracts", label: "Гэрээний хүсэлт", icon: Handshake },
      { href: "/admin/renewals", label: "Сунгах хүсэлт", icon: BookOpenText },
      { href: "/admin/messages", label: "Санал хүсэлт", icon: MessageSquareText },
      { href: "/admin/support", label: "Хэрэглэгчийн хүсэлт", icon: CircleHelp },
    ],
  },
  {
    title: "Тохиргоо",
    links: [
      { href: "/admin/settings", label: "Гэрээний тохиргоо", icon: SlidersHorizontal },
      { href: "/admin/notify", label: "Мэдэгдлийн имэйл", icon: Bell },
      { href: "/admin/users", label: "Админ эрхүүд", icon: Users },
    ],
  },
];

const links = groups.flatMap((g) => g.links);

/** Highlights the current section; must sit inside <Suspense> (usePathname on dynamic routes). */
export function AdminNav({ side = false, collapsed = false }: { side?: boolean; collapsed?: boolean }) {
  return <AdminNavLinks pathname={usePathname()} side={side} collapsed={collapsed} />;
}

/** Also the Suspense fallback, with an empty pathname (nothing highlighted). `side` = vertical sidebar, otherwise a horizontal tab bar. */
export function AdminNavLinks({ pathname, side = false, collapsed = false }: { pathname: string; side?: boolean; collapsed?: boolean }) {
  // The most specific matching link wins, so /admin/content/faq highlights FAQ, not Контент.
  const matches = links.filter((l) => pathname === l.href || pathname.startsWith(`${l.href}/`));
  const activeHref = matches.sort((a, b) => b.href.length - a.href.length)[0]?.href;

  if (side) {
    return (
      <nav className={`pt-3 text-sm ${collapsed ? "space-y-3" : "space-y-7"}`} aria-label="Админ цэс">
        {groups.map((g) => (
          <div key={g.title}>
            <p
              aria-hidden={collapsed}
              className={`overflow-hidden whitespace-nowrap text-[11px] font-bold tracking-[0.12em] text-white/55 uppercase transition-[max-height,margin,opacity] duration-200 motion-reduce:transition-none ${
                collapsed ? "mb-0 max-h-0 opacity-0" : "mb-2.5 max-h-5 px-3 opacity-100 delay-75"
              }`}
            >
              {g.title}
            </p>
            <ul className="space-y-1">
              {g.links.map((l) => {
                const active = l.href === activeHref;
                return (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      aria-current={active ? "page" : undefined}
                      aria-label={l.label}
                      title={collapsed ? l.label : undefined}
                      className={`group flex min-h-10 items-center rounded-xl py-2 font-medium leading-5 transition-[background-color,color,box-shadow,padding] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none ${
                        collapsed ? "justify-center px-0" : "gap-3 px-3"
                      } ${
                        active ? "bg-cta font-semibold text-white shadow-md shadow-black/30" : "text-white/75 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <l.icon
                        aria-hidden="true"
                        className={`size-[18px] shrink-0 transition-colors ${active ? "text-white" : "text-white/55 group-hover:text-white"}`}
                        strokeWidth={1.9}
                      />
                      <span
                        aria-hidden={collapsed}
                        className={`min-w-0 overflow-hidden whitespace-nowrap transition-[max-width,opacity,transform] duration-200 motion-reduce:transition-none ${
                          collapsed ? "max-w-0 -translate-x-1 opacity-0" : "max-w-48 translate-x-0 opacity-100 delay-75"
                        }`}
                      >
                        {l.label}
                      </span>
                      {active && !collapsed && <span aria-hidden="true" className="ml-auto size-1.5 shrink-0 rounded-full bg-white" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    );
  }

  return (
    <nav className="-mb-px flex gap-1 overflow-x-auto text-sm" aria-label="Админ цэс">
      {links.map((l) => {
        const active = l.href === activeHref;
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`shrink-0 border-b-2 px-3 py-3 font-medium ${
              active ? "border-brand text-ink" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
