import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Response } from 'express';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import { AuthenticatedActor } from '../../common/types/domain.types';
import { DatabaseService } from '../../database/database.service';

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME_TYPES = new Set([
  'text/plain',
  'text/csv',
  'application/pdf',
  'application/json',
  'application/zip',
  'image/png',
  'image/jpeg',
]);

function isValidImageMagicBytes(buffer: Buffer, contentType: string): boolean {
  if (contentType === 'image/png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (contentType === 'image/jpeg') {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  return false;
}

class BackendUploadAttachmentDto {
  @IsUUID()
  taskId!: string;

  @IsString()
  @MinLength(1)
  fileName!: string;

  @IsString()
  contentType!: string;

  @IsString()
  contentBase64!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_ATTACHMENT_BYTES)
  sizeBytes?: number;

  @IsIn(['document', 'image', 'archive', 'link'])
  attachmentType!: 'document' | 'image' | 'archive' | 'link';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

@ApiTags('Attachments')
@ApiBearerAuth()
@Controller('attachments')
export class AttachmentsController {
  private readonly adminSupabase: SupabaseClient | null;
  private readonly bucket: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly db: DatabaseService,
  ) {
    const url = this.configService.get<string>('supabaseUrl');
    const serviceKey = this.configService.get<string>('supabaseServiceRoleKey');
    this.bucket =
      this.configService.get<string>('supabaseStorageBucket') ??
      'workpulse-attachments';
    this.adminSupabase =
      url && serviceKey
        ? createClient(url, serviceKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : null;
  }

  private ensureStorage(): SupabaseClient {
    if (!this.adminSupabase) {
      throw new ServiceUnavailableException('Private storage is not configured.');
    }
    return this.adminSupabase;
  }

  @Post('upload')
  @ApiOperation({ summary: 'Upload a file through the authenticated NestJS backend into private Storage' })
  async uploadThroughBackend(
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: BackendUploadAttachmentDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    const storage = this.ensureStorage();

    if (!ALLOWED_MIME_TYPES.has(dto.contentType)) {
      throw new BadRequestException(`Unsupported contentType: ${dto.contentType}`);
    }

    const buffer = Buffer.from(dto.contentBase64, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_ATTACHMENT_BYTES) {
      throw new BadRequestException(
        `File size must be between 1 byte and ${MAX_ATTACHMENT_BYTES} bytes.`,
      );
    }

    if (
      (dto.attachmentType === 'image' ||
        dto.contentType === 'image/png' ||
        dto.contentType === 'image/jpeg') &&
      !isValidImageMagicBytes(buffer, dto.contentType)
    ) {
      throw new BadRequestException(
        'Invalid image content: file bytes do not match PNG or JPEG signature.',
      );
    }

    if (idempotencyKey) {
      const cached = await this.db.withActorTransaction(actor, async (client) => {
        const res = await client.query<{ response_body: unknown }>(
          `SELECT response_body FROM idempotency_keys
           WHERE actor_id = $1 AND endpoint = 'POST /attachments/upload' AND idempotency_key = $2`,
          [actor.profileId, idempotencyKey],
        );
        return res.rows[0]?.response_body ?? null;
      });
      if (cached) return cached;
    }

    const sanitizedName = dto.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${actor.organizationId}/${dto.taskId}/${Date.now()}_${sanitizedName}`;

    // Verify task visibility via RLS before uploading binary object
    const taskAllowed = await this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query<{ id: string }>(
        `SELECT id FROM tasks WHERE id = $1 AND organization_id = $2`,
        [dto.taskId, actor.organizationId],
      );
      return (res.rowCount ?? 0) > 0;
    });

    if (!taskAllowed) {
      throw new NotFoundException('Task not found or not accessible.');
    }

    const { error: uploadError } = await storage.storage
      .from(this.bucket)
      .upload(storagePath, buffer, {
        contentType: dto.contentType,
        upsert: false,
      });

    if (uploadError) {
      throw new ServiceUnavailableException(
        `Private storage upload failed: ${uploadError.message}`,
      );
    }

    try {
      const attachment = await this.db.withActorTransaction(actor, async (client) => {
        const res = await client.query(
          `INSERT INTO task_attachments (
             organization_id, task_id, uploaded_by, file_name, storage_bucket, storage_path, size_bytes, attachment_type, description
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           RETURNING id, task_id, file_name, size_bytes, attachment_type, description, created_at`,
          [
            actor.organizationId,
            dto.taskId,
            actor.profileId,
            sanitizedName,
            this.bucket,
            storagePath,
            buffer.length,
            dto.attachmentType,
            dto.description?.trim() || null,
          ],
        );
        const attachmentRow = res.rows[0];
        if (idempotencyKey) {
          await client.query(
            `INSERT INTO idempotency_keys (organization_id, actor_id, idempotency_key, endpoint, response_status, response_body)
             VALUES ($1, $2, $3, 'POST /attachments/upload', 201, $4::jsonb)
             ON CONFLICT DO NOTHING`,
            [actor.organizationId, actor.profileId, idempotencyKey, JSON.stringify(attachmentRow)],
          );
        }
        return attachmentRow;
      });
      return attachment;
    } catch (err) {
      // Rollback storage object if metadata insert fails
      await storage.storage.from(this.bucket).remove([storagePath]);
      throw err;
    }
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Stream an authorized attachment directly through NestJS (no external signed URLs exposed)' })
  async downloadThroughBackend(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const storage = this.ensureStorage();

    const record = await this.db.withActorTransaction(actor, async (client) => {
      const q = await client.query<{
        file_name: string;
        storage_bucket: string;
        storage_path: string;
      }>(
        `SELECT file_name, storage_bucket, storage_path
         FROM task_attachments WHERE id = $1 AND organization_id = $2`,
        [id, actor.organizationId],
      );
      return q.rows[0];
    });

    if (!record) {
      throw new NotFoundException('Attachment not found or not accessible.');
    }

    const { data, error } = await storage.storage
      .from(record.storage_bucket)
      .download(record.storage_path);

    if (error || !data) {
      throw new ServiceUnavailableException('Unable to retrieve private attachment.');
    }

    const arrayBuffer = await data.arrayBuffer();
    const fileBuffer = Buffer.from(arrayBuffer);

    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${record.file_name.replace(/"/g, '')}"`,
    );
    res.setHeader('Content-Type', data.type || 'application/octet-stream');
    res.setHeader('Content-Length', String(fileBuffer.length));
    res.send(fileBuffer);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an authorized attachment metadata record and Storage object' })
  async deleteAttachment(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const storage = this.ensureStorage();

    const deleted = await this.db.withActorTransaction(actor, async (client) => {
      const q = await client.query<{
        id: string;
        storage_bucket: string;
        storage_path: string;
      }>(
        `DELETE FROM task_attachments
         WHERE id = $1 AND organization_id = $2
         RETURNING id, storage_bucket, storage_path`,
        [id, actor.organizationId],
      );
      return q.rows[0];
    });

    if (!deleted) {
      throw new NotFoundException('Attachment not found or not accessible.');
    }

    await storage.storage
      .from(deleted.storage_bucket)
      .remove([deleted.storage_path]);

    return { deleted: true, id: deleted.id };
  }
}
