'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Fragment } from 'react';

export function Breadcrumbs({ items = [] }) {
  const pathname = usePathname();
  const parts = pathname ? pathname.split('/').filter(Boolean) : [];
  const crumbs = items.length
    ? items
    : parts.map((p, i) => ({
        label: decodeURIComponent(p).replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        href: '/' + parts.slice(0, i + 1).join('/'),
      }));

  if (crumbs.length <= 0) return null;

  return (
    <nav aria-label="Breadcrumb" className="mb-4">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        <li>
          <Link href="/" className="hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded">
            Home
          </Link>
        </li>
        {crumbs.map((c, i) => (
          <Fragment key={c.href}>
            <li aria-hidden><ChevronRight className="h-3.5 w-3.5" /></li>
            <li>
              {i === crumbs.length - 1 ? (
                <span aria-current="page" className="font-medium text-foreground">{c.label}</span>
              ) : (
                <Link href={c.href} className="hover:text-foreground rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {c.label}
                </Link>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}
