'use strict';
(function () {
  const $ = (id) => document.getElementById(id);
  const STAGES = ['Nuovo', 'Qualificato', 'Sopralluogo', 'Preventivo', 'Negoziazione', 'Acquisito', 'Perso'];
  let rows = [];
  let pendingToken = null; // { type: 'invite' | 'recovery', token }
  const msg = (x) => { $('status').textContent = x || ''; };

  async function api(path, opts = {}) {
    const r = await fetch(path, { credentials: 'same-origin', ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { const e = Error(data.error || 'Operazione non riuscita (' + r.status + ')'); e.status = r.status; throw e; }
    return data;
  }

  function show(view) {
    for (const id of ['login', 'set-password', 'panel']) $(id).hidden = id !== view;
  }

  async function enterPanel() {
    try {
      const me = await api('/api/crm/auth/me');
      $('who').textContent = me.email;
      show('panel');
      await load();
    } catch (e) {
      show('login');
      if (e.status !== 401) msg(e.message);
    }
  }

  async function load() {
    rows = await api('/api/crm/leads');
    render();
  }

  const eur = (n) => '€ ' + Number(n || 0).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtDate = (s) => new Date(s).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' });

  function render() {
    const won = rows.filter((r) => r.status === 'Acquisito');
    const open = rows.filter((r) => r.status !== 'Acquisito' && r.status !== 'Perso');
    $('stats').textContent = rows.length + ' contatti · ' + open.length + ' in corso (' + eur(open.reduce((a, r) => a + Number(r.value), 0)) + ') · ' + won.length + ' acquisiti (' + eur(won.reduce((a, r) => a + Number(r.value), 0)) + ')';
    const q = $('search').value.toLowerCase();
    const stage = $('filter').value;
    const list = rows.filter((r) => (!stage || r.status === stage) && (!q || JSON.stringify(r).toLowerCase().includes(q)));
    $('rows').replaceChildren();
    if (!list.length) { const p = document.createElement('p'); p.textContent = rows.length ? 'Nessun contatto corrisponde ai filtri.' : 'Nessuna richiesta ricevuta per ora.'; $('rows').append(p); return; }
    for (const r of list) $('rows').append(card(r));
  }

  function card(r) {
    const f = document.createElement('form');
    f.className = 'lead';
    const h = document.createElement('h3');
    h.textContent = r.name + ' ';
    const badge = document.createElement('span'); badge.className = 'badge'; badge.textContent = r.status; h.append(badge);
    const meta = document.createElement('p'); meta.className = 'meta';
    const mail = document.createElement('a'); mail.href = 'mailto:' + r.email; mail.textContent = r.email;
    meta.append(mail);
    if (r.phone) { meta.append(' · '); const tel = document.createElement('a'); tel.href = 'tel:' + r.phone.replace(/[^\d+]/g, ''); tel.textContent = r.phone; meta.append(tel); }
    meta.append(' · ricevuto il ' + fmtDate(r.createdAt) + (r.source ? ' da ' + r.source : ''));
    if (r.updatedAt) meta.append(' · modificato il ' + fmtDate(r.updatedAt) + (r.updatedBy ? ' da ' + r.updatedBy : ''));
    const det = document.createElement('details');
    const sum = document.createElement('summary'); sum.textContent = 'Riepilogo inviato dal cliente';
    const pre = document.createElement('pre'); pre.textContent = r.summary || '';
    det.append(sum, pre);
    f.append(h, meta, det);

    const grid = document.createElement('div'); grid.className = 'grid';
    const fields = [['status', 'Fase', 'select'], ['value', 'Valore €', 'number'], ['visit', 'Sopralluogo', 'date'], ['followup', 'Follow-up', 'date'], ['renewal', 'Rinnovo', 'date']];
    for (const [k, label, type] of fields) grid.append(field(k, label, type, r[k]));
    f.append(grid, field('notes', 'Note', 'textarea', r.notes), field('quote', 'Preventivo / capitolato', 'textarea', r.quote));

    const actions = document.createElement('div'); actions.className = 'actions';
    const save = document.createElement('button'); save.textContent = 'Salva';
    const print = document.createElement('button'); print.type = 'button'; print.className = 'secondary'; print.textContent = 'Stampa preventivo / PDF';
    print.onclick = () => {
      const w = window.open('', '_blank');
      if (!w) { msg('Consenti i popup per stampare.'); return; }
      w.document.title = 'Preventivo ' + r.name;
      const out = w.document.createElement('pre');
      out.style.cssText = 'white-space:pre-wrap;font:15px/1.5 system-ui,sans-serif;max-width:800px;margin:2rem auto';
      out.textContent = 'Enjoy Service SRL\n\nCliente: ' + r.name + '\n' + r.email + (r.phone ? ' · ' + r.phone : '') + '\nData: ' + new Date().toLocaleDateString('it-IT') + '\n\n' + f.elements.quote.value;
      w.document.body.append(out);
      w.print();
    };
    actions.append(save, print);
    f.append(actions);

    f.onsubmit = async (e) => {
      e.preventDefault();
      save.disabled = true;
      const d = Object.fromEntries(new FormData(f));
      d.value = Number(d.value || 0);
      try {
        const updated = await api('/api/crm/leads/' + r.id, { method: 'PATCH', body: JSON.stringify(d) });
        rows = rows.map((x) => (x.id === r.id ? updated : x));
        render();
        msg('Salvato: ' + updated.name);
      } catch (err) {
        if (err.status === 401) { show('login'); msg('Sessione scaduta, accedi di nuovo.'); return; }
        msg(err.message);
      } finally { save.disabled = false; }
    };
    return f;
  }

  function field(k, label, type, value) {
    const l = document.createElement('label');
    l.textContent = label;
    const e = document.createElement(type === 'select' ? 'select' : type === 'textarea' ? 'textarea' : 'input');
    if (type === 'select') for (const s of STAGES) e.add(new Option(s, s));
    else if (type !== 'textarea') e.type = type;
    if (type === 'number') { e.min = 0; e.step = '0.01'; }
    e.name = k;
    e.value = value ?? '';
    l.append(e);
    return l;
  }

  // Esporta CSV (con protezione da formula injection)
  $('export').onclick = () => {
    const keys = ['id', 'createdAt', 'name', 'email', 'phone', 'source', 'summary', 'status', 'value', 'visit', 'followup', 'renewal', 'notes', 'quote', 'updatedAt', 'updatedBy'];
    const cell = (v) => '"' + String(v ?? '').replace(/^\s*[=+@-]/, "'$&").replaceAll('"', '""') + '"';
    const csv = '﻿' + keys.join(';') + '\n' + rows.map((r) => keys.map((k) => cell(r[k])).join(';')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'enjoy-leads-' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  for (const s of STAGES) $('filter').add(new Option(s, s));
  $('search').oninput = render;
  $('filter').onchange = render;
  $('refresh').onclick = () => load().then(() => msg('Aggiornato')).catch((e) => msg(e.message));
  $('logout').onclick = async () => {
    try { await api('/api/crm/auth/logout', { method: 'POST', body: '{}' }); } catch {}
    rows = []; $('rows').replaceChildren(); show('login'); msg('Disconnesso');
  };

  $('login-form').onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    try {
      await api('/api/crm/auth/login', { method: 'POST', body: JSON.stringify(d) });
      e.target.reset(); msg('');
      await enterPanel();
    } catch (err) { msg(err.message); }
  };
  $('show-forgot').onclick = () => { $('forgot-form').hidden = !$('forgot-form').hidden; };
  $('forgot-form').onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    try {
      await api('/api/crm/auth/request-recovery', { method: 'POST', body: JSON.stringify(d) });
      msg('Se l’indirizzo è registrato, riceverai un’email con il link per reimpostare la password.');
      e.target.reset(); e.target.hidden = true;
    } catch (err) { msg(err.message); }
  };
  $('set-password-form').onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    if (d.password !== d.confirm) { msg('Le password non coincidono.'); return; }
    try {
      const path = pendingToken.type === 'invite' ? '/api/crm/auth/accept-invite' : '/api/crm/auth/recover';
      await api(path, { method: 'POST', body: JSON.stringify({ token: pendingToken.token, password: d.password }) });
      pendingToken = null; e.target.reset();
      msg('Password impostata.');
      await enterPanel();
    } catch (err) { msg(err.message); }
  };

  // Link da email di invito / recupero password: #invite_token=... o #recovery_token=...
  const hash = new URLSearchParams(location.hash.slice(1));
  const invite = hash.get('invite_token');
  const recovery = hash.get('recovery_token');
  if (invite || recovery) {
    pendingToken = invite ? { type: 'invite', token: invite } : { type: 'recovery', token: recovery };
    history.replaceState(null, '', location.pathname);
    $('set-password-title').textContent = invite ? 'Benvenuto: scegli la tua password' : 'Reimposta la password';
    show('set-password');
  } else {
    enterPanel();
  }
})();
