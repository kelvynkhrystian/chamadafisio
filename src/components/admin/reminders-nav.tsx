import Link from "next/link";
import { BellRing, History, Send } from "pulsoicon-react";
import { HorizontalSubnav } from "@/components/ui/horizontal-subnav";

const items = [
  { key: "templates", href: "/admin/lembretes", label: "Modelos de lembretes", icon: BellRing },
  { key: "bulk", href: "/admin/lembretes/envios", label: "Envios em massa", icon: Send },
  { key: "logs", href: "/admin/lembretes/registros", label: "Registros", icon: History },
] as const;

export function RemindersNav({ active }: { active: (typeof items)[number]["key"] }) {
  return (
    <HorizontalSubnav fitMobile role="navigation" aria-label="Seções de lembretes" activeValue={active} className="font-heading font-semibold">
      {items.map(({ key, href, label, icon: Icon }) => (
        <Link key={key} href={href} aria-current={key === active ? "page" : undefined}
          className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 transition-colors ${key === active
            ? "border-transparent bg-[var(--button-bg,var(--primary))] text-[var(--button-fg,#fff)] shadow-xs"
            : "border-[var(--primary)]/20 bg-white text-[var(--button-outline-fg,var(--primary))] hover:bg-[var(--primary)]/5 dark:border-[#333333] dark:bg-[#1E1E1E] dark:text-[#D0D0D0] dark:hover:bg-[#262626]"}`}>
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{label}
        </Link>
      ))}
    </HorizontalSubnav>
  );
}
