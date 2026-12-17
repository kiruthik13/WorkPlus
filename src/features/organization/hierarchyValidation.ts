import { Employee, Role } from '@/types/domain';

export function isValidPositiveHours(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function isValidProgress(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
}

const ROLE_RANK: Record<Role, number> = {
  cto: 4,
  manager: 3,
  team_lead: 2,
  member: 1,
};

export interface HierarchyValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates direct reporting hierarchy:
 * CTO -> Manager -> Team Lead -> Team Member
 * Prevents self-reporting, circular reporting, orphan non-CTO nodes, and invalid role inversions.
 */
export function validateReportingHierarchy(employees: Employee[]): HierarchyValidationResult {
  const errors: string[] = [];
  const empMap = new Map(employees.map((e) => [e.id, e]));

  for (const emp of employees) {
    if (!emp.isActive) continue;

    if (emp.role === 'cto') {
      if (emp.managerId !== null) {
        errors.push(`CTO ${emp.name} must not report to another employee.`);
      }
      continue;
    }

    if (!emp.managerId) {
      errors.push(`${emp.name} (${emp.role}) has an orphan reporting relationship (missing managerId).`);
      continue;
    }

    if (emp.managerId === emp.id) {
      errors.push(`${emp.name} cannot report to themselves.`);
      continue;
    }

    const superior = empMap.get(emp.managerId);
    if (!superior) {
      errors.push(`${emp.name} references non-existent superior ${emp.managerId}.`);
      continue;
    }

    if (ROLE_RANK[superior.role] <= ROLE_RANK[emp.role]) {
      errors.push(
        `Invalid role hierarchy: ${emp.name} (${emp.role}) cannot report to ${superior.name} (${superior.role}).`,
      );
    }

    // Cycle detection
    const visited = new Set<string>([emp.id]);
    let cur: Employee | undefined = superior;
    while (cur) {
      if (visited.has(cur.id)) {
        errors.push(`Circular reporting relationship detected involving ${emp.name}.`);
        break;
      }
      visited.add(cur.id);
      cur = cur.managerId ? empMap.get(cur.managerId) : undefined;
    }
  }

  return { valid: errors.length === 0, errors };
}
