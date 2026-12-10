import { useCallback, useEffect, useState } from 'react'
import { Alert, AlertDescription, Button, Page, PageHeader, Section, Stack } from '@coditas-ai/sunset-ui'

const defaultBacklog: string[] = ['Change color to hot pink']

type User = { sub?: string; email?: string; name?: string; picture?: string }
type AuthState = { status: 'pending' } | { status: 'out' } | { status: 'in'; user: User }

async function fetchMe(): Promise<AuthState> {
  try {
    const res = await fetch('/auth/me')
    if (!res.ok) return { status: 'out' }
    return { status: 'in', user: (await res.json()) as User }
  } catch {
    return { status: 'out' }
  }
}

export default function App({ backlog = defaultBacklog }: { backlog?: string[] }) {
  const [auth, setAuth] = useState<AuthState>({ status: 'pending' })
  const loginFailed = new URLSearchParams(window.location.search).get('login') === 'failed'

  const refresh = useCallback(async () => {
    setAuth(await fetchMe())
  }, [])

  useEffect(() => {
    let active = true
    void fetchMe().then((s) => {
      if (active) setAuth(s)
    })
    return () => {
      active = false
    }
  }, [])

  const logout = async () => {
    try {
      await fetch('/auth/logout', { method: 'POST' })
    } catch {
      // ignore: the state is re-checked below
    }
    await refresh()
  }

  return (
    <Page>
      <PageHeader title="TETRIS" />
      <Section>
        <Stack>
          {auth.status === 'out' && loginFailed && (
            <Alert variant="destructive">
              <AlertDescription>Login failed. Please try again.</AlertDescription>
            </Alert>
          )}
          {auth.status === 'out' && <Button href="/auth/login">Login with Coditas</Button>}
          {auth.status === 'in' && (
            <Stack direction="row" align="center">
              <span>{auth.user.name || auth.user.email}</span>
              <Button variant="secondary" onClick={() => void logout()}>
                Logout
              </Button>
            </Stack>
          )}
        </Stack>
      </Section>
      <Section title="Backlog">
        <ul>
          {backlog.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Section>
    </Page>
  )
}
