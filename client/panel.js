(function () {
  'use strict';
  const key = 'io.ecms.ai-bulk-layer-toggle.picks.v1';
  const input = document.querySelector('#name');
  const mode = document.querySelector('#mode');
  const hints = {
    exact: 'Layer name',
    wildcard: 'Labels* or Map ?',
    regex: '^Labels [0-9]+$'
  };
  const list = document.querySelector('#picks');
  const status = document.querySelector('#status');
  const show = document.querySelector('#show');
  const hide = document.querySelector('#hide');
  const lock = document.querySelector('#lock');
  const unlock = document.querySelector('#unlock');
  const save = document.querySelector('#save');
  const user = document.querySelector('#user');
  const project = document.querySelector('#project');
  const userPicks = [];
  let picks = userPicks;
  let projectMode = false;
  let snapshot = null;
  let reading = false;
  let lastApplied = {};
  let busy = false;
  let storageOK = true;

  function report(message) {
    status.textContent = message + (projectMode || storageOK ? '' : ' Quick picks are session-only.');
  }

  function parsePicks(raw, strict) {
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved)) throw Error('Invalid quick picks');
    const result = [];
    saved.forEach(pick => {
      if (pick && pick.mode === undefined && typeof pick === 'object') pick.mode = 'exact';
      if (!pick || typeof pick.name !== 'string' || !pick.name.trim() ||
          typeof pick.visible !== 'boolean' || !Object.keys(hints).includes(pick.mode) ||
          result.some(p => p.name === pick.name && p.mode === pick.mode)) {
        if (strict) throw Error('Invalid project picks');
        return;
      }
      pick.locked = pick.locked === true;
      result.push(pick);
    });
    return result;
  }

  function hostCall(method, args, done) {
    const code = method + '(' + args.map(arg => JSON.stringify(arg)).join(',') + ')';
    try {
      window.__adobe_cep__.evalScript(code, done);
    } catch (error) {
      done('error');
    }
  }

  function loadProject(result) {
    if (snapshot && snapshot === result) return;
    snapshot = null;
    picks = [];
    lastApplied = {};
    try {
      if (!result.startsWith('project:')) throw Error('No project');
      const parts = result.split(':');
      if (parts.length !== 3) throw Error('Invalid project data');
      picks = parsePicks(decodeURIComponent(parts[2] || '[]'), true);
      project.title = decodeURIComponent(parts[1]);
      snapshot = result;
      report('Project picks travel with the file.');
    } catch (error) {
      picks = [];
      project.title = 'Project unavailable';
      report(result === 'no-document' ? 'Open a document for Project picks.' : 'Cannot read project picks.');
    }
    render();
  }

  function refreshProject() {
    if (!projectMode || busy || reading) return;
    reading = true;
    const previous = snapshot;
    hostCall('bulkLayerProject', [], result => {
      reading = false;
      if (projectMode && !busy && previous === snapshot) loadProject(result);
    });
  }

  function selectScope(useProject) {
    if (busy || projectMode === useProject) return;
    projectMode = useProject;
    user.setAttribute('aria-pressed', String(!projectMode));
    project.setAttribute('aria-pressed', String(projectMode));
    snapshot = null;
    picks = projectMode ? [] : userPicks;
    lastApplied = {};
    list.scrollTop = 0;
    report(projectMode ? 'Reading project…' : 'User picks apply across documents.');
    render();
    refreshProject();
  }
  user.onclick = () => selectScope(false);
  project.onclick = () => selectScope(true);
  window.addEventListener('focus', refreshProject);
  setInterval(() => { if (!document.hidden) refreshProject(); }, 1500);

  function persist(message) {
    if (projectMode) {
      busy = true;
      controls();
      const payload = picks.length ? encodeURIComponent(JSON.stringify(picks)) : '';
      hostCall('bulkLayerProject', [snapshot, payload], result => {
        busy = false;
        if (!result || !result.startsWith('project:')) {
          const previous = snapshot;
          snapshot = null;
          loadProject(previous);
          report('Project picks not saved. Check the active document.');
          refreshProject();
          return;
        }
        snapshot = result;
        render();
        report(message + ' Save the document to keep changes.');
      });
      return;
    }
    if (storageOK) {
      try {
        localStorage.setItem(key, JSON.stringify(picks));
      } catch (error) {
        storageOK = false;
      }
    }
    render();
    report(message);
  }

  function find(name, kind) {
    return picks.find(pick => pick.name === name && pick.mode === kind);
  }

  function controls() {
    user.disabled = project.disabled = busy;
    save.title = projectMode ? 'Save to the active document' : 'Save for all documents';
    const disabled = busy || (projectMode && !snapshot) || !input.value.trim() || !input.validity.valid;
    show.disabled = hide.disabled = lock.disabled = unlock.disabled = disabled;
    save.disabled = disabled || !!find(input.value, mode.value);
    list.querySelectorAll('button').forEach(button => { button.disabled = busy; });
  }

  function render() {
    list.textContent = '';
    picks.forEach(pick => {
      const row = document.createElement('div');
      row.className = 'row';
      const eye = document.createElement('button');
      eye.className = 'eye';
      eye.title = (pick.visible ? 'Hide all matching ' : 'Show all matching ') + pick.name;
      eye.setAttribute('aria-label', 'Visibility for ' + pick.name);
      eye.setAttribute('aria-pressed', String(pick.visible));
      eye.onclick = () => apply(pick.name, !pick.visible, pick.mode);
      const padlock = document.createElement('button');
      padlock.className = 'padlock';
      padlock.title = (pick.locked ? 'Unlock all matching ' : 'Lock all matching ') + pick.name;
      padlock.setAttribute('aria-label', 'Lock for ' + pick.name);
      padlock.setAttribute('aria-pressed', String(pick.locked));
      padlock.onclick = () => apply(pick.name, !pick.locked, pick.mode, 'locked');
      row.appendChild(eye);
      row.appendChild(padlock);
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
      toggle.onclick = eye.onclick;
      const remove = document.createElement('button');
      remove.className = 'remove';
      remove.textContent = '×';
      remove.title = 'Remove ' + pick.name + ' from quick picks';
      remove.setAttribute('aria-label', remove.title);
      remove.onclick = () => {
        picks.splice(picks.indexOf(pick), 1);
        persist('Quick pick removed. Layers unchanged.');
      };
      row.appendChild(toggle);
      row.appendChild(remove);
      list.appendChild(row);
    });
    controls();
  }

  function apply(name, value, kind, property = 'visible') {
    if (busy || (projectMode && !snapshot) || !name.trim()) return;
    busy = true;
    controls();
    report('Updating layers…');
    function finish(result) {
      busy = false;
      controls();
      if (projectMode && ['project-changed', 'no-document', 'metadata-error'].includes(result)) {
        refreshProject();
        return report('Project changed or unavailable. Check the active document.');
      }
      if (result === 'invalid-regex') return report('Illustrator could not parse this regex.');
      if (result === 'no-document') return report('Open an Illustrator document first.');
      if (!/^\d+,\d+,\d+$/.test(result)) return report('Could not update layers in Illustrator.');
      const [count, failed, blocked] = result.split(',').map(Number);
      if (!count) return report(kind === 'exact' ? 'No exact matches in this document.' : 'No matching layers in this document.');
      if (count > failed) lastApplied[property] = {name, value, kind};
      const pick = find(name, kind);
      const locking = property === 'locked';
      const state = locking ? (value ? 'locked' : 'unlocked') : (value ? 'visible' : 'hidden');
      let message = (count - failed) + ' of ' + count + ' set to ' + state + '.';
      if (failed) message += ' ' + failed + ' failed.';
      if (blocked) message += ' ' + blocked + (locking ? ' inside locked parents.' : ' inside hidden parents.');
      if (pick && count > failed && pick[property] !== value) {
        pick[property] = value;
        persist(message);
      } else {
        report(message);
      }
    }

    const args = [encodeURIComponent(name), value, kind, property];
    if (projectMode) args.push(snapshot);
    hostCall('bulkLayerToggle', args, finish);
  }

  document.querySelector('form').onsubmit = event => {
    event.preventDefault();
    apply(input.value, true, mode.value);
  };
  hide.onclick = () => apply(input.value, false, mode.value);
  lock.onclick = () => apply(input.value, true, mode.value, 'locked');
  unlock.onclick = () => apply(input.value, false, mode.value, 'locked');
  save.onclick = () => {
    function initial(last, fallback) {
      return last && last.name === input.value && last.kind === mode.value ? last.value : fallback;
    }
    const visible = initial(lastApplied.visible, true);
    const locked = initial(lastApplied.locked, false);
    picks.push({name: input.value, visible, locked, mode: mode.value});
    persist('Saved ' + (visible ? 'visible' : 'hidden') + ' and ' + (locked ? 'locked.' : 'unlocked.'));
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
    const hint = projectMode ? 'Save to this document.' : 'Save for all documents.';
    report(input.validationMessage || (projectMode && !snapshot ? 'Project unavailable.' : hint));
    controls();
  }
  mode.onchange = input.oninput = updatePattern;
  try {
    userPicks.push(...parsePicks(localStorage.getItem(key) || '[]', false));
  } catch (error) {
    storageOK = false;
  }
  render();
  report('Eye and lock show saved states.');
}());
