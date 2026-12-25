'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GOOGLE_CLIENT_ID, useGoogleSession } from '@/lib/google-auth'

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  )
}

export function SignInView() {
  const { status, error, signIn } = useGoogleSession()
  const [pending, setPending] = useState(false)
  const misconfigured = status === 'misconfigured' || !GOOGLE_CLIENT_ID

  useEffect(() => {
    // Pressing Back from Google can restore this page exactly as it was left, spinner included.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setPending(false)
    }
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [])

  const onSignIn = () => {
    setPending(true)
    signIn()
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[90rem] flex-col px-4 py-6 sm:px-6 sm:py-10">
      <header className="flex items-center gap-2.5">
        <Mark />
        <h1 className="text-base font-medium tracking-tight">Watchlist</h1>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-8 py-16 text-center">
        <div className="font-mono text-xs tracking-[0.2em] text-muted-foreground uppercase">Personal stocks</div>
        <div className="flex max-w-md flex-col gap-3">
          <h2 className="text-3xl font-medium tracking-tight text-balance sm:text-4xl">Your list. Your prices. Your IDEA.</h2>
          <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
            Add tickers, buy targets, and ideas here. Yahoo fills quotes, moving averages, and valuation. A private
            spreadsheet in Drive stores the list — you never have to open it.
          </p>
        </div>

        {misconfigured ? (
          <SetupInstructions />
        ) : (
          <div className="flex flex-col items-center gap-3">
            <Button size="lg" onClick={onSignIn} disabled={pending || status === 'loading'} className="px-5">
              {pending || status === 'loading' ? <Loader2 className="animate-spin" aria-hidden /> : <GoogleMark />}
              Continue with Google
            </Button>
            {error ? <p className="max-w-sm text-sm text-destructive">{error}</p> : null}
          </div>
        )}
      </main>
    </div>
  )
}

export function Mark({ className }: { className?: string }) {
  return (
    <span className={className ?? 'flex size-5 items-center justify-center text-buy'} aria-hidden>
      <svg viewBox="0 0 20 20" className="size-5" fill="none">
        <path d="M3 13.5 7.2 9.2 10.4 12.1 17 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M13.2 4.5H17V8.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

function SetupInstructions() {
  return (
    <div className="w-full max-w-lg rounded-xl border border-border bg-card p-5 text-left">
      <h3 className="text-base font-medium">Connect a Google Cloud client ID</h3>
      <ol className="mt-3 flex list-decimal flex-col gap-2 pl-4 text-sm leading-relaxed text-muted-foreground">
        <li>
          Create a project in{' '}
          <a
            href="https://console.cloud.google.com/"
            className="text-foreground underline-offset-4 hover:underline"
            target="_blank"
            rel="noreferrer"
          >
            Google Cloud Console
          </a>
          .
        </li>
        <li>Enable the Google Sheets API and the Google Drive API.</li>
        <li>Configure the OAuth consent screen and add yourself as a test user.</li>
        <li>Create an OAuth client ID of type Web application.</li>
        <li>
          Add <code className="text-foreground whitespace-nowrap">http://localhost:3001/</code> to Authorized redirect
          URIs, including the trailing slash.
        </li>
        <li>
          Put the client ID in <code className="text-foreground whitespace-nowrap">.env.local</code> as{' '}
          <code className="text-foreground whitespace-nowrap">NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> and restart the app.
        </li>
      </ol>
    </div>
  )
}
