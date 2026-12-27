"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark } from "@/components/site-chrome";
import CartDrawer from "@/components/cart-drawer";
import { cartCount, useCart } from "@/components/cart-context";
import { useSessionUser } from "@/lib/use-session";
import {
  BagIcon,
  CompassIcon,
  PinIcon,
  ReceiptIcon,
  SparkleIcon,
  UserIcon,
} from "@/components/icons";

const NAV = [
  { href: "/explore", label: "Explore", icon: CompassIcon },
  { href: "/chat", label: "Genie", icon: SparkleIcon },
  { href: "/orders", label: "Orders", icon: ReceiptIcon },
  { href: "/settings", label: "Profile", icon: UserIcon },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { cart, openDrawer } = useCart();
  const { profile } = useSessionUser();
  const count = cartCount(cart);

  const isActive = (href: string) => pathname === href || pathname?.startsWith(href + "/");

  return (
    <div className="min-h-screen bg-cream text-ink">
      {/* Unified topbar: brand, primary navigation, delivery context, cart */}
      <header className="sticky top-0 z-40 border-b border-line bg-card/95 backdrop-blur-md">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6">
          <div className="flex h-[68px] items-center justify-between gap-3">
            <Link href="/explore" className="flex flex-none items-center gap-2.5" aria-label="Twiggy Genie home">
              <BrandMark className="h-8 w-8 flex-none" />
              <span className="font-brand text-[21px] font-semibold tracking-[-0.02em]">
                Twiggy <span className="text-accent">Genie</span>
              </span>
            </Link>

            {/* Desktop primary navigation */}
            <nav className="hidden items-center gap-1 rounded-full border border-line bg-paper p-1 lg:flex" aria-label="Main navigation">
              {NAV.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={isActive(href) ? "page" : undefined}
                  className={`flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-semibold transition-colors ${
                    isActive(href)
                      ? "bg-accent-soft text-accent-deep shadow-[0_1px_3px_rgba(185,58,21,0.12)]"
                      : "text-muted hover:bg-card hover:text-ink"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                  {label}
                </Link>
              ))}
            </nav>

            <div className="flex items-center gap-2.5">
              {profile && (
                <Link
                  href="/settings"
                  className="hidden items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:border-accent hover:text-ink md:flex"
                  title="Edit your delivery profile"
                >
                  <PinIcon className="h-3.5 w-3.5 text-accent" />
                  <span>{profile.city}</span>
                  <span className="text-line">·</span>
                  <span className="capitalize">{profile.diet}</span>
                </Link>
              )}
              <button
                type="button"
                onClick={openDrawer}
                aria-label={`Open cart, ${count} items${cart ? `, Rs ${cart.total}` : ""}`}
                className="flex cursor-pointer items-center gap-2 rounded-full bg-ink px-3.5 py-2 text-sm font-bold text-white transition-colors hover:bg-accent sm:px-4"
              >
                <span className="relative flex items-center">
                  <BagIcon className="h-[18px] w-[18px]" />
                  {count > 0 && (
                    <span className="absolute -right-2 -top-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 font-code text-[10px] font-bold text-white ring-2 ring-ink">
                      {count}
                    </span>
                  )}
                </span>
                <span className="hidden sm:inline">Cart</span>
                {cart && count > 0 && (
                  <span className="font-code text-xs font-bold text-[#ffd9c7]">Rs {cart.total}</span>
                )}
              </button>
            </div>
          </div>

          {/* Mobile / tablet primary navigation — still in the topbar */}
          <nav
            className="-mx-4 flex items-center gap-1 overflow-x-auto border-t border-line px-4 py-2 sm:-mx-6 sm:px-6 lg:hidden"
            aria-label="Main navigation"
          >
            {NAV.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={isActive(href) ? "page" : undefined}
                className={`flex flex-none items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
                  isActive(href)
                    ? "bg-accent-soft text-accent-deep"
                    : "text-muted hover:bg-paper hover:text-ink"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-[1320px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
        <main className="min-w-0">{children}</main>
      </div>

      <CartDrawer />
    </div>
  );
}
