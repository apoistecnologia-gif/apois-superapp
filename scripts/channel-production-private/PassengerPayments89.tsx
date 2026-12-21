import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { AlertCircle, Banknote, CarFront, ChevronDown, ChevronUp, FileText, Headset, QrCode, ReceiptText } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useWallet } from "@/hooks/use-wallet";
import { usePaymentMethods } from "@/hooks/use-payment-methods";
import { availableMethods89, usePassengerPayments89, type RidePayment89, type CancellationFee89 } from "@/lib/passenger-payments89";
import { apoisAddressPresentation } from "@/lib/apois-address-presentation-bho953";
import { Heading89 } from "./PassengerChrome89";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dateTime = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const formatDate = (date: string | null) => date ? dateTime.format(new Date(date)) : "Data indisponível";
const amountLabel = (amount: number | null) => amount === null ? "Valor não informado" : brl.format(amount);
function place(address: string | null) {
  if (!address) return null;
  const { title, context } = apoisAddressPresentation(address);
  return [title, context].filter(Boolean).join(", ");
}

function Ride89({ ride }: { ride: RidePayment89 }) {
  const [expanded, setExpanded] = useState(false);
  const destination = place(ride.destination);
  const ref = ride.id.slice(0, 8).toUpperCase();
  // A ride summary is not a payment receipt. Never generate a proof from the fare.
  return <li>
    <button type="button" className="p89-payment-row" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      <span className="p89-icon"><CarFront size={21} aria-hidden /></span>
      <span className="p89-ride-copy">
        <strong>{destination || `Corrida ${ref}`}</strong>
        <span>{formatDate(ride.date)}</span>
        {ride.method && <span>{ride.method}</span>}
      </span>
      <span className="p89-amount">{amountLabel(ride.amount)}
        {expanded ? <ChevronUp size={16} aria-hidden /> : <ChevronDown size={16} aria-hidden />}
      </span>
    </button>
    {expanded && <div className="p89-details">
      <strong>Corrida {ref}</strong>
      {ride.origin && <p>Embarque: {place(ride.origin)}</p>}
      {destination && <p>Destino: {destination}</p>}
      {ride.status && <p className="font-semibold">{ride.status}</p>}
      <p>O valor é o da corrida. Este resumo não é um comprovante de pagamento.</p>
      {ride.method === "Pix direto ao motorista" && <p>Confira o Pix e o comprovante no aplicativo do seu banco.</p>}
      {ride.receipt && <a href={ride.receipt} target="_blank" rel="noopener noreferrer" className="p89-link">
        <FileText size={17} aria-hidden /> Abrir comprovante
      </a>}
    </div>}
  </li>;
}

function Fee89({ fee }: { fee: CancellationFee89 }) {
  // The free-text reason is not an accounting event. Do not repeat a legacy
  // settlement claim or a processor instruction in place of the actual status.
  const reason = fee.reason && !/carteira|wallet|saldo|pag[ao]|pagamento|quitad|confirmad|recebid|cobrança|estorn|reembols|pix|https?:|R\$/iu.test(fee.reason)
    ? fee.reason : null;
  return <li className="p89-payment-row">
    <span className="p89-icon">{fee.pending ? <AlertCircle size={20} /> : <ReceiptText size={20} />}</span>
    <div className="p89-ride-copy">
      <strong>Taxa de cancelamento</strong>
      <span>{formatDate(fee.date)}</span>
      <span>Ref. {fee.id.slice(0, 8).toUpperCase()}{fee.rideId && ` · Corrida ${fee.rideId.slice(0, 8).toUpperCase()}`}</span>
      {reason && <p>{reason}</p>}
    </div>
    <div className="p89-amount">{amountLabel(fee.amount)}
      {fee.status && <small className={fee.pending ? "text-[#B40C18]" : ""}>{fee.status}</small>}
    </div>
  </li>;
}

type Page89<T> = {
  state: string; items: T[]; hasMore: boolean; loadingMore: boolean;
  moreFailed: boolean; loadMore: () => void;
};

function Records89<T extends { id: string }>({ page, label, empty, render, limit, retry }: {
  page: Page89<T>; label: string; empty: string; render: (item: T) => ReactNode; limit: number; retry: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  if (page.state === "loading") return <p className="p89-note" role="status">Consultando {label}…</p>;
  if (page.state === "failed") return <div role="alert" className="p89-note">
    Não foi possível consultar {label}.<button type="button" onClick={retry} className="p89-link">Tentar novamente</button>
  </div>;
  if (!page.items.length) return <p className="p89-note">{empty}</p>;
  const compact = !showAll && page.items.length > limit;
  return <>
    <ul>{(compact ? page.items.slice(0, limit) : page.items).map(render)}</ul>
    {page.moreFailed && <p className="p89-note" role="alert">Não foi possível carregar mais {label}.</p>}
    {(compact || page.hasMore) && <button type="button" className="p89-link p89-more" disabled={page.loadingMore}
      onClick={() => compact ? setShowAll(true) : page.loadMore()}>
      {page.loadingMore ? "Carregando…" : `${compact ? "Ver" : "Carregar"} mais ${label}`} <ChevronDown size={16} />
    </button>}
  </>;
}

export function PassengerPayments89() {
  const { profile, authState } = useAuth();
  const owner = profile?.id ?? null;
  const { methods, isLoading, refreshMethods } = usePaymentMethods();
  const { wallet, state, refresh: refreshRestrictions } = useWallet();
  const { history, fees, refresh } = usePassengerPayments89(owner);
  // The catalog may have changed since login. Reuse the same account-bound
  // capability check as the ride selector, preserving the current choice.
  useEffect(() => { if (owner) refreshMethods(); }, [owner, refreshMethods]);
  const activeMethods = availableMethods89(methods);
  const blocked = !!owner && state === "blocked" && wallet?.passengerId === owner;
  const pending = fees.items.some(fee => fee.pending);
  const refreshAll = () => { refreshMethods(); refresh(); void refreshRestrictions(); };

  return <main className="p89-page" data-apois-payments89="true">
    <Heading89 title="Meus Pagamentos" subtitle="Pague a corrida diretamente ao motorista."
      refreshLabel="Atualizar pagamentos" onRefresh={refreshAll} busy={isLoading || !owner} />
    {!owner ? <p role="status" className="p89-note">
      {authState === "loading_profile" || authState === "initializing" ? "Carregando seu perfil…" : "Perfil indisponível. Atualize sua sessão para consultar os pagamentos."}
    </p> : <div className="p89-content" key={owner}>
      <section aria-labelledby="p89-methods">
        <h2 id="p89-methods">Formas de pagamento</h2>
        <div className="p89-card">
          {isLoading ? <p role="status" className="p89-note">Consultando formas disponíveis…</p> :
            !activeMethods.length ? <p className="p89-note">Nenhuma forma disponível agora. Atualize para conferir novamente.</p> :
              activeMethods.map(method => {
                const cash = method.code === "cash";
                return <div key={method.code} className="p89-row">
                  <span className="p89-icon">{cash ? <Banknote aria-hidden /> : <QrCode aria-hidden />}</span>
                  <div className="p89-row-copy">
                    <strong>{cash ? "Dinheiro" : "Pix direto ao motorista"}</strong>
                    <span>{cash ? "Ao final da corrida" : "No seu banco, após o aceite da corrida"}</span>
                  </div>
                </div>;
              })}
        </div>
      </section>
      <section aria-labelledby="p89-history">
        <h2 id="p89-history">Histórico de pagamentos</h2>
        <div className="p89-card">
          <Records89 page={history} label="corridas" empty="Nenhuma corrida concluída encontrada." limit={2} retry={refresh}
            render={ride => <Ride89 key={ride.id} ride={ride} />} />
        </div>
      </section>
      <section aria-labelledby="p89-fees">
        <h2 id="p89-fees">Taxas e pendências</h2>
        <div className="p89-card">
          {blocked && <p className="p89-warning" role="status">Novas corridas bloqueadas. Consulte o suporte para regularizar a conta.</p>}
          {state === "failed" && <p className="p89-warning" role="status">Não foi possível consultar as restrições da conta. Atualize os pagamentos para tentar de novo.</p>}
          <Records89 page={fees} label="taxas" empty="Nenhuma taxa de cancelamento registrada." limit={3} retry={refresh}
            render={fee => <Fee89 key={fee.id} fee={fee} />} />
          {pending && <p className="p89-note">Taxa separada do valor da corrida. Em caso de dúvida, consulte o suporte antes de pagar.</p>}
        </div>
      </section>
      <Link to="/ocorrencias" className="p89-link"><Headset size={18} aria-hidden />Ajuda com pagamentos</Link>
    </div>}
  </main>;
}
