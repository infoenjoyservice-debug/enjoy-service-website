'use strict';
// Modulo "Richiedi un preventivo personalizzato": compare dopo che lo strumento ha generato il riepilogo
// e invia la richiesta al CRM Enjoy Service (/api/lead). Antispam: campo honeypot + limite di invii.
(function () {
  const result = document.querySelector('#result');
  if (!result) return;
  const form = document.createElement('form');
  form.className = 'lead-form';
  form.innerHTML =
    '<h2>Richiedi un preventivo personalizzato</h2>' +
    '<p>Inviaci il riepilogo: ti ricontattiamo per un sopralluogo e un preventivo definitivo.</p>' +
    '<label>Nome o azienda<input name="name" required maxlength="150" autocomplete="name"></label>' +
    '<label>Email<input name="email" type="email" required maxlength="254" autocomplete="email"></label>' +
    '<label>Telefono<input name="phone" maxlength="50" autocomplete="tel"></label>' +
    '<label hidden aria-hidden="true">Sito web<input name="website" tabindex="-1" autocomplete="off"></label>' +
    '<label class="check"><input type="checkbox" name="privacy" required> Ho letto l’<a href="/privacy/">informativa privacy</a> e acconsento al trattamento dei dati per rispondere alla richiesta.</label>' +
    '<button type="submit">Invia richiesta</button><p role="status" aria-live="polite"></p>';
  result.after(form);
  form.hidden = true;
  window.addEventListener('enjoy:tool_complete', () => { form.hidden = false; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const p = form.querySelector('p[role="status"]');
    const b = form.querySelector('button');
    const output = document.querySelector('#output');
    b.disabled = true;
    p.textContent = 'Invio in corso…';
    try {
      const d = Object.fromEntries(new FormData(form));
      d.privacy = form.elements.privacy.checked;
      d.summary = output ? output.textContent : '';
      d.source = location.pathname;
      const r = await fetch('/api/lead', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
      const a = await r.json().catch(() => ({}));
      if (!r.ok) throw Error(r.status === 429 ? 'Troppe richieste, riprova tra un minuto o usa WhatsApp.' : (a.error || 'Invio non riuscito. Usa WhatsApp.'));
      p.textContent = 'Richiesta ricevuta. Ti contatteremo a breve.';
      form.reset();
    } catch (err) {
      p.textContent = err.message;
    } finally {
      b.disabled = false;
    }
  });
})();
