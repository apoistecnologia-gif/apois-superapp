import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Link, useNavigate } from "@tanstack/react-router";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import {
  CarFront, ChevronRight, FileText, Headset, Info, LogOut, MapPin, Phone,
  Shield, SlidersHorizontal, Star, UserRound, X,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { passengerRating } from "@/lib/passengerReadModel";
import { Heading89 } from "@/components/PassengerChrome89";
import { PassengerProfileEditor, type PassengerProfileField } from "./PassengerProfileEditor";
import { PassengerAccountDeletion } from "./PassengerAccountDeletion";
import { PassengerProfileRecovery } from "./PassengerProfileRecovery";
import { PassengerProfilePhoto } from "./PassengerProfilePhoto";
import { PassengerCompletedRideCount } from "./PassengerCompletedRideCount";
import { FavoriteAddresses89, RidePreferences89 } from "./PassengerPreferences89";
import {
  formatProfilePhone, hmlTermsSections, hmlPrivacySections,
  HML_LEGAL_UPDATED_AT, HML_TERMS_VERSION, HML_PRIVACY_VERSION,
} from "@/lib/passenger-profile-content89";

const entries = [
  ["contact", UserRound, "Dados pessoais", "Nome, telefone e e-mail"],
  ["favorites", MapPin, "Endereços favoritos", "Casa, trabalho e outros locais"],
  ["comfort", SlidersHorizontal, "Preferências da corrida", "Conversa, ar-condicionado e música"],
  ["security", Shield, "Segurança da conta", "Senha, acesso e privacidade"],
  ["terms", FileText, "Termos de uso", "Regras da plataforma APOIS"],
  ["about", Info, "Sobre o aplicativo", "Versão e suporte"],
] as const;
type Panel = (typeof entries)[number][0] | "privacy";

function Legal89({ privacy, change }: { privacy: boolean; change: (panel: Panel) => void }) {
  return <>
    <p className="rounded-xl bg-amber-50 p-3 text-xs font-semibold leading-5 text-amber-900">
      MINUTA DE HOMOLOGAÇÃO — não vigente, sem aceite. Revisão jurídica e operacional pendente.
    </p>
    <p className="mt-3 text-xs text-zinc-600">{HML_LEGAL_UPDATED_AT} · {privacy ? HML_PRIVACY_VERSION : HML_TERMS_VERSION}</p>
    {(privacy ? hmlPrivacySections : hmlTermsSections).map(section =>
      <section key={section.title} className="mt-4 border-t border-zinc-200 pt-4 text-sm leading-6">
        <h3 className="font-bold">{section.title}</h3>
        {section.paragraphs?.map(p => <p key={p} className="mt-2">{p}</p>)}
        {section.bullets && <ul className="mt-2 list-disc space-y-1 pl-5">{section.bullets.map(p => <li key={p}>{p}</li>)}</ul>}
      </section>)}
    <button type="button" className="p89-link" onClick={() => change(privacy ? "terms" : "privacy")}>
      {privacy ? "Termos de uso" : "Política de privacidade"} <ChevronRight size={18} aria-hidden />
    </button>
  </>;
}

function Support89() {
  return <Link to="/ocorrencias" className="p89-link">
    <Headset size={19} aria-hidden /> Suporte e protocolos <ChevronRight size={17} aria-hidden />
  </Link>;
}

export function PassengerProfile89() {
  const { user, profile } = useAuth();
  return <Profile89 key={`${user?.id}:${profile?.id}`} />;
}

function Profile89() {
  const { user, profile, refreshSession, signOut } = useAuth();
  const navigate = useNavigate();
  const [panel, open] = useState<Panel | null>(null);
  const [field, edit] = useState<PassengerProfileField | null>(null);
  const [version, setVersion] = useState<string | null>(null);
  const text = (raw: unknown) => typeof raw === "string" && raw.trim() ? raw.trim() : undefined;
  const email = text(user?.email) ?? text(profile?.email);
  const name = text(profile?.name) ?? text(profile?.full_name) ?? "Passageiro";
  const avatar = text(profile?.avatar_url) ?? text(user?.user_metadata?.["avatar_url"]) ?? text(user?.user_metadata?.["picture"]);
  const rating = passengerRating(profile?.average_rating, profile?.total_ratings);
  const panelTitle = panel === "privacy" ? "Política de privacidade" : entries.find(([id]) => id === panel)?.[2];
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    void App.getInfo().then(info => {
      if (active && info.version && info.build) setVersion(`Versão ${info.version} (build ${info.build})`);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  async function leave() {
    await signOut();
    await navigate({ to: "/login", replace: true });
  }

  return <main className="p89-page" data-apois-profile89="true">
    <Heading89 title="Meu Perfil" subtitle="Gerencie seus dados, preferências e segurança." />
    <div className="p89-content">
      <section className="p89-card p89-identity" aria-label="Minha conta">
        <div className="p89-identity-top">
          <PassengerProfilePhoto avatarSource={avatar} name={name} authUserId={user?.id}
            profileId={profile?.id} onSaved={refreshSession} />
          <button className="p89-contact" type="button" onClick={() => edit("name")} aria-label="Editar meus dados">
            <span data-apois-profile-value-v1="true">
              <strong>{name}</strong>
              {email && <span>{email}</span>}
              <span><Phone size={14} fill="currentColor" aria-hidden />{formatProfilePhone(profile?.phone) || "Adicionar telefone"}</span>
            </span>
            <ChevronRight size={19} aria-hidden />
          </button>
        </div>
        <div className="p89-stats">
          <div>
            <strong><Star fill="currentColor" size={21} aria-hidden />{rating === null ? "—" : rating.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 })}</strong>
            <span>{rating === null ? "Sem avaliação" : "Avaliação"}</span>
          </div>
          <Link to="/corridas">
            <strong><CarFront size={24} strokeWidth={2.5} aria-hidden /><PassengerCompletedRideCount passengerId={profile?.id ?? null} /></strong>
            <span>Corridas realizadas</span>
          </Link>
        </div>
      </section>

      <section className="p89-options" aria-label="Opções do perfil">
        {entries.map(([id, Icon, label, info]) => <button type="button" key={id}
          className="p89-card p89-row" aria-haspopup="dialog" onClick={() => id === "contact" ? edit("name") : open(id)}>
          <span className="p89-icon"><Icon size={23} aria-hidden /></span>
          <span className="p89-row-copy"><strong>{label}</strong><span>{info}</span></span>
          <ChevronRight size={19} aria-hidden />
        </button>)}
      </section>
      <div className="p89-profile-extra">
        <Support89 />
        <button type="button" className="p89-link" onClick={() => open("privacy")}>Política de privacidade</button>
        <button type="button" className="p89-link" onClick={() => void leave()}><LogOut size={18} />Sair do aplicativo</button>
        <details>
          <summary>Privacidade e exclusão de conta</summary>
          <PassengerAccountDeletion onConfirmed={leave} />
        </details>
      </div>
    </div>
    <PassengerProfileEditor field={field} profile={profile} authUserId={user?.id ?? null}
      currentEmail={user?.email ?? ""} onClose={() => edit(null)} onSaved={refreshSession} onSwitchField={edit} />
    <Dialog.Root open={panel !== null} onOpenChange={next => { if (!next) open(null); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="p89-backdrop" />
        <Dialog.Content key={panel} className="p89-sheet" aria-describedby={undefined}>
          <header>
            <Dialog.Title>{panelTitle}</Dialog.Title>
            <Dialog.Close aria-label="Fechar"><X size={22} aria-hidden /></Dialog.Close>
          </header>
          {panel === "favorites" && <FavoriteAddresses89 />}
          {panel === "comfort" && <RidePreferences89 />}
          {panel === "security" && <div className="space-y-4 text-sm leading-6">
            <p>Nunca compartilhe sua senha ou códigos de confirmação. Se você entra pelo Google, gerencie a senha na sua conta Google.</p>
            {user?.id && <PassengerProfileRecovery key={user.id} userId={user.id} />}
            <button className="p89-link" type="button" onClick={() => open("privacy")}>Política de privacidade</button>
          </div>}
          {(panel === "terms" || panel === "privacy") && <Legal89 privacy={panel === "privacy"} change={open} />}
          {panel === "about" && <div className="space-y-2 text-sm">
            <h3 className="text-lg font-bold">APOIS Corridas · Passageiro</h3>
            <p data-apois-version-contrast-v1="true" className="text-[#4B5563]">{version ?? (Capacitor.isNativePlatform() ? "Versão instalada indisponível" : "Versão web")}</p>
            <Support89 />
            <Link to="/notificacoes" className="p89-link">Ver avisos</Link>
          </div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </main>;
}
