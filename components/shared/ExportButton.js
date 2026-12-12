'use client';

import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

function toCsv(rows, columns) {
  const header = columns.map((c) => c.header).join(',');
  const body = rows
    .map((row) =>
      columns
        .map((c) => {
          const v = typeof c.accessor === 'function' ? c.accessor(row) : row[c.accessor];
          const s = v === null || v === undefined ? '' : String(v);
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(',')
    )
    .join('\n');
  return `${header}\n${body}`;
}

export function ExportButton({ rows = [], columns = [], filename = 'export', label = 'Export CSV', variant = 'outline', className = '' }) {
  const { toast } = useToast();

  const download = () => {
    if (!rows.length) {
      toast({ title: 'Nothing to export', description: 'The current view has no rows.', variant: 'destructive' });
      return;
    }
    const csv = toCsv(rows, columns);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast({ title: 'Export ready', description: `${rows.length} rows downloaded as CSV.` });
  };

  return (
    <Button variant={variant} onClick={download} className={`min-h-[44px] ${className}`}>
      <Download className="mr-1 h-4 w-4" aria-hidden /> {label}
    </Button>
  );
}

export { toCsv };
