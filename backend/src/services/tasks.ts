import { randomUUID } from 'node:crypto';
import { ForbiddenError, NotFoundError } from '../errors.js';
import { query } from '../db.js';
import { assertAccess } from './projects.js';

export interface Task {
  id: string;
  project_id: string;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  assignee_id: string | null;
  created_by_id: string;
  due_date: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface TaskFilters {
  status?: string;
  assignee?: string;
}

export async function listTasks(
  userId: string,
  projectId: string,
  filters: TaskFilters,
  page: number,
  limit: number,
): Promise<{ data: Task[]; total: number; page: number; limit: number }> {
  await assertAccess(userId, projectId);

  const conditions: string[] = ['project_id = $1'];
  const values: unknown[] = [projectId];
  let i = 2;

  if (filters.status) {
    conditions.push(`status = $${i++}`);
    values.push(filters.status);
  }
  if (filters.assignee) {
    conditions.push(`assignee_id = $${i++}`);
    values.push(filters.assignee);
  }

  const where = conditions.join(' AND ');

  const countRes = await query<{ count: string }>(
    `SELECT count(*)::int AS count FROM tasks WHERE ${where}`,
    values,
  );
  const total = Number(countRes.rows[0]?.count ?? 0);

  const offset = (page - 1) * limit;
  const { rows } = await query<Task>(
    `SELECT * FROM tasks WHERE ${where} ORDER BY created_at DESC LIMIT $${i} OFFSET $${i + 1}`,
    [...values, limit, offset],
  );

  return { data: rows, total, page, limit };
}

export async function createTask(
  userId: string,
  projectId: string,
  input: {
    title: string;
    description?: string;
    status?: Task['status'];
    priority?: Task['priority'];
    assignee_id?: string | null;
    due_date?: string | null;
  },
): Promise<Task> {
  await assertAccess(userId, projectId);

  const { rows } = await query<Task>(
    `INSERT INTO tasks
       (id, project_id, title, description, status, priority, assignee_id, created_by_id, due_date, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
     RETURNING *`,
    [
      randomUUID(),
      projectId,
      input.title,
      input.description ?? '',
      input.status ?? 'todo',
      input.priority ?? 'medium',
      input.assignee_id ?? null,
      userId,
      input.due_date ?? null,
    ],
  );
  return rows[0]!;
}

export async function updateTask(
  userId: string,
  taskId: string,
  patch: Partial<{
    title: string;
    description: string;
    status: Task['status'];
    priority: Task['priority'];
    assignee_id: string | null;
    due_date: string | null;
  }>,
): Promise<Task> {
  const existing = await getTaskOrThrow(taskId);
  await assertAccess(userId, existing.project_id);

  const { rows } = await query<Task>(
    `UPDATE tasks SET
       title       = COALESCE($1, title),
       description = COALESCE($2, description),
       status      = COALESCE($3, status),
       priority    = COALESCE($4, priority),
       assignee_id = CASE WHEN $5::boolean THEN $6::uuid ELSE assignee_id END,
       due_date    = CASE WHEN $7::boolean THEN $8::timestamptz ELSE due_date END,
       updated_at  = now()
     WHERE id = $9 RETURNING *`,
    [
      patch.title ?? null,
      patch.description ?? null,
      patch.status ?? null,
      patch.priority ?? null,
      'assignee_id' in patch,
      patch.assignee_id ?? null,
      'due_date' in patch,
      patch.due_date ?? null,
      taskId,
    ],
  );
  return rows[0]!;
}

export async function deleteTask(userId: string, taskId: string): Promise<void> {
  const task = await getTaskOrThrow(taskId);
  const { project } = await assertAccess(userId, task.project_id);

  const canDelete = project.owner_id === userId || task.created_by_id === userId;
  if (!canDelete) throw new ForbiddenError('only the project owner or task creator can delete');

  await query('DELETE FROM tasks WHERE id = $1', [taskId]);
}

async function getTaskOrThrow(taskId: string): Promise<Task> {
  const { rows } = await query<Task>('SELECT * FROM tasks WHERE id = $1', [taskId]);
  const task = rows[0];
  if (!task) throw new NotFoundError('task not found');
  return task;
}
