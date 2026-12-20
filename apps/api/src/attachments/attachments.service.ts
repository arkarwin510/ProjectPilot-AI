import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { DocumentStatus, Permission } from '@projectpilot/shared-types';
import { ActiveOrgContext, AuthenticatedUser } from '../common/types/request-context';
import { PrismaService } from '../database/prisma.service';
import { ProjectAccessService } from '../projects/project-access.service';

const ALLOWED_MIME_TYPES = new Set([
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

export interface UploadedFilePayload {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@Injectable()
export class AttachmentsService {
  private readonly baseDir: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProjectAccessService,
    private readonly config: ConfigService,
  ) {
    this.baseDir = path.resolve(this.config.get<string>('LOCAL_STORAGE_DIR', './var/uploads'));
  }

  validateFile(file: UploadedFilePayload): void {
    if (!file || !file.buffer || file.size === 0) {
      throw new BadRequestException('Uploaded file is empty.');
    }
    if (file.size > MAX_FILE_BYTES) {
      throw new BadRequestException('File exceeds maximum allowed size of 25 MB.');
    }
    const mime =
      file.mimetype === 'application/octet-stream' && file.originalname.endsWith('.md')
        ? 'text/markdown'
        : file.mimetype;
    if (!ALLOWED_MIME_TYPES.has(mime)) {
      throw new BadRequestException(`Unsupported file type: ${file.mimetype}`);
    }
  }

  private async saveToDisk(orgId: string, projectId: string, originalName: string, buffer: Buffer) {
    const safeExt = path
      .extname(originalName)
      .replace(/[^a-zA-Z0-9.]/g, '')
      .slice(0, 12);
    const storageKey = `${orgId}/${projectId}/${randomUUID()}${safeExt}`;
    const fullPath = path.join(this.baseDir, storageKey);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, buffer);
    const checksum = createHash('sha256').update(buffer).digest('hex');
    return { storageKey, checksum };
  }

  async readBytes(storageKey: string): Promise<Buffer> {
    const resolved = path.resolve(this.baseDir, storageKey);
    if (!resolved.startsWith(this.baseDir)) {
      throw new BadRequestException('Invalid storage path.');
    }
    return fs.readFile(resolved);
  }

  async deleteFromDisk(storageKey: string): Promise<void> {
    const resolved = path.resolve(this.baseDir, storageKey);
    if (!resolved.startsWith(this.baseDir)) return;
    await fs.unlink(resolved).catch(() => undefined);
  }

  // Task Attachments
  async uploadTaskAttachment(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    taskId: string,
    file: UploadedFilePayload,
  ) {
    this.validateFile(file);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: taskId, organizationId: org.organizationId, deletedAt: null },
      });
      if (!task) throw new NotFoundException('Task not found.');
      await this.access.assertAccess(org, user.id, task.projectId, [Permission.TASK_UPDATE], tx);

      const { storageKey, checksum } = await this.saveToDisk(
        org.organizationId,
        task.projectId,
        file.originalname,
        file.buffer,
      );

      return tx.attachment.create({
        data: {
          organizationId: org.organizationId,
          projectId: task.projectId,
          taskId,
          uploadedById: user.id,
          originalFilename: path.basename(file.originalname).slice(0, 255),
          storageKey,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          sha256Checksum: checksum,
        },
      });
    });
  }

  async getAttachmentForDownload(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    attachmentId: string,
  ) {
    const record = await this.prisma.runInContext(
      { organizationId: org.organizationId },
      async (tx) => {
        const att = await tx.attachment.findFirst({
          where: { id: attachmentId, organizationId: org.organizationId },
        });
        if (!att) throw new NotFoundException('Attachment not found.');
        await this.access.assertAccess(org, user.id, att.projectId, [Permission.TASK_READ], tx);
        return att;
      },
    );
    const bytes = await this.readBytes(record.storageKey);
    return { record, bytes };
  }

  // Project Documents (used by RAG)
  async listDocuments(org: ActiveOrgContext, user: AuthenticatedUser, projectId: string) {
    const access = await this.access.assertAccess(org, user.id, projectId, [
      Permission.DOCUMENT_READ,
    ]);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) =>
      tx.projectDocument.findMany({
        where: {
          organizationId: org.organizationId,
          projectId,
          ...(access.isViewer ? { isInternal: false } : {}),
        },
        orderBy: { createdAt: 'desc' },
        include: { uploadedBy: { select: { id: true, fullName: true } } },
      }),
    );
  }

  async createDocument(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    title: string,
    isInternal: boolean,
    file: UploadedFilePayload,
  ) {
    this.validateFile(file);
    await this.access.assertAccess(org, user.id, projectId, [Permission.DOCUMENT_UPLOAD]);

    const { storageKey, checksum } = await this.saveToDisk(
      org.organizationId,
      projectId,
      file.originalname,
      file.buffer,
    );

    const mime =
      file.mimetype === 'application/octet-stream' && file.originalname.endsWith('.md')
        ? 'text/markdown'
        : file.mimetype;

    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) =>
      tx.projectDocument.create({
        data: {
          organizationId: org.organizationId,
          projectId,
          uploadedById: user.id,
          title: title.trim() || path.basename(file.originalname),
          originalFilename: path.basename(file.originalname).slice(0, 255),
          storageKey,
          mimeType: mime,
          sizeBytes: file.size,
          sha256Checksum: checksum,
          isInternal,
          status: DocumentStatus.UPLOADED,
        },
      }),
    );
  }

  async getDocumentForDownload(org: ActiveOrgContext, user: AuthenticatedUser, documentId: string) {
    const doc = await this.prisma.runInContext(
      { organizationId: org.organizationId },
      async (tx) => {
        const found = await tx.projectDocument.findFirst({
          where: { id: documentId, organizationId: org.organizationId },
        });
        if (!found) throw new NotFoundException('Document not found.');
        const access = await this.access.assertAccess(
          org,
          user.id,
          found.projectId,
          [Permission.DOCUMENT_READ],
          tx,
        );
        if (access.isViewer && found.isInternal) throw new NotFoundException('Document not found.');
        return found;
      },
    );
    const bytes = await this.readBytes(doc.storageKey);
    return { doc, bytes };
  }

  async deleteDocument(org: ActiveOrgContext, user: AuthenticatedUser, documentId: string) {
    const doc = await this.prisma.runInContext(
      { organizationId: org.organizationId },
      async (tx) => {
        const found = await tx.projectDocument.findFirst({
          where: { id: documentId, organizationId: org.organizationId },
        });
        if (!found) throw new NotFoundException('Document not found.');
        await this.access.assertAccess(
          org,
          user.id,
          found.projectId,
          [Permission.DOCUMENT_DELETE],
          tx,
        );
        // Cascades document_embeddings cleanly (zero orphaned vectors)
        await tx.projectDocument.delete({ where: { id: documentId } });
        return found;
      },
    );
    await this.deleteFromDisk(doc.storageKey);
  }
}
