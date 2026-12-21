// Final Passenger-only presentation, after the BHO1188 Pix and BHO1186 ride overlays.
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { history89, notices89 } from './passenger-secondary89.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const route = name => `routes/_authenticated.${name}.tsx`;
function read(path) {
  const s = lstatSync(path);
  assert.ok(s.isFile() && s.nlink === 1 && s.size < 4 * 1024 * 1024 && realpathSync(path) === path);
  return readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
}

function once(text, anchor) {
  const i = text.indexOf(anchor);
  assert.ok(i !== -1 && i === text.lastIndexOf(anchor), 'BHO1189_DRIFT ' + anchor.slice(0, 56));
  return i;
}

function apply(text, ...edits) {
  for (const [first, replacement, last = first] of edits) {
    const start = once(text, first), end = once(text, last);
    assert.ok(end >= start, 'BHO1189_ORDER');
    text = text.slice(0, start) + replacement + text.slice(end + last.length);
  }
  return text;
}

// Reuse the actual versioned terms and phone formatter. Update the two obsolete
// references in the displayed draft; don't change its legal status or accept it.
function profileContent(source) {
  const body = source.slice(once(source, 'function formatProfilePhone('), once(source, 'import { useEffect as useProfileVersionEffect }'));
  return apply(body,
    ['Pix eletrônico, cartão e carteira históricos', 'Registros históricos de Pix eletrônico, cartão e outros métodos'],
    ['a carteira e novas solicitações poderão ficar bloqueadas', 'novas solicitações poderão ficar bloqueadas'],
  ) + `export { formatProfilePhone, hmlTermsSections, hmlPrivacySections, HML_LEGAL_UPDATED_AT, HML_TERMS_VERSION, HML_PRIVACY_VERSION };\n`;
}

function photo89(source) {
  return apply(source,
    ['  avatarSource?:', '  previewOnly?: boolean;\n  avatarSource?:'],
    ['Photo({ avatarSource,', 'Photo({ previewOnly, avatarSource,'],
    ['  return (\n    <div data-apois-passenger-profile-photo-qa216', `  if (previewOnly) return imageUrl
    ? <img src={imageUrl} alt="" onError={() => setImageUrl(null)} className="h-full w-full object-cover" />
    : <span className="grid h-full w-full place-items-center bg-[#FFF0F1] text-sm font-extrabold text-[#E51B23]">{name.charAt(0).toUpperCase()}</span>;

  return (
    <div data-apois-passenger-profile-photo-qa216`],
    ['<p className="text-xs font-semibold text-[#626B78]">{uploading ?', '<p role="status" className="sr-only">{uploading ?'],
  );
}

function home89(source) {
  return apply(source,
    ['AlertCircle, Bell } from "lucide-react";', `AlertCircle } from "lucide-react";
import { Notices89 } from "@/components/PassengerChrome89";
import { PassengerProfilePhoto } from "@/components/profile/PassengerProfilePhoto";`],
    ['  const [avatarFailed, setAvatarFailed] = useState(false);',
     `  const homeAvatar = profile?.avatar_url || readString(demandUser?.user_metadata?.["avatar_url"], "") || readString(demandUser?.user_metadata?.["picture"], "");`],
    ['        <div className="flex items-center gap-2">',
     `        <div className="p89-home-actions flex items-center gap-2">
          <Notices89 />`, '            <Bell size={21} />\n          </button>'],
    ['            {profile?.avatar_url && !avatarFailed ?',
     `            <PassengerProfilePhoto previewOnly avatarSource={homeAvatar} key={demandUser?.id}
              name={profile?.name || profile?.full_name || "Passageiro"} onSaved={async () => {}} />`,
     '{readString(profile?.full_name || profile?.name, "P")[0]}</span>}'],
    ['className="rounded-[20px] border border-[#E2E4E8] bg-white px-3"', 'className="p89-stops"'],
    ['<div data-apois-qa217-nearby-label="true"', '<div hidden={!location} data-apois-qa217-nearby-label="true"'],
    ['absolute right-4 top-[38%] z-30', 'p89-recenter absolute right-4 z-30'],
    ['bg-[#E6E8EB] text-[#9AA0A8]', 'bg-[#ECEEF1] text-[#5D626C]'],
  );
}

function checkout89(source) {
  return apply(source,
    ['import type { RideComfortPreferences } from "@/types/rides/ride-request";',
     'import { useRideComfort89 } from "@/components/profile/PassengerPreferences89";'],
    ['// APOIS_RIDE_COMFORT_PREFS_V1: selections reset on each review mount.',
     '// APOIS_RIDE_COMFORT_PREFS_V1: start with explicitly saved preferences; overrides are per ride.\n  const [comfort,setComfort]=useRideComfort89(user967?.id);',
     'const [comfort,setComfort]=useState<RideComfortPreferences>({conversation:"no_preference",music:"no_preference",air_conditioning:"no_preference"});'],
    ['wallet: "Carteira APOIS"', 'wallet: "Pagamento legado"'],
    ['Carteira Bloqueada', 'Solicitações bloqueadas'],
    ['{wallet?.blockedReason || "Existe uma pendência na sua carteira. Regularize para solicitar uma corrida."}',
     `{wallet?.passengerId === profile967?.id && wallet?.blockedReason && !/carteira|saldo|wallet/i.test(wallet.blockedReason)
                    ? wallet.blockedReason : "Confira as pendências da conta antes de solicitar uma corrida."}
                <button type="button" className="p89-link" onClick={() => navigate({ to: "/pagamentos" })}>Ver Meus Pagamentos</button>`],
    ['Regularize sua carteira', 'Regularize sua conta'],
  );
}

function selector89(source) {
  // Only presentation changes. Keep the server catalog, refresh, user choice,
  // quote guards, financial subscriptions and confirmation flow untouched.
  return apply(source,
    ['import { useWallet } from "@/hooks/use-wallet";', 'import { availableMethods89 } from "@/lib/passenger-payments89";'],
    ['import { PRICING_CONFIG } from "@/services/pricing/pricing-config";\n', ''],
    ['  const { wallet } = useWallet();\n\n  const current = methods.find', '  const current = availableMethods89(methods).find'],
    ['            {selectedMethod === "wallet" && wallet && (', '', '              </span>\n            )}'],
    ['  const { wallet } = useWallet();\n\n  if (!isOpen)', '  if (!isOpen)'],
    ['{methods.map((method) => {',
     `{!isLoading && !availableMethods89(methods).length && <p role="status">Nenhuma forma disponível agora.</p>}
          {!isLoading && availableMethods89(methods).map((method) => {`],
    ['            const isWallet = method.code === "wallet";\n', ''],
    [' || (isWallet && (!wallet || wallet.status !== "active"))', ''],
    ['                    {isWallet && wallet && (', '', '                      </p>\n                    )}'],
  );
}

const sources = [
  ['PassengerChrome89.tsx', 'components'],
  ['passenger-tabs89.css', 'components'],
  ['PassengerPayments89.tsx', 'components'],
  ['passenger-payments89.ts', 'lib'],
  ['PassengerProfile89.tsx', 'components/profile'],
  ['PassengerPreferences89.tsx', 'components/profile'],
];

const edits = {
  'components/BottomNavigation.tsx': source => {
    once(source, 'export const BottomNavigation');
    once(source, 'data-apois-bottom-nav-v1');
    return 'export { BottomNavigation } from "./PassengerChrome89";\n';
  },
  'components/profile/PassengerProfilePhoto.tsx': photo89,
  'components/profile/PassengerCompletedRideCount.tsx': source => apply(source,
    ['{count === null ? "— corridas" : `${count} ${count === 1 ? "corrida" : "corridas"}`}', '{count ?? "—"}'],
    ['!Number.isSafeInteger(total)', '!Number.isSafeInteger(total) || total < 0']),
  'components/payments/PaymentMethodSelector.tsx': selector89,
  [route('perfil')]: source => {
    once(source, 'component: PerfilPage,');
    return `import { createFileRoute } from "@tanstack/react-router";
import { PassengerProfile89 } from "@/components/profile/PassengerProfile89";
export const Route = createFileRoute("/_authenticated/perfil")({ component: PassengerProfile89 });\n`;
  },
  [route('carteira')]: source => {
    once(source, 'component: CarteiraPage,');
    // Existing bookmarks must not break. No balance, queries or legacy UI mount here.
    return `import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/carteira")({
  beforeLoad: () => { throw redirect({ to: "/pagamentos", replace: true }); },
});\n`;
  },
  'services/push/push-events.ts': source => apply(source,
    ['  "/carteira",', '  "/pagamentos",'],
    ['return { path: "/carteira" };', 'return { path: "/pagamentos" };'],
    ['if (ALLOWED_STATIC_ROUTES.has(candidate))', 'if (candidate === "/carteira") return "/pagamentos";\n  if (ALLOWED_STATIC_ROUTES.has(candidate))']),
  [route('inicio')]: home89,
  [route('corridas')]: history89,
  [route('notificacoes')]: notices89,
  [route('revisar-solicitacao')]: checkout89,
  [route('corrida.$rideId')]: source => apply(source, ['wallet: "Carteira APOIS"', 'wallet: "Pagamento legado"']),
  'components/rides/active/ApoisTripInProgressPremium.tsx': source => apply(source, ['wallet:"Carteira APOIS"', 'wallet:"Pagamento legado"']),
};

export function profileChanges(dir, prior = new Map()) {
  const root = resolve(dir);
  assert.equal(realpathSync(root), root);
  assert.equal(basename(root), 'corridas');
  assert.equal(basename(dirname(root)), '.work');
  const get = file => prior.get(file) ?? read(join(root, 'src', file));
  assert.match(get(route('corrida.$rideId')), /<PassengerPix88\b/);
  assert.match(get('hooks/use-payment-methods.tsx'), /refreshMethods/);
  const changes = Object.entries(edits).map(([file, change]) => {
    const before = get(file);
    const after = change(before);
    assert.notEqual(after, before, file);
    return { file, path: join(root, 'src', file), after, create: false };
  });
  const create = (file, after) => {
    const path = join(root, 'src', file);
    assert.equal(realpathSync(dirname(path)), dirname(path));
    assert.ok(!existsSync(path) && !prior.has(file), 'BHO1189_TARGET_EXISTS');
    changes.push({ file, path, after, create: true });
  };
  create('lib/passenger-profile-content89.ts', profileContent(get(route('perfil'))));
  create(route('pagamentos'), `import { createFileRoute } from "@tanstack/react-router";
import { PassengerPayments89 } from "@/components/PassengerPayments89";
export const Route = createFileRoute("/_authenticated/pagamentos")({ component: PassengerPayments89 });
`);
  for (const [file, dest] of sources) create(`${dest}/${file}`, read(join(here, file)));
  return changes;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 3);
  const root = resolve(process.argv[2]);
  const changes = profileChanges(root);
  // Vite also generates the tree, but the recipe checks TS first. Use the
  // exact generator already installed by its TanStack plugin, never a global CLI.
  const require = createRequire(join(root, 'package.json'));
  const { Generator, getConfig } = createRequire(require.resolve('@tanstack/router-plugin/vite'))('@tanstack/router-generator');
  const tree = join(root, 'src', 'routeTree.gen.ts');
  read(tree);
  for (const { path, after, create } of changes) writeFileSync(path, after, { flag: create ? 'wx' : 'w' });
  const config = getConfig({ routesDirectory: './src/routes', generatedRouteTree: './src/routeTree.gen.ts' }, root);
  await new Generator({ config, root }).run();
  const routes = read(tree);
  for (const name of ['inicio', 'perfil', 'pagamentos', 'corridas', 'notificacoes', 'carteira', 'corrida/$rideId']) {
    assert.ok(routes.includes('/_authenticated/' + name), 'BHO1189_MISSING_ROUTE ' + name);
  }
  console.log('BHO1189_PASSENGER_TABS_BOUND', changes.length);
}
