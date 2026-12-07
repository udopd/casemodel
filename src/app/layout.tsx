import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'CASEMODEL — AllFusion Process Modeler (BPwin Web)',
  description:
    'Local-first web clone of CA AllFusion Process Modeler (BPwin) for IDEF0, DFD, IDEF3 (PFDD/OSTN), FEO, and Node Tree process modeling.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
