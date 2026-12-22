import type { ReactNode } from "react";
import Documento from "@/components/sitio/Documento";
import "../../globals.css";

export default function LayoutDelPanel({ children }: { children: ReactNode }) {
  return (
    <Documento idioma="es" conMarco={false}>
      {children}
    </Documento>
  );
}
