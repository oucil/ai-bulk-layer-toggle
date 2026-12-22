(function () {
  'use strict';
  const key = 'io.ecms.ai-bulk-layer-toggle.picks.v1';
  const input = document.querySelector('#name');
  const mode = document.querySelector('#mode');
  const hints = {
    exact: 'Exact name, case-sensitive',
    wildcard: 'Labels* or Map ?',
    regex: '^Labels [0-9]+$'
  };
  const list = document.querySelector('#picks');
  const status = document.querySelector('#status');
  const show = document.querySelector('#show');
  const hide = document.querySelector('#hide');
  const save = document.querySelector('#save');
  let picks = [];
  let lastApplied;
  let busy = false;
  let storageOK = true;

  function report(message) {
    status.textContent = message + (storageOK ? '' : ' Quick picks are session-only.');
  }

  function persist() {
    if (!storageOK) return;
    try {
      localStorage.setItem(key, JSON.stringify(picks));
    } catch (error) {
      storageOK = false;
    }
  }

  function find(name, kind) {
    return picks.find(pick => pick.name === name && pick.mode === kind);
  }

  function controls() {
    const disabled = busy || !input.value.trim() || !input.validity.valid;
    show.disabled = hide.disabled = disabled;
    save.disabled = disabled || !!find(input.value, mode.value);
    list.querySelectorAll('button').forEach(button => { button.disabled = busy; });
  }

  function render() {
    list.textContent = '';
    picks.forEach(pick => {
      const row = document.createElement('div');
      row.className = 'row';
      const toggle = document.createElement('button');
      toggle.className = 'toggle';
      toggle.setAttribute('aria-pressed', String(pick.visible));
      toggle.title = pick.name + (pick.visible ? ' — Visible. Click to hide all.' : ' — Hidden. Click to show all.');
      const label = document.createElement('span');
      label.textContent = pick.name;
      toggle.appendChild(label);
      if (pick.mode !== 'exact') {
        const badge = document.createElement('small');
        badge.textContent = pick.mode === 'wildcard' ? 'Wildcard' : 'Regex';
        toggle.appendChild(badge);
      }
      toggle.onclick = () => apply(pick.name, !pick.visible, pick.mode);
      const remove = document.createElement('button');
      remove.className = 'remove';
      remove.textContent = '×';
      remove.title = 'Remove ' + pick.name + ' from quick picks';
      remove.setAttribute('aria-label', remove.title);
      remove.onclick = () => {
        picks.splice(picks.indexOf(pick), 1);
        persist();
        render();
        report('Quick pick removed. Layers unchanged.');
      };
      row.appendChild(toggle);
      row.appendChild(remove);
      list.appendChild(row);
    });
    controls();
  }

  function apply(name, visible, kind) {
    if (busy || !name.trim()) return;
    busy = true;
    controls();
    report('Updating layers…');
    function finish(result) {
      busy = false;
      controls();
      if (result === 'invalid-regex') return report('Illustrator could not parse this regex.');
      if (result === 'no-document') return report('Open an Illustrator document first.');
      if (!/^\d+,\d+,\d+$/.test(result)) return report('Could not update layers in Illustrator.');
      const [count, failed, blocked] = result.split(',').map(Number);
      if (!count) return report(kind === 'exact' ? 'No exact matches in this document.' : 'No matching layers in this document.');
      if (count > failed) lastApplied = {name, visible, kind};
      const pick = find(name, kind);
      if (pick && count > failed) {
        pick.visible = visible;
        persist();
        render();
      }
      let message = (count - failed) + ' of ' + count + ' set to ' + (visible ? 'visible.' : 'hidden.');
      if (failed) message += ' ' + failed + ' failed.';
      if (blocked) message += ' ' + blocked + ' inside hidden parents.';
      report(message);
    }

    try {
      const code = 'bulkLayerToggle("' + encodeURIComponent(name) + '",' + visible + ',"' + kind + '")';
      window.__adobe_cep__.evalScript(code, finish);
    } catch (error) {
      finish('error');
    }
  }

  document.querySelector('form').onsubmit = event => {
    event.preventDefault();
    apply(input.value, true, mode.value);
  };
  hide.onclick = () => apply(input.value, false, mode.value);
  save.onclick = () => {
    const same = lastApplied && lastApplied.name === input.value && lastApplied.kind === mode.value;
    const visible = same ? lastApplied.visible : true;
    picks.push({name: input.value, visible, mode: mode.value});
    persist();
    render();
    report(visible ? 'Saved as visible. Click to hide all.' : 'Saved as hidden. Click to show all.');
  };
  function updatePattern() {
    input.placeholder = hints[mode.value];
    input.setCustomValidity('');
    if (mode.value === 'regex') {
      try {
        new RegExp(input.value);
      } catch (error) {
        input.setCustomValidity(error.message);
      }
    }
    report(input.validationMessage || 'The eye shows the saved visibility setting.');
    controls();
  }
  mode.onchange = input.oninput = updatePattern;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(saved)) throw Error('Invalid quick picks');
    saved.forEach(pick => {
      if (!pick || typeof pick.name !== 'string' || !pick.name.trim() ||
          typeof pick.visible !== 'boolean') return;
      if (pick.mode === undefined) pick.mode = 'exact';
      if (Object.keys(hints).includes(pick.mode) && !find(pick.name, pick.mode)) picks.push(pick);
    });
  } catch (error) {
    storageOK = false;
  }
  render();
  report('The eye shows the saved visibility setting.');
}());
