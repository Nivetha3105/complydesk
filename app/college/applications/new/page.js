'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, ArrowRight, Camera, Check, FileText, Loader2, RefreshCw, Save, UploadCloud } from 'lucide-react';
import { Breadcrumbs } from '@/components/shell/Breadcrumbs';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { EmptyState } from '@/components/shared/States';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { useOffline } from '@/lib/useOffline';
import { useAuth } from '@/lib/AuthContext';
import { REQUIRED_DOCUMENTS } from '@/lib/constants';
import { collegeApi } from '@/lib/api/college';
import { SelectField } from '@/components/college/CollegeControls';

const DRAFT_KEY = 'complydesk_college_wizard_draft';
const STEPS = ['Institution', 'Course and intake', 'Upload documents', 'AI Validation', 'Review and Submit'];
const COURSES = [
  'Annual Extension of Approval',
  'B.Tech Intake Revision',
  'New M.Tech AI Programme',
  'Diploma Course Addition',
  'Intake Restoration',
];

function readDraft() {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    window.localStorage.removeItem(DRAFT_KEY);
    return null;
  }
}

export default function NewCollegeApplicationPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();
  const offline = useOffline();
  const [step, setStep] = useState(0);
  const [applicationId, setApplicationId] = useState('');
  const [course, setCourse] = useState('');
  const [intake, setIntake] = useState('2026-27');
  const [documents, setDocuments] = useState([]);
  const [findings, setFindings] = useState([]);
  const [validationState, setValidationState] = useState('idle');
  const [validationError, setValidationError] = useState('');
  const [validationPassed, setValidationPassed] = useState(false);
  const [documentType, setDocumentType] = useState(REQUIRED_DOCUMENTS[0]);
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);
  const cameraRef = useRef(null);

  const institution = user?.institution || user?.institution_name || 'Institution on your account';

  useEffect(() => {
    const saved = readDraft();
    if (!saved) return;
    setStep(Math.min(Number(saved.step) || 0, STEPS.length - 1));
    setApplicationId(saved.applicationId || '');
    setCourse(saved.course || '');
    setIntake(saved.intake || '2026-27');
    setDocuments(saved.documents || []);
    if (saved.applicationId && saved.step === 3 && collegeApi.validationAvailable) {
      setValidationState('loading');
      collegeApi.getFindings(saved.applicationId).then((response) => {
        if (!response.ok) {
          setValidationError(response.error);
          setValidationState('error');
          return;
        }
        setFindings(response.data);
        setValidationPassed(response.data.length > 0 && response.data.every((finding) => finding.result === 'Found'));
        setValidationState(response.data.length ? 'complete' : 'idle');
      }).catch((error) => {
        setValidationError(error.message);
        setValidationState('error');
      });
    }
  }, []);

  const payload = {
    type: course,
    academic_year: intake,
    institutionName: institution,
  };

  const saveProgress = async () => {
    if (offline) {
      toast({ title: 'You are offline', description: 'Reconnect to save this draft to ComplyDesk.', variant: 'destructive' });
      return false;
    }
    setSaving(true);
    const localDraft = {
      step,
      applicationId,
      course,
      intake,
      documents: documents.map(({ id, documentType, fileName, sizeBytes, mimeType, uploadedAt, fileUrl }) => ({
        id, documentType, fileName, sizeBytes, mimeType, uploadedAt, fileUrl,
      })),
    };
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(localDraft));
    } catch {
      setSaving(false);
      toast({ title: 'Could not save draft', description: 'Browser storage is unavailable or full.', variant: 'destructive' });
      return false;
    }

    if (!applicationId && (!course || !intake)) {
      setSaving(false);
      toast({ title: 'Progress saved on this device' });
      return true;
    }
    if (!course || !intake) {
      setSaving(false);
      toast({ title: 'Choose a course and intake to create the application draft.', variant: 'destructive' });
      return false;
    }

    const response = await collegeApi.saveDraft(applicationId || null, payload);
    setSaving(false);
    if (!response.ok) {
      toast({ title: 'Draft saved on this device; backend save failed', description: response.error, variant: 'destructive' });
      return false;
    }
    const id = response.data.id;
    setApplicationId(id);
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...localDraft, applicationId: id }));
    } catch {
      toast({ title: 'Draft saved to the backend, but local progress could not be cached.', variant: 'destructive' });
      return false;
    }
    toast({ title: 'Draft saved', description: `${id} is saved.` });
    return true;
  };

  const runValidation = async (targetId = applicationId) => {
    if (offline) {
      setValidationError('Reconnect to run completeness and consistency checks.');
      setValidationState('error');
      return;
    }
    if (!collegeApi.validationAvailable) return;
    if (!targetId) {
      setValidationError('Save the course and intake before validating documents.');
      setValidationState('error');
      return;
    }
    setValidationState('loading');
    setValidationError('');
    const response = await collegeApi.validateApplication(targetId);
    if (!response.ok) {
      setValidationError(response.error);
      setValidationState('error');
      toast({ title: 'Validation failed', description: response.error, variant: 'destructive' });
      return;
    }
    setFindings(response.data.findings);
    setValidationPassed(response.data.passed);
    setValidationState('complete');
    toast({
      title: 'Completeness and consistency checks completed',
      description: response.data.passed ? 'All configured document rules passed.' : 'Review the missing or mismatched fields below.',
    });
  };

  const goNext = async () => {
    if (step === 1) {
      if (!course.trim() || !intake.trim()) {
        toast({ title: 'Course and intake are required.', variant: 'destructive' });
        return;
      }
      if (!(await saveProgress())) return;
    }
    if (step === 2) {
      if (!(await saveProgress())) return;
      setStep(3);
      await runValidation(applicationId);
      return;
    }
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
  };

  const setSelectedFile = (selected) => {
    if (!selected) return;
    setFile(selected);
  };

  const upload = async () => {
    if (offline) {
      toast({ title: 'You are offline', description: 'Reconnect to upload documents.', variant: 'destructive' });
      return;
    }
    if (!file || !applicationId) {
      toast({
        title: !applicationId ? 'Save the course and intake before uploading.' : 'Choose a file first.',
        variant: 'destructive',
      });
      return;
    }
    setUploading(true);
    const response = await collegeApi.uploadDocument(applicationId, documentType, file);
    setUploading(false);
    if (!response.ok) {
      toast({ title: 'Upload failed', description: response.error, variant: 'destructive' });
      return;
    }
    setDocuments((current) => [...current, response.data]);
    setFile(null);
    if (inputRef.current) inputRef.current.value = '';
    if (cameraRef.current) cameraRef.current.value = '';
    toast({ title: 'Document uploaded', description: response.data.fileName });
  };

  const submit = async () => {
    if (offline) {
      toast({ title: 'You are offline', description: 'Reconnect to submit this application.', variant: 'destructive' });
      return;
    }
    if (!applicationId) {
      toast({ title: 'Save the application draft before submitting.', variant: 'destructive' });
      setConfirmSubmit(false);
      return;
    }
    setSubmitting(true);
    const response = await collegeApi.submitApplication(applicationId);
    setSubmitting(false);
    if (!response.ok) {
      setConfirmSubmit(false);
      toast({ title: 'Submission failed', description: response.error, variant: 'destructive' });
      return;
    }
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      toast({ title: 'Application submitted, but local draft cleanup failed.', variant: 'destructive' });
    }
    toast({ title: 'Application submitted', description: `${applicationId} has been submitted.` });
    router.push(`/college/applications/${encodeURIComponent(applicationId)}`);
  };

  const uploadDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    setSelectedFile(event.dataTransfer.files?.[0]);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Breadcrumbs />
      <div>
        <h1 className="text-2xl font-bold">New application</h1>
        <p className="text-sm text-muted-foreground">Complete each step. Save your draft as you go.</p>
        {offline && <p role="status" className="mt-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">Offline — this wizard is read-only. Reconnect to save, upload, validate, or submit.</p>}
      </div>

      <ol className="grid grid-cols-5 gap-1" aria-label="Application setup steps">
        {STEPS.map((title, index) => (
          <li key={title} className="min-w-0">
            <button
              type="button"
              onClick={() => index < step && setStep(index)}
              disabled={index > step}
              className={`flex min-h-[56px] w-full flex-col items-center justify-center gap-1 rounded-lg border px-1 text-[10px] sm:text-xs ${index === step ? 'border-primary bg-primary/10 text-primary' : index < step ? 'border-success/40 bg-success/5' : 'border-border text-muted-foreground'}`}
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full border text-[10px]">
                {index < step ? <Check className="h-3 w-3" /> : index + 1}
              </span>
              <span className="line-clamp-1">{title}</span>
            </button>
          </li>
        ))}
      </ol>

      <Card>
        <CardHeader><CardTitle className="text-lg">{STEPS[step]}</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          {step === 0 && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">Confirm the institution associated with your signed-in account.</p>
              <label className="grid gap-1.5 text-sm font-medium">
                Institution
                <Input value={institution} readOnly aria-readonly="true" />
              </label>
              <p className="text-xs text-muted-foreground">Institution details come from your account and cannot be changed here.</p>
            </div>
          )}

          {step === 1 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Course / application type"
                value={course}
                onChange={setCourse}
                options={[{ value: '', label: 'Choose a course' }, ...COURSES.map((value) => ({ value, label: value }))]}
              />
              <label className="grid gap-1.5 text-sm font-medium">
                Intake / academic year
                <Input value={intake} onChange={(event) => setIntake(event.target.value)} placeholder="2026-27" maxLength={20} />
              </label>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              {!applicationId && (
                <div className="flex gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                  Save the course and intake step first to create a draft before uploading files.
                </div>
              )}
              <SelectField
                label="Document type"
                value={documentType}
                onChange={setDocumentType}
                options={REQUIRED_DOCUMENTS.map((value) => ({ value, label: value }))}
              />
              <div
                onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={uploadDrop}
                className={`rounded-xl border-2 border-dashed p-6 text-center ${dragging ? 'border-primary bg-primary/5' : 'border-border'}`}
              >
                <UploadCloud className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
                <p className="font-medium">{file ? file.name : 'Drop a file here, or choose a file'}</p>
                <p className="mt-1 text-xs text-muted-foreground">PDF, PNG, or JPG · Maximum 10 MB</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} disabled={offline}>
                    <FileText className="mr-2 h-4 w-4" /> Choose file
                  </Button>
                  <Button type="button" variant="outline" onClick={() => cameraRef.current?.click()} disabled={offline}>
                    <Camera className="mr-2 h-4 w-4" /> Take photo
                  </Button>
                  <input
                    ref={inputRef}
                    className="sr-only"
                    type="file"
                    accept=".pdf,image/png,image/jpeg"
                    disabled={offline}
                    onChange={(event) => setSelectedFile(event.target.files?.[0])}
                  />
                  <input
                    ref={cameraRef}
                    className="sr-only"
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={offline}
                    onChange={(event) => setSelectedFile(event.target.files?.[0])}
                  />
                </div>
              </div>
              {file && (
                <div className="flex flex-col gap-3 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
                  <span className="truncate text-sm">{documentType}: {file.name}</span>
                  <Button type="button" onClick={upload} disabled={uploading || !applicationId || offline}>
                    {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UploadCloud className="mr-2 h-4 w-4" />}
                    Upload document
                  </Button>
                </div>
              )}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Uploaded documents</h3>
                {documents.length === 0 ? <p className="text-sm text-muted-foreground">No documents uploaded yet.</p> : (
                  <ul className="divide-y divide-border rounded-lg border border-border">
                    {documents.map((document) => (
                      <li key={document.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                        <span className="min-w-0 truncate">{document.documentType}: {document.fileName}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">Uploaded</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              {collegeApi.validationAvailable ? (
                <div className="space-y-3" aria-live="polite">
                  {validationState === 'loading' && (
                    <div className="flex items-center gap-2 rounded-lg border border-border p-4 text-sm" role="status">
                      <Loader2 className="h-4 w-4 animate-spin" /> Running configured completeness and consistency checks…
                    </div>
                  )}
                  {validationState === 'error' && (
                    <div className="flex flex-col gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 sm:flex-row sm:items-center sm:justify-between" role="alert">
                      <p className="text-sm">{validationError || 'Validation could not be completed.'}</p>
                      <Button type="button" variant="outline" onClick={() => runValidation()} disabled={offline}>
                        <RefreshCw className="mr-2 h-4 w-4" /> Retry validation
                      </Button>
                    </div>
                  )}
                  {validationState === 'idle' && (
                    <EmptyState
                      title="No validation results yet"
                      description="Run the configured checks to review document completeness and consistency."
                    />
                  )}
                  {validationState === 'complete' && (
                    <>
                      <div className={`rounded-lg border p-3 text-sm ${validationPassed ? 'border-success/40 bg-success/5' : 'border-warning/40 bg-warning/10'}`}>
                        {validationPassed
                          ? 'All configured document rules passed.'
                          : 'Some required documents or fields are missing or inconsistent. Review the findings before submitting.'}
                      </div>
                      {findings.map((finding) => (
                        <article key={finding.id} className="space-y-2 rounded-xl border border-border bg-card p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="font-semibold">{finding.documentType}</h3>
                            <div className="flex items-center gap-2">
                              <StatusBadge status={finding.result} />
                              <span className="font-mono text-xs text-muted-foreground">{finding.confidence}% confidence</span>
                            </div>
                          </div>
                          <p className="text-sm text-muted-foreground">{finding.explanation}</p>
                          {!!finding.missingFields?.length && (
                            <p className="text-xs text-destructive">
                              Missing: {finding.missingFields.map((field) => field.label || field.key || field).join(', ')}
                            </p>
                          )}
                        </article>
                      ))}
                    </>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 sm:flex-row">
                  <AlertCircle className="h-5 w-5 shrink-0 text-warning" />
                  <div>
                    <h3 className="font-semibold">Validation not available in mock mode</h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      No validation results, confidence scores, or explanations have been generated. Use real mode to run the backend completeness and consistency checks.
                    </p>
                  </div>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => setStep(2)}>
                  <ArrowLeft className="mr-2 h-4 w-4" /> Re-upload documents
                </Button>
                {collegeApi.validationAvailable && (
                  <Button type="button" variant="outline" onClick={() => runValidation()} disabled={validationState === 'loading' || offline}>
                    <RefreshCw className="mr-2 h-4 w-4" /> Re-run validation
                  </Button>
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-2">
                <div><p className="text-xs text-muted-foreground">Institution</p><p className="font-medium">{institution}</p></div>
                <div><p className="text-xs text-muted-foreground">Course</p><p className="font-medium">{course || '—'}</p></div>
                <div><p className="text-xs text-muted-foreground">Intake</p><p className="font-medium">{intake || '—'}</p></div>
                <div><p className="text-xs text-muted-foreground">Documents</p><p className="font-medium">{documents.length} uploaded</p></div>
              </div>
              {!collegeApi.validationAvailable && (
                <div className="rounded-lg border border-warning/40 bg-warning/10 p-4">
                  <p className="font-semibold">Validation not available in mock mode</p>
                  <p className="mt-1 text-sm text-muted-foreground">The system has not evaluated your documents. Review them manually before submitting.</p>
                </div>
              )}
              <p className="text-sm text-muted-foreground">Submitting sends this application to the reviewer workflow.</p>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {step > 0 && <Button type="button" variant="outline" onClick={() => setStep((current) => current - 1)}><ArrowLeft className="mr-2 h-4 w-4" /> Back</Button>}
              <Button type="button" variant="secondary" onClick={saveProgress} disabled={saving || offline}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                Save Draft
              </Button>
            </div>
            {step < STEPS.length - 1 ? (
              <Button type="button" onClick={goNext} disabled={offline && (step === 1 || step === 2)}>Continue <ArrowRight className="ml-2 h-4 w-4" /></Button>
            ) : (
              <Button type="button" onClick={() => setConfirmSubmit(true)} disabled={!course || !intake || offline}>
                Review and submit
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
      <p className="text-center text-sm text-muted-foreground">
        Need to leave? <Link className="text-primary hover:underline" href="/college/applications">Return to applications</Link>
      </p>

      <ConfirmDialog
        open={confirmSubmit}
        onOpenChange={setConfirmSubmit}
        title="Submit this application?"
        description={`Submit ${applicationId || 'this application'} to the reviewer workflow?${collegeApi.validationAvailable && validationState === 'complete' ? ' The latest completeness and consistency findings will be included.' : ''}`}
        confirmLabel="Submit application"
        busy={submitting}
        disabled={offline}
        onConfirm={submit}
      />
    </div>
  );
}
