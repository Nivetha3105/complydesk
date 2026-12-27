'use client';

import { useEffect, useState } from 'react';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DEFICIENCY_SEVERITY, REQUIRED_DOCUMENTS } from '@/lib/constants';

export function AddDeficiencyModal({ open, onOpenChange, onSubmit, busy, disabled = false }) {
  const [form, setForm] = useState({ title: '', severity: 'Medium', description: '', linkedDocument: '', deadline: '' });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (open) {
      setForm({ title: '', severity: 'Medium', description: '', linkedDocument: '', deadline: '' });
      setErrors({});
    }
  }, [open]);

  const submit = (e) => {
    e.preventDefault();
    const errs = {};
    if (form.title.trim().length < 3) errs.title = 'Title is required (min 3 characters).';
    if (!form.deadline) errs.deadline = 'Pick a fix-by deadline.';
    if (!form.description.trim()) errs.description = 'Describe what is wrong.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    onSubmit(form);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add deficiency</DialogTitle>
          <DialogDescription>Ask the college to fix a specific problem, with a deadline.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="def-title">Title</Label>
            <Input
              id="def-title"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g. Fire certificate expired"
              aria-invalid={!!errors.title}
            />
            {errors.title && <p role="alert" className="text-xs text-destructive">{errors.title}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="def-severity">Severity</Label>
            <Select value={form.severity} onValueChange={(v) => setForm((f) => ({ ...f, severity: v }))}>
              <SelectTrigger id="def-severity"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.values(DEFICIENCY_SEVERITY).map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="def-desc">Description</Label>
            <Textarea
              id="def-desc"
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="What exactly needs to be fixed?"
              aria-invalid={!!errors.description}
            />
            {errors.description && <p role="alert" className="text-xs text-destructive">{errors.description}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="def-doc">Linked document (optional)</Label>
            <Select value={form.linkedDocument || 'none'} onValueChange={(v) => setForm((f) => ({ ...f, linkedDocument: v === 'none' ? '' : v }))}>
              <SelectTrigger id="def-doc"><SelectValue placeholder="None" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                {REQUIRED_DOCUMENTS.map((d) => (
                  <SelectItem key={d} value={d}>{d}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="def-deadline">Fix-by deadline</Label>
            <Input
              id="def-deadline"
              type="date"
              value={form.deadline}
              onChange={(e) => setForm((f) => ({ ...f, deadline: e.target.value }))}
              aria-invalid={!!errors.deadline}
            />
            {errors.deadline && <p role="alert" className="text-xs text-destructive">{errors.deadline}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="min-h-[44px]">Cancel</Button>
            <Button type="submit" disabled={busy || disabled} className="min-h-[44px]">{busy ? 'Adding…' : 'Add deficiency'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
