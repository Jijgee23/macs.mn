import Link from "next/link";
import { ChevronDown, Menu } from "lucide-react";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { Suspense } from "react";
import { LanguageLinks, LanguageSwitch } from "./LanguageSwitch";
import { DOCS_URL } from "@/content/common";
import { getContent } from "@/lib/content";
import { localeHref } from "@/lib/locale";

export async function SiteHeader() {
  const { locale, t } = await getContent();
  const nav = [
    { href: "/#products", label: t.nav.products },
    { href: "/#modules", label: t.nav.modules },
    { href: "/medee", label: t.nav.news },
    { href: "/holboo-barih", label: t.nav.contact },
  ].map((item) => ({ ...item, href: localeHref(locale, item.href) }));
  const quoteHref = localeHref(locale, "/une-sanal");
  /** Quote, contract and renewal requests share one dropdown. */
  const requestsLabel = locale === "mn" ? "Хүсэлт" : "Requests";
  const requests = [
    { href: quoteHref, label: t.nav.quote },
    { href: localeHref(locale, "/gereenii-huselt"), label: t.nav.contract },
    { href: localeHref(locale, "/sungah-huselt"), label: t.nav.renewal },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/80 backdrop-blur-xl">
      <div className="container-wide flex h-16 items-center justify-between gap-4">
        <Logo href={localeHref(locale, "/")} label={t.nav.home} />
        <nav className="hidden items-center gap-1 text-sm xl:flex" aria-label={t.nav.mainNav}>
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-full px-3 py-1.5 whitespace-nowrap text-muted transition-colors hover:bg-soft hover:text-ink"
            >
              {item.label}
            </Link>
          ))}
          <details className="group/req relative">
            <summary className="flex cursor-pointer list-none items-center gap-1 rounded-full px-3 py-1.5 whitespace-nowrap text-muted transition-colors hover:bg-soft hover:text-ink [&::-webkit-details-marker]:hidden">
              {requestsLabel}
              <ChevronDown className="size-3.5 transition-transform group-open/req:rotate-180" aria-hidden />
            </summary>
            <div className="absolute left-0 mt-2 w-56 rounded-2xl border border-line bg-surface p-2 shadow-pop">
              {requests.map((item) => (
                <Link key={item.href} href={item.href} className="block rounded-xl px-3 py-2 text-sm hover:bg-soft">
                  {item.label}
                </Link>
              ))}
            </div>
          </details>
          <a
            href={DOCS_URL}
            className="rounded-full px-3 py-1.5 whitespace-nowrap text-muted transition-colors hover:bg-soft hover:text-ink"
          >
            {t.nav.docs}
          </a>
        </nav>
        <div className="flex items-center gap-2">
          <Suspense fallback={<LanguageLinks current={locale} label={t.nav.language} basePath="/" />}>
            <LanguageSwitch current={locale} label={t.nav.language} />
          </Suspense>
          <ThemeToggle label={t.nav.theme} />
          <Link
            href={quoteHref}
            className="hidden rounded-full bg-cta px-4 py-2 text-sm font-semibold whitespace-nowrap text-white transition-colors hover:bg-cta-hover sm:inline-flex"
          >
            {t.nav.quote}
          </Link>
          <details className="group relative xl:hidden">
            <summary
              className="flex size-9 cursor-pointer list-none items-center justify-center rounded-full border border-line text-muted hover:text-ink [&::-webkit-details-marker]:hidden"
              aria-label={t.nav.menu}
            >
              <Menu className="size-4" aria-hidden />
            </summary>
            <nav
              className="absolute right-0 mt-2 w-56 rounded-2xl border border-line bg-surface p-2 shadow-pop"
              aria-label={t.nav.mobileNav}
            >
              {nav.map((item) => (
                <Link key={item.href} href={item.href} className="block rounded-xl px-3 py-2 text-sm hover:bg-soft">
                  {item.label}
                </Link>
              ))}
              <a href={DOCS_URL} className="block rounded-xl px-3 py-2 text-sm hover:bg-soft">
                {t.nav.docs}
              </a>
              <p className="mt-1 border-t border-line px-3 pt-2 pb-1 text-xs font-semibold text-muted">{requestsLabel}</p>
              {requests.map((item) => (
                <Link key={item.href} href={item.href} className="block rounded-xl px-3 py-2 text-sm hover:bg-soft">
                  {item.label}
                </Link>
              ))}
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
