import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { AUTH_TOKEN_KEY, login as loginApi, logout as logoutApi, type AuthUser } from '../api/auth'

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(localStorage.getItem(AUTH_TOKEN_KEY))
  const user = ref<AuthUser | null>(null)

  const isAuthenticated = computed(() => Boolean(token.value))

  async function login(usernameOrEmail: string, password: string): Promise<boolean> {
    try {
      user.value = await loginApi(usernameOrEmail, password)
      token.value = 'true'
      return true
    } catch {
      token.value = null
      localStorage.removeItem(AUTH_TOKEN_KEY)
      return false
    }
  }

  async function logout(): Promise<void> {
    await logoutApi()
    token.value = null
    user.value = null
  }

  return {
    token,
    user,
    isAuthenticated,
    login,
    logout,
  }
})
