(function () {
  window.RH_TABS = function bindTabs(list, panels, prefix, selected, renderTab) {
    const tabs = [...list.querySelectorAll('[role="tab"]')];

    function setTabStop(index) {
      tabs.forEach((tab, i) => { tab.tabIndex = i === index ? 0 : -1; });
    }

    function select(index) {
      selected = index;
      setTabStop(index);
      tabs.forEach((tab, i) => {
        tab.setAttribute("aria-selected", i === index);
        panels[i].hidden = i !== index;
      });
    }

    tabs.forEach((tab, i) => {
      const panel = panels[i];
      tab.id = prefix + "-tab-" + i;
      panel.id = prefix + "-panel-" + i;
      tab.setAttribute("aria-controls", panel.id);
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", tab.id);
      panel.tabIndex = 0;

      tab.addEventListener("focus", () => setTabStop(i));
      tab.addEventListener("blur", event => {
        if (!list.contains(event.relatedTarget)) setTabStop(selected);
      });
      tab.addEventListener("keydown", event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        let next;
        switch (event.key) {
          case "ArrowLeft": next = (i - 1 + tabs.length) % tabs.length; break;
          case "ArrowRight": next = (i + 1) % tabs.length; break;
          case "Home": next = 0; break;
          case "End": next = tabs.length - 1; break;
          default: return;
        }
        event.preventDefault();
        tabs[next].focus();
      });
      tab.addEventListener("click", () => {
        if (renderTab && i !== selected) {
          const target = renderTab(i);
          if (target?.then) {
            target.then(next => { if (next && (list.contains(document.activeElement) || document.activeElement === document.body)) next.focus(); });
          } else target?.focus();
          return;
        }
        select(i);
        tab.focus();
      });
    });

    select(selected);
  };
})();
