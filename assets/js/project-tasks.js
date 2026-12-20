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

  function renderNote(note) {
    return escape(note).replace(/\[([^\[\]]+)\]\(\.\.\/\?(protocol=[a-z0-9-]+|lab#[a-z0-9-]+)\)/g,
      '<a href="../?$2">$1</a>');
  }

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
        ${note ? '<p>' + renderNote(note) + '</p>' : ''}
        ${status === 'На проверке' ? `<div class="task-actions" hidden>
          <button type="button" class="task-accept">Замечаний нет</button>
          <span class="task-accept-result" role="status"></span>
          <button type="button" class="task-feedback">Есть замечания</button>
        </div>` : ''}
      </article>`
    );
    return '<div id="project-tasks" class="task-list">' + (cards.join('\n') || '<p>Пока нет задач.</p>') + '</div>';
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { marker, render };
    return;
  }

  const root = document.getElementById('project-tasks');
  function initReviewActions(list) {
    list.querySelectorAll('.task-actions').forEach(actions => {
      const card = actions.closest('article');
      const accept = actions.querySelector('.task-accept');
      const result = actions.querySelector('.task-accept-result');
      const feedback = actions.querySelector('.task-feedback');
      const key = 'radhelper:accepted:' + card.id;

      function showAccepted() {
        accept.hidden = true;
        result.textContent = 'Принято · сохранено в этом браузере';
      }

      try {
        if (localStorage.getItem(key) === '1') showAccepted();
      } catch {
        // Если хранилище недоступно, форма замечаний всё равно работает.
      }

      accept.addEventListener('click', () => {
        try {
          localStorage.setItem(key, '1');
          showAccepted();
          if (!feedback.hidden) feedback.focus();
        } catch {
          result.textContent = 'Не удалось сохранить отметку в этом браузере.';
        }
      });
      feedback.hidden = !window.RH_OPEN_FEEDBACK;
      feedback.addEventListener('click', () => {
        const source = new URL(location.href);
        source.search = '';
        source.hash = card.id;
        window.RH_OPEN_FEEDBACK(source.href);
      });
      actions.hidden = false;
    });
  }

  function highlightTask() {
    document.querySelector('.task-target')?.classList.remove('task-target');
    const task = document.getElementById(location.hash.slice(1));
    if (!task?.matches('.task-list article')) return;
    task.classList.add('task-target');
    return task;
  }

  if (root.classList.contains('task-list')) {
    initReviewActions(root);
    return;
  }

  fetch(root.querySelector('a').href).then(response => {
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.text();
  }).then(text => {
    root.outerHTML = render(text, window.RH_PUBLICATION.startOf);
    initReviewActions(document.getElementById('project-tasks'));
    highlightTask()?.scrollIntoView();
    window.addEventListener('hashchange', highlightTask);
  }).catch(error => {
    const message = document.createElement('p');
    message.textContent = 'Не удалось загрузить список задач.';
    root.prepend(message);
    console.error(error);
  });
})();
