// HML-only boundary: never use a production host or follow a redirect.
export const HML_ORIGIN = "https://apois-mobile-hml-apoistecnologia-dev.apps.rm3.7wse.p1.openshiftapps.com";
export const HML_PASSENGER_STORAGE_KEY = "apois-hml-corridas-passenger-auth-v1";
export const HML_DRIVER_STORAGE_KEY = "sb-" + new URL(HML_ORIGIN).hostname.split(".")[0] + "-auth-token";
export function requireHmlOrigin(url: unknown): asserts url is string {
  if (url !== HML_ORIGIN) throw new Error("Ambiente de homologação APOIS inválido.");
}
export function createHmlAuthFetch(send: typeof fetch = fetch): typeof fetch {
  return async (input, init) => {
    const raw = input instanceof Request ? input.url : String(input);
    let target: URL;
    try { target = new URL(raw); } catch { throw new Error("Destino de rede fora da homologação APOIS."); }
    if (target.origin !== HML_ORIGIN || target.username || target.password || target.hash)
      throw new Error("Destino de rede fora da homologação APOIS.");
    return send(input, { ...init, redirect: "error", credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer" });
  };
}
