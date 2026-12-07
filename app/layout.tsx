import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ball 60",
  description: "A magic answer ball in English and Ukrainian.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
