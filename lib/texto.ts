// Pequeñas funciones de texto para mostrar en el panel y en el bot.

const FORMAS_JURIDICAS = /(?:,|\s)+(PBC|Inc\.?|Ltd\.?|LLC|S\.?R\.?O\.?|Oy|S\.?L\.?U?\.?|S\.?A\.?|B\.?V\.?|GmbH|Corp\.?|PLC)\.?\s*$/i;

/** Quita la forma jurídica del final del nombre de un proveedor: "Anthropic, PBC" → "Anthropic".
 * Si el nombre acaba en un paréntesis, devuelve lo de dentro: "Anysphere, Inc. (Cursor)" → "Cursor". */
export function nombreCorto(proveedor: string): string {
  const t = proveedor.trim();
  const parentesis = /\(([^()]+)\)\s*$/.exec(t);
  if (parentesis) return parentesis[1].trim();
  const s = t.replace(FORMAS_JURIDICAS, "").trim();
  return s || t;
}

/** Iniciales para un `Avatar`: "Zapflow Oy" → "ZO", "Cursor" → "CU". */
export function iniciales(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/).filter(Boolean);
  if (palabras.length >= 2) return (palabras[0][0] + palabras[1][0]).toUpperCase();
  return nombre.trim().slice(0, 2).toUpperCase();
}

/**
 * Convierte el markdown mínimo que puede usar el agente (negrita y código) al HTML que acepta
 * Telegram con parse_mode "HTML", escapando el resto. Un `**` sin cerrar no se interpreta: se
 * queda literal, pasado por el mismo escapado que el resto del texto. Quita los `#` de inicio de
 * línea (el agente no usa títulos en Telegram).
 */
export function aHtmlTelegram(texto: string): string {
  const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const sinTitulos = texto.replace(/^#+[ \t]*/gm, "");
  return sinTitulos
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
    .map((parte) => {
      if (parte.startsWith("**") && parte.endsWith("**") && parte.length > 4) return `<b>${escapar(parte.slice(2, -2))}</b>`;
      if (parte.startsWith("`") && parte.endsWith("`") && parte.length > 2) return `<code>${escapar(parte.slice(1, -1))}</code>`;
      return escapar(parte);
    })
    .join("");
}
