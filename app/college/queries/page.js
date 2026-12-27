'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { MessageCircle, Paperclip, Send } from 'lucide-react';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';
import { EmptyState, ErrorState } from '@/components/shared/States';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { collegeApi } from '@/lib/api/college';
import { USE_MOCK } from '@/lib/api/transport';
import { formatCollegeDate, PagerSkeleton } from '@/components/college/CollegeControls';
import { useToast } from '@/hooks/use-toast';
import { useOffline } from '@/lib/useOffline';

export default function CollegeQueriesPage() {
  const [queries, setQueries] = useState([]);
  const [applications, setApplications] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [attachments, setAttachments] = useState({});
  const [sending, setSending] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { toast } = useToast();
  const offline = useOffline();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const [queryResponse, appResponse] = await Promise.all([
      collegeApi.getQueries(),
      collegeApi.getApplications({ page: 1, page_size: 100, sort: '-submittedAt' }),
    ]);
    if (!queryResponse.ok || !appResponse.ok) {
      setError(queryResponse.error || appResponse.error || 'Unable to load conversations.');
      setLoading(false);
      return;
    }
    setQueries(queryResponse.data);
    setApplications(appResponse.data.items);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const threads = useMemo(() => {
    const appById = new Map(applications.map((application) => [application.id, application]));
    const grouped = new Map();
    queries.forEach((query) => {
      const id = query.applicationId || query.application_id;
      if (!id) return;
      if (!grouped.has(id)) grouped.set(id, []);
      grouped.get(id).push(query);
    });
    return Array.from(grouped.entries())
      .map(([id, messages]) => ({
        id,
        application: appById.get(id),
        messages: messages.sort((left, right) => new Date(left.createdAt || left.created_at) - new Date(right.createdAt || right.created_at)),
      }))
      .sort((left, right) => new Date(right.messages.at(-1)?.createdAt || right.messages.at(-1)?.created_at) - new Date(left.messages.at(-1)?.createdAt || left.messages.at(-1)?.created_at));
  }, [applications, queries]);

  const sendReply = async (applicationId) => {
    if (offline) {
      toast({ title: 'You are offline', description: 'Reconnect to send replies or attachments.', variant: 'destructive' });
      return;
    }
    const message = (drafts[applicationId] || '').trim();
    if (!message) {
      toast({ title: 'Write a reply before sending.', variant: 'destructive' });
      return;
    }
    setSending(applicationId);
    const response = await collegeApi.createQuery(applicationId, message, attachments[applicationId] || null);
    setSending('');
    if (!response.ok) {
      toast({ title: 'Reply was not sent', description: response.error, variant: 'destructive' });
      return;
    }
    setDrafts((current) => ({ ...current, [applicationId]: '' }));
    setAttachments((current) => ({ ...current, [applicationId]: null }));
    toast({ title: 'Reply sent' });
    load();
  };

  return (
    <div className="space-y-6">
      <Breadcrumbs />
      <div>
        <h1 className="text-2xl font-bold">Queries</h1>
        <p className="text-sm text-muted-foreground">Reviewer conversations grouped by application.</p>
      </div>
      {loading ? <PagerSkeleton /> : error ? <ErrorState message={error} onRetry={load} /> : threads.length === 0 ? (
        <EmptyState
          icon={MessageCircle}
          title="No conversations yet"
          description="Reviewer queries and your replies will appear here."
          action={<Button asChild variant="outline"><Link href="/college/applications">View applications</Link></Button>}
        />
      ) : (
        <div className="space-y-4">
          {offline && <p role="status" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">Offline — conversations are read-only until you reconnect.</p>}
          {threads.map(({ id, application, messages }) => (
            <Card key={id}>
              <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                <div className="min-w-0">
                  <CardTitle className="text-base">
                    <Link href={`/college/applications/${encodeURIComponent(id)}`} className="font-mono text-primary hover:underline">{id}</Link>
                  </CardTitle>
                  <p className="mt-1 truncate text-sm text-muted-foreground">{application?.course || application?.type || 'Application conversation'}</p>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <ol className="space-y-3">
                  {messages.map((query) => (
                    <li key={query.id} className={`rounded-lg border p-3 ${query.senderRole === 'college' || query.sender_role === 'college' ? 'ml-4 border-primary/20 bg-primary/5 sm:ml-12' : 'mr-4 border-border bg-muted/40 sm:mr-12'}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold">{query.senderName || query.sender_name || (query.senderRole === 'college' ? 'You' : 'Reviewer')}</p>
                        <time className="text-xs text-muted-foreground">{formatCollegeDate(query.createdAt || query.created_at)}</time>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-sm">{query.message}</p>
                      {query.attachmentName && (
                        <button
                          type="button"
                          disabled={!query.attachmentFile}
                          onClick={() => {
                            const url = URL.createObjectURL(query.attachmentFile);
                            const anchor = window.document.createElement('a');
                            anchor.href = url;
                            anchor.download = query.attachmentName;
                            anchor.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="mt-2 flex items-center gap-1 text-xs text-primary hover:underline disabled:text-muted-foreground disabled:no-underline"
                        >
                          <Paperclip className="h-3 w-3" /> {query.attachmentName}
                        </button>
                      )}
                    </li>
                  ))}
                </ol>
                <div className="space-y-2 border-t border-border pt-4">
                  <label className="grid gap-1.5 text-sm font-medium">
                    Reply
                    <Textarea
                      value={drafts[id] || ''}
                      onChange={(event) => setDrafts((current) => ({ ...current, [id]: event.target.value }))}
                      placeholder="Write a response to the reviewer…"
                      maxLength={2000}
                    />
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    {USE_MOCK ? (
                      <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                        <Paperclip className="h-4 w-4" /> Attach a file
                        <input
                          type="file"
                          className="sr-only"
                          disabled={offline}
                          onChange={(event) => setAttachments((current) => ({ ...current, [id]: event.target.files?.[0] || null }))}
                        />
                        {attachments[id]?.name && <span className="max-w-48 truncate text-foreground">{attachments[id].name}</span>}
                      </label>
                    ) : (
                      <p className="text-xs text-muted-foreground">Attachments are not supported by the backend query API yet.</p>
                    )}
                    <Button type="button" disabled={Boolean(sending) || !(drafts[id] || '').trim() || offline} title={offline ? 'Reconnect to send replies and attachments.' : undefined} onClick={() => sendReply(id)}>
                      <Send className="mr-2 h-4 w-4" /> {sending === id ? 'Sending…' : 'Send reply'}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
