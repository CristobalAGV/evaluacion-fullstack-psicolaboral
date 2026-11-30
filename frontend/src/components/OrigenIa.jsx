// El contrato existente guarda el modelo. Reconocer sólo los modelos soportados;
// la etiqueta describe la procedencia informada y no acredita una llamada remota.
export default function OrigenIa({ modelo, acreditado }) {
  let texto;
  if (acreditado === false && modelo) texto = `Modelo informado: ${modelo} · procedencia no acreditada`;
  else if (modelo?.startsWith("simulador-")) texto = "Simulación local · sin generación real de IA";
  else if (["openai/gpt-oss-20b", "openai/gpt-oss-120b"].includes(modelo)) texto = `Generado por Groq · ${modelo}`;
  else if (modelo?.startsWith("gemini-")) texto = `Generado por Gemini · ${modelo}`;
  else if (modelo) texto = `Modelo: ${modelo}`;
  return texto ? <p className="small text-secondary mb-2">{texto}</p> : null;
}
