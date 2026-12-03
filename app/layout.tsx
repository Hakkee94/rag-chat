import type {Metadata} from "next";
import type {ReactNode} from "react";
import "@fontsource-variable/inter";
import "./globals.css";
import {THEME_SCRIPT} from "@/lib/theme";

export const metadata: Metadata = {
  title: "RAG Chat — база знаний с AI",
  description:
    "Загрузите документы и задавайте вопросы: поиск по смыслу и ответы модели со ссылками на источники.",
  applicationName: "RAG Chat",
};

export default function RootLayout({children}: {children: ReactNode}) {
  return (
    <html lang="ru" data-theme="light" className="h-full" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{__html: THEME_SCRIPT}} />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
