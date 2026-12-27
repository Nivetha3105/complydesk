'use client';

import { useEffect, useState } from 'react';
import { Paperclip, Send } from 'lucide-react';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useRef } from 'react';

export function RaiseQueryModal({ open, onOpenChange, onSubmit, busy, disabled = false }) {
  const [message, setMessage] = useState('');
  const [error, setError] = useState(null);
  const [fileName, setFileName] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => {
    if (open) {
      setMessage('');
      setError(null);
      setFileName(null);
    }
  }, [open]);

  const submit = (e) => {
    e.preventDefault();
    if (message.trim().length < 5) {
      setError('Write a message of at least 5 characters.');
      return;
    }
    onSubmit({ message: message.trim(), attachment: fileName });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Raise query</DialogTitle>
          <DialogDescription>Ask the college for clarification. They can reply in the Queries tab.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="query-message">Message</Label>
            <Textarea
              id="query-message"
              rows={4}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (error) setError(null);
              }}
              placeholder="What would you like the college to clarify?"
              aria-invalid={!!error}
              aria-describedby={error ? 'query-error' : undefined}
            />
            {error && <p id="query-error" role="alert" className="text-xs text-destructive">{error}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="query-attachment">Attachment (optional)</Label>
            <input
              ref={fileRef}
              id="query-attachment"
              type="file"
              disabled={disabled}
              className="sr-only"
              onChange={(e) => setFileName(e.target.files?.[0]?.name || null)}
            />
            <Button type="button" variant="outline" className="w-full min-h-[44px]" onClick={() => fileRef.current?.click()} disabled={disabled}>
              <Paperclip className="mr-1 h-4 w-4" aria-hidden /> {fileName || 'Attach file'}
            </Button>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="min-h-[44px]">Cancel</Button>
            <Button type="submit" disabled={busy || disabled} className="min-h-[44px]">
              <Send className="mr-1 h-4 w-4" aria-hidden /> {busy ? 'Sending…' : 'Send query'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
