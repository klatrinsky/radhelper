(function () {
  const toastEl = document.getElementById("toast");
  let toastTimer;

  function toast(message, duration = 1800) {
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, duration);
  }

  function copyFallback(text) {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    let copied = false;
    try { copied = document.execCommand("copy"); } catch (error) {}
    textarea.remove();
    toast(copied ? "Скопировано" : "Не удалось скопировать — выделите текст вручную");
  }

  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(() => toast("Скопировано"), () => copyFallback(text));
    } else {
      copyFallback(text);
    }
  }

  function bindForm(root) {
    root.addEventListener("input", event => event.target.classList.remove("miss"));
  }

  function bindTemplate(root, template) {
    function bindCopy(buttons, label, section, emptyMessage) {
      if (!buttons.length) return;
      let armed = 0;
      function setLabel(text) {
        buttons.forEach(button => {
          if (button.onclick === onCopy) button.textContent = text;
        });
      }
      function onCopy() {
        const fields = template.missing(section);
        const required = fields.filter(field => field.required);
        const missing = required.length ? required : fields;
        root.querySelectorAll(".miss").forEach(field => field.classList.remove("miss"));
        if (!missing.length || (!required.length && Date.now() - armed < 8000)) {
          armed = 0;
          setLabel(label);
          const text = template.text(section);
          if (text.trim()) copy(text);
          else toast(emptyMessage, 4000);
          return;
        }
        armed = Date.now();
        const names = [...new Set(missing.map(field => field.label))];
        missing.forEach(field => field.el.classList.add("miss"));
        const first = required[0] || missing.find(field => field.el.tagName === "INPUT");
        if (first) {
          for (let parent = first.el.parentElement; parent && parent !== root; parent = parent.parentElement) {
            if (parent.matches("details.tpl-extra")) parent.open = true;
          }
          first.el.focus({ preventScroll: true });
          first.el.scrollIntoView({ block: "center", behavior: "smooth" });
        }
        if (!required.length) setLabel("Всё равно скопировать");
        const message = first?.message || "Не заполнено: " + names.slice(0, 4).join(", ") +
          (names.length > 4 ? " и ещё " + (names.length - 4) : "");
        toast(message, 4000);
        setTimeout(() => {
          if (armed && Date.now() - armed >= 8000) {
            armed = 0;
            setLabel(label);
          }
        }, 8100);
      }
      buttons.forEach(button => { button.onclick = onCopy; });
      setLabel(label);
    }
    bindCopy(root.querySelectorAll(".copy"), "Скопировать протокол", "protocol", "Протокол пуст. Копирование пропущено.");
    bindCopy(root.querySelectorAll(".copy-conclusion"), "Скопировать заключение", "conclusion", "Заключение пустое. Копирование пропущено.");
  }

  window.RH_CLIPBOARD = { copy, bindForm, bindTemplate };
})();
