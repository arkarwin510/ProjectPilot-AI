import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DocumentStatus, Permission } from '@projectpilot/shared-types';
import { AttachmentsService } from '../../attachments/attachments.service';
import { ActiveOrgContext, AuthenticatedUser } from '../../common/types/request-context';
import { PrismaService } from '../../database/prisma.service';
import { ProjectAccessService } from '../../projects/project-access.service';
import { ProviderRegistryService } from '../providers/provider-registry.service';

export interface TextChunk {
  index: number;
  content: string;
  sectionTitle: string | null;
  tokenCount: number;
}

export function chunkText(text: string, targetChars = 1800, overlapChars = 300): TextChunk[] {
  const normalized = text.replaceAll('\r\n', '\n').trim();
  if (!normalized) return [];

  const chunks: TextChunk[] = [];
  let cursor = 0;
  let index = 0;
  let currentHeading: string | null = null;

  while (cursor < normalized.length) {
    let end = Math.min(normalized.length, cursor + targetChars);
    if (end < normalized.length) {
      const breakIdx = normalized.lastIndexOf('\n\n', end);
      if (breakIdx > cursor + targetChars * 0.4) {
        end = breakIdx;
      }
    }
    const slice = normalized.slice(cursor, end).trim();
    const headingMatch = slice.match(/^#{1,3}\s+(.+)$/m);
    if (headingMatch?.[1]) {
      currentHeading = headingMatch[1].trim().slice(0, 200);
    }

    if (slice.length > 0) {
      chunks.push({
        index: index++,
        content: slice,
        sectionTitle: currentHeading,
        tokenCount: Math.ceil(slice.length / 4),
      });
    }

    if (end >= normalized.length) break;
    cursor = Math.max(cursor + 1, end - overlapChars);
  }
  return chunks;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i]!;
    const vb = b[i]!;
    dot += va * vb;
    magA += va * va;
    magB += vb * vb;
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

@Injectable()
export class RagService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly attachments: AttachmentsService,
    private readonly access: ProjectAccessService,
    private readonly providers: ProviderRegistryService,
  ) {}

  async indexDocument(org: ActiveOrgContext, user: AuthenticatedUser, documentId: string) {
    const { doc, bytes } = await this.attachments.getDocumentForDownload(org, user, documentId);
    await this.access.assertAccess(org, user.id, doc.projectId, [Permission.DOCUMENT_UPLOAD]);

    const supportedText = ['text/plain', 'text/markdown', 'text/csv', 'application/json'].includes(
      doc.mimeType,
    );
    if (!supportedText) {
      await this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) =>
        tx.projectDocument.update({
          where: { id: documentId },
          data: {
            status: DocumentStatus.FAILED,
            errorMessage: `Binary extraction for "${doc.mimeType}" requires installing a PDF/DOCX parser package. Upload .txt, .md, .csv, or .json for immediate RAG indexing.`,
          },
        }),
      );
      throw new BadRequestException(
        `Text extraction for "${doc.mimeType}" is not installed in this environment. Upload .md, .txt, .csv, or .json files for RAG indexing.`,
      );
    }

    const text = bytes.toString('utf8');
    const chunks = chunkText(text);
    if (chunks.length === 0) {
      throw new BadRequestException('Document contains no extractable text.');
    }

    // Attempt live vector embeddings if a provider key is configured; otherwise index for FTS cleanly
    let embeddingProvider: string | null = null;
    let embeddingModel: string | null = null;
    let vectors: Array<number[] | null> = chunks.map(() => null);

    try {
      const provider = this.providers.resolve(null);
      if (provider.embed) {
        const res = await provider.embed(chunks.map((c) => c.content));
        embeddingProvider = provider.name;
        embeddingModel = res.model;
        vectors = res.vectors;
      }
    } catch {
      // Fall back cleanly to PostgreSQL keyword/FTS indexing while reporting embeddingProvider: null
      embeddingProvider = null;
      embeddingModel = null;
    }

    await this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      await tx.documentEmbedding.deleteMany({ where: { documentId } });
      for (let i = 0; i < chunks.length; i++) {
        const ch = chunks[i]!;
        const vec = vectors[i] ?? null;
        await tx.documentEmbedding.create({
          data: {
            organizationId: org.organizationId,
            projectId: doc.projectId,
            documentId,
            chunkIndex: ch.index,
            contentText: ch.content,
            sectionTitle: ch.sectionTitle,
            tokenCount: ch.tokenCount,
            embeddingModel,
            ...(vec ? { embeddingJson: vec } : {}),
          },
        });
      }

      await tx.projectDocument.update({
        where: { id: documentId },
        data: {
          status: DocumentStatus.INDEXED,
          chunkCount: chunks.length,
          embeddingProvider,
          embeddingModel,
          errorMessage: null,
          indexedAt: new Date(),
        },
      });
    });

    return {
      documentId,
      chunkCount: chunks.length,
      indexingMode: embeddingModel
        ? `hybrid (${embeddingProvider}/${embeddingModel})`
        : 'full-text-only (no live embedding key)',
    };
  }

  async searchProjectDocuments(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    query: string,
    topK = 5,
  ) {
    const access = await this.access.assertAccess(org, user.id, projectId, [
      Permission.DOCUMENT_READ,
    ]);

    const docs = await this.prisma.runInContext(
      { organizationId: org.organizationId },
      async (tx) => {
        const foundDocs = await tx.projectDocument.findMany({
          where: {
            organizationId: org.organizationId,
            projectId,
            status: DocumentStatus.INDEXED,
            ...(access.isViewer ? { isInternal: false } : {}),
          },
          select: { id: true, title: true, originalFilename: true },
        });
        if (foundDocs.length === 0) return [];
        const docMap = new Map(foundDocs.map((d) => [d.id, d]));

        const chunks = await tx.documentEmbedding.findMany({
          where: {
            organizationId: org.organizationId,
            projectId,
            documentId: { in: foundDocs.map((d) => d.id) },
          },
          take: 400,
        });

        return chunks.map((c) => ({
          chunkId: c.id,
          documentId: c.documentId,
          documentTitle: docMap.get(c.documentId)?.title ?? 'Document',
          filename: docMap.get(c.documentId)?.originalFilename ?? '',
          chunkIndex: c.chunkIndex,
          sectionTitle: c.sectionTitle,
          content: c.contentText,
          embeddingJson: Array.isArray(c.embeddingJson) ? (c.embeddingJson as number[]) : null,
        }));
      },
    );

    if (docs.length === 0) return [];

    // Try embedding query for hybrid cosine scoring when vectors exist
    let queryVec: number[] | null = null;
    if (docs.some((d) => d.embeddingJson !== null)) {
      try {
        const provider = this.providers.resolve(null);
        if (provider.embed) {
          const res = await provider.embed([query]);
          queryVec = res.vectors[0] ?? null;
        }
      } catch {
        queryVec = null;
      }
    }

    const terms = query
      .toLowerCase()
      .split(/\W+/)
      .filter((t) => t.length >= 2);

    const scored = docs.map((d) => {
      const lower = d.content.toLowerCase();
      const keywordHits = terms.reduce((hits, t) => hits + (lower.includes(t) ? 1 : 0), 0);
      const kwScore = terms.length > 0 ? keywordHits / terms.length : 0;
      const vecScore =
        queryVec && d.embeddingJson ? cosineSimilarity(queryVec, d.embeddingJson) : 0;
      const score = queryVec && d.embeddingJson ? vecScore * 0.65 + kwScore * 0.35 : kwScore;
      return { ...d, score };
    });

    return scored
      .filter((s) => s.score > 0 || scored.length <= topK)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map((s) => ({
        citationId: `D${s.chunkIndex + 1}`,
        documentId: s.documentId,
        documentTitle: s.documentTitle,
        filename: s.filename,
        sectionTitle: s.sectionTitle,
        excerpt: s.content.slice(0, 420),
        score: Number(s.score.toFixed(3)),
      }));
  }

  async ensureDocumentExists(orgId: string, documentId: string) {
    const doc = await this.prisma.runInContext({ organizationId: orgId }, async (tx) =>
      tx.projectDocument.findFirst({ where: { id: documentId, organizationId: orgId } }),
    );
    if (!doc) throw new NotFoundException('Document not found.');
    return doc;
  }
}
