'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Button, EmptyState, Input, PageHeader } from '@/components/ui'
import { formatDate, initials } from '@/lib/utils'
import { apiGet, apiSend, errorMessage } from './client-api'
import { CompanyForm } from './company-form'
import { ConfirmDialog } from './confirm-dialog'
import { type CompanyListItem } from './types'

export function CompaniesTable({ initialCompanies }: { initialCompanies: CompanyListItem[] }) {
  const [companies, setCompanies] = useState(initialCompanies)
  const [search, setSearch] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<CompanyListItem | null>(null)
  const [deleting, setDeleting] = useState<CompanyListItem | null>(null)
  const [error, setError] = useState('')

  async function reload() {
    setCompanies(await apiGet<CompanyListItem[]>('/api/companies'))
  }

  async function handleDelete() {
    if (!deleting) return
    try {
      await apiSend(`/api/companies/${deleting.id}`, 'DELETE')
      await reload()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const visible = companies.filter((company) => company.name.toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <div className="space-y-5">
      <PageHeader
        title="Empresas"
        description="Cuentas y organizaciones relacionadas con tus contactos."
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            Nueva empresa
          </Button>
        }
      />

      {error ? <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p> : null}

      <div className="w-full max-w-sm">
        <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar empresas…" aria-label="Buscar empresas" />
      </div>

      {visible.length === 0 ? (
        <div className="rounded-lg border border-neutral-200 bg-white">
          <EmptyState title="No hay empresas" description="Registra una empresa para agrupar tus contactos y negocios." />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Nombre</th>
                <th className="px-4 py-3 font-medium">Dominio</th>
                <th className="px-4 py-3 font-medium">Correo</th>
                <th className="px-4 py-3 font-medium">Teléfono</th>
                <th className="px-4 py-3 font-medium">Contactos</th>
                <th className="px-4 py-3 font-medium">Negocios</th>
                <th className="px-4 py-3 font-medium">Alta</th>
                <th className="px-4 py-3 text-right font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {visible.map((company) => (
                <tr key={company.id} className="hover:bg-neutral-50">
                  <td className="px-4 py-3">
                    <Link href={`/companies/${company.id}`} className="flex items-center gap-3 font-medium text-ink hover:text-accent">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-200 text-xs font-semibold text-ink-soft">
                        {initials(company.name)}
                      </span>
                      {company.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{company.domain ?? '—'}</td>
                  <td className="px-4 py-3 text-ink-soft">{company.email ?? '—'}</td>
                  <td className="px-4 py-3 text-ink-soft">{company.phone ?? '—'}</td>
                  <td className="px-4 py-3 text-ink-soft">{company._count?.contacts ?? 0}</td>
                  <td className="px-4 py-3 text-ink-soft">{company._count?.deals ?? 0}</td>
                  <td className="px-4 py-3 text-ink-muted">{formatDate(company.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditing(company)
                          setFormOpen(true)
                        }}
                      >
                        Editar
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setDeleting(company)}>
                        Eliminar
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {formOpen ? (
        <CompanyForm
          open={formOpen}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            reload().catch((caught) => setError(errorMessage(caught)))
          }}
          company={editing}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Eliminar empresa"
        description={`¿Seguro que quieres eliminar ${deleting?.name ?? 'esta empresa'}? Los contactos y negocios asociados se conservarán.`}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  )
}
