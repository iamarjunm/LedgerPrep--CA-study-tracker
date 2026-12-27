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
  title: "LedgerPrep — CA Inter & Final PYQ Study Tracker",
  description:
    "PYQ-weighted study tracker and spaced revision timetable for CA Intermediate & CA Final, calibrated to the last 10 ICAI exam attempts.",
};

const themeScript = `
(function () {
  try {
    var raw = localStorage.getItem('ca_pyq_tracker_v1');
    var parsed = raw ? JSON.parse(raw) : null;
    var t = parsed && parsed.settings ? parsed.settings.theme : 'paper';
    if (t === 'light' || t === 'system' || !t) t = 'paper';
    if (t === 'dark') t = 'graphite';
    var valid = ['paper', 'sand', 'nord', 'graphite', 'espresso'];
    if (valid.indexOf(t) === -1) t = 'paper';
    document.documentElement.dataset.theme = t;
    document.documentElement.classList.toggle('dark', t === 'graphite' || t === 'espresso');
  } catch (e) {
    document.documentElement.dataset.theme = 'paper';
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full bg-bg text-ink font-sans">
        {children}
      </body>
    </html>
  );
}
