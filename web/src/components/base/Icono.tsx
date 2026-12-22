// Los dibujos de la página: líneas de 24 × 24 que toman el color del texto.
const TRAZOS = {
  chulo: "M5 12.5l4.5 4.5L19 7.5",
  equis: "M6 6l12 12M18 6L6 18",
  menos: "M6 12h12",
  mas: "M12 5v14M5 12h14",
  alerta: "M12 6v7M12 17.5v.1",
  reloj: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5.5l3.5 2",
  lapiz: "M4 20l1-5L16 4l4 4L9 19z",
  informacion: "M12 21.5a9.5 9.5 0 1 0 0-19 9.5 9.5 0 0 0 0 19zM12 11v6M12 7.5v.1",
  error: "M12 21.5a9.5 9.5 0 1 0 0-19 9.5 9.5 0 0 0 0 19zM12 7v6M12 16.5v.1",
  lupa: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L21 21",
  calendario: "M6.5 5h11A2.5 2.5 0 0 1 20 7.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18.5v-11A2.5 2.5 0 0 1 6.5 5zM4 10h16M8 3v4M16 3v4",
  casa: "M3 11l9-7 9 7M6 9.5V20h12V9.5M10 20v-5h4v5",
  cama: "M3 18V7M3 14h18v4M21 14v-1a4 4 0 0 0-4-4h-6v5M7 11.5h.01",
  aire: "M3 5h18v7H3zM7 9h10M7 16c0 2-1 2-1 4M12 16v4M17 16c0 2 1 2 1 4",
  personas:
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 3.5a4 4 0 0 1 0 7.5M18 14.3a5 5 0 0 1 4 4.7v2",
  piscina:
    "M3 15c2 0 2 1.5 4.5 1.5S10 15 12 15s2 1.5 4.5 1.5S19 15 21 15M3 19.5c2 0 2 1.5 4.5 1.5s2.5-1.5 4.5-1.5 2 1.5 4.5 1.5 2.5-1.5 4.5-1.5M8 13V5.5a2 2 0 0 1 4 0M16 13V5.5",
  menu: "M3 6h18M3 12h18M3 18h18",
  chat: "M4 5h16v11H11l-5 4v-4H4z",
  olas: "M2 7q2.5-2 5 0t5 0t5 0t5 0M2 12q2.5-2 5 0t5 0t5 0t5 0M2 17q2.5-2 5 0t5 0t5 0t5 0",
  tarjeta: "M3 6h18v12H3zM3 10h18M7 14.5h3",
  pin: "M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  avion:
    "M12 2.5c.8 0 1.3 1 1.3 2.2V9l7.2 4.2v1.9l-7.2-2.2v4.6l2.2 1.7V21L12 20l-3.5 1v-1.8l2.2-1.7v-4.6l-7.2 2.2v-1.9L10.7 9V4.7c0-1.2.5-2.2 1.3-2.2z",
  bajar: "M12 4v11M7 11l5 5 5-5M5 20h14",
} as const;

export type NombreIcono = keyof typeof TRAZOS;

export default function Icono({
  nombre,
  grosor = 2.2,
  tamano = 24,
}: {
  nombre: NombreIcono;
  grosor?: number;
  tamano?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={tamano}
      height={tamano}
      fill="none"
      stroke="currentColor"
      strokeWidth={grosor}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={TRAZOS[nombre]} />
    </svg>
  );
}
