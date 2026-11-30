'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Mail, AlertCircle, ShieldCheck } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SchoolCrest } from '@/components/ui/school-crest';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr) {
        setError(authErr.message);
        return;
      }
      router.push('/');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6f2e9] p-4 sm:p-8 dark:bg-[#0e1626]">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-[#c5b9a2] bg-[#fffdf8] shadow-sheet lg:grid-cols-12 dark:border-[#2a3a59] dark:bg-[#152036]">
        {/* Left Deep Indigo Masthead Panel */}
        <div className="flex flex-col justify-between bg-[#18294a] p-6 sm:p-8 text-[#f6f2e9] lg:col-span-5 dark:bg-[#0b1220]">
          <div>
            <SchoolCrest size="md" />
            <h1 className="font-display mt-4 text-2xl font-semibold leading-snug tracking-tight text-[#fffdf8]">
              Bal Batika Montessori School
            </h1>
            <p className="mt-1.5 text-sm text-[#d5def0]">
              Tulsipur-6, Dang • Learn • Grow • Excel
            </p>
            <div className="mt-4 border-t border-white/15 pt-4 text-xs leading-relaxed text-[#c7d2e5]">
              Front-desk student register, Bikram Sambat monthly billing, advance credit accounting, and official school receipt desk.
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-white/15 pt-3.5 text-xs text-[#c7d2e5]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#e7c986]" />
              Authorized Staff Only
            </span>
            <span className="rounded border border-[#e7c986]/50 px-2 py-0.5 font-mono text-[11px] text-[#e7c986]">
              MMS Desk
            </span>
          </div>
        </div>

        {/* Right Counter Sign-In Sheet */}
        <div className="flex flex-col justify-center p-6 sm:p-10 lg:col-span-7">
          <div className="mb-6">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#18294a] dark:text-[#f4efe4]">
              Staff Counter Sign In
            </h2>
            <p className="mt-1 text-sm text-[#4e5a70] dark:text-[#a8b3c7]">
              Sign in with your school email and password to open today&apos;s accounting register.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-[#e8beb5] bg-[#fae6e1] p-3 text-xs font-medium text-[#942e1b] dark:border-[#6e291d] dark:bg-[#3b1812] dark:text-[#fca5a5]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-xs font-semibold text-[#18294a] dark:text-[#e6dfd1]"
              >
                Staff Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#4e5a70] dark:text-[#a8b3c7]" />
                <Input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="accountant@balbatika.edu.np"
                  className="pl-9"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-semibold text-[#18294a] dark:text-[#e6dfd1]"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#4e5a70] dark:text-[#a8b3c7]" />
                <Input
                  id="login-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="pl-9"
                />
              </div>
            </div>

            <div className="pt-2">
              <Button type="submit" variant="primary" size="lg" disabled={loading} className="w-full">
                {loading ? 'Signing in...' : 'Open Accounting Register'}
              </Button>
            </div>
          </form>

          <p className="mt-6 border-t border-[#ddd4c2] pt-4 text-xs text-[#4e5a70] dark:border-[#2a3a59] dark:text-[#a8b3c7]">
            Need access or password reset? Contact your Bal Batika School Administrator.
          </p>
        </div>
      </div>
    </div>
  );
}
