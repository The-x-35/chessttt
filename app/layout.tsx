import type { Metadata } from "next";
import "./globals.css";
import WalletProviderWrapper from './WalletProviderWrapper';
import '@solana/wallet-adapter-react-ui/styles.css';

export const metadata: Metadata = {
  title: "Private SOL Transfer - Dialect Blink",
  description: "Send SOL privately using PrivacyCash",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <WalletProviderWrapper>
          {children}
        </WalletProviderWrapper>
      </body>
    </html>
  );
}
