import type { Metadata } from 'next';
import { Inter, Noto_Sans_Devanagari } from 'next/font/google';
import { Toaster } from 'sonner';
import { ThemeProvider } from '@/components/layout/theme-provider';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-inter',
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-devanagari',
});

export const metadata: Metadata = {
  title: 'Bal Batika Montessori School — Student Management System',
  description:
    'Bal Batika Montessori School (Tulsipur-6, Dang) Student Management System, configurable fee billing, Bikram Sambat ledgers, and reporting.',
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('mms_theme');var r=(t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches))?'dark':'light';document.documentElement.classList.toggle('dark',r==='dark');document.documentElement.setAttribute('data-theme',r);}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body
        className={`${inter.variable} ${notoDevanagari.variable} min-h-screen bg-[var(--background)] font-sans text-[var(--text-primary)] antialiased`}
      >
        <ThemeProvider>
          {children}
          <Toaster
            richColors
            position="top-right"
            toastOptions={{
              className:
                'border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-primary)] shadow-[var(--shadow-md)]',
            }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
