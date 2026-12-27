'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AlertCircle, Download, FileText, MessageSquare, ShieldCheck } from 'lucide-react';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';
import { EmptyState, ErrorState, SkeletonGrid } from '@/components/shared/States';
import { JourneyTracker } from '@/components/shared/JourneyTracker';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { collegeApi } from '@/lib/api/college';
import { formatCollegeDate } from '@/components/college/CollegeControls';
import { useToast } from '@/hooks/use-toast';

function DataRows({ rows }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-1 break-words text-sm font-medium">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function CollegeApplicationDetailPage() {
  const params = useParams();
  const id = String(params?.id || '');
  const { toast } = useToast();
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState('');

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    const response = await collegeApi.getApplication(id);
    if (response.ok) setDetail(response.data);
    else setError(response.error || 'Unable to load this application.');
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const download = async (document) => {
    setDownloading(document.id);
    const response = await collegeApi.downloadDocument(document);
    setDownloading('');
    if (!response.ok) {
      toast({ title: 'Download unavailable', description: response.error, variant: 'destructive' });
      return;
    }
    const url = URL.createObjectURL(response.data);
    const anchor = window.document.createElement('a');
    anchor.href = url;
    anchor.download = document.fileName || document.file_name || 'document';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (loading) return <SkeletonGrid count={3} />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!detail) return null;
  const application = detail.application || detail;
  const documents = detail.documents || [];
  const findings = detail.findings || [];
  const deficiencies = detail.deficiencies || [];
  const queries = detail.queries || [];
  const activity = detail.activity || [];

  return (
    <div className="space-y-6">
      <Breadcrumbs />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link href="/college/applications" className="text-sm text-primary hover:underline">← My Applications</Link>
          <h1 className="mt-2 font-mono text-2xl font-bold">{application.id || id}</h1>
          <p className="text-sm text-muted-foreground">{application.course || application.type} · {application.intake || application.academic_year || 'Intake not set'}</p>
        </div>
        <StatusBadge status={application.status} />
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Application journey</CardTitle></CardHeader>
        <CardContent><JourneyTracker status={application.status} /></CardContent>
      </Card>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ['overview', 'Overview'],
            ['documents', 'Documents'],
            ['findings', 'AI Findings'],
            ['deficiencies', 'Deficiencies'],
            ['queries', 'Queries'],
            ['activity', 'Activity Timeline'],
          ].map(([value, label]) => <TabsTrigger key={value} value={value} className="min-h-[44px] text-xs sm:text-sm">{label}</TabsTrigger>)}
        </TabsList>

        <TabsContent value="overview">
          <Card>
            <CardHeader><CardTitle className="text-base">Application details</CardTitle></CardHeader>
            <CardContent className="space-y-6">
              <DataRows rows={[
                ['Institution', application.collegeName || application.college_name],
                ['Course', application.course || application.type],
                ['Academic year', application.intake || application.academic_year],
                ['Submitted', formatCollegeDate(application.submittedAt || application.submitted_at)],
                ['Last updated', formatCollegeDate(application.updatedAt || application.updated_at)],
                ['Deadline', formatCollegeDate(application.deadline || application.deadline_at)],
              ]} />
              {application.rejection_reason && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
                  <p className="font-semibold">Decision notes</p>
                  <p className="mt-1 text-muted-foreground">{application.rejection_reason}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="documents">
          <Card>
            <CardHeader><CardTitle className="text-base">Documents ({documents.length})</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {documents.length === 0 ? <EmptyState title="No documents uploaded" description="Documents added to this application will appear here." /> : documents.map((document) => (
                <div key={document.id} className="flex flex-col gap-3 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <FileText className="h-5 w-5 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{document.documentType || document.document_type}</p>
                      <p className="truncate text-xs text-muted-foreground">{document.fileName || document.file_name} · {formatCollegeDate(document.uploadedAt || document.uploaded_at)}</p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={downloading === document.id || (!document.file && !document.fileUrl && !document.file_url)}
                    onClick={() => download(document)}
                  >
                    <Download className="mr-2 h-4 w-4" /> {downloading === document.id ? 'Downloading…' : 'Download'}
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="findings">
          <Card>
            <CardHeader><CardTitle className="text-base">AI Findings</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {findings.length === 0 ? (
                <div className="rounded-lg border border-warning/40 bg-warning/10 p-4">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
                    <div>
                      <p className="font-semibold">AI validation not available</p>
                      <p className="mt-1 text-sm text-muted-foreground">No validation endpoint or findings are available for this application. No results have been fabricated.</p>
                    </div>
                  </div>
                </div>
              ) : findings.map((finding) => (
                <div key={finding.id} className="space-y-2 rounded-lg border border-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">{finding.documentType || finding.document_type}</p>
                    <StatusBadge status={finding.result} />
                  </div>
                  <p className="text-sm text-muted-foreground">{finding.explanation}</p>
                  {finding.confidence !== undefined && <p className="text-xs text-muted-foreground">Confidence: {finding.confidence}%</p>}
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="deficiencies">
          <Card>
            <CardHeader><CardTitle className="text-base">Deficiencies ({deficiencies.length})</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {deficiencies.length === 0 ? <EmptyState title="No deficiencies" description="There are no deficiencies recorded for this application." /> : deficiencies.map((deficiency) => (
                <div key={deficiency.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
                  <div><p className="font-medium">{deficiency.title}</p><p className="text-xs text-muted-foreground">Due {formatCollegeDate(deficiency.deadline || deficiency.due_date)}</p></div>
                  <StatusBadge status={deficiency.status} />
                </div>
              ))}
              <Button asChild variant="outline"><Link href="/college/deficiencies">Open all deficiencies</Link></Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="queries">
          <Card>
            <CardHeader><CardTitle className="text-base">Queries ({queries.length})</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {queries.length === 0 ? <EmptyState title="No queries yet" description="Reviewer questions and your replies will appear here." /> : queries.map((query) => (
                <div key={query.id} className="rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium">{query.senderName || query.sender_name || 'Participant'}</p>
                    <span className="text-xs text-muted-foreground">{formatCollegeDate(query.createdAt || query.created_at)}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm">{query.message}</p>
                </div>
              ))}
              <Button asChild variant="outline"><Link href="/college/queries"><MessageSquare className="mr-2 h-4 w-4" /> Open conversations</Link></Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="activity">
          <Card>
            <CardHeader><CardTitle className="text-base">Activity Timeline</CardTitle></CardHeader>
            <CardContent>
              {activity.length === 0 ? <EmptyState title="No activity recorded" /> : (
                <ol className="space-y-4">
                  {activity.map((entry) => (
                    <li key={entry.id} className="relative border-l border-border pl-5">
                      <span className="absolute -left-1.5 top-1 h-3 w-3 rounded-full bg-primary" />
                      <p className="font-medium">{entry.action || 'Status changed'}</p>
                      {entry.detail && <p className="text-sm text-muted-foreground">{entry.detail}</p>}
                      <p className="mt-1 text-xs text-muted-foreground">{entry.actor || 'System'} · {formatCollegeDate(entry.at || entry.created_at)}</p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4" /> Application information is scoped to your institution.</div>
    </div>
  );
}
