import { computeProjectHealth } from '../src/projects/projects.service';
import { findDependencyCycle } from '../src/tasks/dependency-graph';
import { chunkText, cosineSimilarity } from '../src/ai/rag/rag.service';
import { ProjectHealth } from '@projectpilot/shared-types';

describe('Domain Business Rules (unit)', () => {
  describe('findDependencyCycle (DAG cycle detection)', () => {
    it('allows valid acyclic chains', () => {
      const edges = [
        { sourceTaskId: 'A', targetTaskId: 'B' },
        { sourceTaskId: 'B', targetTaskId: 'C' },
      ];
      expect(findDependencyCycle(edges, { sourceTaskId: 'C', targetTaskId: 'D' })).toBeNull();
    });

    it('rejects self-dependency', () => {
      expect(findDependencyCycle([], { sourceTaskId: 'A', targetTaskId: 'A' })).toEqual(['A', 'A']);
    });

    it('detects 2-node and 3-node cycles and returns exact cycle path', () => {
      const edges = [
        { sourceTaskId: 'A', targetTaskId: 'B' },
        { sourceTaskId: 'B', targetTaskId: 'C' },
      ];
      expect(findDependencyCycle(edges, { sourceTaskId: 'B', targetTaskId: 'A' })).toEqual([
        'B',
        'A',
        'B',
      ]);
      expect(findDependencyCycle(edges, { sourceTaskId: 'C', targetTaskId: 'A' })).toEqual([
        'C',
        'A',
        'B',
        'C',
      ]);
    });
  });

  describe('computeProjectHealth', () => {
    it('returns ON_TRACK when no overdue, blocked, or missed milestones', () => {
      const res = computeProjectHealth({
        totalTasks: 10,
        overdueTasks: 0,
        blockedTasks: 0,
        missedMilestones: 0,
      });
      expect(res.health).toBe(ProjectHealth.ON_TRACK);
    });

    it('returns AT_RISK for a single overdue or blocked task', () => {
      expect(
        computeProjectHealth({
          totalTasks: 10,
          overdueTasks: 1,
          blockedTasks: 0,
          missedMilestones: 0,
        }).health,
      ).toBe(ProjectHealth.AT_RISK);
      expect(
        computeProjectHealth({
          totalTasks: 10,
          overdueTasks: 0,
          blockedTasks: 1,
          missedMilestones: 0,
        }).health,
      ).toBe(ProjectHealth.AT_RISK);
    });

    it('returns CRITICAL for high overdue ratio, 3+ blockers, or 2+ missed milestones', () => {
      expect(
        computeProjectHealth({
          totalTasks: 10,
          overdueTasks: 3,
          blockedTasks: 0,
          missedMilestones: 0,
        }).health,
      ).toBe(ProjectHealth.CRITICAL);
      expect(
        computeProjectHealth({
          totalTasks: 10,
          overdueTasks: 0,
          blockedTasks: 3,
          missedMilestones: 0,
        }).health,
      ).toBe(ProjectHealth.CRITICAL);
      expect(
        computeProjectHealth({
          totalTasks: 10,
          overdueTasks: 0,
          blockedTasks: 0,
          missedMilestones: 2,
        }).health,
      ).toBe(ProjectHealth.CRITICAL);
    });
  });

  describe('RAG text chunking & cosine similarity', () => {
    it('chunks markdown text with overlap and preserves headings', () => {
      const doc = `# Architecture\n${'Paragraph line about multi-tenant isolation. '.repeat(60)}\n\n## Security\n${'Details about RLS policies. '.repeat(40)}`;
      const chunks = chunkText(doc, 900, 150);
      expect(chunks.length).toBeGreaterThan(2);
      expect(chunks[0]!.sectionTitle).toBe('Architecture');
    });

    it('computes accurate cosine similarity', () => {
      expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1, 5);
      expect(cosineSimilarity([1, 0, 0], [0, 1, 0])).toBeCloseTo(0, 5);
    });
  });
});
