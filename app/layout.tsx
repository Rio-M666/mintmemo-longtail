import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './styles.css';

export const metadata: Metadata = {
  title: 'MintMemo · Solana Token Due Diligence',
  description: 'A cited token risk scorecard and due-diligence memo from Solana and CoinGecko.',
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
