(function () {
  const marker = '<div id="project-tasks"><p><a href="../content/tasks.md">Список задач в Markdown</a></p></div>';
  const statuses = new Map([
    ['В работе', 'progress'],
    ['На проверке', 'review'],
    ['Выполнено', 'done'],
  ]);
  const previousStatuses = new Map([
    ['Принято', 'На проверке'],
    ['Готово', 'Выполнено'],
  ]);
  const dateFormat = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
  });
  const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function parseTasks(text, startOf) {
    const ids = new Set();
    const entries = text.split(/^## /m).slice(1);
    return entries.map(entry => {
      const [heading, ...lines] = entry.trim().split(/\r?\n/);
      const fields = /^(.+?) \{id=([a-z0-9]+(?:-[a-z0-9]+)*) status="([^"]+)" date=(\d{4}-\d{2}-\d{2})\}$/.exec(heading);
      if (!fields) throw new Error('Проверьте заголовок задачи в content/tasks.md: ' + heading);
      const [, title, id, recordedStatus, date] = fields;
      const status = previousStatuses.get(recordedStatus) ?? recordedStatus;
      if (ids.has(id) || !statuses.has(status) || startOf(date) === null) {
        throw new Error('Проверьте идентификатор, статус и дату задачи: ' + heading);
      }
      ids.add(id);
      const note = lines.map(line => line.trim()).filter(Boolean).join(' ');
      return { title, id, status, date, note };
    });
  }

  function render(text, startOf) {
    const tasks = parseTasks(text, startOf).sort((a, b) =>
      Number(a.status === 'Выполнено') - Number(b.status === 'Выполнено') || b.date.localeCompare(a.date)
    );
    const cards = tasks.map(({ title, id, status, date, note }) =>
      `<article class="project-card" id="task-${id}">
        <h2><a href="#task-${id}">${escape(title)}</a></h2>
        <p class="task-meta"><strong class="task-status-${statuses.get(status)}">${status}</strong> · Обновлено <time datetime="${date}">${dateFormat.format(Date.parse(date))}</time></p>
        ${note ? '<p>' + escape(note) + '</p>' : ''}
      </article>`
    );
    return '<div id="project-tasks" class="task-list">' + (cards.join('\n') || '<p>Пока нет задач.</p>') + '</div>';
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { marker, render };
    return;
  }

  const root = document.getElementById('project-tasks');
  const source = root.querySelector('a');

  function highlightTask() {
    document.querySelector('.task-target')?.classList.remove('task-target');
    const task = document.getElementById(location.hash.slice(1));
    if (!task?.matches('.task-list article')) return;
    task.classList.add('task-target');
    return task;
  }

  fetch(source.href).then(response => {
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.text();
  }).then(text => {
    root.outerHTML = render(text, window.RH_PUBLICATION.startOf);
    highlightTask()?.scrollIntoView();
    window.addEventListener('hashchange', highlightTask);
  }).catch(error => {
    const message = document.createElement('p');
    message.textContent = 'Не удалось загрузить список задач.';
    root.prepend(message);
    console.error(error);
  });
})();
