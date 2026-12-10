import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Download, Eye, Share2 } from 'lucide-react';
import { z } from 'zod';
import { Alert, Button, Card, CardContent, CardHeader, Input, Label } from '../components/ui/UiPrimitives';
import { documentApi, shareApi } from '../services/trustvaultApi';
import { SharePermission, VaultDocument } from '../types';
import { extractApiErrorMessage } from '../utils/format';

const shareFormSchema = z.object({
  documentId: z.string().min(1, 'Please select a document'),
  recipientEmail: z.string().trim().email('Please enter a valid registered user email'),
  permission: z.enum(['VIEW', 'DOWNLOAD'])
});

type ShareFormValues = z.infer<typeof shareFormSchema>;

export function ShareDocumentPage() {
  const { id: paramDocId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [serverError, setServerError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting }
  } = useForm<ShareFormValues>({
    resolver: zodResolver(shareFormSchema),
    defaultValues: {
      documentId: paramDocId || '',
      recipientEmail: '',
      permission: 'VIEW'
    }
  });

  const selectedPermission = watch('permission');
  const selectedDocId = watch('documentId');

  useEffect(() => {
    const loadOwned = async () => {
      try {
        const docs = await documentApi.listOwned();
        setDocuments(docs);
        if (paramDocId) {
          setValue('documentId', paramDocId);
        } else if (docs.length > 0 && !selectedDocId) {
          setValue('documentId', docs[0].id);
        }
      } catch (err) {
        setServerError(extractApiErrorMessage(err, 'Failed to load owned documents'));
      } finally {
        setLoadingDocs(false);
      }
    };
    void loadOwned();
  }, [paramDocId, setValue]);

  const onSubmit = async (values: ShareFormValues) => {
    setServerError(null);
    setSuccess(null);
    try {
      await shareApi.createShare({
        documentId: values.documentId,
        recipientEmail: values.recipientEmail,
        permission: values.permission as SharePermission
      });
      setSuccess(
        `Shared successfully with ${values.recipientEmail} (${values.permission} permission).`
      );
      reset({
        documentId: values.documentId,
        recipientEmail: '',
        permission: 'VIEW'
      });
    } catch (err) {
      setServerError(extractApiErrorMessage(err, 'Failed to share document'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Share Document</h1>
          <p className="text-sm text-slate-500">
            Grant explicit VIEW or DOWNLOAD access to registered TrustVault accounts.
          </p>
        </div>
        {selectedDocId && (
          <Link to={`/documents/${selectedDocId}/access`}>
            <Button variant="outline">Manage Existing Access</Button>
          </Link>
        )}
      </div>

      {serverError && <Alert variant="error">{serverError}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <Card className="max-w-2xl">
        <CardHeader>
          <h2 className="text-base font-semibold text-slate-900">Grant Recipient Permission</h2>
        </CardHeader>
        <CardContent>
          {loadingDocs ? (
            <p className="text-sm text-slate-500">Loading your documents...</p>
          ) : documents.length === 0 ? (
            <div className="space-y-3 text-sm text-slate-600">
              <p>You do not own any documents yet. Upload a document first to share it.</p>
              <Button onClick={() => navigate('/documents')}>Go to My Documents</Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              <div>
                <Label htmlFor="documentId">Select Document</Label>
                <select
                  id="documentId"
                  {...register('documentId')}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">Choose a document...</option>
                  {documents.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.originalFileName}
                    </option>
                  ))}
                </select>
                {errors.documentId && (
                  <p className="mt-1 text-xs text-red-600">{errors.documentId.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="recipientEmail">Recipient Email</Label>
                <Input
                  id="recipientEmail"
                  type="email"
                  placeholder="colleague@company.com"
                  {...register('recipientEmail')}
                />
                {errors.recipientEmail && (
                  <p className="mt-1 text-xs text-red-600">{errors.recipientEmail.message}</p>
                )}
                <p className="mt-1 text-xs text-slate-500">
                  Recipient must already have an active TrustVault account.
                </p>
              </div>

              <div>
                <Label>Permission Level</Label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setValue('permission', 'VIEW')}
                    className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all cursor-pointer ${
                      selectedPermission === 'VIEW'
                        ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/20'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Eye className="mt-0.5 h-5 w-5 text-blue-600 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">VIEW</p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Can view in browser only. Server rejects /download requests.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setValue('permission', 'DOWNLOAD')}
                    className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all cursor-pointer ${
                      selectedPermission === 'DOWNLOAD'
                        ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/20'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Download className="mt-0.5 h-5 w-5 text-emerald-600 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">DOWNLOAD</p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Permits both viewing and authenticated file downloads.
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              <Button type="submit" disabled={isSubmitting}>
                <Share2 className="h-4 w-4" />
                {isSubmitting ? 'Granting Access...' : 'Share Document'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
