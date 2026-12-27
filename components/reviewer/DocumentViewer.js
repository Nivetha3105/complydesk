'use client';

import { useState } from 'react';
import { ZoomIn, ZoomOut, ChevronLeft, ChevronRight, FileText, ScanLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { DOCUMENT_CHECK_RESULT } from '@/lib/constants';

// Placeholder document preview: page controls, zoom, fit-to-width, and a
// switcher listing the application's documents with their AI result chip.
// A real backend will supply page images / PDF streams.
export function DocumentViewer({ documents = [], findings = [], activeId, onActiveChange }) {
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);

  const active = documents.find((d) => d.id === activeId) || documents[0] || null;
  const activeFinding = findings.find((f) => f.documentType === active?.documentType);
  const pages = active?.pages || 3;

  const selectDoc = (id) => {
    onActiveChange?.(id);
    setPage(1);
  };

  if (!active) {
    return (
      <div className="flex h-full min-h-[320px] items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
        No documents on this application.
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div role="tablist" aria-label="Documents" className="flex gap-2 overflow-x-auto pb-1">
        {documents.map((d) => {
          const f = findings.find((x) => x.documentType === d.documentType);
          const isActive = d.id === active.id;
          return (
            <button
              key={d.id}
              role="tab"
              aria-selected={isActive}
              onClick={() => selectDoc(d.id)}
              className={cn(
                'flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg border px-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isActive ? 'border-primary bg-primary/10 text-foreground' : 'border-border bg-card text-muted-foreground hover:bg-muted'
              )}
            >
              <FileText className="h-3.5 w-3.5" aria-hidden />
              <span className="max-w-[140px] truncate">{d.documentType}</span>
              {f && <StatusBadge status={f.result || DOCUMENT_CHECK_RESULT.FOUND} className="scale-90" />}
            </button>
          );
        })}
      </div>

      <div className="relative flex min-h-[320px] flex-1 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted/40">
        <div
          className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-card p-8 text-center shadow-sm"
          style={{ width: `${zoom}%`, maxWidth: '100%', transition: 'width 0.2s ease' }}
        >
          <ScanLine className="h-10 w-10 text-muted-foreground" aria-hidden />
          <p className="max-w-[220px] break-all font-mono text-xs text-muted-foreground">{active.fileName}</p>
          <p className="text-xs text-muted-foreground">
            Page {page} of {pages} · preview placeholder
          </p>
        </div>

        <button
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          disabled={page <= 1}
          aria-label="Previous page"
          className="absolute left-2 top-1/2 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card p-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          onClick={() => setPage((p) => Math.min(pages, p + 1))}
          disabled={page >= pages}
          aria-label="Next page"
          className="absolute right-2 top-1/2 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card p-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" className="min-h-[44px]" onClick={() => setZoom((z) => Math.max(60, z - 20))} aria-label="Zoom out">
            <ZoomOut className="h-4 w-4" />
          </Button>
          <span className="w-12 text-center font-mono text-xs">{zoom}%</span>
          <Button variant="outline" size="sm" className="min-h-[44px]" onClick={() => setZoom((z) => Math.min(140, z + 20))} aria-label="Zoom in">
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="sm" className="min-h-[44px]" onClick={() => setZoom(100)}>
            Fit
          </Button>
        </div>
        <div className="flex items-center gap-1 font-mono text-xs text-muted-foreground">
          <Button variant="ghost" size="sm" className="min-h-[44px]" onClick={() => setPage((p) => Math.max(1, p - 1))} aria-label="Previous page (buttons above)">Prev</Button>
          <span>{page}/{pages}</span>
          <Button variant="ghost" size="sm" className="min-h-[44px]" onClick={() => setPage((p) => Math.min(pages, p + 1))} aria-label="Next page">Next</Button>
        </div>
      </div>
    </div>
  );
}
