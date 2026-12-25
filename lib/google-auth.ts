'use client'

import { useSyncExternalStore } from 'react'

export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ''

const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets'
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file'
const SCOPES = ['openid', 'email', 'profile', SHEETS_SCOPE, DRIVE_SCOPE].join(' ')
const ACCESS_REQUIRED_MESSAGE =
  'Watchlist needs Google Sheets and Drive access to store your list. Allow both when Google asks.'

const EXPIRED_MESSAGE = 'Your Google session expired. Continue with Google to reopen your watchlist.'

const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth'
const REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke'

const STORAGE_KEY = 'watchlist:google'
const STATE_KEY = 'watchlist:google:state'

export type GoogleUser = {
  sub: string
  name: string
  email: string
  picture: string
}

export type SessionStatus = 'loading' | 'signed-out' | 'signed-in' | 'misconfigured'

export type GoogleSession = {
  status: SessionStatus
  user: GoogleUser | null
  error: string | null
}

type StoredSession = {
  accessToken: string
  expiresAt: number
  scope: string
  user: GoogleUser
}

const listeners = new Set<() => void>()
const SERVER_SNAPSHOT: GoogleSession = { status: 'loading', user: null, error: null }

let initialized = false
let accessToken: string | null = null
let expiresAt = 0
let session: GoogleSession = SERVER_SNAPSHOT

function emit() {
  listeners.forEach((listener) => listener())
}

function setSession(next: GoogleSession) {
  session = next
  emit()
}

function hasRequiredScopes(scope: string) {
  const granted = new Set(scope.split(/[ ,]+/).filter(Boolean))
  return granted.has(SHEETS_SCOPE) && granted.has(DRIVE_SCOPE)
}

function readStored(): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const stored = JSON.parse(raw) as StoredSession
    if (!stored.accessToken || !stored.user?.sub || stored.expiresAt <= Date.now() + 30_000) return null
    if (!hasRequiredScopes(stored.scope)) {
      clearStored()
      return null
    }
    return stored
  } catch {
    return null
  }
}

// Survives token expiry, so signing back in can skip Google's account chooser.
function rememberedEmail() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Partial<StoredSession>).user?.email : undefined
  } catch {
    return undefined
  }
}

function writeStored(value: StoredSession) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
}

function clearStored() {
  window.localStorage.removeItem(STORAGE_KEY)
}

function applyStored(stored: StoredSession) {
  accessToken = stored.accessToken
  expiresAt = stored.expiresAt
  setSession({ status: 'signed-in', user: stored.user, error: null })
}

if (typeof window !== 'undefined') {
  if (!GOOGLE_CLIENT_ID) {
    session = { status: 'misconfigured', user: null, error: null }
  } else {
    const stored = readStored()
    if (stored) applyStored(stored)
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getSnapshot() {
  return session
}

function getServerSnapshot() {
  return SERVER_SNAPSHOT
}

export function useGoogleSession() {
  const current = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  return {
    ...current,
    signIn,
    signOut,
    getAccessToken,
  }
}

export function initGoogleAuth() {
  if (initialized) return
  initialized = true
  if (!GOOGLE_CLIENT_ID) {
    setSession({ status: 'misconfigured', user: null, error: null })
    return
  }

  const params = new URLSearchParams(window.location.hash.slice(1))
  if (params.has('state') && (params.has('access_token') || params.has('error'))) {
    // Wait for the Next router to finish mounting, or it restores the hash from its own copy of the URL.
    setTimeout(() => window.history.replaceState(null, '', window.location.pathname + window.location.search), 0)
    void completeSignIn(params)
    return
  }

  if (session.status === 'loading') setSession({ status: 'signed-out', user: null, error: null })
}

// Must match an authorized redirect URI in Google Cloud exactly, including the trailing slash.
function redirectUri() {
  return `${window.location.origin}/`
}

async function completeSignIn(params: URLSearchParams) {
  const expectedState = window.sessionStorage.getItem(STATE_KEY)
  window.sessionStorage.removeItem(STATE_KEY)
  if (!expectedState || params.get('state') !== expectedState) {
    // Not a sign-in this tab started. Leave any existing session alone.
    if (session.status === 'loading') {
      setSession({ status: 'signed-out', user: null, error: 'Google sign-in could not be verified. Try again.' })
    }
    return
  }

  try {
    const error = params.get('error')
    if (error === 'access_denied') throw new Error('Google sign-in was cancelled.')
    if (error) throw new Error(`Google sign-in failed (${error}).`)
    await applyToken({
      accessToken: params.get('access_token') ?? '',
      expiresIn: Number(params.get('expires_in')) || 0,
      scope: params.get('scope') ?? '',
    })
  } catch (error) {
    setSession({
      status: 'signed-out',
      user: null,
      error: error instanceof Error ? error.message : 'Google sign-in failed.',
    })
  }
}

async function fetchUser(token: string): Promise<GoogleUser> {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Could not load your Google account.')
  const profile = (await res.json()) as Partial<GoogleUser>
  if (!profile.sub || !profile.email) throw new Error('Google did not return an account profile.')
  return {
    sub: profile.sub,
    name: profile.name || profile.email,
    email: profile.email,
    picture: profile.picture || '',
  }
}

async function applyToken(token: { accessToken: string; expiresIn: number; scope: string }) {
  if (!hasRequiredScopes(token.scope)) throw new Error(ACCESS_REQUIRED_MESSAGE)
  const nextExpiresAt = Date.now() + token.expiresIn * 1000
  const user = await fetchUser(token.accessToken)
  const stored = { accessToken: token.accessToken, expiresAt: nextExpiresAt, scope: token.scope, user }
  writeStored(stored)
  applyStored(stored)
}

// Full-page redirect rather than a popup: popups can be blocked by browser settings, extensions, and in-app browsers.
export function signIn() {
  if (!GOOGLE_CLIENT_ID) {
    setSession({ status: 'misconfigured', user: null, error: null })
    return
  }
  const state = crypto.randomUUID()
  window.sessionStorage.setItem(STATE_KEY, state)
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: 'token',
    scope: SCOPES,
    include_granted_scopes: 'true',
    state,
  })
  const email = rememberedEmail()
  if (email) params.set('login_hint', email)
  window.location.assign(`${AUTH_ENDPOINT}?${params}`)
}

export function signOut() {
  const token = accessToken
  accessToken = null
  expiresAt = 0
  clearStored()
  if (token) {
    // The endpoint has no CORS support, so the response is unreadable; the request still goes through.
    void fetch(REVOKE_ENDPOINT, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
      body: new URLSearchParams({ token }),
    }).catch(() => {})
  }
  setSession({ status: 'signed-out', user: null, error: null })
}

export async function getAccessToken() {
  if (accessToken && Date.now() < expiresAt - 60_000) return accessToken
  accessToken = null
  expiresAt = 0
  setSession({ status: 'signed-out', user: null, error: EXPIRED_MESSAGE })
  throw new Error(EXPIRED_MESSAGE)
}
