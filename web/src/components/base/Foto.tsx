// Las fotos están en public/fotos en varios anchos (nombre-480.webp, -800, -1366)
// para que el celular baje la más liviana. Como la página es estática, no hay
// optimizador de imágenes: para cambiar una foto se reemplazan sus archivos.
const FOTOS = {
  portada: { ancho: 1366, alto: 576, anchos: [480, 800, 1366] },
  terraza: { ancho: 1366, alto: 814, anchos: [480, 800, 1366] },
  sala: { ancho: 1366, alto: 884, anchos: [480, 800, 1366] },
  "cuarto-zigzag": { ancho: 1366, alto: 979, anchos: [480, 800, 1366] },
  "cuarto-dia": { ancho: 1366, alto: 910, anchos: [480, 800, 1366] },
  "cuarto-rojo": { ancho: 1366, alto: 885, anchos: [480, 800, 1366] },
  cocina: { ancho: 1366, alto: 885, anchos: [480, 800, 1366] },
  asoleadoras: { ancho: 598, alto: 599, anchos: [480, 598] },
  fachada: { ancho: 1366, alto: 910, anchos: [480, 800, 1366] },
  "terraza-mar": { ancho: 1366, alto: 774, anchos: [480, 800, 1366] },
  "la-marta": { ancho: 1366, alto: 440, anchos: [480, 800, 1366] },
};

export default function Foto({
  nombre,
  alt,
  sizes = "(width >= 760px) 50vw, 100vw",
  enfoque,
  urgente = false,
  className,
}: {
  nombre: keyof typeof FOTOS;
  alt: string;
  /** Qué tan ancha se ve, para que el navegador escoja el archivo. */
  sizes?: string;
  /** Qué parte se ve cuando se recorta (object-position). */
  enfoque?: string;
  /** Solo para la foto que se ve al abrir la página. */
  urgente?: boolean;
  className?: string;
}) {
  const { ancho, alto, anchos } = FOTOS[nombre];
  return (
    // eslint-disable-next-line @next/next/no-img-element -- ver arriba: sin servidor, next/image no hace nada más.
    <img
      src={`/fotos/${nombre}-${ancho}.webp`}
      srcSet={anchos.map((a) => `/fotos/${nombre}-${a}.webp ${a}w`).join(", ")}
      sizes={sizes}
      width={ancho}
      height={alto}
      alt={alt}
      loading={urgente ? "eager" : "lazy"}
      fetchPriority={urgente ? "high" : undefined}
      decoding="async"
      className={className}
      style={enfoque ? { objectPosition: enfoque } : undefined}
    />
  );
}
