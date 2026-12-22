import type { ReactNode } from "react";
import Documento from "@/components/sitio/Documento";
import "../globals.css";

export default function EnEspanol({ children }: { children: ReactNode }) {
  return <Documento idioma="es">{children}</Documento>;
}
