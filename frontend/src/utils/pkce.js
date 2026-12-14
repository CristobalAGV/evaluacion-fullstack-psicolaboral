// PKCE (RFC 7636) para el flujo de código de autorización de OpenID Connect.
const CLAVE = "entra-pkce";

const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const aleatorio = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

export async function desafioDe(verificador) {
  const resumen = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verificador));
  return base64url(new Uint8Array(resumen));
}

// Genera verificador y state, los guarda en sessionStorage (solo esta pestaña) y devuelve el desafío.
export async function iniciarPkce() {
  const verificador = aleatorio();
  const state = aleatorio();
  sessionStorage.setItem(CLAVE, JSON.stringify({ verificador, state }));
  return { codeChallenge: await desafioDe(verificador), state };
}

// Devuelve el verificador si el state coincide, y lo borra: cada intento se usa una sola vez.
export function consumirPkce(state) {
  const guardado = JSON.parse(sessionStorage.getItem(CLAVE) || "null");
  sessionStorage.removeItem(CLAVE);
  return guardado && state && guardado.state === state ? guardado.verificador : null;
}
