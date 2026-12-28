import http from './http'

export const AUTH_TOKEN_KEY = 'gene_authenticated'

export interface AuthUser {
  id: number
  name: string
  email: string
  role: 'Admin' | 'Owner' | 'Viewer' | 'Editor' | 'Contributor'
  owner: string | null
  site_roles?: boolean
  person_id?: string
  links_live?: boolean
}

export async function login(email: string, password: string): Promise<AuthUser> {
  const { data } = await http.post<AuthUser>('/auth/login', { email: email.trim(), password })
  localStorage.setItem(AUTH_TOKEN_KEY, 'true')
  return data
}

export async function register(email: string, password: string): Promise<void> {
  await http.post('/auth/register', { email: email.trim(), password })
}

export async function verifyEmail(token: string): Promise<void> {
  await http.post('/auth/verify-email', { token })
  localStorage.setItem(AUTH_TOKEN_KEY, 'true')
}

export async function logout(): Promise<void> {
  try {
    await http.post('/auth/logout')
  } finally {
    localStorage.removeItem(AUTH_TOKEN_KEY)
  }
}
