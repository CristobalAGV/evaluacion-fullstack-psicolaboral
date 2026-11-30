import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

// Sólo código público y bundle; nunca abre .env ni imprime coincidencias.
const raiz = new URL("../../../frontend/", import.meta.url);
async function revisar(dir, esFuente) {
  for (const entrada of await readdir(dir, { withFileTypes: true })) {
    if (["pruebas", "node_modules", ".tmp", "coverage"].includes(entrada.name)) continue;
    const url = new URL(entrada.name + (entrada.isDirectory() ? "/" : ""), dir);
    if (entrada.isDirectory()) { await revisar(url, esFuente); continue; }
    if (!/\.(js|jsx|css|html)$/.test(entrada.name)) continue;
    const texto = await readFile(url, "utf8");
    if (/AIza[\w-]{30,}|gsk_[a-zA-Z0-9]{20,}|CLAVE_FICTICIA_CANARIO_IA_EA3|CLAVE_FICTICIA_CANARIO_GROQ_EA3|GROQ_API_KEY|GEMINI_API_KEY|x-goog-api-key|generativelanguage\.googleapis\.com|api\.groq\.com/.test(texto) ||
        (esFuente && /import\.meta\.env\.(VITE_)?(GEMINI|GROQ)/.test(texto))) {
      throw new Error(`Referencia de proveedor o canario en archivo público: ${fileURLToPath(url)}`);
    }
  }
}
await revisar(new URL("src/", raiz), true);
await revisar(new URL("dist/", raiz), false);
console.log("Código frontend y bundle sin credenciales Gemini/Groq, cabecera del proveedor ni canarios ficticios.");
