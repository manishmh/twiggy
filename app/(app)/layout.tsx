import { CartProvider } from "@/components/cart-context";
import AppShell from "@/components/app-shell";

// Unified ordering shell: topbar navigation + shared extended cart drawer.
// Each page still enforces its own server-side session gate.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <CartProvider>
      <AppShell>{children}</AppShell>
    </CartProvider>
  );
}
