import type { Metadata } from "next";
import "./globals.css";
import { BRAND } from "@/components/dashboard/brand";

export const metadata: Metadata = {
  title: BRAND.title,
  description: BRAND.description,
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" /><script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('ef-theme');if(t)document.documentElement.dataset.theme=t}catch(e){}" }} /></head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
