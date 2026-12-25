'use client'

import { useEffect } from 'react'
import { initGoogleAuth } from '@/lib/google-auth'

export function GoogleSessionProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    initGoogleAuth()
  }, [])

  return children
}
