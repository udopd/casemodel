import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'CASEMODEL — моделирование процессов',
  description:
    'Локальный редактор моделей процессов IDEF0, DFD и IDEF3 с поддержкой диаграмм FEO и деревьев узлов.',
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
