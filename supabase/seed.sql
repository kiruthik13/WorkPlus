-- WorkPulse Development Seed (20 Synthetic Indian-Style Enterprise Employee Records)
-- Default initial password for each user in Supabase Auth = their employee_code (e.g. WP-001).

INSERT INTO organizations (id, slug, name, task_seq)
VALUES ('11111111-1111-4111-8111-111111111111', 'workpulse-corp', 'WorkPulse Technologies', 1108)
ON CONFLICT (slug) DO NOTHING;

-- Profiles: 1 CTO, 3 Managers, 6 Team Leads, 10 Team Members (20 total)
INSERT INTO profiles (
  id, organization_id, employee_code, name, email, role, title, avatar_color,
  manager_id, weekly_capacity_minutes, planned_leave_minutes, availability, experience_years, is_active
) VALUES
  ('20000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'WP-001', 'Arjun Kumar', 'arjunkumar.wp2601@gmail.com', 'cto', 'Chief Technology Officer', '#4F46E5', NULL, 2400, 0, 'available', 15.0, true),
  ('20000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'WP-002', 'Karthik Raj', 'karthikraj.wp2602@gmail.com', 'manager', 'VP of Core Engineering', '#0EA5E9', '20000000-0000-4000-8000-000000000001', 2400, 0, 'available', 11.0, true),
  ('20000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'WP-003', 'Priya Sharma', 'priyasharma.wp2603@gmail.com', 'manager', 'Director of Product & AI', '#8B5CF6', '20000000-0000-4000-8000-000000000001', 2400, 240, 'available', 10.0, true),
  ('20000000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', 'WP-004', 'Rahul Verma', 'rahulverma.wp2604@gmail.com', 'manager', 'Director of Quality & Cloud', '#10B981', '20000000-0000-4000-8000-000000000001', 2400, 0, 'available', 9.5, true),

  -- Team Leads
  ('20000000-0000-4000-8000-000000000011', '11111111-1111-4111-8111-111111111111', 'WP-011', 'Divya Krishnan', 'divyakrishnan.wp2605@gmail.com', 'team_lead', 'Backend Team Lead', '#2563EB', '20000000-0000-4000-8000-000000000002', 2400, 0, 'available', 7.0, true),
  ('20000000-0000-4000-8000-000000000012', '11111111-1111-4111-8111-111111111111', 'WP-012', 'Sanjay Prakash', 'sanjayprakash.wp2606@gmail.com', 'team_lead', 'Frontend Team Lead', '#DB2777', '20000000-0000-4000-8000-000000000002', 2400, 0, 'available', 6.5, true),
  ('20000000-0000-4000-8000-000000000013', '11111111-1111-4111-8111-111111111111', 'WP-013', 'Naveen Kumar', 'naveenkumar.wp2607@gmail.com', 'team_lead', 'Mobile Team Lead', '#7C3AED', '20000000-0000-4000-8000-000000000003', 2400, 0, 'available', 6.0, true),
  ('20000000-0000-4000-8000-000000000014', '11111111-1111-4111-8111-111111111111', 'WP-014', 'Ananya Singh', 'ananyasingh.wp2608@gmail.com', 'team_lead', 'AI/ML Team Lead', '#9333EA', '20000000-0000-4000-8000-000000000003', 2400, 0, 'available', 7.5, true),
  ('20000000-0000-4000-8000-000000000015', '11111111-1111-4111-8111-111111111111', 'WP-015', 'Vishnu Prasad', 'vishnuprasad.wp2609@gmail.com', 'team_lead', 'QA Team Lead', '#059669', '20000000-0000-4000-8000-000000000004', 2400, 0, 'available', 6.0, true),
  ('20000000-0000-4000-8000-000000000016', '11111111-1111-4111-8111-111111111111', 'WP-016', 'Meena Ramesh', 'meenaramesh.wp2610@gmail.com', 'team_lead', 'DevOps Team Lead', '#D97706', '20000000-0000-4000-8000-000000000004', 2400, 0, 'available', 8.0, true),

  -- Members (direct reporting to Team Leads)
  ('20000000-0000-4000-8000-000000000101', '11111111-1111-4111-8111-111111111111', 'WP-101', 'Ajay Menon', 'ajaymenon.wp2611@gmail.com', 'member', 'Senior Backend Engineer', '#3B82F6', '20000000-0000-4000-8000-000000000011', 2400, 0, 'available', 5.0, true),
  ('20000000-0000-4000-8000-000000000102', '11111111-1111-4111-8111-111111111111', 'WP-102', 'Harini Suresh', 'harinisuresh.wp2612@gmail.com', 'member', 'Backend Engineer', '#2563EB', '20000000-0000-4000-8000-000000000011', 2400, 0, 'available', 3.5, true),
  ('20000000-0000-4000-8000-000000000103', '11111111-1111-4111-8111-111111111111', 'WP-103', 'Vignesh Babu', 'vigneshbabu.wp2613@gmail.com', 'member', 'Frontend Engineer', '#EC4899', '20000000-0000-4000-8000-000000000012', 2400, 0, 'available', 4.0, true),
  ('20000000-0000-4000-8000-000000000104', '11111111-1111-4111-8111-111111111111', 'WP-104', 'Sneha Patel', 'snehapatel.wp2614@gmail.com', 'member', 'Mobile Engineer', '#6366F1', '20000000-0000-4000-8000-000000000013', 2400, 0, 'available', 4.5, true),
  ('20000000-0000-4000-8000-000000000105', '11111111-1111-4111-8111-111111111111', 'WP-105', 'Ashwin Kumar', 'ashwinkumar.wp2615@gmail.com', 'member', 'Frontend Engineer', '#F43F5E', '20000000-0000-4000-8000-000000000012', 2400, 0, 'available', 3.5, true),
  ('20000000-0000-4000-8000-000000000106', '11111111-1111-4111-8111-111111111111', 'WP-106', 'Keerthana Ravi', 'keerthanaravi.wp2616@gmail.com', 'member', 'Mobile Engineer', '#8B5CF6', '20000000-0000-4000-8000-000000000013', 2400, 0, 'available', 4.0, true),
  ('20000000-0000-4000-8000-000000000107', '11111111-1111-4111-8111-111111111111', 'WP-107', 'Pranav Reddy', 'pranavreddy.wp2617@gmail.com', 'member', 'AI/ML Engineer', '#A855F7', '20000000-0000-4000-8000-000000000014', 2400, 0, 'available', 4.0, true),
  ('20000000-0000-4000-8000-000000000108', '11111111-1111-4111-8111-111111111111', 'WP-108', 'Nandhini Mohan', 'nandhinimohan.wp2618@gmail.com', 'member', 'AI/ML Engineer', '#9333EA', '20000000-0000-4000-8000-000000000014', 2400, 0, 'available', 3.0, true),
  ('20000000-0000-4000-8000-000000000109', '11111111-1111-4111-8111-111111111111', 'WP-109', 'Sathish Kumar', 'sathishkumar.wp2619@gmail.com', 'member', 'QA Automation Engineer', '#10B981', '20000000-0000-4000-8000-000000000015', 2400, 0, 'available', 4.5, true),
  ('20000000-0000-4000-8000-000000000110', '11111111-1111-4111-8111-111111111111', 'WP-110', 'Swetha Narayanan', 'swethanarayanan.wp2620@gmail.com', 'member', 'DevOps Engineer', '#F59E0B', '20000000-0000-4000-8000-000000000016', 2400, 0, 'available', 4.0, true)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  email = EXCLUDED.email,
  title = EXCLUDED.title,
  role = EXCLUDED.role,
  manager_id = EXCLUDED.manager_id,
  updated_at = now();

-- Teams (6 core engineering teams)
INSERT INTO teams (id, organization_id, code, name, description, department, manager_id, lead_id, color) VALUES
  ('30000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'BE', 'Backend Engineering', 'Core APIs, distributed systems, and PostgreSQL data services', 'Core Engineering', '20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000011', '#2563EB'),
  ('30000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'FE', 'Frontend Engineering', 'Web portals, design systems, and executive analytics UI', 'Core Engineering', '20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000012', '#DB2777'),
  ('30000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'MOB', 'Mobile Development', 'Expo & React Native enterprise mobile applications', 'Product & AI', '20000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000013', '#7C3AED'),
  ('30000000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', 'AI', 'AI and Machine Learning', 'Conversational AI, RAG pipelines, and model evaluation', 'Product & AI', '20000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000014', '#9333EA'),
  ('30000000-0000-4000-8000-000000000005', '11111111-1111-4111-8111-111111111111', 'QA', 'Quality Assurance', 'Automated test suites, security regression, and release sign-off', 'Quality & Cloud', '20000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000015', '#059669'),
  ('30000000-0000-4000-8000-000000000006', '11111111-1111-4111-8111-111111111111', 'OPS', 'DevOps and Infrastructure', 'Intranet CI/CD, internal TLS, Docker, and observability', 'Quality & Cloud', '20000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000016', '#D97706')
ON CONFLICT (id) DO NOTHING;

INSERT INTO team_memberships (organization_id, team_id, employee_id) VALUES
  ('11111111-1111-4111-8111-111111111111', '30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000101'),
  ('11111111-1111-4111-8111-111111111111', '30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000102'),
  ('11111111-1111-4111-8111-111111111111', '30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000103'),
  ('11111111-1111-4111-8111-111111111111', '30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000104'),
  ('11111111-1111-4111-8111-111111111111', '30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000105'),
  ('11111111-1111-4111-8111-111111111111', '30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000106'),
  ('11111111-1111-4111-8111-111111111111', '30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000107'),
  ('11111111-1111-4111-8111-111111111111', '30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000108'),
  ('11111111-1111-4111-8111-111111111111', '30000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000109'),
  ('11111111-1111-4111-8111-111111111111', '30000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000110')
ON CONFLICT DO NOTHING;

-- Projects
INSERT INTO projects (id, organization_id, code, name, description, status, owner_id, start_date, target_end_date) VALUES
  ('40000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'ORD', 'OrderBridge', 'Enterprise order orchestration and fulfillment platform', 'active', '20000000-0000-4000-8000-000000000002', '2026-09-01', '2027-02-28'),
  ('40000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'STF', 'StitchFlow', 'Automated textile & manufacturing workflow engine', 'at_risk', '20000000-0000-4000-8000-000000000002', '2026-10-01', '2027-01-31'),
  ('40000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'UCP', 'Universal Chatbot Platform', 'Multi-channel enterprise conversational assistant', 'active', '20000000-0000-4000-8000-000000000003', '2026-08-15', '2027-03-15'),
  ('40000000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', 'IMS', 'Inventory Management System', 'Real-time warehouse stock & replenishment tracking', 'active', '20000000-0000-4000-8000-000000000004', '2026-09-10', '2027-02-15')
ON CONFLICT (id) DO NOTHING;

-- Sample Tasks
INSERT INTO tasks (
  id, organization_id, task_code, project_id, team_id, title, description,
  category, visibility, created_by, owner_id, assignee_id, status, priority,
  estimated_minutes, actual_minutes, progress_percent, start_date, due_date, original_due_date, requires_review
) VALUES
  ('50000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'WP-1001', '40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
   'OrderBridge Phase 5 API Gateway Hardening', 'Enforce intranet mTLS headers and rate limits on OrderBridge endpoints.',
   'delegated', 'department', '20000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000011',
   'in_progress', 'high', 960, 420, 45, '2026-12-01', '2026-12-22', '2026-12-22', true),
  ('50000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'WP-1002', '40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
   'Implement Idempotent Webhook Processor', 'Persist webhook delivery keys in PostgreSQL with retry backoff.',
   'assigned', 'team', '20000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000101',
   'in_review', 'high', 480, 450, 95, '2026-12-03', '2026-12-18', '2026-12-18', true)
ON CONFLICT (id) DO NOTHING;
