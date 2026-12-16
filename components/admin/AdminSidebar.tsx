"use client";

import Image from "next/image";
import Link from "next/link";
import { Suspense, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { AdminNav, AdminNavLinks } from "@/components/admin/AdminNav";
import logo from "@/public/macs-logo.svg";

export function AdminSidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const toggleLabel = collapsed ? "Хажуугийн цэс дэлгэх" : "Хажуугийн цэс хураах";

  return (
    <aside
      data-collapsed={collapsed}
      className={`sticky top-0 z-40 hidden h-dvh shrink-0 flex-col border-r border-white/10 bg-sidebar text-white transition-[width] duration-300 ease-in-out motion-reduce:transition-none lg:flex ${
        collapsed ? "w-20" : "w-[17rem] 2xl:w-[18rem]"
      }`}
    >
      <div className={`flex h-[88px] shrink-0 items-center overflow-hidden transition-[padding,gap] duration-300 motion-reduce:transition-none ${collapsed ? "justify-center px-2" : "gap-3.5 px-6"}`}>
        <Link
          href="/admin"
          aria-label="MACS админ"
          title={collapsed ? "MACS ERP" : undefined}
          className={`flex min-w-0 items-center overflow-hidden ${collapsed ? "justify-center" : "gap-3.5"}`}
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white shadow-card">
            <Image src={logo} alt="" width={28} height={28} className="size-7" priority />
          </span>
          <span
            aria-hidden={collapsed}
            className={`min-w-0 overflow-hidden whitespace-nowrap leading-tight transition-[max-width,opacity,transform] duration-200 motion-reduce:transition-none ${
              collapsed ? "max-w-0 -translate-x-1 opacity-0" : "max-w-40 translate-x-0 opacity-100 delay-75"
            }`}
          >
            <span className="block text-base font-bold tracking-[-0.02em]">MACS ERP</span>
            <span className="mt-0.5 block text-xs font-medium tracking-wide text-white/60">Админ панел</span>
          </span>
        </Link>
      </div>

      <button
        type="button"
        onClick={() => setCollapsed((value) => !value)}
        aria-label={toggleLabel}
        aria-expanded={!collapsed}
        title={toggleLabel}
        className="absolute right-0 top-11 z-40 flex size-9 translate-x-1/2 items-center justify-center rounded-full border border-white/15 bg-sidebar text-white/70 shadow-lg transition-[transform,color,background-color] duration-200 hover:scale-110 hover:bg-cta hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none"
      >
        {collapsed ? <PanelLeftOpen aria-hidden className="size-4" /> : <PanelLeftClose aria-hidden className="size-4" />}
      </button>

      <div className={`min-h-0 flex-1 overflow-y-auto pb-4 transition-[padding] duration-300 motion-reduce:transition-none ${collapsed ? "px-2" : "px-4"}`}>
        <Suspense fallback={<AdminNavLinks pathname="" side collapsed={collapsed} />}>
          <AdminNav side collapsed={collapsed} />
        </Suspense>
      </div>

    </aside>
  );
}
