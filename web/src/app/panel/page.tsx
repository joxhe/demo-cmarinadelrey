import type { Metadata } from "next";
import Panel from "@/components/panel/Panel";

export const metadata: Metadata = {
  title: "Panel · Cabañas Marina del Rey",
};

// El panel del anfitrión. La página es pública, pero no trae ningún dato: todo
// se lo pide a la API, que solo contesta con una sesión válida.
export default function PaginaPanel() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
      <Panel />
    </main>
  );
}
