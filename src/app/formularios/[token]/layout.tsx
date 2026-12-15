import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Formulário",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function PublicFormLayout({ children }: { children: ReactNode }) {
  return children;
}
