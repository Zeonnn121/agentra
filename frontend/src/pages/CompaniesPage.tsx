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
    <div className="reveal space-y-6">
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
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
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

      <div className="overflow-hidden rounded-xl border border-hairline bg-paper">
        {loading ? (
          <InlineLoader label="Loading companies…" />
        ) : companies.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
            title="No companies registered"
            description="Tenants appear here as soon as a company completes onboarding."
          />
        ) : filteredCompanies.length === 0 ? (
          <EmptyState
            icon={<Search className="h-5 w-5" aria-hidden="true" />}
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
            <table className="min-w-full text-sm">
              <thead className="border-b border-hairline bg-stone/60">
                <tr className="text-left text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-faint">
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
              <tbody className="divide-y divide-hairline">
                {filteredCompanies.map((company) => (
                  <tr
                    key={company.id}
                    className="transition-colors duration-150 hover:bg-stone/40"
                  >
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-hairline bg-stone text-ink-soft">
                          <Building2 className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span
                          className="max-w-[18rem] truncate font-medium text-ink"
                          title={company.name}
                        >
                          {company.name}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span className="rounded-md border border-hairline bg-stone px-2 py-0.5 font-mono text-xs text-ink">
                        {company.slug}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs tabular-nums text-ink-soft">
                      {formatDate(company.createdAt)}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className="block max-w-[14rem] truncate font-mono text-xs text-ink-soft"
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
        <p className="text-xs tabular-nums text-ink-faint">
          Showing {filteredCompanies.length} of {companies.length} tenants. Company data stays
          isolated per tenant; no cross-company documents are exposed.
        </p>
      ) : null}
    </div>
  )
}
