import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiHeader, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { CurrentOrg, CurrentUser } from '../common/decorators/auth.decorators';
import { ActiveOrgContext, AuthenticatedUser } from '../common/types/request-context';
import { AttachmentsService, UploadedFilePayload } from './attachments.service';

@ApiTags('Attachments & Documents')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@Controller()
export class AttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @Post('tasks/:taskId/attachments')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }))
  uploadTaskAttachment(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
    @UploadedFile() file: UploadedFilePayload | undefined,
  ) {
    if (!file) throw new BadRequestException('File field "file" is required.');
    return this.attachmentsService.uploadTaskAttachment(org, user, taskId, file);
  }

  @Get('attachments/:attachmentId/download')
  async downloadAttachment(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('attachmentId', new ParseUUIDPipe()) attachmentId: string,
    @Res() res: Response,
  ) {
    const { record, bytes } = await this.attachmentsService.getAttachmentForDownload(
      org,
      user,
      attachmentId,
    );
    res.setHeader('Content-Type', record.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${record.originalFilename.replaceAll('"', '')}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(bytes);
  }

  @Get('projects/:projectId/documents')
  listDocuments(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
  ) {
    return this.attachmentsService.listDocuments(org, user, projectId);
  }

  @Post('projects/:projectId/documents')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }))
  uploadDocument(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @UploadedFile() file: UploadedFilePayload | undefined,
    @Body('title') title?: string,
    @Body('isInternal') isInternal?: string,
  ) {
    if (!file) throw new BadRequestException('File field "file" is required.');
    return this.attachmentsService.createDocument(
      org,
      user,
      projectId,
      title ?? file.originalname,
      isInternal === 'true',
      file,
    );
  }

  @Get('documents/:documentId/download')
  async downloadDocument(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('documentId', new ParseUUIDPipe()) documentId: string,
    @Res() res: Response,
  ) {
    const { doc, bytes } = await this.attachmentsService.getDocumentForDownload(
      org,
      user,
      documentId,
    );
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${doc.originalFilename.replaceAll('"', '')}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(bytes);
  }

  @Delete('documents/:documentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteDocument(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('documentId', new ParseUUIDPipe()) documentId: string,
  ) {
    await this.attachmentsService.deleteDocument(org, user, documentId);
  }
}
