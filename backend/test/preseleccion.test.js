import assert from "node:assert/strict";
import { test } from "node:test";
import { antecedentesPermitidos, calcularPreseleccion, validarCamposPreseleccion } from "../src/utils/preseleccion.js";

const oferta = {
  requisitosEstructurados: {
    nivelEstudios: "tecnico", carreras: ["Administración"], experienciaAnios: 1,
    conocimientos: ["Excel intermedio"], certificaciones: ["Seguridad"], licencia: true,
    disponibilidad: true, modalidades: ["híbrida"],
  },
  requisitosDeseables: { conocimientos: ["SAP"], industrias: ["Acuícola"] },
};
const declarados = {
  nivelEstudios: "profesional", carrera: "administracion", experienciaAnios: 2,
  conocimientos: [" EXCEL   INTERMEDIO "], certificaciones: ["Seguridad"], licencia: true,
  disponibilidad: true, modalidades: ["híbrida", "remota"],
};

test("cumple los excluyentes, normaliza texto y puntúa deseables por separado", () => {
  const resultado = calcularPreseleccion(oferta, declarados);
  assert.equal(resultado.estadoPreseleccion, "cumple");
  assert.equal(resultado.porcentajeCoincidencia, 80);
  assert.deepEqual(resultado.requisitosSinInformacion, ["Experiencia en industria: Acuícola"]);
  assert.equal(calcularPreseleccion(oferta, { ...declarados, industrias: ["acuicola"] }).porcentajeCoincidencia, 90);
  assert.deepEqual(resultado.requisitosAplicados.excluyentes, oferta.requisitosEstructurados);
});

test("un incumplimiento de estudios o experiencia tiene prioridad sobre información incompleta", () => {
  for (const cambio of [{ nivelEstudios: "media" }, { experienciaAnios: 0 }]) {
    const resultado = calcularPreseleccion(oferta, { ...declarados, licencia: undefined, ...cambio });
    assert.equal(resultado.estadoPreseleccion, "no_cumple");
    assert.equal(resultado.porcentajeCoincidencia, 60);
    assert.ok(resultado.requisitosSinInformacion.includes("Licencia de conducir"));
  }
  assert.equal(calcularPreseleccion(oferta, { ...declarados, licencia: false }).estadoPreseleccion, "no_cumple");
});

test("la experiencia mínima usa singular solo para 1 año", () => {
  const requisito = (experienciaAnios) => calcularPreseleccion({ requisitosEstructurados: { experienciaAnios } }, {})
    .requisitosSinInformacion[0];
  assert.equal(requisito(1), "Experiencia mínima: 1 año");
  assert.equal(requisito(2), "Experiencia mínima: 2 años");
  assert.equal(requisito(0), "Experiencia mínima: 0 años");
});

test("nivel de estudios y modalidades se muestran con su etiqueta legible, no con el código", () => {
  const requisitos = (requisitosEstructurados) => calcularPreseleccion({ requisitosEstructurados }, {}).requisitosSinInformacion;
  assert.deepEqual(["media", "tecnico", "profesional", "postgrado"].map((nivelEstudios) => requisitos({ nivelEstudios })[0]), [
    "Nivel mínimo de estudios: Educación media", "Nivel mínimo de estudios: Técnico",
    "Nivel mínimo de estudios: Profesional", "Nivel mínimo de estudios: Postgrado",
  ]);
  assert.deepEqual(requisitos({ modalidades: ["presencial", "híbrida", "remota"] }),
    ["Modalidad aceptada: Presencial o Híbrida o Remota"]);
  assert.deepEqual(requisitos({ licencia: true, disponibilidad: true }), ["Licencia de conducir", "Disponibilidad para el cargo"]);
});

test("la comparación sigue usando los códigos aunque el texto muestre la etiqueta", () => {
  const oferta = { requisitosEstructurados: { nivelEstudios: "tecnico", modalidades: ["híbrida"] } };
  assert.equal(calcularPreseleccion(oferta, { nivelEstudios: "profesional", modalidades: ["híbrida"] }).estadoPreseleccion, "cumple");
  const resultado = calcularPreseleccion(oferta, { nivelEstudios: "media", modalidades: ["remota"] });
  assert.deepEqual(resultado.requisitosNoCumplidos, ["Nivel mínimo de estudios: Técnico", "Modalidad aceptada: Híbrida"]);
});

test("la ausencia de un dato excluyente pide revisión y un deseable ausente no descarta", () => {
  assert.equal(calcularPreseleccion(oferta, {}).estadoPreseleccion, "revision");
  assert.equal(calcularPreseleccion({ requisitosDeseables: { industrias: ["Acuícola"] } }, {}).estadoPreseleccion, "cumple");
  assert.equal(calcularPreseleccion({}, declarados), null);
});

test("solo acepta antecedentes laborales, conserva respuestas negativas y rechaza tipos inválidos", () => {
  const datos = validarCamposPreseleccion({
    edad: 22, sexo: "X", nacionalidad: "Z", religion: "Y", estadoCivil: "Z",
    licencia: false, experienciaAnios: 0, certificaciones: [], conocimientos: [" Excel ", "Éxcel"],
  }, antecedentesPermitidos);
  assert.deepEqual(datos, { licencia: false, experienciaAnios: 0, certificaciones: [], conocimientos: ["Éxcel"] });
  assert.throws(() => validarCamposPreseleccion([], antecedentesPermitidos), /inválidos/);
  assert.throws(() => validarCamposPreseleccion({ experienciaAnios: "1" }, antecedentesPermitidos), /experienciaAnios/);
  assert.throws(() => validarCamposPreseleccion({ modalidades: ["otra"] }, antecedentesPermitidos), /modalidades/);
});
