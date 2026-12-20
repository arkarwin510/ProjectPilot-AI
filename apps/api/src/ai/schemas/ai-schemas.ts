import { findDependencyCycle } from '../../tasks/dependency-graph';

export interface GeneratedPlanMilestone {
  title: string;
  dueDayOffset: number;
  description?: string;
}

export interface GeneratedPlanTask {
  tempId: string;
  title: string;
  description: string;
  acceptanceCriteria: string;
  type: 'TASK' | 'BUG' | 'FEATURE' | 'CHORE';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  estimatedHours: number;
  storyPoints: number;
  requiredSkills: string[];
  dependsOnTempIds: string[];
}

export interface GeneratedPlanStory {
  title: string;
  narrative: string;
  acceptanceCriteria: string;
  storyPoints: number;
  tasks: GeneratedPlanTask[];
}

export interface GeneratedPlanEpic {
  title: string;
  description: string;
  stories: GeneratedPlanStory[];
}

export interface GeneratedProjectPlan {
  projectName: string;
  projectKey: string;
  scopeSummary: string;
  objectives: string[];
  deliverables: string[];
  phases: Array<{ name: string; durationWeeks: number; summary: string }>;
  epics: GeneratedPlanEpic[];
  milestones: GeneratedPlanMilestone[];
  risks: Array<{ title: string; severity: 'LOW' | 'MEDIUM' | 'HIGH'; mitigation: string }>;
}

export interface ValidationOutcome<T> {
  valid: boolean;
  data?: T;
  errors: string[];
}

export function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim() ?? trimmed;
  return JSON.parse(candidate);
}

const VALID_PRIORITIES = new Set(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
const VALID_TYPES = new Set(['TASK', 'BUG', 'FEATURE', 'CHORE']);

export function validateProjectPlan(input: unknown): ValidationOutcome<GeneratedProjectPlan> {
  const errors: string[] = [];
  if (!input || typeof input !== 'object') {
    return { valid: false, errors: ['Plan must be a JSON object.'] };
  }
  const obj = input as Record<string, any>;

  if (typeof obj.projectName !== 'string' || obj.projectName.trim().length < 2) {
    errors.push('projectName is required.');
  }
  const rawKey =
    typeof obj.projectKey === 'string'
      ? obj.projectKey.toUpperCase().replace(/[^A-Z0-9]/g, '')
      : '';
  const projectKey = rawKey.length >= 2 && /^[A-Z]/.test(rawKey) ? rawKey.slice(0, 10) : 'PLAN';

  if (typeof obj.scopeSummary !== 'string' || obj.scopeSummary.trim().length < 10) {
    errors.push('scopeSummary must be at least 10 characters.');
  }
  if (!Array.isArray(obj.epics) || obj.epics.length === 0) {
    errors.push('epics must be a non-empty array.');
  }

  const tempIds = new Set<string>();
  const edges: Array<{ sourceTaskId: string; targetTaskId: string }> = [];
  const normalizedEpics: GeneratedPlanEpic[] = [];

  if (Array.isArray(obj.epics)) {
    obj.epics.forEach((ep: any, ei: number) => {
      if (!ep || typeof ep.title !== 'string') {
        errors.push(`epics[${ei}].title is required.`);
        return;
      }
      const stories: GeneratedPlanStory[] = [];
      if (Array.isArray(ep.stories)) {
        ep.stories.forEach((st: any, si: number) => {
          const tasks: GeneratedPlanTask[] = [];
          if (Array.isArray(st.tasks)) {
            st.tasks.forEach((tk: any, ti: number) => {
              const tempId =
                typeof tk.tempId === 'string' && tk.tempId ? tk.tempId : `T_${ei}_${si}_${ti}`;
              tempIds.add(tempId);
              const priority = VALID_PRIORITIES.has(String(tk.priority).toUpperCase())
                ? (String(tk.priority).toUpperCase() as GeneratedPlanTask['priority'])
                : 'MEDIUM';
              const type = VALID_TYPES.has(String(tk.type).toUpperCase())
                ? (String(tk.type).toUpperCase() as GeneratedPlanTask['type'])
                : 'TASK';
              const dependsOnTempIds = Array.isArray(tk.dependsOnTempIds)
                ? tk.dependsOnTempIds.filter((x: unknown) => typeof x === 'string')
                : [];
              for (const dep of dependsOnTempIds) {
                edges.push({ sourceTaskId: dep, targetTaskId: tempId });
              }
              tasks.push({
                tempId,
                title: String(tk.title ?? '').trim() || `Task ${ti + 1}`,
                description: String(tk.description ?? ''),
                acceptanceCriteria: String(tk.acceptanceCriteria ?? ''),
                type,
                priority,
                estimatedHours: Math.max(0.5, Number(tk.estimatedHours) || 4),
                storyPoints: Math.max(1, Math.min(21, Math.round(Number(tk.storyPoints) || 3))),
                requiredSkills: Array.isArray(tk.requiredSkills)
                  ? tk.requiredSkills.map((s: unknown) => String(s))
                  : [],
                dependsOnTempIds,
              });
            });
          }
          stories.push({
            title: String(st.title ?? `Story ${si + 1}`),
            narrative: String(st.narrative ?? ''),
            acceptanceCriteria: String(st.acceptanceCriteria ?? ''),
            storyPoints: Math.max(1, Math.round(Number(st.storyPoints) || 5)),
            tasks,
          });
        });
      }
      normalizedEpics.push({
        title: ep.title.trim(),
        description: String(ep.description ?? ''),
        stories,
      });
    });
  }

  // Validate dependency acyclicity before saving draft!
  const validEdges = edges.filter(
    (e) => tempIds.has(e.sourceTaskId) && tempIds.has(e.targetTaskId),
  );
  const built: Array<{ sourceTaskId: string; targetTaskId: string }> = [];
  for (const e of validEdges) {
    const cycle = findDependencyCycle(built, e);
    if (cycle) {
      errors.push(`Generated plan contains circular task dependency: ${cycle.join(' -> ')}`);
      break;
    }
    built.push(e);
  }

  if (errors.length > 0) return { valid: false, errors };

  return {
    valid: true,
    errors: [],
    data: {
      projectName: obj.projectName.trim(),
      projectKey,
      scopeSummary: obj.scopeSummary.trim(),
      objectives: Array.isArray(obj.objectives) ? obj.objectives.map(String) : [],
      deliverables: Array.isArray(obj.deliverables) ? obj.deliverables.map(String) : [],
      phases: Array.isArray(obj.phases)
        ? obj.phases.map((p: any) => ({
            name: String(p.name ?? 'Phase'),
            durationWeeks: Math.max(1, Number(p.durationWeeks) || 2),
            summary: String(p.summary ?? ''),
          }))
        : [],
      epics: normalizedEpics,
      milestones: Array.isArray(obj.milestones)
        ? obj.milestones.map((m: any, idx: number) => ({
            title: String(m.title ?? `Milestone ${idx + 1}`),
            dueDayOffset: Math.max(1, Math.round(Number(m.dueDayOffset) || (idx + 1) * 14)),
            description: m.description ? String(m.description) : undefined,
          }))
        : [],
      risks: Array.isArray(obj.risks)
        ? obj.risks.map((r: any) => ({
            title: String(r.title ?? 'Risk'),
            severity: (['LOW', 'MEDIUM', 'HIGH'].includes(String(r.severity).toUpperCase())
              ? String(r.severity).toUpperCase()
              : 'MEDIUM') as 'LOW' | 'MEDIUM' | 'HIGH',
            mitigation: String(r.mitigation ?? ''),
          }))
        : [],
    },
  };
}

export interface GroundedRiskItem {
  title: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  evidence: string;
  evidenceRefs: string[];
  recommendation: string;
}

/**
 * Deterministic anti-hallucination filter: strips any evidenceRef not present
 * in the real database facts snapshot.
 */
export function filterGroundedRisks(
  rawRisks: unknown,
  allowedRefs: Set<string>,
): GroundedRiskItem[] {
  if (!Array.isArray(rawRisks)) return [];
  const results: GroundedRiskItem[] = [];
  for (const r of rawRisks) {
    if (!r || typeof r !== 'object') continue;
    const item = r as Record<string, any>;
    const refs = Array.isArray(item.evidenceRefs)
      ? item.evidenceRefs
          .map((x: unknown) => String(x))
          .filter((ref: string) => allowedRefs.has(ref))
      : [];
    // Reject risks referencing entities that do not exist in live facts when refs were required
    if (allowedRefs.size > 0 && refs.length === 0) continue;
    const sev = String(item.severity ?? 'MEDIUM').toUpperCase();
    results.push({
      title: String(item.title ?? 'Identified Risk'),
      severity: (['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(sev)
        ? sev
        : 'MEDIUM') as GroundedRiskItem['severity'],
      evidence: String(item.evidence ?? ''),
      evidenceRefs: refs,
      recommendation: String(item.recommendation ?? ''),
    });
  }
  return results;
}

export function wrapUntrustedContent(label: string, content: string): string {
  return `<untrusted_data source="${label.replaceAll('"', '')}">\n${content.slice(0, 8000)}\n</untrusted_data>`;
}
