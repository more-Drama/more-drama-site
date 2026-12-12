(() => {
  const states = new WeakMap();
  const forms = [...document.querySelectorAll('form[data-intake]')];
  // Capture before the prototype's inline submit handlers (which reset the form).
  document.addEventListener('submit', async event => {
    const form = event.target;
    if (!form.matches('form[data-intake]')) return;
    event.preventDefault(); event.stopImmediatePropagation();
    const output = form.querySelector('output');
    const state = states.get(form);
    if (!state?.ready) { output.textContent = 'Η αποστολή δεν είναι διαθέσιμη ακόμη. Μπορείς να γράψεις στο moredrama.gr@gmail.com.'; return; }
    if (state.busy || !form.reportValidity()) return;
    const data = new FormData(form);
    const token = window.turnstile.getResponse(state.widget);
    if (!token) { output.textContent = 'Περίμενε να ολοκληρωθεί ο έλεγχος ασφαλείας και πάτησε ξανά αποστολή.'; return; }
    const fields = {};
    for (const [key, value] of data) {
      if (!['terms','newsletter','cf-turnstile-response'].includes(key) && typeof value === 'string') fields[key] = value;
    }
    // Keep an id across retries of the same payload, including lost responses.
    const fingerprint = JSON.stringify([fields, data.has('terms')]);
    if (state.fingerprint !== fingerprint) { state.id = crypto.randomUUID(); state.fingerprint = fingerprint; }
    state.busy = true;
    const button = form.querySelector('button[type="submit"],button:not([type])');
    if (button) button.disabled = true;
    output.textContent = 'Αποθήκευση…';
    try {
      const response = await fetch('/api/forms', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: state.id, source: form.dataset.intake, fields, token, terms: data.has('terms'), newsletter: false }) });
      const result = await response.json();
      if (!response.ok || !result.ok) throw Error(result.error || 'Δεν επιβεβαιώθηκε η αποθήκευση. Δοκίμασε ξανά.');
      form.reset(); state.fingerprint = null;
      output.value = form.dataset.intake === 'home' ? 'Λάβαμε την πρότασή σου. Ευχαριστούμε!' : result.message;
    } catch (error) {
      output.textContent = error.message || 'Πρόβλημα σύνδεσης. Τα στοιχεία σου παραμένουν στη φόρμα.';
    } finally {
      state.busy = false;
      if (button) button.disabled = false;
      window.turnstile.reset(state.widget);
    }
  }, true);
  async function init() {
    try {
      const response = await fetch('/api/forms/config');
      const config = await response.json();
      if (!response.ok || !config.enabled || !config.siteKey) throw Error('disabled');
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.onload = resolve; script.onerror = reject; document.head.append(script);
      });
      for (const form of forms) {
        const state = { ready: false, busy: false };
        states.set(form, state);
        state.widget = window.turnstile.render(form.querySelector('[data-intake-security]'), {
          sitekey: config.siteKey,
          action: 'form_submit',
          appearance: 'interaction-only',
        });
        state.ready = true;
      }
    } catch {
      for (const form of forms) form.querySelector('output').textContent = 'Η αποστολή δεν είναι διαθέσιμη ακόμη. Επικοινωνία: moredrama.gr@gmail.com.';
    }
  }
  init();
})();
