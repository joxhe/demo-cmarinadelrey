import Panel from "@/components/panel/Panel";
import { metadatosPrivados } from "@/lib/paginas";

export const metadata = metadatosPrivados("Panel");

// El panel del anfitrión. La página es pública, pero no trae ningún dato: todo
// se lo pide a la API, que solo contesta con una sesión válida.
export default function PaginaPanel() {
  return (
    <main id="contenido" className="flex flex-1 flex-col">
      <Panel />
    </main>
  );
}
