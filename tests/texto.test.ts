import { describe, expect, it } from "vitest";
import { aHtmlTelegram, iniciales, nombreCorto } from "../lib/texto";

describe("nombreCorto", () => {
  it("quita la forma jurídica del final", () => {
    expect(nombreCorto("Anthropic, PBC")).toBe("Anthropic");
    expect(nombreCorto("Cursor Inc.")).toBe("Cursor");
    expect(nombreCorto("Replit, Inc.")).toBe("Replit");
    expect(nombreCorto("Framer B.V.")).toBe("Framer");
    expect(nombreCorto("Empresa SL")).toBe("Empresa");
  });

  it("deja igual un nombre sin forma jurídica", () => {
    expect(nombreCorto("Fly.io")).toBe("Fly.io");
    expect(nombreCorto("Cloudflare")).toBe("Cloudflare");
  });

  it("si acaba en un paréntesis, devuelve lo de dentro", () => {
    expect(nombreCorto("Anysphere, Inc. (Cursor)")).toBe("Cursor");
  });
});

describe("iniciales", () => {
  it("dos palabras: la primera letra de cada una", () => {
    expect(iniciales("Zapflow Oy")).toBe("ZO");
  });

  it("una sola palabra: las dos primeras letras", () => {
    expect(iniciales("Cursor")).toBe("CU");
  });
});

describe("aHtmlTelegram", () => {
  it("negrita: ** se convierte en <b>", () => {
    expect(aHtmlTelegram("Hola **mundo**")).toBe("Hola <b>mundo</b>");
  });

  it("código: ` se convierte en <code>", () => {
    expect(aHtmlTelegram("usa `npm test`")).toBe("usa <code>npm test</code>");
  });

  it("escapa < y & en el texto", () => {
    expect(aHtmlTelegram("5 < 10 & sube")).toBe("5 &lt; 10 &amp; sube");
  });

  it("escapa < y & dentro de la negrita y el código", () => {
    expect(aHtmlTelegram("**a < b**")).toBe("<b>a &lt; b</b>");
    expect(aHtmlTelegram("`a & b`")).toBe("<code>a &amp; b</code>");
  });

  it("un ** sin cerrar queda literal, escapado como el resto", () => {
    expect(aHtmlTelegram("esto **no cierra")).toBe("esto **no cierra");
    expect(aHtmlTelegram("esto **no cierra & tampoco")).toBe("esto **no cierra &amp; tampoco");
  });

  it("quita los # de inicio de línea", () => {
    expect(aHtmlTelegram("# Título\nresto")).toBe("Título\nresto");
  });
});
