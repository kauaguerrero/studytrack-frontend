"use client";

import { useTheme } from "next-themes";
import { Toaster } from "sonner";

/** O sonner fica no tema claro se ninguém disser o contrário: aqui ele segue o
 * tema resolvido do site (a classe `dark` no <html>), como o resto do painel. */
export function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return <Toaster richColors position="top-center" theme={resolvedTheme === "dark" ? "dark" : "light"} />;
}
