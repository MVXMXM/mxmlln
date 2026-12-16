import type { Metadata, Viewport } from "next";
import { Archivo, Homemade_Apple } from "next/font/google";
import { pageLoadFlagsHeadScript } from "./(folio)/page-load-flags";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  weight: ["100", "200", "300", "400", "500", "600", "700", "800", "900"],
  variable: "--font-archivo",
  display: "swap",
});

const homemadeApple = Homemade_Apple({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-homemade-apple",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Interaction Sketchbook - Maximillian Piras",
  description: "Interaction Sketchbook — a collection of interactive experiments exploring the intersection of AI and user experience design.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${homemadeApple.variable}`}
      // Head script adds folio-visit before paint. Without this, hydration
      // rebuilds <html> and the dock drop-and-rise plays on the next folio page.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: pageLoadFlagsHeadScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
