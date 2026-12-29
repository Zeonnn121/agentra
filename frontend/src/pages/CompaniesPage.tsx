import { useCallback, useEffect, useMemo, useState } from 'react'
import { Building2, RefreshCw, Search } from 'lucide-react'
import { api, describeApiError } from '../lib/api'
import { formatDate } from '../lib/format'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { EmptyState } from '../components/EmptyState'
import { ErrorNotice, inputClass } from '../components/FormField'
import { InlineLoader } from '../components/Spinner'
import { PageHeader } from '../components/PageHeader'
import type { Company } from '../types'

export function CompaniesPage() {
  const [companies, setCompanies] = useState<Company[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const loadCompanies = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const list = await api.companies.list()
      setCompanies(list)
    } catch (loadError) {
      setError(describeApiError(loadError, 'Could not load the companies directory.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadCompanies()
  }, [loadCompanies])

  const filteredCompanies = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return companies

    return companies.filter((company) => {
      return (
        company.name.toLowerCase().includes(normalized) ||
        company.slug.toLowerCase().includes(normalized) ||
        company.id.toLowerCase().includes(normalized)
      )
    })
  }, [companies, query])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Companies directory"
        description="Every tenant registered on the platform. Each company has an isolated knowledge base and agent."
        actions={
          <>
            <Badge tone="neutral">{companies.length} companies</Badge>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadCompanies()}
              icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
            >
              Refresh
            </Button>
          </>
        }
      />

      {error ? <ErrorNotice message={error} onRetry={() => void loadCompanies()} /> : null}

      <div className="relative max-w-sm">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
          aria-hidden="true"
        />
        <label htmlFor="company-search" className="sr-only">
          Search companies
        </label>
        <input
          id="company-search"
          type="search"
          className={`${inputClass} pl-10`}
          placeholder="Search by name, slug or ID"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      <div className="surface-card overflow-hidden rounded-2xl">
        {loading ? (
          <InlineLoader label="Loading companies…" />
        ) : companies.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-6 w-6" aria-hidden="true" />}
            title="No companies registered"
            description="Tenants appear here as soon as a company completes onboarding."
          />
        ) : filteredCompanies.length === 0 ? (
          <EmptyState
            icon={<Search className="h-6 w-6" aria-hidden="true" />}
            title="No matches"
            description={`No company matches “${query.trim()}”. Try a different name, slug or ID.`}
            action={
              <Button variant="secondary" size="sm" onClick={() => setQuery('')}>
                Clear search
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-line text-sm">
              <thead className="bg-surface-muted/60">
                <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
                  <th scope="col" className="px-5 py-3">
                    Company
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Slug
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Created
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Company ID
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredCompanies.map((company) => (
                  <tr key={company.id} className="transition-colors duration-100 hover:bg-surface-muted/50">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent ring-1 ring-inset ring-accent-border/70">
                          <Building2 className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="max-w-[18rem] truncate font-medium text-ink" title={company.name}>
                          {company.name}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span className="rounded-md bg-surface-muted px-2 py-1 font-mono text-xs text-ink-secondary">
                        {company.slug}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-ink-secondary">
                      {formatDate(company.createdAt)}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className="block max-w-[14rem] truncate font-mono text-xs text-ink-secondary"
                        title={company.id}
                      >
                        {company.id}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!loading && companies.length > 0 ? (
        <p className="text-xs text-ink-muted">
          Showing {filteredCompanies.length} of {companies.length} tenants. Company data stays
          isolated per tenant; no cross-company documents are exposed.
        </p>
      ) : null}
    </div>
  )
}
