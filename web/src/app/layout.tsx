import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Cabañas Marina del Rey · Demo",
  description: "Demo del sistema de reservas de Cabañas Marina del Rey, en Coveñas.",
  // Es una demo: que no aparezca en Google.
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: extensiones como Dark Reader le agregan atributos
    // a <html> antes de que cargue React. Solo afecta los atributos de esta etiqueta.
    <html
      suppressHydrationWarning
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <div className="bg-amber-400 px-4 py-2 text-center text-sm font-medium text-amber-950">
          Demo: las cabañas, las reservas y los pagos son de prueba.
        </div>
        {children}
      </body>
    </html>
  );
}
