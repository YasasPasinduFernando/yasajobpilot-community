import { D1Client } from '../../../../../src/lib/db';
import { OpenClawTask } from '../../../../../src/types/integration';

interface Env {
  DB: any;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);

  try {
    const body = (await request.json()) as {
      jobId: string;
      jobUrl: string;
      taskType?: 'verify_active' | 'extract_form' | 'assist_form_fill';
      state?: any;
    };

    if (!body.jobUrl) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'MISSING_URL', message: 'Job URL is required.' } }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Hard boundary: Prohibit LinkedIn automation
    if (body.jobUrl.toLowerCase().includes('linkedin.com')) {
      return new Response(
        JSON.stringify({
          success: false,
          error: {
            code: 'LINKEDIN_PROHIBITED',
            message: 'LinkedIn automated browser interaction is strictly prohibited by safety policy. Please view and submit manually.',
          },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const profileRow = await db.first<any>('SELECT * FROM user_profile LIMIT 1');
    const profile = profileRow || {
      display_name: 'Alex Perera',
      contact_email: 'demo.applicant@example.com',
      phone: '+00 000 000 0000',
    };

    const taskId = `task_${crypto.randomUUID()}`;
    const newTask: OpenClawTask = {
      id: taskId,
      jobId: body.jobId || `job_${Date.now()}`,
      jobUrl: body.jobUrl,
      taskType: body.taskType || 'assist_form_fill',
      state: body.state || 'Awaiting Human Input',
      candidateName: profile.display_name,
      candidateEmail: profile.contact_email,
      candidatePhone: profile.phone || undefined,
      fieldsFilled: ['Full Name', 'Email Address', 'Contact Phone', 'CV / Resume Attachment'],
      fieldsRequiringUserInput: ['Work Authorization Declaration', 'Salary Expectation (Optional)'],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Load existing tasks
    const tasksRow = await db.first<any>('SELECT value_json FROM settings WHERE key = "openclaw_tasks"');
    let tasks: OpenClawTask[] = [];
    if (tasksRow) {
      try {
        tasks = JSON.parse(tasksRow.value_json);
      } catch {
        tasks = [];
      }
    }

    tasks.unshift(newTask);
    tasks = tasks.slice(0, 30); // Keep last 30

    await db.execute(
      `INSERT INTO settings (key, value_json, updated_at)
       VALUES ('openclaw_tasks', ?, DATETIME('now'))
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = DATETIME('now')`,
      [JSON.stringify(tasks)]
    );

    await db.logAuditEvent('OPENCLAW_TASK_CREATED', 'integration', taskId, {
      jobUrl: body.jobUrl,
      taskType: newTask.taskType,
      state: newTask.state,
    });

    return new Response(
      JSON.stringify({
        success: true,
        data: newTask,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error: { code: 'TASK_FAILED', message: err.message || 'Failed to create OpenClaw task' },
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env } = context;
  const db = new D1Client(env.DB);

  const tasksRow = await db.first<any>('SELECT value_json FROM settings WHERE key = "openclaw_tasks"');
  let tasks: OpenClawTask[] = [];
  if (tasksRow) {
    try {
      tasks = JSON.parse(tasksRow.value_json);
    } catch {
      tasks = [];
    }
  }

  return new Response(JSON.stringify({ success: true, data: tasks }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
