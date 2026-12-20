import {
  ActionItemStatus,
  AIProviderPreference,
  DeliverableStatus,
  DependencyType,
  InvitationStatus,
  MemberStatus,
  MilestoneStatus,
  OrgRole,
  Priority,
  PrismaClient,
  ProjectStatus,
  SprintStatus,
  SprintTaskOutcome,
  TaskStatus,
  TaskType,
  ThemePreference,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';

/**
 * Complete Idempotent Development & Demo Seed Script
 * DEMO CREDENTIALS ONLY — never use these passwords in production.
 */
const prisma = new PrismaClient();
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'PilotDemo!2026';

function daysFromNow(offset: number): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offset);
  return d;
}

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  const userSpecs = [
    {
      email: 'superadmin@projectpilot.local',
      fullName: 'Alex Mercer',
      jobTitle: 'Platform Operator',
      isSuperAdmin: true,
      theme: ThemePreference.DARK,
    },
    {
      email: 'maya@acme.local',
      fullName: 'Maya Lin',
      jobTitle: 'VP of Engineering',
      isSuperAdmin: false,
      theme: ThemePreference.LIGHT,
    },
    {
      email: 'priya@acme.local',
      fullName: 'Priya Nair',
      jobTitle: 'Senior Project Manager',
      isSuperAdmin: false,
      theme: ThemePreference.DARK,
    },
    {
      email: 'devon@acme.local',
      fullName: 'Devon Brooks',
      jobTitle: 'Technical Lead',
      isSuperAdmin: false,
      theme: ThemePreference.SYSTEM,
    },
    {
      email: 'sam@acme.local',
      fullName: 'Sam Patel',
      jobTitle: 'Full-Stack Engineer',
      isSuperAdmin: false,
      theme: ThemePreference.DARK,
    },
    {
      email: 'elena@client.local',
      fullName: 'Elena Vance',
      jobTitle: 'Client Stakeholder',
      isSuperAdmin: false,
      theme: ThemePreference.LIGHT,
    },
    {
      email: 'jordan@betalabs.local',
      fullName: 'Jordan Kim',
      jobTitle: 'Founder & Admin',
      isSuperAdmin: false,
      theme: ThemePreference.DARK,
    },
  ];

  const users = new Map<string, string>();
  for (const spec of userSpecs) {
    const user = await prisma.user.upsert({
      where: { email: spec.email },
      update: {
        fullName: spec.fullName,
        jobTitle: spec.jobTitle,
        isSuperAdmin: spec.isSuperAdmin,
        emailVerifiedAt: new Date(),
      },
      create: {
        email: spec.email,
        passwordHash,
        fullName: spec.fullName,
        jobTitle: spec.jobTitle,
        timezone: 'UTC',
        theme: spec.theme,
        isSuperAdmin: spec.isSuperAdmin,
        emailVerifiedAt: new Date(),
      },
    });
    users.set(spec.email, user.id);
  }

  const acmeOrg = await prisma.organization.upsert({
    where: { slug: 'acme-studio' },
    update: {},
    create: {
      name: 'Acme Studio',
      slug: 'acme-studio',
      description: 'Product engineering organization building cloud SaaS platforms.',
      defaultCurrency: 'USD',
      defaultTimezone: 'America/New_York',
      weeklyWorkHours: 40,
      aiProvider: AIProviderPreference.GEMINI,
      aiMonthlyTokenLimit: 1000000,
    },
  });

  const betaOrg = await prisma.organization.upsert({
    where: { slug: 'beta-labs' },
    update: {},
    create: {
      name: 'Beta Labs',
      slug: 'beta-labs',
      description: 'Independent tenant used to verify strict multi-tenant isolation.',
      defaultCurrency: 'EUR',
      defaultTimezone: 'Europe/London',
      weeklyWorkHours: 38,
      aiProvider: AIProviderPreference.OPENAI,
      aiMonthlyTokenLimit: 500000,
    },
  });

  const memberships: Array<{
    orgId: string;
    email: string;
    role: OrgRole;
    capacity: number;
    rate?: number;
  }> = [
    {
      orgId: acmeOrg.id,
      email: 'maya@acme.local',
      role: OrgRole.ORG_ADMIN,
      capacity: 40,
      rate: 145,
    },
    {
      orgId: acmeOrg.id,
      email: 'priya@acme.local',
      role: OrgRole.PROJECT_MANAGER,
      capacity: 40,
      rate: 120,
    },
    {
      orgId: acmeOrg.id,
      email: 'devon@acme.local',
      role: OrgRole.TEAM_LEAD,
      capacity: 40,
      rate: 130,
    },
    { orgId: acmeOrg.id, email: 'sam@acme.local', role: OrgRole.DEVELOPER, capacity: 40, rate: 95 },
    { orgId: acmeOrg.id, email: 'elena@client.local', role: OrgRole.VIEWER_CLIENT, capacity: 10 },
    {
      orgId: betaOrg.id,
      email: 'jordan@betalabs.local',
      role: OrgRole.ORG_ADMIN,
      capacity: 38,
      rate: 150,
    },
  ];

  for (const m of memberships) {
    const userId = users.get(m.email)!;
    await prisma.organizationMember.upsert({
      where: { organizationId_userId: { organizationId: m.orgId, userId } },
      update: { role: m.role, status: MemberStatus.ACTIVE },
      create: {
        organizationId: m.orgId,
        userId,
        role: m.role,
        status: MemberStatus.ACTIVE,
        weeklyCapacityHours: m.capacity,
        hourlyCostRate: m.rate ?? null,
      },
    });
  }

  const mayaId = users.get('maya@acme.local')!;
  const priyaId = users.get('priya@acme.local')!;
  const devonId = users.get('devon@acme.local')!;
  const samId = users.get('sam@acme.local')!;
  const elenaId = users.get('elena@client.local')!;
  const jordanId = users.get('jordan@betalabs.local')!;

  // Sample pending invite
  const existingInvite = await prisma.organizationInvitation.findFirst({
    where: {
      organizationId: acmeOrg.id,
      email: 'new.engineer@acme.local',
      status: InvitationStatus.PENDING,
    },
  });
  if (!existingInvite) {
    const tokenHash = createHash('sha256')
      .update(randomBytes(32).toString('base64url'))
      .digest('hex');
    await prisma.organizationInvitation.create({
      data: {
        organizationId: acmeOrg.id,
        email: 'new.engineer@acme.local',
        role: OrgRole.DEVELOPER,
        tokenHash,
        invitedById: mayaId,
        status: InvitationStatus.PENDING,
        expiresAt: daysFromNow(7),
      },
    });
  }

  // Teams
  const coreTeam = await prisma.team.upsert({
    where: { organizationId_name: { organizationId: acmeOrg.id, name: 'Platform Engineering' } },
    update: {},
    create: {
      organizationId: acmeOrg.id,
      name: 'Platform Engineering',
      description: 'Core backend, Angular UI, and AI infrastructure.',
      leadUserId: devonId,
    },
  });
  for (const uid of [priyaId, devonId, samId]) {
    await prisma.teamMember.upsert({
      where: { teamId_userId: { teamId: coreTeam.id, userId: uid } },
      update: {},
      create: { organizationId: acmeOrg.id, teamId: coreTeam.id, userId: uid },
    });
  }

  // Labels
  const labelSpecs = [
    { name: 'backend', colorHex: '#2563EB' },
    { name: 'frontend', colorHex: '#7C3AED' },
    { name: 'ai', colorHex: '#059669' },
    { name: 'security', colorHex: '#DC2626' },
    { name: 'design', colorHex: '#D97706' },
  ];
  const labels = new Map<string, string>();
  for (const ls of labelSpecs) {
    const lbl = await prisma.label.upsert({
      where: { organizationId_name: { organizationId: acmeOrg.id, name: ls.name } },
      update: {},
      create: { organizationId: acmeOrg.id, name: ls.name, colorHex: ls.colorHex },
    });
    labels.set(ls.name, lbl.id);
  }

  // Acme Project 1: ProjectPilot Launch
  const ppa = await prisma.project.upsert({
    where: { organizationId_key: { organizationId: acmeOrg.id, key: 'PPA' } },
    update: {},
    create: {
      organizationId: acmeOrg.id,
      key: 'PPA',
      name: 'ProjectPilot Cloud Launch',
      description:
        'End-to-end SaaS platform launch including Agile boards, reporting, and grounded AI assistant.',
      objectives: 'Ship multi-tenant v1.0 with <300ms read API latency and audited AI workflows.',
      scopeSummary:
        'Web workspace, NestJS modular monolith, PostgreSQL + pgvector, Gemini/OpenAI integration.',
      status: ProjectStatus.ACTIVE,
      priority: Priority.CRITICAL,
      startDate: daysFromNow(-21),
      endDate: daysFromNow(42),
      managerId: priyaId,
      estimatedEffortHours: 420,
      taskSeqCounter: 10,
      storySeqCounter: 3,
    },
  });

  // Acme Project 2: Mobile Companion
  await prisma.project.upsert({
    where: { organizationId_key: { organizationId: acmeOrg.id, key: 'MOB' } },
    update: {},
    create: {
      organizationId: acmeOrg.id,
      key: 'MOB',
      name: 'Mobile Companion Planning',
      description: 'Cross-platform Flutter mobile experience consuming the /api/v1 REST APIs.',
      objectives: 'Enable on-the-go task updates, notifications, and AI approval cards.',
      status: ProjectStatus.PLANNING,
      priority: Priority.MEDIUM,
      startDate: daysFromNow(28),
      endDate: daysFromNow(90),
      managerId: priyaId,
      estimatedEffortHours: 220,
    },
  });

  // Beta Labs Isolated Project
  await prisma.project.upsert({
    where: { organizationId_key: { organizationId: betaOrg.id, key: 'BETA' } },
    update: {},
    create: {
      organizationId: betaOrg.id,
      key: 'BETA',
      name: 'Confidential Beta Initiative',
      description: 'Private Beta Labs project — must never be visible to Acme Studio.',
      status: ProjectStatus.ACTIVE,
      priority: Priority.HIGH,
      startDate: daysFromNow(-10),
      endDate: daysFromNow(30),
      managerId: jordanId,
      estimatedEffortHours: 160,
    },
  });

  // Assign members & team to PPA
  for (const pm of [
    { userId: mayaId, role: OrgRole.ORG_ADMIN, alloc: 25 },
    { userId: priyaId, role: OrgRole.PROJECT_MANAGER, alloc: 80 },
    { userId: devonId, role: OrgRole.TEAM_LEAD, alloc: 100 },
    { userId: samId, role: OrgRole.DEVELOPER, alloc: 100 },
    { userId: elenaId, role: OrgRole.VIEWER_CLIENT, alloc: 10 },
  ]) {
    await prisma.projectMember.upsert({
      where: { projectId_userId: { projectId: ppa.id, userId: pm.userId } },
      update: {},
      create: {
        organizationId: acmeOrg.id,
        projectId: ppa.id,
        userId: pm.userId,
        role: pm.role,
        allocationPercent: pm.alloc,
      },
    });
  }
  await prisma.projectTeam.upsert({
    where: { projectId_teamId: { projectId: ppa.id, teamId: coreTeam.id } },
    update: {},
    create: { organizationId: acmeOrg.id, projectId: ppa.id, teamId: coreTeam.id },
  });

  // Only seed rich PPA children once
  const existingTaskCount = await prisma.task.count({ where: { projectId: ppa.id } });
  if (existingTaskCount === 0) {
    // Milestones & Deliverables
    const m1 = await prisma.milestone.create({
      data: {
        organizationId: acmeOrg.id,
        projectId: ppa.id,
        title: 'M1: Security & Tenant Architecture',
        description: 'Auth, RBAC, and PostgreSQL RLS verified.',
        ownerId: devonId,
        dueDate: daysFromNow(-7),
        completedAt: daysFromNow(-6),
        status: MilestoneStatus.COMPLETED,
        position: 1,
      },
    });
    const m2 = await prisma.milestone.create({
      data: {
        organizationId: acmeOrg.id,
        projectId: ppa.id,
        title: 'M2: Agile & Reporting Beta',
        description: 'Kanban, sprints, Gantt timeline, and real-data reports.',
        ownerId: priyaId,
        dueDate: daysFromNow(10),
        status: MilestoneStatus.IN_PROGRESS,
        position: 2,
      },
    });
    const m3 = await prisma.milestone.create({
      data: {
        organizationId: acmeOrg.id,
        projectId: ppa.id,
        title: 'M3: AI Copilot & RAG Launch',
        description: 'Plan generator, risk engine, tool approvals, and pgvector docs.',
        ownerId: devonId,
        dueDate: daysFromNow(32),
        status: MilestoneStatus.PLANNED,
        position: 3,
      },
    });

    await prisma.deliverable.createMany({
      data: [
        {
          organizationId: acmeOrg.id,
          projectId: ppa.id,
          milestoneId: m1.id,
          title: 'Threat Model & RLS Policy Audit',
          status: DeliverableStatus.APPROVED,
          dueDate: daysFromNow(-7),
          isInternal: false,
        },
        {
          organizationId: acmeOrg.id,
          projectId: ppa.id,
          milestoneId: m2.id,
          title: 'Interactive Sprint & Timeline Demo',
          status: DeliverableStatus.IN_PROGRESS,
          dueDate: daysFromNow(10),
          isInternal: false,
        },
        {
          organizationId: acmeOrg.id,
          projectId: ppa.id,
          milestoneId: m3.id,
          title: 'AI Safety Evaluation Report',
          status: DeliverableStatus.DRAFT,
          dueDate: daysFromNow(30),
          isInternal: true,
        },
      ],
    });

    // Budget & Line Items
    const budget = await prisma.projectBudget.create({
      data: {
        organizationId: acmeOrg.id,
        projectId: ppa.id,
        totalBudget: 65000,
        currency: 'USD',
        contingencyPercent: 10,
        warningThresholdPercent: 80,
        notes: 'Approved Q4/Q1 cloud launch budget.',
      },
    });
    await prisma.budgetLineItem.createMany({
      data: [
        {
          organizationId: acmeOrg.id,
          budgetId: budget.id,
          category: 'Engineering',
          label: 'Core Backend & Frontend Build',
          estimatedAmount: 44000,
          actualNonLaborAmount: 0,
        },
        {
          organizationId: acmeOrg.id,
          budgetId: budget.id,
          category: 'Infrastructure',
          label: 'Cloud Run & Cloud SQL Staging',
          estimatedAmount: 6000,
          actualNonLaborAmount: 1850,
        },
        {
          organizationId: acmeOrg.id,
          budgetId: budget.id,
          category: 'AI API',
          label: 'Gemini & OpenAI Token Budget',
          estimatedAmount: 4500,
          actualNonLaborAmount: 620,
        },
        {
          organizationId: acmeOrg.id,
          budgetId: budget.id,
          category: 'QA',
          label: 'Playwright & Security Testing',
          estimatedAmount: 5500,
          actualNonLaborAmount: 0,
        },
      ],
    });

    // Epics & Stories
    const epic1 = await prisma.epic.create({
      data: {
        organizationId: acmeOrg.id,
        projectId: ppa.id,
        title: 'Core Delivery Workspace',
        description: 'Projects, Kanban tasks, dependencies, and sprints.',
        color: '#2563EB',
        status: 'IN_PROGRESS',
        ownerId: devonId,
        startDate: daysFromNow(-21),
        targetDate: daysFromNow(14),
        position: 1,
      },
    });
    const epic2 = await prisma.epic.create({
      data: {
        organizationId: acmeOrg.id,
        projectId: ppa.id,
        title: 'AI Project Manager',
        description: 'Planner, risk analyzer, human-approved tools, and RAG.',
        color: '#059669',
        status: 'OPEN',
        ownerId: priyaId,
        startDate: daysFromNow(5),
        targetDate: daysFromNow(40),
        position: 2,
      },
    });

    const s1 = await prisma.userStory.create({
      data: {
        organizationId: acmeOrg.id,
        projectId: ppa.id,
        epicId: epic1.id,
        storyKey: 'PPA-S1',
        title: 'Track team tasks on Kanban board',
        narrative:
          'As a developer, I want to drag tasks across statuses so progress stays accurate.',
        acceptanceCriteria: 'Status updates persist to Postgres and emit activity logs.',
        storyPoints: 8,
        priority: Priority.HIGH,
        status: 'IN_PROGRESS',
      },
    });
    const s2 = await prisma.userStory.create({
      data: {
        organizationId: acmeOrg.id,
        projectId: ppa.id,
        epicId: epic1.id,
        storyKey: 'PPA-S2',
        title: 'Run two-week Agile sprints',
        narrative:
          'As a PM, I want sprint planning, burndown, and carryover so velocity is measurable.',
        acceptanceCriteria: 'Incomplete tasks require explicit carryover disposition.',
        storyPoints: 13,
        priority: Priority.HIGH,
        status: 'IN_PROGRESS',
      },
    });
    const s3 = await prisma.userStory.create({
      data: {
        organizationId: acmeOrg.id,
        projectId: ppa.id,
        epicId: epic2.id,
        storyKey: 'PPA-S3',
        title: 'Generate reviewed AI project plans',
        narrative: 'As a PM, I want to review and approve AI-generated tasks before saving.',
        acceptanceCriteria: 'Zero writes occur without human approval and idempotency key.',
        storyPoints: 13,
        priority: Priority.CRITICAL,
        status: 'BACKLOG',
      },
    });

    // Sprints
    const sprint1 = await prisma.sprint.create({
      data: {
        organizationId: acmeOrg.id,
        projectId: ppa.id,
        name: 'Sprint 1 — Foundation',
        goal: 'Ship secure auth, multi-tenant orgs, and RLS policy layer.',
        startDate: daysFromNow(-21),
        endDate: daysFromNow(-8),
        status: SprintStatus.COMPLETED,
        committedPoints: 18,
        completedPoints: 18,
        retroWentWell: 'PostgreSQL RLS tests caught a subtle edge case early.',
        retroToImprove: 'Allocate buffer for Docker setup on Windows machines.',
        retroActionItems: 'Document Mailpit and pgvector troubleshooting steps.',
        startedAt: daysFromNow(-21),
        completedAt: daysFromNow(-8),
      },
    });
    const sprint2 = await prisma.sprint.create({
      data: {
        organizationId: acmeOrg.id,
        projectId: ppa.id,
        name: 'Sprint 2 — Execution & Analytics',
        goal: 'Deliver Kanban board, dependencies, timeline, and reports.',
        startDate: daysFromNow(-7),
        endDate: daysFromNow(7),
        status: SprintStatus.ACTIVE,
        committedPoints: 24,
        completedPoints: 8,
        startedAt: daysFromNow(-7),
      },
    });

    // Tasks
    const taskDefs = [
      {
        key: 'PPA-1',
        title: 'Implement JWT + rotating refresh sessions',
        type: TaskType.FEATURE,
        status: TaskStatus.DONE,
        priority: Priority.CRITICAL,
        pts: 5,
        est: 16,
        act: 15,
        start: -20,
        due: -14,
        ms: m1.id,
        st: s1.id,
        assign: [devonId],
        lbl: ['backend', 'security'],
      },
      {
        key: 'PPA-2',
        title: 'Configure PostgreSQL RLS isolation policies',
        type: TaskType.TASK,
        status: TaskStatus.DONE,
        priority: Priority.CRITICAL,
        pts: 8,
        est: 20,
        act: 22,
        start: -19,
        due: -11,
        ms: m1.id,
        st: s1.id,
        assign: [devonId],
        lbl: ['backend', 'security'],
      },
      {
        key: 'PPA-3',
        title: 'Build responsive Angular app shell & theme toggle',
        type: TaskType.FEATURE,
        status: TaskStatus.DONE,
        priority: Priority.HIGH,
        pts: 5,
        est: 14,
        act: 13,
        start: -18,
        due: -9,
        ms: m1.id,
        st: s1.id,
        assign: [samId],
        lbl: ['frontend', 'design'],
      },
      {
        key: 'PPA-4',
        title: 'Implement Kanban drag-and-drop board persistence',
        type: TaskType.FEATURE,
        status: TaskStatus.DONE,
        priority: Priority.HIGH,
        pts: 8,
        est: 18,
        act: 17,
        start: -7,
        due: -1,
        ms: m2.id,
        st: s1.id,
        assign: [samId],
        lbl: ['frontend'],
      },
      {
        key: 'PPA-5',
        title: 'Add DAG cycle detection to task dependencies',
        type: TaskType.TASK,
        status: TaskStatus.IN_REVIEW,
        priority: Priority.HIGH,
        pts: 5,
        est: 12,
        act: 10,
        start: -5,
        due: 2,
        ms: m2.id,
        st: s1.id,
        assign: [devonId],
        lbl: ['backend'],
      },
      {
        key: 'PPA-6',
        title: 'Build Gantt timeline conflict preview endpoint',
        type: TaskType.FEATURE,
        status: TaskStatus.IN_PROGRESS,
        priority: Priority.MEDIUM,
        pts: 5,
        est: 16,
        act: 9,
        start: -3,
        due: 5,
        ms: m2.id,
        st: s2.id,
        assign: [devonId, samId],
        lbl: ['backend', 'frontend'],
      },
      {
        key: 'PPA-7',
        title: 'Fix timezone shift on overdue KPI filter',
        type: TaskType.BUG,
        status: TaskStatus.BLOCKED,
        priority: Priority.CRITICAL,
        pts: 3,
        est: 6,
        act: 4,
        start: -6,
        due: -2,
        ms: m2.id,
        st: s2.id,
        assign: [samId],
        lbl: ['backend'],
      },
      {
        key: 'PPA-8',
        title: 'Design executive weekly status report export',
        type: TaskType.TASK,
        status: TaskStatus.TODO,
        priority: Priority.MEDIUM,
        pts: 3,
        est: 8,
        act: 0,
        start: 1,
        due: 6,
        ms: m2.id,
        st: s2.id,
        assign: [priyaId],
        lbl: ['design'],
      },
      {
        key: 'PPA-9',
        title: 'Implement Gemini & OpenAI REST provider adapters',
        type: TaskType.FEATURE,
        status: TaskStatus.BACKLOG,
        priority: Priority.HIGH,
        pts: 8,
        est: 24,
        act: 0,
        start: 8,
        due: 20,
        ms: m3.id,
        st: s3.id,
        assign: [devonId],
        lbl: ['ai', 'backend'],
      },
      {
        key: 'PPA-10',
        title: 'Build AI Plan Draft review & approval transaction',
        type: TaskType.FEATURE,
        status: TaskStatus.BACKLOG,
        priority: Priority.HIGH,
        pts: 5,
        est: 18,
        act: 0,
        start: 18,
        due: 28,
        ms: m3.id,
        st: s3.id,
        assign: [samId],
        lbl: ['ai', 'frontend'],
      },
    ];

    const createdTasks = new Map<string, string>();
    for (let i = 0; i < taskDefs.length; i++) {
      const td = taskDefs[i]!;
      const task = await prisma.task.create({
        data: {
          organizationId: acmeOrg.id,
          projectId: ppa.id,
          userStoryId: td.st,
          milestoneId: td.ms,
          taskKey: td.key,
          title: td.title,
          description: `Implementation scope for ${td.title}.`,
          acceptanceCriteria: 'Verified with unit/integration tests and peer review.',
          type: td.type,
          status: td.status,
          priority: td.priority,
          startDate: daysFromNow(td.start),
          dueDate: daysFromNow(td.due),
          completedAt: td.status === TaskStatus.DONE ? daysFromNow(td.due) : null,
          estimatedHours: td.est,
          actualHours: td.act,
          storyPoints: td.pts,
          position: i,
          createdById: priyaId,
        },
      });
      createdTasks.set(td.key, task.id);

      for (const uid of td.assign) {
        await prisma.taskAssignee.create({
          data: { organizationId: acmeOrg.id, taskId: task.id, userId: uid, assignedById: priyaId },
        });
      }
      for (const lName of td.lbl) {
        const lid = labels.get(lName);
        if (lid) {
          await prisma.taskLabel.create({
            data: { organizationId: acmeOrg.id, taskId: task.id, labelId: lid },
          });
        }
      }
      if (td.act > 0 && td.assign[0]) {
        await prisma.timeEntry.create({
          data: {
            organizationId: acmeOrg.id,
            projectId: ppa.id,
            taskId: task.id,
            userId: td.assign[0],
            workDate: daysFromNow(Math.min(td.due, -1)),
            hours: td.act,
            isBillable: true,
            hourlyRateSnapshot: td.assign[0] === devonId ? 130 : 95,
            note: `Logged progress on ${td.key}`,
          },
        });
      }
    }

    // Subtask under PPA-6
    await prisma.task.create({
      data: {
        organizationId: acmeOrg.id,
        projectId: ppa.id,
        parentTaskId: createdTasks.get('PPA-6')!,
        taskKey: 'PPA-11',
        title: 'Write reschedule cascade unit test cases',
        status: TaskStatus.TODO,
        priority: Priority.MEDIUM,
        estimatedHours: 4,
        createdById: devonId,
      },
    });
    await prisma.project.update({ where: { id: ppa.id }, data: { taskSeqCounter: 11 } });

    // Dependencies
    await prisma.taskDependency.createMany({
      data: [
        {
          organizationId: acmeOrg.id,
          projectId: ppa.id,
          sourceTaskId: createdTasks.get('PPA-5')!,
          targetTaskId: createdTasks.get('PPA-6')!,
          type: DependencyType.BLOCKS,
        },
        {
          organizationId: acmeOrg.id,
          projectId: ppa.id,
          sourceTaskId: createdTasks.get('PPA-7')!,
          targetTaskId: createdTasks.get('PPA-8')!,
          type: DependencyType.BLOCKS,
        },
        {
          organizationId: acmeOrg.id,
          projectId: ppa.id,
          sourceTaskId: createdTasks.get('PPA-9')!,
          targetTaskId: createdTasks.get('PPA-10')!,
          type: DependencyType.BLOCKS,
        },
      ],
    });

    // Sprint Task mappings
    for (const k of ['PPA-1', 'PPA-2', 'PPA-3']) {
      await prisma.sprintTask.create({
        data: {
          organizationId: acmeOrg.id,
          sprintId: sprint1.id,
          taskId: createdTasks.get(k)!,
          outcome: SprintTaskOutcome.COMPLETED,
          pointsSnapshot: k === 'PPA-2' ? 8 : 5,
          resolvedAt: daysFromNow(-8),
        },
      });
    }
    for (const [k, outcome, pts] of [
      ['PPA-4', SprintTaskOutcome.COMPLETED, 8],
      ['PPA-5', SprintTaskOutcome.COMMITTED, 5],
      ['PPA-6', SprintTaskOutcome.COMMITTED, 5],
      ['PPA-7', SprintTaskOutcome.COMMITTED, 3],
      ['PPA-8', SprintTaskOutcome.COMMITTED, 3],
    ] as const) {
      await prisma.sprintTask.create({
        data: {
          organizationId: acmeOrg.id,
          sprintId: sprint2.id,
          taskId: createdTasks.get(k)!,
          outcome,
          pointsSnapshot: pts,
        },
      });
    }

    // Burndown Snapshots for Sprint 2
    for (const [offset, rem, comp] of [
      [-7, 24, 0],
      [-5, 22, 2],
      [-3, 18, 6],
      [-1, 16, 8],
      [0, 16, 8],
    ] as const) {
      await prisma.sprintSnapshot.create({
        data: {
          organizationId: acmeOrg.id,
          sprintId: sprint2.id,
          snapshotDate: daysFromNow(offset),
          remainingPoints: rem,
          completedPoints: comp,
          scopeTotalPoints: 24,
          remainingHours: rem * 2.5,
        },
      });
    }

    // Comments, Discussion & Meeting Note
    await prisma.taskComment.create({
      data: {
        organizationId: acmeOrg.id,
        projectId: ppa.id,
        taskId: createdTasks.get('PPA-7')!,
        authorId: devonId,
        bodyMd: '@sam@acme.local blocking report sign-off until UTC date comparison is fixed.',
      },
    });
    const disc = await prisma.discussion.create({
      data: {
        organizationId: acmeOrg.id,
        projectId: ppa.id,
        authorId: priyaId,
        title: 'AI Launch Readiness Checklist',
        bodyMd:
          'Let us confirm evaluation datasets, rate limits, and confirmation UX before enabling live API keys.',
        isPinned: true,
      },
    });
    await prisma.discussionPost.create({
      data: {
        organizationId: acmeOrg.id,
        discussionId: disc.id,
        authorId: devonId,
        bodyMd: 'Human approval gates and idempotency keys are mandatory for every mutating tool.',
      },
    });

    const note = await prisma.meetingNote.create({
      data: {
        organizationId: acmeOrg.id,
        projectId: ppa.id,
        title: 'Sprint 2 Mid-Point Check-In',
        meetingDate: daysFromNow(-1),
        attendeeIds: [priyaId, devonId, samId],
        notesMd: 'Reviewed Kanban progress, overdue bug PPA-7, and Q1 AI planning rollout.',
        createdById: priyaId,
      },
    });
    await prisma.decision.create({
      data: {
        organizationId: acmeOrg.id,
        meetingNoteId: note.id,
        title: 'Require confirmation on all AI write tools',
        rationale: 'Prevents accidental board mutations or duplicate tasks.',
        decidedById: priyaId,
      },
    });
    await prisma.actionItem.create({
      data: {
        organizationId: acmeOrg.id,
        meetingNoteId: note.id,
        description: 'Publish staging Docker Compose verification notes',
        ownerId: samId,
        dueDate: daysFromNow(4),
        status: ActionItemStatus.OPEN,
      },
    });

    await prisma.notification.create({
      data: {
        organizationId: acmeOrg.id,
        userId: samId,
        type: 'MENTION',
        title: 'You were mentioned on PPA-7',
        body: 'Devon Brooks mentioned you on "Fix timezone shift on overdue KPI filter".',
        entityType: 'task',
        entityId: createdTasks.get('PPA-7')!,
      },
    });
    await prisma.activityLog.create({
      data: {
        organizationId: acmeOrg.id,
        projectId: ppa.id,
        actorId: priyaId,
        entityType: 'project',
        entityId: ppa.id,
        action: 'project.seeded',
        metadataJson: { note: 'Demo workspace initialized' },
      },
    });
  }

  console.log('Seed complete.');
  console.log('  Orgs: Acme Studio (acme-studio, PPA + MOB), Beta Labs (beta-labs, BETA)');
  console.log('  Demo password:', DEMO_PASSWORD);
  console.log(
    '  Users: superadmin@projectpilot.local, maya@acme.local, priya@acme.local, devon@acme.local, sam@acme.local, elena@client.local, jordan@betalabs.local',
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
