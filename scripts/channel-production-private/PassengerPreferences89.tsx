import { useState, type Dispatch, type SetStateAction } from "react";
import { Link } from "@tanstack/react-router";
import { Briefcase, Heart, Home, MessageCircle, Music, Plus, Snowflake, Trash2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useDestinationHistory } from "@/hooks/use-destination-history";
import { apoisAddressPresentation } from "@/lib/apois-address-presentation-bho953";
import DestinationStorage from "@/services/destinations/destination-storage";
import type { RideComfortPreferences } from "@/types/rides/ride-request";

const action = "flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#E51B23] px-4 text-sm font-bold text-white active:bg-[#BA1018] disabled:opacity-60";
const badge = "flex size-10 shrink-0 items-center justify-center rounded-2xl bg-[#FFF0F1] text-[#E51B23]";

export function FavoriteAddresses89() {
  const { user } = useAuth();
  const { favorites, removeFavorite } = useDestinationHistory();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState(false);
  if (!DestinationStorage.owns(user?.id)) {
    return <p role="status">Não foi possível abrir os favoritos desta conta neste aparelho.</p>;
  }

  function remove(id: string) {
    try {
      if (!DestinationStorage.owns(user?.id)) return;
      removeFavorite(id);
      setConfirmId(null);
      setError(false);
    } catch {
      setError(true);
    }
  }

  return (
    <div className="space-y-4 text-sm text-[#17191F]">
      <p className="leading-5 text-[#626773]">Na busca, escolha Casa, Trabalho ou Outro local para salvar um endereço neste aparelho.</p>
      <Link to="/buscar-destino" search={{ stop: false }} className={action}>
        <Plus size={18} aria-hidden /> Abrir busca de endereços
      </Link>
      {!favorites.length && <p role="status" className="rounded-[18px] bg-[#F5F6F8] p-4 text-center text-[#626773]">Você ainda não tem endereços favoritos.</p>}
      {error && <p role="alert">Não foi possível remover o endereço. Tente novamente.</p>}
      <ul className="divide-y divide-[#ECEEF1] rounded-[18px] bg-white">
        {favorites.map((item) => {
          if (!item || typeof item.id !== "string" || !item.id) return null;
          const Icon = item.icon === "home" ? Home : item.icon === "briefcase" ? Briefcase : Heart;
          const address = apoisAddressPresentation(item.formattedAddress || item.label);
          const name = apoisAddressPresentation(item.nickname).title || address.title || "Favorito";
          const detail = [address.title !== name && address.title, address.context, address.notice].filter(Boolean).join(" · ");
          return (
            <li key={item.id} className="py-3">
              <div className="flex items-center gap-3">
                <span className={badge}><Icon size={19} aria-hidden /></span>
                <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <p className="font-bold">{name}</p>
                  {detail && <p className="mt-0.5 text-xs leading-5 text-[#626773]">{detail}</p>}
                </div>
                <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full text-[#626773] active:bg-[#FFF0F1]"
                  aria-label={`Remover ${name} dos favoritos`} aria-expanded={confirmId === item.id}
                  onClick={() => { setError(false); setConfirmId(item.id); }}>
                  <Trash2 size={18} aria-hidden />
                </button>
              </div>
              {confirmId === item.id && (
                <div role="group" aria-label="Remover dos favoritos?" className="mt-2 rounded-2xl bg-[#F5F6F8] px-3 pt-3">
                  <p>Remover este endereço dos favoritos?</p>
                  <div className="flex flex-wrap justify-end gap-x-3 font-semibold">
                    <button type="button" className="min-h-11 px-2" onClick={() => { setConfirmId(null); setError(false); }}>Manter</button>
                    <button type="button" className="min-h-11 px-2 text-[#BD141C]" onClick={() => remove(item.id)}>Remover</button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const preferenceKey = (account: string) => `apois:passageiro:${account}:ride-comfort-v1`;

// Only the three values already accepted by the car review may enter a request.
function comfortValues(value?: Partial<RideComfortPreferences> | null): RideComfortPreferences {
  const { conversation, music, air_conditioning } = value ?? {};
  return {
    conversation: conversation === "quiet" || conversation === "talk" ? conversation : "no_preference",
    music: music === "yes" || music === "no" ? music : "no_preference",
    air_conditioning: air_conditioning === "yes" || air_conditioning === "no" ? air_conditioning : "no_preference",
  };
}

function readComfort(account?: string) {
  try {
    const raw = account && DestinationStorage.owns(account) && localStorage.getItem(preferenceKey(account));
    if (raw) return comfortValues(JSON.parse(raw));
  } catch { /* No storage or corrupt value: preserve the original neutral review. */ }
  return comfortValues();
}

// A change in the review is for this ride only. Only an explicit save in Profile persists it.
export function useRideComfort89(account?: string): [RideComfortPreferences, Dispatch<SetStateAction<RideComfortPreferences>>] {
  const [draft, setDraft] = useState(() => ({ account, value: readComfort(account) }));
  if (draft.account !== account) {
    setDraft({ account, value: readComfort(account) });
  }
  return [draft.account === account ? draft.value : comfortValues(), (change) => {
    setDraft((current) => {
      if (current.account !== account) return current;
      const next = typeof change === "function" ? change(current.value) : change;
      return { account, value: comfortValues(next) };
    });
  }];
}

const fields = [
  { key: "conversation", label: "Conversa", Icon: MessageCircle, options: [["quiet", "Prefiro silêncio"], ["talk", "Pode conversar"]] },
  { key: "music", label: "Música", Icon: Music, options: [["yes", "Quero ouvir música"], ["no", "Prefiro sem música"]] },
  { key: "air_conditioning", label: "Ar-condicionado", Icon: Snowflake, options: [["yes", "Prefiro ligado"], ["no", "Prefiro desligado"]] },
] as const;

export function RidePreferences89() {
  const { user } = useAuth();
  const [comfort, setComfort] = useRideComfort89(user?.id);
  const [status, setStatus] = useState<"saved" | "error" | null>(null);

  function save() {
    if (!user?.id || !DestinationStorage.owns(user.id)) return setStatus("error");
    try {
      localStorage.setItem(preferenceKey(user.id), JSON.stringify(comfort));
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="space-y-4 text-sm text-[#17191F]">
      <p className="leading-5 text-[#626773]">Para corridas de carro neste aparelho. Você pode mudar as escolhas ao revisar cada corrida, sem alterar a tarifa.</p>
      <div className="divide-y divide-[#ECEEF1] rounded-[18px] bg-white">
        {fields.map(({ key, label, Icon, options }) => (
          <label key={key} className="flex items-center gap-3 py-3">
            <span className={badge}><Icon size={19} aria-hidden /></span>
            <span className="min-w-0 flex-1 font-bold">
              {label}
              <select className="mt-1 block min-h-11 w-full rounded-xl border border-[#DDE1E5] bg-white px-2 text-sm font-medium text-[#17191F] [color-scheme:light]"
                aria-label={label} value={comfort[key]}
                onChange={(event) => {
                  const value = event.target.value;
                  setComfort((previous) => ({ ...previous, [key]: value }));
                  setStatus(null);
                }}>
                <option value="no_preference">Sem preferência</option>
                {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select>
            </span>
          </label>
        ))}
      </div>
      <button type="button" className={action} onClick={save} disabled={!user?.id}>Salvar preferências</button>
      {status === "saved" && <p role="status" className="text-center text-[#626773]">Preferências salvas neste aparelho.</p>}
      {status === "error" && <p role="alert" className="text-center text-[#BD141C]">Não foi possível salvar. Confira o acesso à conta e o espaço no aparelho.</p>}
    </div>
  );
}
