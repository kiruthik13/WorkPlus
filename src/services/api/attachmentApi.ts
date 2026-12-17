import { apiRequest, getApiBaseUrl } from './apiClient';
import { loadSessionTokens } from './tokenStorage';

export interface UploadAttachmentPayload {
  taskId: string;
  fileName: string;
  contentType: string;
  contentBase64: string;
  attachmentType: 'document' | 'image' | 'archive' | 'link';
  description?: string;
}

export function uploadTaskAttachmentApi(
  payload: UploadAttachmentPayload,
  idempotencyKey?: string,
) {
  return apiRequest<{ id: string; file_name: string; description?: string | null }>(
    '/attachments/upload',
    {
      method: 'POST',
      body: payload,
      idempotencyKey,
    },
  );
}

export function deleteTaskAttachmentApi(attachmentId: string) {
  return apiRequest<{ deleted: boolean; id: string }>(
    `/attachments/${attachmentId}`,
    { method: 'DELETE' },
  );
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

export async function fetchAuthorizedAttachmentDataUri(
  attachmentId: string,
): Promise<string> {
  const tokens = await loadSessionTokens();
  if (!tokens?.accessToken) {
    throw new Error('Authentication required to view attachment.');
  }

  const res = await fetch(
    `${getApiBaseUrl()}/attachments/${attachmentId}/download`,
    {
      headers: { Authorization: `Bearer ${tokens.accessToken}` },
    },
  );

  if (!res.ok) {
    throw new Error(
      res.status === 404
        ? 'Attachment not found or access denied.'
        : `Failed to load attachment (${res.status}).`,
    );
  }

  const contentType = res.headers.get('content-type') || 'image/jpeg';
  const buf = await res.arrayBuffer();
  const base64 = arrayBufferToBase64(buf);
  return `data:${contentType};base64,${base64}`;
}
