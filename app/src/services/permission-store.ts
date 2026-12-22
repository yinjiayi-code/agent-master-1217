// 权限缓存模块（PRD §6.1：登录后拉取一次，localStorage 缓存，页面刷新不重取）
// localStorage 键固定为 user_permissions；超管 payload.is_superuser=true 时 has() 恒 true

export interface RoleBrief {
  code: string
  name: string
}

export interface PermissionsPayload {
  is_superuser: boolean
  roles: RoleBrief[]
  permissions: string[]
}

const PERMISSIONS_STORAGE_KEY = 'user_permissions'

function readPayload(): PermissionsPayload | null {
  const raw = localStorage.getItem(PERMISSIONS_STORAGE_KEY)
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) {
      localStorage.removeItem(PERMISSIONS_STORAGE_KEY)
      return null
    }
    const obj = parsed as Partial<PermissionsPayload>
    if (!Array.isArray(obj.permissions)) {
      localStorage.removeItem(PERMISSIONS_STORAGE_KEY)
      return null
    }
    return {
      is_superuser: obj.is_superuser === true,
      roles: Array.isArray(obj.roles)
        ? obj.roles.filter((r): r is RoleBrief => typeof r === 'object' && r !== null && typeof (r as RoleBrief).code === 'string')
        : [],
      permissions: obj.permissions.filter((c): c is string => typeof c === 'string'),
    }
  } catch {
    // 脏数据 / 被手工改过：按未缓存处理，让 ensurePermissionsLoaded() 补拉
    localStorage.removeItem(PERMISSIONS_STORAGE_KEY)
    return null
  }
}

export const permissionStore = {
  set(payload: PermissionsPayload): void {
    localStorage.setItem(PERMISSIONS_STORAGE_KEY, JSON.stringify(payload))
  },

  get(): string[] {
    return readPayload()?.permissions ?? []
  },

  getPayload(): PermissionsPayload | null {
    return readPayload()
  },

  has(code: string): boolean {
    const payload = readPayload()
    if (!payload) return false
    if (payload.is_superuser) return true
    return payload.permissions.includes(code)
  },

  isSuperuser(): boolean {
    return readPayload()?.is_superuser === true
  },

  clear(): void {
    localStorage.removeItem(PERMISSIONS_STORAGE_KEY)
  },
}
