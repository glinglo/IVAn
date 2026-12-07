export default async function SinAcceso({ searchParams }: { searchParams: Promise<{ salida?: string; caducado?: string }> }) {
  const { salida: salidaRaw, caducado: caducadoRaw } = await searchParams;
  const salida = salidaRaw === "1";
  const caducado = caducadoRaw === "1";
  return (
    <main className="max-w-sm mx-auto mt-[20vh] px-6 text-center leading-relaxed">
      <h1 className="text-title">{salida ? "Has cerrado sesión" : caducado ? "Enlace caducado" : "IVAn"}</h1>
      <p className="text-body mt-2">
        {caducado ? (
          <>
            El enlace ha caducado. Escribe{" "}
            <code className="bg-secondary rounded-control px-1.5 py-0.5">/panel</code> a IVAn (o vuelve a
            preguntarle) para tener uno nuevo.
          </>
        ) : (
          <>
            Para entrar, escribe{" "}
            <code className="bg-secondary rounded-control px-1.5 py-0.5">/panel</code> a IVAn en Telegram y abre el enlace
            que te mande.
          </>
        )}
      </p>
    </main>
  );
}
