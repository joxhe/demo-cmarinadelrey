import type { ReactNode } from "react";
import Documento from "@/components/sitio/Documento";
import "../../globals.css";

export default function EnIngles({ children }: { children: ReactNode }) {
  return <Documento idioma="en">{children}</Documento>;
}
