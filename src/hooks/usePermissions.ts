'use client'

import { useEffect, useMemo, useState } from 'react'
import type { PermissionModule, UserPermission } from '@/types'
import { accessFrom, type Action } from '@/lib/access/access'

type PermissionMap = Partial<Record<PermissionModule, UserPermission>>

export function usePermissions() {
  const [permissions, setPermissions] = useState<PermissionMap>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/me/permissions')
        if (!res.ok) { setLoading(false); return }
        const data: UserPermission[] = await res.json()
        const map: PermissionMap = {}
        data.forEach(p => { map[p.module as PermissionModule] = p })
        setPermissions(map)
      } catch {
        // network error — leave permissions empty
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  // Same rules as the server (src/lib/access/access.ts). `can` is the module's own flag only,
  // because screens already pair it with isAdmin(); `allows` is the full rule, office included.
  const access = useMemo(() => accessFrom('', Object.values(permissions) as UserPermission[]), [permissions])

  function can(module: PermissionModule, action: Action): boolean {
    const key = `can_${action}` as keyof UserPermission
    return permissions[module]?.[key] === true
  }

  function isAdmin(): boolean {
    return access.isOffice
  }

  return { permissions, loading, can, isAdmin, allows: access.can, seesMoney: access.seesMoney }
}
