(function () {
  const marker = '<div data-footer-links></div>';

  function render(workflowPath) {
    return `<nav class="footer-links" aria-label="Контакты и поддержка проекта">
    <a href="https://t.me/klatrinsky" target="_blank" rel="noopener" aria-label="Telegram автора проекта">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path fill="currentColor" d="M21.6 3.3 2.8 10.5c-.9.4-.9 1 .1 1.3l4.8 1.5 10.8-6.8c.5-.3.8-.1.4.3l-8.7 7.9-.4 4.4c.5 0 .7-.2 1-.5l2.3-2.2 4.7 3.5c.9.5 1.5.2 1.7-.9l3-14.2c.3-1.2-.2-1.7-.9-1.5Z"/>
      </svg>
    </a>
    <a href="https://t.me/retro_radiology" target="_blank" rel="noopener" aria-label='Канал "Ретро-радиология"'>
      <img src="${workflowPath}illustrations/retro-radiology.webp" width="22" height="22" alt="">
    </a>
    <a href="mailto:klatrinsky@gmail.com" aria-label="Письмо автору">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3" y="5" width="18" height="14" rx="2"/>
        <path d="m3.5 7 8.5 6 8.5-6"/>
      </svg>
    </a>
    <a href="https://pay.cloudtips.ru/p/3ed27ea0" target="_blank" rel="noopener" aria-label="Угостить автора кофе">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
        <path d="M4 9h12v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Zm12 1h2a2.5 2.5 0 0 1 0 5h-2.4M3 21h16M8 3v3m4-3v3"/>
      </svg>
    </a>
    <a href="https://t.me/Rentgenovich_Community" target="_blank" rel="noopener" aria-label="Сообщество Рентгеновича в Telegram">
      <img src="${workflowPath}illustrations/rentgenovich-community.jpg" width="22" height="22" alt="">
    </a>
  </nav>`;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { marker, render };
    return;
  }

  const slot = document.querySelector("[data-footer-links]");
  if (slot) {
    const workflowPath = new URL("../", document.currentScript.src).href;
    slot.outerHTML = render(workflowPath);
  }
})();
