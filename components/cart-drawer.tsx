"use client";

import { useEffect, useRef } from "react";
import { useCart } from "@/components/cart-context";
import CartPanel from "@/components/cart-panel";
import { CloseIcon } from "@/components/icons";

export default function CartDrawer() {
  const { drawerOpen, closeDrawer } = useCart();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDrawer();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen, closeDrawer]);

  if (!drawerOpen) return null;

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Your cart">
      <button
        type="button"
        aria-label="Close cart"
        onClick={closeDrawer}
        className="absolute inset-0 cursor-pointer bg-ink/45 backdrop-blur-[2px]"
      />
      <div className="absolute inset-y-0 right-0 flex w-full max-w-[440px] flex-col border-l border-line bg-card shadow-[0_0_48px_rgba(38,33,26,0.22)]">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <span className="font-code text-[11px] font-bold uppercase tracking-[0.09em] text-muted">
            Twiggy · your order
          </span>
          <button
            ref={closeRef}
            type="button"
            onClick={closeDrawer}
            aria-label="Close cart"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-line bg-paper text-ink transition-colors hover:border-accent hover:text-accent"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">
          <CartPanel variant="drawer" onNavigate={closeDrawer} />
        </div>
      </div>
    </div>
  );
}
