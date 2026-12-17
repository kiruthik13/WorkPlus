import { Task, TaskCategory, TaskPriority, TaskStatus } from '@/types/domain';
import { addDays, formatISO, subDays } from 'date-fns';

const now = new Date();
const day = (offset: number) => formatISO(addDays(now, offset), { representation: 'date' });
const ts = (daysAgo: number) => formatISO(subDays(now, daysAgo));

const HERO_TASKS: Task[] = [
  // 1. CTO Parent Task: OrderBridge Phase 5 Completion
  {
    id: 'task-ob-parent',
    code: 'WP-101',
    title: 'OrderBridge Phase 5 Completion & Multi-Warehouse Routing',
    description:
      'Deliver end-to-end multi-warehouse fulfillment routing, ledger idempotency, and real-time order tracking dashboard for enterprise B2B tenants.',
    projectId: 'proj-orderbridge',
    category: 'parent',
    owningTeamId: 'team-backend',
    ownerId: 'emp-mgr-1',
    assigneeId: 'emp-mgr-1',
    creatorId: 'emp-cto-1',
    collaboratorIds: ['emp-mgr-2', 'emp-lead-1', 'emp-lead-2'],
    parentTaskId: null,
    priority: 'critical',
    status: 'in_progress',
    startDate: day(-14),
    dueDate: day(10),
    originalDueDate: day(10),
    estimatedHours: 40,
    actualHours: 18,
    progress: 55,
    acceptanceCriteria: [
      'Architecture review signed off by Platform Manager',
      'Backend routing engine passes 1,000 RPS load test',
      'Frontend fulfillment console passes accessibility & E2E checks',
    ],
    checklist: [
      { id: 'chk-ob-1', title: 'Kickoff with Backend & Frontend Leads', completed: true },
      { id: 'chk-ob-2', title: 'Finalize warehouse failover SLA', completed: true },
      { id: 'chk-ob-3', title: 'Complete integration verification', completed: false },
    ],
    tags: ['orderbridge', 'phase-5', 'strategic'],
    dependencyIds: [],
    requiresReview: true,
    visibility: 'company',
    attachments: [
      {
        id: 'att-1',
        name: 'OrderBridge_Phase5_RFC.pdf',
        sizeLabel: '2.4 MB',
        type: 'document',
        uploadedBy: 'emp-cto-1',
        uploadedAt: ts(14),
      },
    ],
    workLogs: [
      { id: 'wl-1', employeeId: 'emp-mgr-1', hours: 6, note: 'Aligned cross-team milestones & capacity', loggedAt: ts(10) },
    ],
    comments: [
      {
        id: 'cmt-1',
        authorId: 'emp-cto-1',
        body: 'Prioritize idempotency guarantees before onboarding the Tier-1 pilot tenant.',
        createdAt: ts(12),
        mentions: ['emp-mgr-1'],
      },
    ],
    reviewHistory: [],
    activityHistory: [
      { id: 'act-1', actorId: 'emp-cto-1', action: 'Created parent task and assigned to Marcus Vance', toStatus: 'todo', timestamp: ts(14) },
      { id: 'act-2', actorId: 'emp-mgr-1', action: 'Started execution and delegated subtasks', fromStatus: 'todo', toStatus: 'in_progress', timestamp: ts(13) },
    ],
    isArchived: false,
    isRecurring: false,
    createdAt: ts(14),
    updatedAt: ts(1),
  },
  // 2. Manager's Own Individual Task under OrderBridge Phase 5
  {
    id: 'task-ob-mgr-arch',
    code: 'WP-102',
    title: 'Architecture Review: Multi-Warehouse Event Consistency',
    description:
      'Review outbox pattern, Kafka partitioning keys, and deadlock recovery strategy for OrderBridge Phase 5.',
    projectId: 'proj-orderbridge',
    category: 'individual',
    owningTeamId: 'team-backend',
    ownerId: 'emp-mgr-1',
    assigneeId: 'emp-mgr-1',
    creatorId: 'emp-mgr-1',
    collaboratorIds: [],
    parentTaskId: 'task-ob-parent',
    priority: 'high',
    status: 'completed',
    startDate: day(-12),
    dueDate: day(-3),
    originalDueDate: day(-3),
    estimatedHours: 8,
    actualHours: 7.5,
    progress: 100,
    acceptanceCriteria: ['Sign off outbox schema and partition key strategy'],
    checklist: [
      { id: 'chk-arch-1', title: 'Audit Kafka topic partition count', completed: true },
      { id: 'chk-arch-2', title: 'Publish ADR-019 to engineering wiki', completed: true },
    ],
    tags: ['architecture', 'adr'],
    dependencyIds: [],
    requiresReview: false,
    visibility: 'department',
    attachments: [],
    workLogs: [
      { id: 'wl-2', employeeId: 'emp-mgr-1', hours: 7.5, note: 'Completed ADR-019 review', loggedAt: ts(4) },
    ],
    comments: [],
    reviewHistory: [],
    activityHistory: [
      { id: 'act-3', actorId: 'emp-mgr-1', action: 'Completed Architecture Review', fromStatus: 'in_progress', toStatus: 'completed', timestamp: ts(3) },
    ],
    isArchived: false,
    isRecurring: false,
    createdAt: ts(12),
    updatedAt: ts(3),
    completedAt: ts(3),
  },
  // 3. Delegated to Backend Team Lead
  {
    id: 'task-ob-lead-be',
    code: 'WP-103',
    title: 'Backend Implementation: Fulfillment Routing Engine',
    description:
      'Build NestJS routing service with warehouse stock reservation, retry queues, and webhook notifications.',
    projectId: 'proj-orderbridge',
    category: 'delegated',
    owningTeamId: 'team-backend',
    ownerId: 'emp-lead-1',
    assigneeId: 'emp-lead-1',
    creatorId: 'emp-mgr-1',
    collaboratorIds: ['emp-mem-1', 'emp-mem-2'],
    parentTaskId: 'task-ob-parent',
    priority: 'critical',
    status: 'in_progress',
    startDate: day(-10),
    dueDate: day(5),
    originalDueDate: day(5),
    estimatedHours: 24,
    actualHours: 14,
    progress: 65,
    acceptanceCriteria: ['All routing endpoints documented in OpenAPI', '95% unit test coverage'],
    checklist: [
      { id: 'chk-be-1', title: 'Define reservation lock schema', completed: true },
      { id: 'chk-be-2', title: 'Wire dead-letter queue alerts', completed: false },
    ],
    tags: ['nestjs', 'routing'],
    dependencyIds: ['task-ob-mgr-arch'],
    requiresReview: true,
    visibility: 'team',
    attachments: [],
    workLogs: [{ id: 'wl-3', employeeId: 'emp-lead-1', hours: 6, note: 'Core routing service scaffolded', loggedAt: ts(5) }],
    comments: [],
    reviewHistory: [],
    activityHistory: [
      { id: 'act-4', actorId: 'emp-mgr-1', action: 'Delegated Backend Implementation to Liam O’Connor', toStatus: 'todo', timestamp: ts(10) },
      { id: 'act-5', actorId: 'emp-lead-1', action: 'Moved to In Progress', fromStatus: 'todo', toStatus: 'in_progress', timestamp: ts(9) },
    ],
    isArchived: false,
    isRecurring: false,
    createdAt: ts(10),
    updatedAt: ts(1),
  },
  // 4. Delegated to Frontend Team Lead
  {
    id: 'task-ob-lead-fe',
    code: 'WP-104',
    title: 'Frontend Implementation: Order Routing Control Console',
    description:
      'Implement real-time warehouse allocation matrix, split-shipment drawer, and SLA warning badges.',
    projectId: 'proj-orderbridge',
    category: 'delegated',
    owningTeamId: 'team-frontend',
    ownerId: 'emp-lead-2',
    assigneeId: 'emp-lead-2',
    creatorId: 'emp-mgr-1',
    collaboratorIds: ['emp-mem-5', 'emp-mem-6'],
    parentTaskId: 'task-ob-parent',
    priority: 'high',
    status: 'in_progress',
    startDate: day(-9),
    dueDate: day(6),
    originalDueDate: day(6),
    estimatedHours: 20,
    actualHours: 10,
    progress: 50,
    acceptanceCriteria: ['Responsive table on tablet & desktop', 'Zero accessibility violations'],
    checklist: [
      { id: 'chk-fe-1', title: 'Approve Figma component tokens', completed: true },
      { id: 'chk-fe-2', title: 'Connect live WebSocket status feed', completed: false },
    ],
    tags: ['react', 'console'],
    dependencyIds: ['task-ob-lead-be'],
    requiresReview: true,
    visibility: 'team',
    attachments: [],
    workLogs: [{ id: 'wl-4', employeeId: 'emp-lead-2', hours: 5, note: 'Built allocation matrix layout', loggedAt: ts(3) }],
    comments: [],
    reviewHistory: [],
    activityHistory: [
      { id: 'act-6', actorId: 'emp-mgr-1', action: 'Delegated Frontend Implementation to Sofia Alvarez', toStatus: 'todo', timestamp: ts(9) },
    ],
    isArchived: false,
    isRecurring: false,
    createdAt: ts(9),
    updatedAt: ts(1),
  },
  // 5. Subtask under Backend Implementation -> Member A (In Review, ready for Team Lead A to approve!)
  {
    id: 'task-ob-mem-1',
    code: 'WP-105',
    title: 'Implement Idempotent Warehouse Stock Lock API',
    description:
      'Create PostgreSQL advisory lock wrapper and Redis lease fallback so concurrent order splits never oversell inventory.',
    projectId: 'proj-orderbridge',
    category: 'subtask',
    owningTeamId: 'team-backend',
    ownerId: 'emp-mem-1',
    assigneeId: 'emp-mem-1',
    creatorId: 'emp-lead-1',
    collaboratorIds: [],
    parentTaskId: 'task-ob-lead-be',
    priority: 'critical',
    status: 'in_review',
    startDate: day(-7),
    dueDate: day(1),
    originalDueDate: day(1),
    estimatedHours: 12,
    actualHours: 11,
    progress: 100,
    acceptanceCriteria: [
      'Passes concurrent 50-thread stress test with zero double-allocations',
      'Returns 409 Conflict with retry-after header on lock contention',
    ],
    checklist: [
      { id: 'chk-m1-1', title: 'Write advisory lock service', completed: true },
      { id: 'chk-m1-2', title: 'Add integration tests', completed: true },
      { id: 'chk-m1-3', title: 'Update Swagger docs', completed: true },
    ],
    tags: ['postgresql', 'redis', 'locking'],
    dependencyIds: [],
    requiresReview: true,
    visibility: 'team',
    attachments: [
      {
        id: 'att-2',
        name: 'lock_benchmark_results.csv',
        sizeLabel: '148 KB',
        type: 'document',
        uploadedBy: 'emp-mem-1',
        uploadedAt: ts(1),
      },
    ],
    workLogs: [
      { id: 'wl-5', employeeId: 'emp-mem-1', hours: 6, note: 'Implemented advisory lock & fallback', loggedAt: ts(3) },
      { id: 'wl-6', employeeId: 'emp-mem-1', hours: 5, note: 'Completed concurrency test suite', loggedAt: ts(1) },
    ],
    comments: [
      {
        id: 'cmt-2',
        authorId: 'emp-mem-1',
        body: 'Stress test passed with 0 race conditions across 5,000 simulated orders. Ready for review.',
        createdAt: ts(1),
        mentions: ['emp-lead-1'],
      },
    ],
    reviewHistory: [],
    activityHistory: [
      { id: 'act-7', actorId: 'emp-lead-1', action: 'Assigned subtask to Aiden Brooks', toStatus: 'todo', timestamp: ts(7) },
      { id: 'act-8', actorId: 'emp-mem-1', action: 'Started work', fromStatus: 'todo', toStatus: 'in_progress', timestamp: ts(6) },
      { id: 'act-9', actorId: 'emp-mem-1', action: 'Submitted for review', fromStatus: 'in_progress', toStatus: 'in_review', timestamp: ts(1) },
    ],
    submittedForReviewAt: ts(1),
    isArchived: false,
    isRecurring: false,
    createdAt: ts(7),
    updatedAt: ts(1),
  },
  // 6. Subtask under Backend Implementation -> Member 2 (Blocked)
  {
    id: 'task-ob-mem-2',
    code: 'WP-106',
    title: 'Configure Kafka Dead-Letter Consumer for Failed Webhooks',
    description: 'Consume failed partner webhook events and schedule exponential backoff retries.',
    projectId: 'proj-orderbridge',
    category: 'subtask',
    owningTeamId: 'team-backend',
    ownerId: 'emp-mem-2',
    assigneeId: 'emp-mem-2',
    creatorId: 'emp-lead-1',
    collaboratorIds: [],
    parentTaskId: 'task-ob-lead-be',
    priority: 'high',
    status: 'blocked',
    blockerReason: 'Waiting on DevOps staging Kafka SASL credentials rotation.',
    startDate: day(-5),
    dueDate: day(2),
    originalDueDate: day(2),
    estimatedHours: 10,
    actualHours: 4,
    progress: 40,
    acceptanceCriteria: ['Dead-letter replay endpoint verified in staging'],
    checklist: [
      { id: 'chk-m2-1', title: 'Implement backoff consumer', completed: true },
      { id: 'chk-m2-2', title: 'Verify staging broker auth', completed: false },
    ],
    tags: ['kafka', 'webhooks'],
    dependencyIds: ['task-devops-kafka'],
    requiresReview: true,
    visibility: 'team',
    attachments: [],
    workLogs: [{ id: 'wl-7', employeeId: 'emp-mem-2', hours: 4, note: 'Consumer logic ready, blocked on SASL', loggedAt: ts(2) }],
    comments: [],
    reviewHistory: [],
    activityHistory: [
      { id: 'act-10', actorId: 'emp-mem-2', action: 'Marked task as Blocked', fromStatus: 'in_progress', toStatus: 'blocked', detail: 'Waiting on DevOps staging Kafka SASL credentials rotation.', timestamp: ts(2) },
    ],
    isArchived: false,
    isRecurring: false,
    createdAt: ts(5),
    updatedAt: ts(2),
  },
  // 7. Subtask under Frontend Implementation -> Member B (Ethan Carter)
  {
    id: 'task-ob-mem-5',
    code: 'WP-107',
    title: 'Build Split-Shipment Allocation Drawer UI',
    description: 'Interactive drawer showing warehouse stock, carrier SLA, and manual override controls.',
    projectId: 'proj-orderbridge',
    category: 'subtask',
    owningTeamId: 'team-frontend',
    ownerId: 'emp-mem-5',
    assigneeId: 'emp-mem-5',
    creatorId: 'emp-lead-2',
    collaboratorIds: [],
    parentTaskId: 'task-ob-lead-fe',
    priority: 'high',
    status: 'in_progress',
    startDate: day(-4),
    dueDate: day(0), // Due today!
    originalDueDate: day(0),
    estimatedHours: 10,
    actualHours: 7,
    progress: 75,
    acceptanceCriteria: ['Keyboard accessible', 'Handles empty warehouse response gracefully'],
    checklist: [
      { id: 'chk-m5-1', title: 'Drawer layout & animations', completed: true },
      { id: 'chk-m5-2', title: 'Connect override validation', completed: false },
    ],
    tags: ['react', 'ui'],
    dependencyIds: ['task-ob-mem-1'], // Cross-team dependency! Member B cannot see Backend's task title
    requiresReview: true,
    visibility: 'team',
    attachments: [],
    workLogs: [{ id: 'wl-8', employeeId: 'emp-mem-5', hours: 7, note: 'Implemented drawer & carrier cards', loggedAt: ts(1) }],
    comments: [],
    reviewHistory: [],
    activityHistory: [
      { id: 'act-11', actorId: 'emp-mem-5', action: 'Started work on Split-Shipment Drawer', fromStatus: 'todo', toStatus: 'in_progress', timestamp: ts(3) },
    ],
    isArchived: false,
    isRecurring: false,
    createdAt: ts(4),
    updatedAt: ts(1),
  },
  // 8. DevOps task that blocks Backend Kafka task
  {
    id: 'task-devops-kafka',
    code: 'WP-108',
    title: 'Rotate Staging Kafka SASL/SCRAM Credentials',
    description: 'Update Vault secrets and restart staging broker listeners with new SCRAM-SHA-512 keys.',
    projectId: 'proj-orderbridge',
    category: 'assigned',
    owningTeamId: 'team-devops',
    ownerId: 'emp-mem-21',
    assigneeId: 'emp-mem-21',
    creatorId: 'emp-lead-6',
    collaboratorIds: [],
    parentTaskId: null,
    priority: 'critical',
    status: 'in_progress',
    startDate: day(-3),
    dueDate: day(-1), // Overdue!
    originalDueDate: day(-1),
    estimatedHours: 4,
    actualHours: 3,
    progress: 80,
    acceptanceCriteria: ['New credentials verified by Backend team'],
    checklist: [{ id: 'chk-dk-1', title: 'Generate Vault secret', completed: true }],
    tags: ['kafka', 'security'],
    dependencyIds: [],
    requiresReview: false,
    visibility: 'department',
    attachments: [],
    workLogs: [],
    comments: [],
    reviewHistory: [],
    activityHistory: [],
    isArchived: false,
    isRecurring: false,
    createdAt: ts(3),
    updatedAt: ts(1),
  },
  // 9. CTO Individual Task
  {
    id: 'task-cto-ind-1',
    code: 'WP-109',
    title: 'Finalize Q1 Engineering Headcount & Cloud Budget',
    description: 'Review infrastructure unit economics and finalize Q1 hiring plan across AI and Mobile teams.',
    projectId: 'proj-automation',
    category: 'individual',
    owningTeamId: null,
    ownerId: 'emp-cto-1',
    assigneeId: 'emp-cto-1',
    creatorId: 'emp-cto-1',
    collaboratorIds: [],
    parentTaskId: null,
    priority: 'high',
    status: 'in_progress',
    startDate: day(-2),
    dueDate: day(3),
    originalDueDate: day(3),
    estimatedHours: 6,
    actualHours: 2,
    progress: 40,
    acceptanceCriteria: ['Board deck appendix updated'],
    checklist: [{ id: 'chk-cto-1', title: 'Review AWS Savings Plan utilization', completed: true }],
    tags: ['executive', 'planning'],
    dependencyIds: [],
    requiresReview: false,
    visibility: 'private',
    attachments: [],
    workLogs: [{ id: 'wl-9', employeeId: 'emp-cto-1', hours: 2, note: 'Reviewed cloud spend report', loggedAt: ts(1) }],
    comments: [],
    reviewHistory: [],
    activityHistory: [],
    isArchived: false,
    isRecurring: false,
    createdAt: ts(2),
    updatedAt: ts(1),
  },
  // 10. Member A Individual Task (Today)
  {
    id: 'task-mem1-ind-1',
    code: 'WP-110',
    title: 'Document PostgreSQL Connection Pool Tuning Notes',
    description: 'Summarize PgBouncer transaction pooling findings from staging load test.',
    projectId: 'proj-api',
    category: 'individual',
    owningTeamId: 'team-backend',
    ownerId: 'emp-mem-1',
    assigneeId: 'emp-mem-1',
    creatorId: 'emp-mem-1',
    collaboratorIds: [],
    parentTaskId: null,
    priority: 'medium',
    status: 'in_progress',
    startDate: day(-1),
    dueDate: day(0),
    originalDueDate: day(0),
    estimatedHours: 3,
    actualHours: 1.5,
    progress: 50,
    acceptanceCriteria: ['Published to Backend team runbook'],
    checklist: [],
    tags: ['postgres', 'docs'],
    dependencyIds: [],
    requiresReview: false,
    visibility: 'private',
    attachments: [],
    workLogs: [{ id: 'wl-10', employeeId: 'emp-mem-1', hours: 1.5, note: 'Drafted pooling metrics', loggedAt: ts(0) }],
    comments: [],
    reviewHistory: [],
    activityHistory: [],
    isArchived: false,
    isRecurring: false,
    createdAt: ts(1),
    updatedAt: ts(0),
  },
  // 11. Rework Required task for Member A
  {
    id: 'task-mem1-rework',
    code: 'WP-111',
    title: 'Add Rate-Limit Headers to Partner Webhook Gateway',
    description: 'Include X-RateLimit-Remaining and Retry-After headers on all 429 responses.',
    projectId: 'proj-api',
    category: 'assigned',
    owningTeamId: 'team-backend',
    ownerId: 'emp-mem-1',
    assigneeId: 'emp-mem-1',
    creatorId: 'emp-lead-1',
    collaboratorIds: [],
    parentTaskId: null,
    priority: 'high',
    status: 'rework_required',
    startDate: day(-6),
    dueDate: day(2),
    originalDueDate: day(0),
    estimatedHours: 6,
    actualHours: 5,
    progress: 80,
    acceptanceCriteria: ['Headers follow IETF RateLimit draft spec'],
    checklist: [{ id: 'chk-rw-1', title: 'Add middleware headers', completed: true }],
    tags: ['api', 'rate-limit'],
    dependencyIds: [],
    requiresReview: true,
    visibility: 'team',
    attachments: [],
    workLogs: [],
    comments: [],
    reviewHistory: [
      {
        id: 'rev-1',
        reviewerId: 'emp-lead-1',
        decision: 'rework_required',
        feedback: 'Missing X-RateLimit-Reset UTC epoch timestamp on burst-limit responses.',
        submittedAt: ts(2),
        reviewedAt: ts(1),
      },
    ],
    activityHistory: [
      {
        id: 'act-rw-1',
        actorId: 'emp-lead-1',
        action: 'Requested rework',
        fromStatus: 'in_review',
        toStatus: 'rework_required',
        detail: 'Missing X-RateLimit-Reset UTC epoch timestamp on burst-limit responses.',
        timestamp: ts(1),
      },
    ],
    isArchived: false,
    isRecurring: false,
    createdAt: ts(6),
    updatedAt: ts(1),
  },
  // 12. Task with missing estimate (to demonstrate insufficient info in deadline risk)
  {
    id: 'task-missing-est',
    code: 'WP-112',
    title: 'Evaluate Zero-Copy Parquet Export for Analytics',
    description: 'Spike on streaming Parquet exports directly from DuckDB worker nodes.',
    projectId: 'proj-analytics',
    category: 'team',
    owningTeamId: 'team-ai',
    ownerId: 'emp-mem-14',
    assigneeId: 'emp-mem-14',
    creatorId: 'emp-lead-4',
    collaboratorIds: [],
    parentTaskId: null,
    priority: 'medium',
    status: 'todo',
    startDate: day(0),
    dueDate: day(4),
    originalDueDate: day(4),
    estimatedHours: null,
    actualHours: 0,
    progress: 0,
    acceptanceCriteria: ['Benchmark report comparing CSV vs Parquet memory footprint'],
    checklist: [],
    tags: ['analytics', 'spike'],
    dependencyIds: [],
    requiresReview: false,
    visibility: 'team',
    attachments: [],
    workLogs: [],
    comments: [],
    reviewHistory: [],
    activityHistory: [],
    isArchived: false,
    isRecurring: false,
    createdAt: ts(1),
    updatedAt: ts(1),
  },
];

// Deterministic generator for 96 additional realistic tasks -> Total = 108 tasks
const TEAM_CONFIG = [
  {
    teamId: 'team-backend',
    leadId: 'emp-lead-1',
    members: ['emp-mem-1', 'emp-mem-2', 'emp-mem-3', 'emp-mem-4'],
    projects: ['proj-orderbridge', 'proj-api', 'proj-inventory', 'proj-stitchflow'],
    topics: [
      'Optimize PostgreSQL composite index for order history',
      'Implement OAuth2 PKCE token rotation endpoint',
      'Add circuit breaker to ERP inventory sync client',
      'Migrate settlement worker to idempotent batching',
      'Refactor webhook signature verification middleware',
      'Benchmark Redis cluster failover latency',
      'Implement tenant-scoped audit log archival',
      'Add GraphQL dataloader for SKU batch queries',
    ],
    skills: ['NestJS', 'PostgreSQL', 'Redis'],
  },
  {
    teamId: 'team-frontend',
    leadId: 'emp-lead-2',
    members: ['emp-mem-5', 'emp-mem-6', 'emp-mem-7', 'emp-mem-8'],
    projects: ['proj-stitchflow', 'proj-support', 'proj-analytics', 'proj-orderbridge'],
    topics: [
      'Build keyboard-navigable workflow node inspector',
      'Implement dark mode token parity for analytics charts',
      'Add virtualized table rendering for 10k support tickets',
      'Create reusable SLA countdown pill component',
      'Refactor form validation schemas with Zod',
      'Fix Safari sticky header z-index overlap',
      'Add CSV export progress toast for cohort reports',
      'Implement role-scoped navigation breadcrumb bar',
    ],
    skills: ['React', 'TypeScript', 'Accessibility'],
  },
  {
    teamId: 'team-mobile',
    leadId: 'emp-lead-3',
    members: ['emp-mem-9', 'emp-mem-10', 'emp-mem-11', 'emp-mem-12'],
    projects: ['proj-inventory', 'proj-stitchflow', 'proj-support'],
    topics: [
      'Implement offline barcode scan queue with SQLite',
      'Optimize FlatList recycling on low-end Android devices',
      'Add Reanimated swipe-to-approve gesture for managers',
      'Fix Android hardware back-button handler in modal stack',
      'Implement biometric lock screen preference toggle',
      'Add pull-to-refresh skeleton loaders on dashboard',
      'Verify safe-area insets on foldable Android screens',
      'Build compact weekly work summary card for mobile',
    ],
    skills: ['React Native', 'Expo', 'Reanimated'],
  },
  {
    teamId: 'team-ai',
    leadId: 'emp-lead-4',
    members: ['emp-mem-13', 'emp-mem-14', 'emp-mem-15', 'emp-mem-16'],
    projects: ['proj-chatbot', 'proj-analytics', 'proj-support'],
    topics: [
      'Tune hybrid BM25 + dense vector retrieval weights',
      'Build automated hallucination guardrail benchmark',
      'Implement streaming SSE chunking for chatbot UI',
      'Create daily anomaly detection job for order volume',
      'Optimize embedding batch pipeline throughput',
      'Add citation confidence threshold filter',
      'Refactor prompt template registry versioning',
      'Train churn-risk feature pipeline on Q4 cohort',
    ],
    skills: ['Python', 'RAG', 'Vector DB'],
  },
  {
    teamId: 'team-qa',
    leadId: 'emp-lead-5',
    members: ['emp-mem-17', 'emp-mem-18', 'emp-mem-19', 'emp-mem-20'],
    projects: ['proj-orderbridge', 'proj-inventory', 'proj-support', 'proj-api'],
    topics: [
      'Write Playwright E2E suite for multi-role RBAC',
      'Run k6 1,000-VU soak test on OrderBridge API',
      'Automate Detox regression suite for Android APK',
      'Verify cross-team data isolation security checklist',
      'Add contract tests for partner webhook payloads',
      'Audit accessibility contrast ratios across dark theme',
      'Validate CSV export encoding for Unicode names',
      'Create release sign-off matrix for StitchFlow v2',
    ],
    skills: ['Playwright', 'k6', 'Detox'],
  },
  {
    teamId: 'team-devops',
    leadId: 'emp-lead-6',
    members: ['emp-mem-21', 'emp-mem-22', 'emp-mem-23', 'emp-mem-24'],
    projects: ['proj-automation', 'proj-orderbridge', 'proj-analytics', 'proj-api'],
    topics: [
      'Configure ArgoCD progressive canary rollout policy',
      'Add OpenTelemetry trace propagation to NestJS services',
      'Harden EKS node group IAM least-privilege roles',
      'Automate nightly PostgreSQL point-in-time recovery drill',
      'Set up Prometheus alert rules for queue lag',
      'Optimize Docker multi-stage build cache in CI',
      'Provision isolated staging namespace for QA load tests',
      'Implement automated secret scanning pre-merge hook',
    ],
    skills: ['Kubernetes', 'Terraform', 'AWS'],
  },
];

const STATUS_CYCLE: TaskStatus[] = [
  'completed',
  'completed',
  'completed',
  'in_progress',
  'in_progress',
  'todo',
  'todo',
  'in_review',
  'blocked',
  'rework_required',
  'draft',
  'completed',
];

const PRIORITY_CYCLE: TaskPriority[] = ['medium', 'high', 'low', 'high', 'critical', 'medium'];
const CATEGORY_CYCLE: TaskCategory[] = ['assigned', 'team', 'individual', 'assigned', 'recurring', 'team'];

function buildGeneratedTasks(): Task[] {
  const generated: Task[] = [];
  let codeNum = 113;

  // 16 tasks per team * 6 teams = 96 tasks -> total 108 tasks
  for (let tIdx = 0; tIdx < TEAM_CONFIG.length; tIdx++) {
    const cfg = TEAM_CONFIG[tIdx];
    for (let i = 0; i < 16; i++) {
      const idx = tIdx * 16 + i;
      const status = STATUS_CYCLE[(idx + tIdx) % STATUS_CYCLE.length];
      const priority = PRIORITY_CYCLE[(idx + i) % PRIORITY_CYCLE.length];
      const category = CATEGORY_CYCLE[(idx + tIdx) % CATEGORY_CYCLE.length];
      const assigneeId = i % 5 === 0 ? cfg.leadId : cfg.members[i % cfg.members.length];
      const projectId = cfg.projects[i % cfg.projects.length];
      const titleBase = cfg.topics[i % cfg.topics.length];
      const title = i >= cfg.topics.length ? `${titleBase} (Phase ${Math.floor(i / 8) + 2})` : titleBase;

      const dueOffset =
        status === 'completed'
          ? -((i % 10) + 1)
          : i % 7 === 0
            ? -((i % 3) + 1) // some overdue active tasks
            : (i % 12); // upcoming & today

      const estimatedHours = i % 15 === 14 ? null : ((i % 4) + 1) * 4; // 4, 8, 12, 16
      const actualHours =
        status === 'completed'
          ? (estimatedHours ?? 8)
          : status === 'in_review'
            ? Math.max(2, (estimatedHours ?? 8) - 1)
            : status === 'in_progress' || status === 'rework_required'
              ? Math.max(1, Math.round((estimatedHours ?? 8) * 0.5))
              : status === 'blocked'
                ? 2
                : 0;

      const progress =
        status === 'completed' || status === 'in_review'
          ? 100
          : status === 'in_progress'
            ? 55
            : status === 'rework_required'
              ? 75
              : status === 'blocked'
                ? 30
                : 0;

      const createdDaysAgo = 14 - (i % 10);
      const id = `task-gen-${codeNum}`;
      const code = `WP-${codeNum}`;
      codeNum++;

      generated.push({
        id,
        code,
        title,
        description: `${title} for ${projectId.replace('proj-', '').toUpperCase()} platform reliability and enterprise delivery.`,
        projectId,
        category,
        owningTeamId: cfg.teamId,
        ownerId: assigneeId,
        assigneeId,
        creatorId: category === 'individual' ? assigneeId : cfg.leadId,
        collaboratorIds: [],
        parentTaskId: null,
        priority,
        status,
        startDate: day(-createdDaysAgo),
        dueDate: day(dueOffset),
        originalDueDate: day(dueOffset),
        estimatedHours,
        actualHours,
        progress,
        acceptanceCriteria: ['Unit & integration checks pass', 'Peer review or lead verification complete'],
        checklist: [
          { id: `chk-${id}-1`, title: 'Implementation complete', completed: status === 'completed' || status === 'in_review' },
          { id: `chk-${id}-2`, title: 'Verification & documentation', completed: status === 'completed' },
        ],
        tags: [cfg.skills[i % cfg.skills.length].toLowerCase(), projectId.replace('proj-', '')],
        dependencyIds: [],
        requiresReview: category !== 'individual',
        visibility: category === 'individual' ? 'private' : 'team',
        attachments: [],
        workLogs:
          actualHours > 0
            ? [
                {
                  id: `wl-${id}-1`,
                  employeeId: assigneeId,
                  hours: actualHours,
                  note: `Worked on ${title}`,
                  loggedAt: ts(Math.max(0, createdDaysAgo - 2)),
                },
              ]
            : [],
        comments: [],
        reviewHistory:
          status === 'completed' && category !== 'individual'
            ? [
                {
                  id: `rev-${id}-1`,
                  reviewerId: cfg.leadId === assigneeId ? 'emp-mgr-1' : cfg.leadId,
                  decision: 'approved',
                  feedback: 'Verified against acceptance criteria. Approved.',
                  submittedAt: ts(2),
                  reviewedAt: ts(1),
                },
              ]
            : status === 'rework_required'
              ? [
                  {
                    id: `rev-${id}-1`,
                    reviewerId: cfg.leadId === assigneeId ? 'emp-mgr-1' : cfg.leadId,
                    decision: 'rework_required',
                    feedback: 'Please add edge-case error handling and retry metrics.',
                    submittedAt: ts(2),
                    reviewedAt: ts(1),
                  },
                ]
              : [],
        activityHistory: [
          {
            id: `act-${id}-1`,
            actorId: category === 'individual' ? assigneeId : cfg.leadId,
            action: 'Task created',
            toStatus: status,
            timestamp: ts(createdDaysAgo),
          },
        ],
        blockerReason: status === 'blocked' ? 'Awaiting upstream schema sign-off from dependent service.' : undefined,
        isArchived: false,
        isRecurring: category === 'recurring',
        recurrenceRule: category === 'recurring' ? 'weekly' : undefined,
        submittedForReviewAt: status === 'in_review' ? ts(1) : undefined,
        createdAt: ts(createdDaysAgo),
        updatedAt: ts(1),
        completedAt: status === 'completed' ? ts(1) : undefined,
      });
    }
  }

  return generated;
}

export const MOCK_TASKS: Task[] = [...HERO_TASKS, ...buildGeneratedTasks()];
