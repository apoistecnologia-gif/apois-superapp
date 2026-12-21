import type { ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell, History, House, ReceiptText, RefreshCw, UserRound } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import brand from "@/assets/apoisBrandData";
import "./passenger-tabs89.css";

const tabs = [
  { label: "Início", Icon: House, to: "/inicio" },
  { label: "Corridas", Icon: History, to: "/corridas" },
  { label: "Pagamentos", Icon: ReceiptText, to: "/pagamentos" },
  { label: "Avisos", Icon: Bell, to: "/notificacoes" },
  { label: "Perfil", Icon: UserRound, to: "/perfil" },
] as const;

// The bell and tab share a single HEAD request. Never manufacture an unread badge.
export function useUnread89() {
  const owner = useAuth().profile?.id;
  const { data, isError } = useQuery({
    queryKey: ["passenger-unread89", owner],
    enabled: !!owner, retry: false, staleTime: 30_000, gcTime: 0,
    queryFn: async ({ signal }) => {
      if (!owner) return null;
      const { count, error } = await supabase.from("notifications")
        .select("id", { count: "exact", head: true }).eq("user_id", owner)
        .is("read_at", null).abortSignal(signal);
      return !error && count !== null && Number.isSafeInteger(count) && count > 0 ? count : null;
    },
  });
  return isError ? null : data ?? null;
}

function Unread89({ dot = false }: { dot?: boolean }) {
  const data = useUnread89();
  if (!data) return null;
  return <span aria-hidden className={dot ? "p89-dot" : "p89-badge"}>{dot ? null : data > 99 ? "99+" : data}</span>;
}

export function Notices89() {
  return <Link to="/notificacoes" aria-label="Abrir avisos" className="p89-bell">
    <Bell size={26} aria-hidden /><Unread89 />
  </Link>;
}

export function BottomNavigation() {
  const { pathname } = useLocation();
  return <nav className="p89-nav" data-apois-tabs89="true" aria-label="Menu principal">
    {tabs.map(({ label, Icon, to }) => {
      const active = pathname === to || (pathname === "/ocorrencias" && to === "/corridas");
      return <Link key={to} to={to} data-apois-bottom-nav-v1="true" aria-current={active ? "page" : undefined}>
        <span className="relative"><Icon size={23} aria-hidden strokeWidth={active ? 2.45 : 2.05} />
          {to === "/notificacoes" && !active && <Unread89 dot />}
        </span>
        <span>{label}</span>
      </Link>;
    })}
  </nav>;
}

type HeadingProps = {
  title: string;
  subtitle?: ReactNode;
  onRefresh?: () => void;
  refreshLabel?: string;
  busy?: boolean;
  notices?: boolean;
};

export function Heading89({ title, subtitle, onRefresh, refreshLabel, busy, notices = true }: HeadingProps) {
  return <header className="p89-heading">
    <svg aria-hidden className="p89-waves" viewBox="0 0 360 108" preserveAspectRatio="none">
      <defs>
        <linearGradient id="p89-left" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#92000B" /><stop offset=".64" stopColor="#EC0714" /><stop offset="1" stopColor="#FF202A" />
        </linearGradient>
        <linearGradient id="p89-right" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#92000B" /><stop offset="1" stopColor="#F40916" />
        </linearGradient>
      </defs>
      <path d="M0 0H184C109 14 41 54 0 108Z" fill="url(#p89-left)" />
      <path d="M0 68Q64 10 150 0H181Q67 28 0 89Z" fill="#FF0A1B" />
      <path d="M216 0H360V41Q266 56 216 0Z" fill="url(#p89-right)" />
    </svg>
    <div className="p89-brand"><img src={brand} alt="APOIS" /><span>Passageiro</span></div>
    {notices && <Notices89 />}
    <div className="p89-title">
      <div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
      {onRefresh && <button type="button" disabled={busy} onClick={onRefresh} aria-label={refreshLabel ?? "Atualizar"}>
        <RefreshCw size={19} aria-hidden className={busy ? "animate-spin" : ""} />
      </button>}
    </div>
  </header>;
}
