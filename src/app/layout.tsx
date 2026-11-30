import type { Metadata } from 'next';
import { IBM_Plex_Mono, IBM_Plex_Sans, Source_Serif_4 } from 'next/font/google';
import { Toaster } from 'sonner';
import { ThemeProvider } from '@/components/layout/theme-provider';
import './globals.css';

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
});

const sourceSerif = Source_Serif_4({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'Bal Batika Montessori School — Fee & Student Register',
  description:
    'Bal Batika Montessori School (Tulsipur-6, Dang) front-desk accounting, student register, Bikram Sambat fee billing, and reporting system.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${ibmPlexSans.variable} ${sourceSerif.variable} ${ibmPlexMono.variable} min-h-screen bg-[#f6f2e9] font-sans text-[#1f2a3e] antialiased dark:bg-[#0e1626] dark:text-[#e6dfd1]`}
      >
        <ThemeProvider>
          {children}
          <Toaster
            richColors
            position="top-right"
            toastOptions={{
              className:
                'border border-[#ddd4c2] bg-[#fffdf8] text-[#18294a] shadow-md dark:border-[#2a3a59] dark:bg-[#152036] dark:text-[#f4efe4]',
            }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
