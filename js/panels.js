// The dialogs: tools, before-and-after report, history, settings and guide.
import { A4, ADJUST_KEYS, cents, noteLabel } from './tuning.js';
import { average, averageSize, exportText, importText, newPiano } from './store.js';
import { LANGUAGE_NAMES, language, number, t } from './i18n.js';
import { calendarFile, chart, saveFile, svgToPng } from './report.js';
import { MODEL_IDS } from './models.js';

const $ = (id) => document.getElementById(id);
const signed = (c, digits = 1) => (c > 0 ? '+' : '') + number(c, digits);

export function setupPanels(app) {
  const { data, settings } = app;

  function open(id) {
    for (const d of document.querySelectorAll('dialog[open]')) d.close();
    $(id).showModal();
  }
  for (const d of document.querySelectorAll('dialog')) {
    d.addEventListener('click', (e) => {
      if (e.target === d) d.close(); // tap outside to close
    });
  }
  $('open-guide').addEventListener('click', () => open('guide'));

  // How far off each key in a set of readings is from the real targets.
  function centsOf(readings) {
    const out = {};
    for (const [m, { k, f }] of Object.entries(readings)) out[m] = Math.round(cents(f, app.plain.partial(Number(m), k)) * 10) / 10;
    return out;
  }

  // ---- Tools ----

  function message(text) {
    $('tools-message').hidden = !text;
    $('tools-message').textContent = text ?? '';
  }

  function paintPianos() {
    $('piano').replaceChildren(...data.pianos.map((p) => new Option(p.name, p.id)));
    $('piano').value = app.piano.id;
    $('piano-name').value = app.piano.name;
    for (const o of $('piano-model').options) o.textContent = o.value ? t('m_' + o.value) : (app.piano.look?.label ?? '');
    $('piano-model').value = app.piano.look ? '' : app.piano.model;
    $('piano-delete').hidden = data.pianos.length < 2;
  }

  $('open-tools').addEventListener('click', () => {
    message(null);
    paintPianos();
    open('tools');
  });
  $('piano').addEventListener('change', () => {
    app.choosePiano($('piano').value);
    message(null);
    paintPianos();
  });
  $('piano-model').replaceChildren(new Option('', ''), ...MODEL_IDS.map((id) => new Option('', id)));
  $('piano-model').addEventListener('change', () => {
    app.chooseModel($('piano-model').value);
    paintPianos();
  });
  $('piano-name').addEventListener('change', () => {
    app.piano.name = $('piano-name').value.trim() || t('myPiano');
    app.refresh();
    paintPianos();
  });
  $('piano-add').addEventListener('click', () => {
    const p = newPiano(`${t('newPiano')} ${data.pianos.length + 1}`);
    data.pianos.push(p);
    app.choosePiano(p.id);
    paintPianos();
    $('piano-name').focus();
    $('piano-name').select();
  });
  $('piano-delete').addEventListener('click', () => {
    if (!confirm(t('deleteConfirm', { name: app.piano.name }))) return;
    data.pianos.splice(data.pianos.indexOf(app.piano), 1);
    app.choosePiano(data.pianos[0].id);
    paintPianos();
  });

  // Closes the dialog and runs `action`, starting the microphone first if needed.
  async function run(id, action) {
    $(id).close();
    if (app.listening || (await app.start())) action();
  }

  $('tool-guided').addEventListener('click', () => run('tools', app.startGuided));
  $('tool-record').addEventListener('click', () => run('tools', app.startRecording));
  $('tool-raise').addEventListener('click', () => {
    if (app.piano.raise) {
      $('tools').close();
      app.finishRaise();
      return;
    }
    const problem = app.startRaise();
    message(problem);
    if (problem === null) run('tools', () => {});
  });
  $('tool-finish').addEventListener('click', () => {
    const { piano } = app;
    if (!Object.keys(piano.readings).length) {
      message(t('finishNone'));
      return;
    }
    if (!confirm(t('finishConfirm'))) return;
    piano.history.push({ date: new Date().toISOString(), before: centsOf(piano.before), after: centsOf(piano.readings) });
    piano.readings = {};
    piano.before = {};
    piano.raise = null;
    piano.bias = 0;
    app.stopModes();
    app.refresh();
    openHistory();
  });

  // ---- Report ----

  let svg = '';
  $('tool-report').addEventListener('click', () => {
    const { piano } = app;
    // With nothing new to show, the report covers the last finished tuning.
    const fresh = Object.keys(piano.readings).length || Object.keys(piano.before).length;
    const last = fresh ? null : piano.history.at(-1);
    const before = last ? last.before : centsOf(piano.before);
    const after = last ? last.after : centsOf(piano.readings);
    const when = new Date(last ? last.date : Date.now()).toLocaleDateString(language(), { dateStyle: 'long' });
    svg = chart({ before, after, title: `${piano.name}, ${when}`, words: { before: t('before'), after: t('after'), cents: t('cents') } });
    $('report-chart').innerHTML = svg; // built by us, with names escaped
    const n = Object.keys(after).length;
    $('report-stats').textContent = n
      ? t('reportStats', { n, b: number(averageSize(before) ?? 0), a: number(averageSize(after)) })
      : t('reportEmpty');
    $('report-print').disabled = $('report-image').disabled = !n;
    open('report');
  });
  $('report-print').addEventListener('click', () => print());
  $('report-image').addEventListener('click', async () => {
    const day = new Date().toISOString().slice(0, 10);
    saveFile(`piano-${day}.png`, await svgToPng(svg), true);
  });

  // ---- History ----

  function openHistory() {
    const { history } = app.piano;
    const body = $('history-table').tBodies[0];
    body.replaceChildren(...[...history].reverse().map((h) => {
      const row = document.createElement('tr');
      const before = average(h.before);
      const after = averageSize(h.after);
      for (const text of [
        new Date(h.date).toLocaleDateString(language(), { dateStyle: 'medium' }),
        Object.keys(h.after).length,
        before === null ? '–' : signed(before),
        after === null ? '–' : number(after),
      ]) row.insertCell().textContent = text;
      return row;
    }));
    $('history-empty').hidden = history.length > 0;
    for (const id of ['history-table', 'history-note', 'calendar']) $(id).hidden = !history.length;
    open('history');
  }
  $('tool-history').addEventListener('click', openHistory);
  $('calendar').addEventListener('click', () => {
    const date = new Date(app.piano.history.at(-1).date);
    date.setMonth(date.getMonth() + (settings.remind || 12));
    // An overdue piano gets a reminder for tomorrow instead of one in the past.
    if (date < new Date()) date.setTime(Date.now() + 864e5);
    const text = calendarFile(t('reminderTitle', { name: app.piano.name }), date);
    saveFile('piano-tuning.ics', new Blob([text], { type: 'text/calendar' }), true);
  });

  // ---- Settings ----

  const sliders = new Map();
  for (const m of ADJUST_KEYS) {
    const row = document.createElement('label');
    const name = document.createElement('span');
    const input = document.createElement('input');
    const value = document.createElement('output');
    Object.assign(input, { type: 'range', min: -20, max: 20, step: 0.5 });
    input.addEventListener('input', () => {
      value.textContent = signed(Number(input.value));
    });
    input.addEventListener('change', () => {
      const c = Number(input.value);
      if (c) app.piano.adjust[m] = c;
      else delete app.piano.adjust[m];
      app.refresh();
    });
    row.append(name, input, value);
    $('adjust').append(row);
    sliders.set(m, { name, input, value });
  }

  function paintSettings() {
    const { piano } = app;
    $('a4-label').textContent = t('a4', { key: noteLabel(A4) });
    $('a4').value = piano.a4;
    $('temperament').value = piano.temperament;
    $('stretch').value = String(piano.stretch);
    $('adjust-text').textContent = t('adjustText', { key: noteLabel(A4) });
    for (const [m, { name, input, value }] of sliders) {
      const c = piano.adjust[m] ?? 0;
      name.textContent = noteLabel(m);
      input.value = c;
      value.textContent = signed(c);
    }
    const fit = piano.inharmonicity;
    $('piano-status').textContent = !fit ? t('fitTypical') : fit.split ? t('fitSplit', { key: noteLabel(fit.split.at) }) : t('fitDone');
    $('forget').hidden = !fit;
    $('bias-group').hidden = !piano.bias;
    $('bias-text').textContent = t('bias', { c: number(piano.bias, 0) });

    for (const o of $('tolerance').options) o.textContent = o.value === '1' ? t('cent1') : t('centsN', { n: o.value });
    for (const o of $('remind').options) o.textContent = o.value === '0' ? t('never') : t('months', { n: o.value });
    for (const id of ['tolerance', 'theme', 'text', 'language', 'names', 'remind']) $(id).value = String(settings[id]);
    $('voice').checked = settings.voice;
    paintClock();
  }

  function paintClock(text) {
    const off = 1200 * Math.log2(settings.clock);
    $('clock-status').textContent = text ?? (settings.clock === 1 ? '' : t('clockNow', { c: signed(off, 2) }));
    $('clock-reset').hidden = settings.clock === 1;
  }

  $('open-settings').addEventListener('click', () => {
    $('import-status').textContent = '';
    paintSettings();
    open('settings');
  });

  $('language').append(...Object.entries(LANGUAGE_NAMES).map(([code, name]) => new Option(name, code)));

  $('a4').addEventListener('change', () => {
    app.piano.a4 = Math.min(466, Math.max(415, Number($('a4').value) || 440));
    app.refresh();
    paintSettings();
  });
  $('temperament').addEventListener('change', () => {
    app.piano.temperament = $('temperament').value;
    app.refresh();
  });
  $('stretch').addEventListener('change', () => {
    app.piano.stretch = Number($('stretch').value);
    app.refresh();
  });
  $('adjust-reset').addEventListener('click', () => {
    app.piano.adjust = {};
    app.refresh();
    paintSettings();
  });
  $('measure').addEventListener('click', () => run('settings', () => app.startMeasuring(false)));
  $('measure-full').addEventListener('click', () => run('settings', () => app.startMeasuring(true)));
  $('forget').addEventListener('click', () => {
    app.piano.inharmonicity = null;
    app.refresh();
    paintSettings();
  });
  $('bias-reset').addEventListener('click', () => {
    app.piano.bias = 0;
    app.refresh();
    paintSettings();
  });
  $('clear').addEventListener('click', () => {
    if (!confirm(t('clearConfirm'))) return;
    Object.assign(app.piano, { readings: {}, before: {}, bias: 0, raise: null });
    app.refresh();
    paintSettings();
  });

  for (const id of ['tolerance', 'remind']) {
    $(id).addEventListener('change', () => {
      settings[id] = Number($(id).value);
      app.refresh();
    });
  }
  for (const id of ['theme', 'text', 'language', 'names']) {
    $(id).addEventListener('change', () => {
      settings[id] = $(id).value;
      app.applyLook();
      app.persist();
      paintSettings();
    });
  }
  $('voice').addEventListener('change', () => {
    settings.voice = $('voice').checked;
    app.persist();
    if (settings.voice && window.speechSynthesis) app.speak(t('sayTuned')); // phones need a first word from a tap
  });

  // ---- Clock check ----

  $('clock-start').addEventListener('click', async () => {
    const ref = Math.min(2000, Math.max(200, Number($('clock-ref').value) || 440));
    $('clock-ref').value = ref;
    if (!app.listening && !(await app.start())) {
      $('settings').close();
      return;
    }
    const wait = (p) => paintClock(t('clockWait', { f: number(ref, 2), p }));
    wait(0);
    app.calibrate({ ref, progress: wait, done: (c) => paintClock(t('clockDone', { c: signed(c, 2) })) });
  });
  $('clock-reset').addEventListener('click', () => {
    app.setClock(1);
    paintClock();
  });
  $('settings').addEventListener('close', () => app.calibrate(null));

  // ---- Backup ----

  $('export').addEventListener('click', () => {
    const day = new Date().toISOString().slice(0, 10);
    saveFile(`piano-tuner-${day}.json`, new Blob([exportText(data)], { type: 'application/json' }), true);
  });
  $('import').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', async () => {
    const [file] = $('import-file').files;
    $('import-file').value = '';
    if (!file || !confirm(t('importConfirm'))) return;
    const n = importText(data, await file.text());
    if (n) app.choosePiano(data.current);
    paintSettings();
    $('import-status').textContent = n ? t('importDone', { n }) : t('importBad');
  });
}
