export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function getShortFileType(mimeType: string, fileName: string): string {
  const ext = fileName.split('.').pop()?.toUpperCase();
  if (ext && ext.length <= 5) return ext;
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType === 'text/plain') return 'TXT';
  if (mimeType === 'image/png') return 'PNG';
  if (mimeType === 'image/jpeg') return 'JPEG';
  return 'DOC';
}

export function extractApiErrorMessage(err: unknown, fallback = 'Request failed'): string {
  if (err && typeof err === 'object') {
    const maybeAxios = err as {
      response?: { data?: { error?: { message?: string }; message?: string } };
      message?: string;
    };
    return (
      maybeAxios.response?.data?.error?.message ||
      maybeAxios.response?.data?.message ||
      maybeAxios.message ||
      fallback
    );
  }
  return fallback;
}
