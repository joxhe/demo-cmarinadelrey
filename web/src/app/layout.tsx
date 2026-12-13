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
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
