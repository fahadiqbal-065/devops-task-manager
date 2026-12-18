// Presentation tier: talks to the backend through Nginx at /api
const API = '/api';

const form = document.getElementById('task-form');
const input = document.getElementById('task-input');
const list = document.getElementById('task-list');
const empty = document.getElementById('empty');
const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');

async function checkHealth() {
  try {
    const res = await fetch(`${API}/health`);
    const data = await res.json();
    const ok = res.ok && data.database === 'up';
    statusDot.className = 'dot ' + (ok ? 'ok' : 'bad');
    statusText.textContent = ok
      ? `Backend OK · database up · served by ${data.servedBy}`
      : `Backend reachable but database is down (${data.servedBy})`;
  } catch (e) {
    statusDot.className = 'dot bad';
    statusText.textContent = 'Backend unreachable';
  }
}

function render(tasks) {
  list.innerHTML = '';
  empty.style.display = tasks.length ? 'none' : 'block';
  for (const t of tasks) {
    const li = document.createElement('li');
    li.className = t.done ? 'done' : '';
    li.dataset.testid = 'task-item';

    const label = document.createElement('span');
    label.className = 'title';
    label.textContent = t.title;
    label.title = 'Click to mark done / not done';
    label.onclick = () => toggleTask(t.id);

    const del = document.createElement('button');
    del.className = 'delete';
    del.textContent = 'Delete';
    del.onclick = () => deleteTask(t.id);

    li.append(label, del);
    list.appendChild(li);
  }
}

async function loadTasks() {
  try {
    const res = await fetch(`${API}/tasks`);
    render(await res.json());
  } catch (e) {
    render([]);
  }
}

async function addTask(title) {
  await fetch(`${API}/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  });
  await loadTasks();
}

async function toggleTask(id) {
  await fetch(`${API}/tasks/${id}`, { method: 'PATCH' });
  await loadTasks();
}

async function deleteTask(id) {
  await fetch(`${API}/tasks/${id}`, { method: 'DELETE' });
  await loadTasks();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = input.value.trim();
  if (!title) return;
  input.value = '';
  await addTask(title);
});

checkHealth();
loadTasks();
setInterval(checkHealth, 5000);
