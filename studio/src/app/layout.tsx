import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Synth Studio',
  description: 'Eine DAW für die synthetischen Instrumente',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className="dark">
      <body className="font-sans text-xs antialiased">{children}</body>
    </html>
  );
}
