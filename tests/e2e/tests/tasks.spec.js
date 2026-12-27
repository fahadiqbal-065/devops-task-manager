// UI tests for the main user flows: open the app, add, view, complete and delete a task.
const { test, expect } = require('@playwright/test');

// A unique title per run so tests never clash with old data in the database
const unique = (label) => `${label} ${Date.now()}-${Math.floor(Math.random() * 1000)}`;

test.describe('Task Manager', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('home page loads and shows the app title', async ({ page }) => {
    await expect(page).toHaveTitle(/Task Manager/);
    await expect(page.getByRole('heading', { name: 'Task Manager' })).toBeVisible();
    await expect(page.getByPlaceholder('What needs to be done?')).toBeVisible();
  });

  test('status bar shows backend and database are up', async ({ page }) => {
    await expect(page.locator('#status-text')).toContainText('Backend OK', { timeout: 15_000 });
    await expect(page.locator('#status-text')).toContainText('database up');
    await expect(page.locator('#status-dot')).toHaveClass(/ok/);
  });

  test('user can add a task and see it in the list', async ({ page }) => {
    const title = unique('Write Playwright tests');
    await page.getByPlaceholder('What needs to be done?').fill(title);
    await page.getByRole('button', { name: 'Add task' }).click();

    const item = page.locator('[data-testid="task-item"]', { hasText: title });
    await expect(item).toBeVisible();
    // The input is cleared after adding
    await expect(page.getByPlaceholder('What needs to be done?')).toHaveValue('');
  });

  test('added task is saved in the database (still there after reload)', async ({ page }) => {
    const title = unique('Persisted task');
    await page.getByPlaceholder('What needs to be done?').fill(title);
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-testid="task-item"]', { hasText: title })).toBeVisible();

    await page.reload();
    await expect(page.locator('[data-testid="task-item"]', { hasText: title })).toBeVisible();
  });

  test('user can mark a task as done and undo it', async ({ page }) => {
    const title = unique('Toggle me');
    await page.getByPlaceholder('What needs to be done?').fill(title);
    await page.getByRole('button', { name: 'Add task' }).click();

    const item = page.locator('[data-testid="task-item"]', { hasText: title });
    await item.locator('.title').click();
    await expect(item).toHaveClass(/done/);

    await item.locator('.title').click();
    await expect(item).not.toHaveClass(/done/);
  });

  test('user can delete a task', async ({ page }) => {
    const title = unique('Delete me');
    await page.getByPlaceholder('What needs to be done?').fill(title);
    await page.getByRole('button', { name: 'Add task' }).click();

    const item = page.locator('[data-testid="task-item"]', { hasText: title });
    await expect(item).toBeVisible();
    await item.getByRole('button', { name: 'Delete' }).click();
    await expect(item).toHaveCount(0);
  });

  test('an empty task is not added', async ({ page }) => {
    const before = await page.locator('[data-testid="task-item"]').count();
    await page.getByRole('button', { name: 'Add task' }).click();
    await page.waitForTimeout(500);
    await expect(page.locator('[data-testid="task-item"]')).toHaveCount(before);
  });
});

test.describe('Backend API', () => {
  test('health endpoint reports the database is up', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(body.database).toBe('up');
  });

  test('API rejects a task without a title', async ({ request }) => {
    const res = await request.post('/api/tasks', { data: {} });
    expect(res.status()).toBe(400);
  });
});
