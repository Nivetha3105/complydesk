'use client';

import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

// Compact search + select filters row used across admin list pages.
export function FilterBar({ search, onSearch, searchLabel = 'Search', filters = [], className = '' }) {
  return (
    <div className={`grid gap-2 sm:grid-cols-2 lg:grid-cols-4 ${className}`} role="search">
      <div className="relative sm:col-span-2 lg:col-span-1">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder={searchLabel}
          aria-label={searchLabel}
          className="min-h-[44px] pl-9"
        />
      </div>
      {filters.map((f) => (
        <div key={f.key}>
          <Label className="sr-only" htmlFor={`filter-${f.key}`}>{f.label}</Label>
          <Select value={f.value} onValueChange={f.onChange}>
            <SelectTrigger id={`filter-${f.key}`} className="min-h-[44px]">
              <SelectValue placeholder={f.label} />
            </SelectTrigger>
            <SelectContent>
              {(f.options || []).map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ))}
    </div>
  );
}
