import { randomUUID } from 'node:crypto';
import { ForbiddenError, NotFoundError } from '../errors.js';
import { query } from '../db.js';

export interface Project {
  id: string;
  name: string;
  description: string;
  owner_id: string;
  created_at: Date;
}

// Centralized access check — used by every protected project operation.
// Returns the project and whether the caller is the owner or just a member.
export async function assertAccess(
  userId: string,
  projectId: string,
): Promise<{ project: Project; role: 'owner' | 'member' }> {
  const { rows } = await query<Project>('SELECT * FROM projects WHERE id = $1', [projectId]);
  const project = rows[0];
  if (!project) throw new NotFoundError('project not found');
  if (project.owner_id === userId) return { project, role: 'owner' };

  // Member = has at least one assigned task in this project
  const { rows: tasks } = await query<{ id: string }>(
    'SELECT id FROM tasks WHERE project_id = $1 AND assignee_id = $2 LIMIT 1',
    [projectId, userId],
  );
  if (tasks.length === 0) throw new ForbiddenError('no access to this project');
  return { project, role: 'member' };
}

export async function listProjects(
  userId: string,
  page: number,
  limit: number,
): Promise<{ data: Project[]; total: number; page: number; limit: number }> {
  // Projects where I'm the owner OR I have a task assigned to me
  const countRes = await query<{ count: string }>(
    `SELECT count(*)::int AS count FROM projects p
     WHERE p.owner_id = $1
        OR EXISTS (SELECT 1 FROM tasks t WHERE t.project_id = p.id AND t.assignee_id = $1)`,
    [userId],
  );
  const total = Number(countRes.rows[0]?.count ?? 0);

  const offset = (page - 1) * limit;
  const { rows } = await query<Project>(
    `SELECT p.* FROM projects p
     WHERE p.owner_id = $1
        OR EXISTS (SELECT 1 FROM tasks t WHERE t.project_id = p.id AND t.assignee_id = $1)
     ORDER BY p.created_at DESC LIMIT $2 OFFSET $3`,
    [userId, limit, offset],
  );
  return { data: rows, total, page, limit };
}

export async function createProject(
  userId: string,
  input: { name: string; description?: string },
): Promise<Project> {
  const { rows } = await query<Project>(
    'INSERT INTO projects (id, name, description, owner_id) VALUES ($1, $2, $3, $4) RETURNING *',
    [randomUUID(), input.name, input.description ?? '', userId],
  );
  return rows[0]!;
}

export async function getProject(
  userId: string,
  projectId: string,
  page: number,
  limit: number,
): Promise<Project & { tasks: { data: unknown[]; total: number; page: number; limit: number } }> {
  const { project } = await assertAccess(userId, projectId);

  const countRes = await query<{ count: string }>(
    'SELECT count(*)::int AS count FROM tasks WHERE project_id = $1',
    [projectId],
  );
  const total = Number(countRes.rows[0]?.count ?? 0);

  const offset = (page - 1) * limit;
  const { rows: data } = await query(
    'SELECT * FROM tasks WHERE project_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3',
    [projectId, limit, offset],
  );

  return { ...project, tasks: { data, total, page, limit } };
}

export async function updateProject(
  userId: string,
  projectId: string,
  patch: { name?: string; description?: string },
): Promise<Project> {
  const { role } = await assertAccess(userId, projectId);
  if (role !== 'owner') throw new ForbiddenError('only the project owner can update');

  const { rows } = await query<Project>(
    `UPDATE projects SET
       name        = COALESCE($1, name),
       description = COALESCE($2, description)
     WHERE id = $3 RETURNING *`,
    [patch.name ?? null, patch.description ?? null, projectId],
  );
  return rows[0]!;
}

export async function deleteProject(userId: string, projectId: string): Promise<void> {
  const { role } = await assertAccess(userId, projectId);
  if (role !== 'owner') throw new ForbiddenError('only the project owner can delete');
  await query('DELETE FROM projects WHERE id = $1', [projectId]);
}

export async function getStats(userId: string, projectId: string) {
  await assertAccess(userId, projectId);

  // Single query for status counts using conditional aggregation
  const { rows: statusRows } = await query<{
    todo: string;
    in_progress: string;
    done: string;
    total: string;
  }>(
    `SELECT
       count(*) FILTER (WHERE status = 'todo')        AS todo,
       count(*) FILTER (WHERE status = 'in_progress') AS in_progress,
       count(*) FILTER (WHERE status = 'done')        AS done,
       count(*)                                        AS total
     FROM tasks WHERE project_id = $1`,
    [projectId],
  );

  const { rows: assigneeRows } = await query<{
    assignee_id: string | null;
    name: string | null;
    email: string | null;
    count: string;
  }>(
    `SELECT t.assignee_id, u.name, u.email, count(*)::int AS count
     FROM tasks t
     LEFT JOIN users u ON u.id = t.assignee_id
     WHERE t.project_id = $1
     GROUP BY t.assignee_id, u.name, u.email`,
    [projectId],
  );

  const row = statusRows[0]!;
  return {
    byStatus: {
      todo: Number(row.todo),
      in_progress: Number(row.in_progress),
      done: Number(row.done),
      total: Number(row.total),
    },
    byAssignee: assigneeRows.map((r) => ({
      assignee_id: r.assignee_id,
      name: r.name,
      email: r.email,
      count: Number(r.count),
    })),
  };
}
