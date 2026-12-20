(function () {
  const marker = '<div id="project-tasks"><p><a href="../content/tasks.md">Список задач в Markdown</a></p></div>';
  const statuses = new Map([
    ['В работе', 'progress'],
    ['На проверке', 'review'],
    ['Внедрено', 'done'],
  ]);
  const previousStatuses = new Map([
    ['Принято', 'На проверке'],
    ['Готово', 'Внедрено'],
    ['Выполнено', 'Внедрено'],
  ]);
  const reviewDuration = 14 * 24 * 60 * 60 * 1000;
  const reviewTimeFormat = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
  const dateFormat = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
  });
  const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function renderNote(note) {
    return escape(note).replace(/\[([^\[\]]+)\]\((\.\.\/(?:\?(?:protocol=[a-z0-9-]+|lab#[a-z0-9-]+)|radhelper-workflow\/\?study=[a-z0-9-]+(?:#[a-z0-9-]+)?))\)/g,
      '<a href="$2">$1</a>');
  }

  function parseTasks(text, startOf) {
    const ids = new Set();
    const entries = text.split(/^## /m).slice(1);
    return entries.map(entry => {
      const [heading, ...lines] = entry.trim().split(/\r?\n/);
      const fields = /^(.+?) \{id=([a-z0-9]+(?:-[a-z0-9]+)*) status="([^"]+)" date=(\d{4}-\d{2}-\d{2})(?: review_started_at=([^\s}]+))?\}$/.exec(heading);
      if (!fields) throw new Error('Проверьте заголовок задачи в content/tasks.md: ' + heading);
      const [, title, id, recordedStatus, date, reviewStartedAt = ''] = fields;
      const status = previousStatuses.get(recordedStatus) ?? recordedStatus;
      if (ids.has(id) || !statuses.has(status) || startOf(date) === null) {
        throw new Error('Проверьте идентификатор, статус и дату задачи: ' + heading);
      }
      ids.add(id);
      const note = lines.map(line => line.trim()).filter(Boolean).join(' ');
      const reviewStart = status === 'На проверке' && reviewTimeFormat.test(reviewStartedAt) &&
        startOf(reviewStartedAt.slice(0, 10)) !== null ? Date.parse(reviewStartedAt) : NaN;
      return { title, id, status, date, note, reviewStart };
    });
  }

  function render(text, startOf) {
    const tasks = parseTasks(text, startOf).sort((a, b) =>
      Number(a.status === 'Внедрено') - Number(b.status === 'Внедрено') || b.date.localeCompare(a.date)
    );
    const cards = tasks.map(({ title, id, status, date, note, reviewStart }) => {
      const revision = [date, note];
      const hasReviewStart = Number.isFinite(reviewStart);
      if (hasReviewStart) revision.push(reviewStart);
      const reviewAttribute = hasReviewStart ? ` data-review-start="${reviewStart}"` : '';
      return `<article class="project-card" id="task-${id}">
        <h2><a href="#task-${id}">${escape(title)}</a></h2>
        <p class="task-meta"><strong class="task-status-${statuses.get(status)}">${status}</strong> · Обновлено <time datetime="${date}">${dateFormat.format(Date.parse(date))}</time></p>
        ${note ? '<p>' + renderNote(note) + '</p>' : ''}
        ${status === 'На проверке' ? `<div class="task-actions" data-revision="${escape(JSON.stringify(revision))}"${reviewAttribute} hidden>
          <button type="button" class="task-accept">Замечаний нет</button>
          <span class="task-accept-result" role="status"></span>
          <button type="button" class="task-feedback">Есть замечания</button>
        </div>` : ''}
      </article>`;
    });
    return '<div id="project-tasks" class="task-list">' + (cards.join('\n') || '<p>Пока нет задач.</p>') + '</div>';
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { marker, render };
    return;
  }

  const root = document.getElementById('project-tasks');
  function initReviewActions(list) {
    const now = Date.now();
    list.querySelectorAll('.task-actions').forEach(actions => {
      const card = actions.closest('article');
      const { reviewStart, revision } = actions.dataset;
      if (reviewStart && now - Number(reviewStart) >= reviewDuration) {
        const status = card.querySelector('.task-status-review');
        status.className = 'task-status-done';
        status.textContent = 'Внедрено';
        actions.remove();
        list.append(card);
        return;
      }
      const accept = actions.querySelector('.task-accept');
      const result = actions.querySelector('.task-accept-result');
      const feedback = actions.querySelector('.task-feedback');
      const key = 'radhelper:accepted:' + card.id;

      function showAccepted() {
        accept.hidden = true;
        result.textContent = 'Принято · сохранено в этом браузере';
      }

      try {
        if (localStorage.getItem(key) === revision) showAccepted();
      } catch {
        // Если хранилище недоступно, форма замечаний всё равно работает.
      }

      accept.addEventListener('click', () => {
        try {
          localStorage.setItem(key, revision);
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

  function init(list) {
    initReviewActions(list);
    highlightTask()?.scrollIntoView();
    window.addEventListener('hashchange', highlightTask);
  }

  if (root.classList.contains('task-list')) {
    init(root);
    return;
  }

  fetch(root.querySelector('a').href).then(response => {
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.text();
  }).then(text => {
    root.outerHTML = render(text, window.RH_PUBLICATION.startOf);
    init(document.getElementById('project-tasks'));
  }).catch(error => {
    const message = document.createElement('p');
    message.textContent = 'Не удалось загрузить список задач.';
    root.prepend(message);
    console.error(error);
  });
})();
