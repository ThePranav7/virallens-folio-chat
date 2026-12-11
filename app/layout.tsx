import type { Metadata } from "next";
import "@/app/globals.css";

export const metadata: Metadata = {
  title: "Folio — chat with your documents",
  description: "A private, cited workspace for the documents you rely on.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
