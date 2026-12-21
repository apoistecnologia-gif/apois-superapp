// BHO1189 — transform only the two generated Passenger routes, after Pix88.
import assert from 'node:assert/strict';

function at(text, anchor) {
  const index = text.indexOf(anchor);
  assert.ok(index >= 0 && index === text.lastIndexOf(anchor), 'BHO1189_SECONDARY_DRIFT ' + anchor.slice(0, 64));
  return index;
}

// Keep the queries, subscriptions, cancellation handling and financial evidence
// from the actual release recipe. Fail before composing if the anchors drift.
function patch(source, edits) {
  for (const [first, replacement, last = first] of edits) {
    const start = at(source, first), end = at(source, last);
    assert.ok(end >= start, 'BHO1189_SECONDARY_ORDER');
    source = source.slice(0, start) + replacement + source.slice(end + last.length);
  }
  return `import { Heading89 } from '@/components/PassengerChrome89';\n` + source;
}

export function history89(source) {
  return patch(source, [
    ['function historyFinancialEvidence(ride:RideHistoryRow, settlements:any[], pix:any[], fees:any[]):string {',
     'import { historyFinancialEvidence } from "@/lib/passenger-payments89";',
     ' return "Pagamento sem comprovação financeira disponível.";\n}'],
    ['"id" | "status" | "created_at" | "completed_at"', '"id" | "passenger_id" | "status" | "created_at" | "completed_at"'],
    ['.select("id,status,created_at,completed_at,', '.select("id,passenger_id,status,created_at,completed_at,'],
    ['const items=(data??[]) as RideHistoryRow[];', `const items=(data??[]) as RideHistoryRow[];
      if(items.some(row=>row.passenger_id!==passengerId))throw Error("ride_history_unavailable");`],
    ['const terminal=items.filter(item=>["finalizada","cancelada_passageiro","cancelada_motorista"]',
     'const terminal=items.filter(item=>["finalizada","cancelada_passageiro","cancelada_motorista","expired"]'],
    ['.select("ride_id,currency,passenger_charge,', '.select("ride_id,passenger_id,currency,passenger_charge,'],
    ['.select("ride_id,status,amount_cents,', '.select("ride_id,passenger_id,status,amount_cents,'],
    ['.select("ride_id,status,amount,paid_at,', '.select("id,ride_id,passenger_id,status,amount,paid_at,'],
    ['{isCancelled?<p><strong>Taxa de cancelamento:</strong>', '', ':"Não informada"}</p>:null}'],
    ['<strong>Registro financeiro:</strong>', '<strong>{isCancelled?"Taxa de cancelamento:":"Registro financeiro:"}</strong>'],
    // Drop the prior owner's rows; preserve the pre-existing missing-profile
    // fallback once authentication is no longer loading.
    ['if(!passengerId){\n      ++requestRef.current;', 'if(!passengerId){\n      ++requestRef.current;\n      setHistoryOwner(null);'],
    ['wallet:"Carteira"', 'wallet:"Pagamento legado"'],
    ['Route as RouteIcon, Wallet', 'Route as RouteIcon, ReceiptText, ChevronRight, MessagesSquare'],
    ['<Wallet size={17} className="mt-0.5 shrink-0"/>', '<ReceiptText aria-hidden size={17} className="mt-0.5 shrink-0 text-[#E51B23]"/>'],
    ['    <div className="flex h-full min-h-0 w-full flex-col bg-[#F7F7F8] text-[#111827]">',
`    <main className="p89-page">
      <Heading89 title="Minhas Corridas" subtitle="Trajetos, valores e detalhes das viagens."
        onRefresh={() => void fetchHistory(true, filter)} refreshLabel="Atualizar histórico de corridas"
        busy={state === "loading" || isLoadingMore || isWaitingForProfile} />
      <div className="p89-content">
        {/* APOIS_CASES_ARCHIVE_V2 */}
        <Link to="/ocorrencias" className="p89-card flex items-center gap-3 px-4 py-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#FFF1F2] text-[#E51B23]">
            <MessagesSquare aria-hidden size={21}/>
          </span>
          <span className="min-w-0 flex-1">
            <strong className="block text-[15px] leading-tight">Central de Ocorrências</strong>
            <span className="block text-xs text-[#525B69]">Meus protocolos</span>
          </span>
          <ChevronRight aria-hidden size={19} className="shrink-0 text-[#41454C]"/>
        </Link>
        <nav aria-label="Filtrar histórico de corridas" className="flex gap-1.5 overflow-x-auto py-0.5">`,
      '<nav aria-label="Filtrar histórico de corridas" className="mb-5 flex gap-2 overflow-x-auto pb-1">'],
    ['      </main>\n    </div>', '      </div>\n    </main>'],
    ['min-h-10 shrink-0 rounded-full bg-[#E51B23] px-5 text-sm font-extrabold', 'flex-auto shrink-0 rounded-full bg-[#E51B23] px-2.5 text-[13px] font-bold'],
    ['min-h-10 shrink-0 rounded-full border border-[#E2E4E8] bg-white px-5 text-sm', 'flex-auto shrink-0 rounded-full border border-[#E2E4E8] bg-white px-2.5 text-[13px]'],
    ['rounded-[24px] border border-[#F1D2D5] bg-white p-6 text-center shadow-sm', 'p89-card p-6 text-center'],
    ['rounded-[24px] border border-[#E2E4E8] bg-white px-5 py-9 text-center shadow-sm', 'p89-card px-5 py-9 text-center'],
    ['overflow-hidden rounded-[16px] border border-[#E2E4E8] bg-white p-4', 'p89-card overflow-hidden p-4'],
    ['<CalendarDays size={13}/>Solicitada em', '<CalendarDays aria-hidden size={14} className="shrink-0 text-[#E51B23]"/>Solicitada em'],
    ['<div className="shrink-0 text-right">', '<div className="max-w-[45%] shrink-0 text-right [overflow-wrap:anywhere]">'],
    ['mt-4 space-y-3 border-l-2 border-[#F3C8CB] pl-4', 'mt-3 ml-1 space-y-2 border-l-2 border-[#F5BDC1] pl-4'],
    ['rounded-full bg-[#3069C5]', 'rounded-full border-2 border-[#E51B23] bg-white'],
    ['mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#F2D1D3] bg-[#FFF7F7] px-3 text-sm font-extrabold text-[#C9141B]',
      'mt-3 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-[#FFF1F2] px-3 text-sm font-bold text-[#C9141B]'],
    ['mt-3 space-y-2 rounded-xl border border-[#E2E4E8] bg-white p-3 text-sm leading-relaxed text-[#374151]',
      'mt-3 space-y-2 text-sm leading-relaxed text-[#374151] [overflow-wrap:anywhere]'],
    [':ride.cancellation_reason}</p>', ':/carteira|wallet/iu.test(ride.cancellation_reason)?"Consulte os registros em Meus Pagamentos.":ride.cancellation_reason}</p>'],
  ]);
}

// A historical message is not proof of settlement. Do not change the original
// row (the read-status action still uses the original id and account scope).
const presentation = String.raw`function notice89(row: NotificationRow) {
  const reference = historicalFeeNoticeReference(row.data);
  const text = [row.title, row.body].join(" ").normalize("NFKC");
  const obsolete = /carteira|wallet|saldo virtual/iu.test(text);
  const claimsPayment = /(?:pagamento|pix|taxa|multa|cobrança)\s+(?:(?:foi|está|já|de|cancelamento)\s+)*(?:confirmad|recebid|pag[ao]|quitad|aprovad)/iu.test(text);
  if (!reference && !obsolete && !claimsPayment) return { title: row.title, body: row.body, reference, advisory: false };
  return {
    title: reference ? "Aviso sobre taxa" : "Aviso financeiro",
    body: "Consulte os registros em Meus Pagamentos.",
    reference,
    advisory: true,
  };
}

function NotificacoesPage() {
  const cache = useQueryClient();
  const unreadTotal = useUnread89();`;

export function notices89(source) {
  return patch(source, [
    ['uniqueOwnedNotifications, legacyFeePaymentNotice', 'uniqueOwnedNotifications, historicalFeeNoticeReference'],
    ['import { Bell, CheckCheck, Loader2, RefreshCw }', `import { useQueryClient } from "@tanstack/react-query";
import { useUnread89 } from "@/components/PassengerChrome89";
import { Bell, CheckCheck, Loader2 }`],
    ['function NotificacoesPage() {', presentation],
    ['const unreadCount = useMemo(', 'const visibleUnread = useMemo('],
    ['  const loadNotifications = useCallback(', `  // A user may have an unread message outside the 100 newest events.
  const unreadCount = Math.max(unreadTotal ?? 0, visibleUnread);
  const loadNotifications = useCallback(`],
    ['setNotifications(uniqueOwnedNotifications(data ?? [],userId));',
`setNotifications(uniqueOwnedNotifications(data ?? [],userId));
    // The visible list has a limit. Invalidate the exact badge, never infer its count from this page.
    void cache.invalidateQueries({ queryKey: ["passenger-unread89", userId] });`],
    ['  }, [userId]);', '  }, [userId, cache]);'],
    ['    <div className="min-h-screen bg-[#F7F7F8] px-5 pb-24 pt-[max(2rem,env(safe-area-inset-top))] text-[#111111]">',
`    <main className="p89-page">
      <Heading89 title="Avisos" notices={false} subtitle="Atualizações da sua conta e das corridas."
        busy={state === "loading" || isRefreshing} refreshLabel="Atualizar avisos"
        onRefresh={() => void loadNotifications(true)} />
      <div className="p89-content">
      <div className="[&>div]:mb-0"><PushStatusCard /></div>`, '      <PushStatusCard />'],
    ['    </div>\n  );\n}', '      </div>\n    </main>\n  );\n}'],
    ['mb-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-[#E51B23]/20 bg-[#FFF1F2] px-4 py-3 text-xs font-black text-[#E51B23]',
      'flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#FFF1F2] px-4 py-3 text-[13px] font-bold text-[#BD1018]'],
    ['Marcar todas como lidas', 'Marcar todos como lidos'],
    ['<div className="flex min-h-[50vh] items-center justify-center">', '<div role="status" aria-label="Carregando avisos" className="grid min-h-36 place-items-center">'],
    ['<div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-center">\n          <Bell size={40} className="text-[#9AA0A8]" />',
`<div role="alert" className="p89-card flex flex-col items-center gap-4 p-6 text-center">
          <Bell aria-hidden size={34} className="text-[#E51B23]" />`],
    ['rounded-xl bg-[#E51B23] px-5 py-3 text-sm font-black text-[#111111]', 'min-h-11 rounded-xl bg-[#E51B23] px-5 py-3 text-sm font-bold text-white'],
    ['flex min-h-[50vh] flex-col items-center justify-center gap-4 text-center', 'p89-card flex flex-col items-center gap-4 px-5 py-9 text-center'],
    ['h-20 w-20 items-center justify-center rounded-full bg-[#F1F2F4]', 'size-14 items-center justify-center rounded-full bg-[#FFF1F2]'],
    ['<Bell size={34} className="text-[#777D85]" />', '<Bell aria-hidden size={27} className="text-[#E51B23]" />'],
    ['Nenhuma notificação', 'Nenhum aviso'],
    ['const unread = notification.read_at === null;', 'const unread = notification.read_at === null;\n            const notice = notice89(notification);'],
    ['                className={`w-full rounded-2xl border p-4 text-left transition-colors ${',
`                disabled={!unread}
                className="p89-card w-full p-4 text-left [overflow-wrap:anywhere]"
              >
                <span className="sr-only" data-apois-cv11="APOIS_CV11_PASSENGER_NOTIFICATION_READ_V1">{unread ? "Não lido. Marcar como lido. " : "Lido. "}</span>
                <span className="flex items-start gap-3">
                  <span className={"relative grid size-10 shrink-0 place-items-center rounded-2xl "+(unread ? "bg-[#FFF1F2] text-[#E51B23]" : "bg-[#F5F6F8] text-[#626B78]")}>
                    <Bell aria-hidden size={20} />
                    {unread && <span className="absolute top-0 right-0 size-2.5 rounded-full bg-[#E51B23] ring-2 ring-white"/>}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <strong className="text-[15px] leading-tight">{notice.title}</strong>
                      <time className="text-[11px] font-medium text-[#626B78]">{formatNotificationDate(notification.created_at)}</time>
                    </span>
                    {notice.body && <span className="mt-1 block text-[13px] leading-snug text-[#454B56]">{notice.body}</span>}
                    {notice.advisory && <span className="mt-1 block text-xs font-medium text-[#626B78]">
                      {notice.reference && <>Ref. {notice.reference} · </>}Não é comprovante de pagamento.
                    </span>}
                  </span>
                </span>
              </button>`, '              </button>'],
  ]);
}
