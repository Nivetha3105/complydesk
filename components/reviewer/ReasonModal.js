'use client';

import { useEffect, useState } from 'react';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';

// Modal requiring a reason (min 10 characters). Used for Override and Reject.
export function ReasonModal({ open, onOpenChange, title, description, confirmLabel, minChars = 10, onConfirm, busy, disabled = false }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
    }
  }, [open]);

  const submit = (e) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < minChars) {
      setError(`Reason must be at least ${minChars} characters.`);
      return;
    }
    onConfirm?.(trimmed);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="reason-modal-input">Reason (required)</Label>
            <Textarea
              id="reason-modal-input"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              rows={4}
              placeholder="Explain why — this is recorded in the audit trail."
              aria-invalid={!!error}
              aria-describedby={error ? 'reason-modal-error' : undefined}
            />
            {error && (
              <p id="reason-modal-error" role="alert" className="text-xs text-destructive">{error}</p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="min-h-[44px]">
              Cancel
            </Button>
            <Button type="submit" disabled={busy || disabled} className="min-h-[44px]">
              {busy ? 'Working…' : confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
