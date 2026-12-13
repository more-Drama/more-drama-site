(() => {
  const measurementId = 'G-78V4TEYK2B';
  const preferenceCookie = 'md_analytics_consent';
  const preferenceDays = 180;
  const cookieScope = 'Path=/; SameSite=Lax; Secure';
  const initialPreference = document.cookie.split('; ')
    .find(cookie => cookie.startsWith(preferenceCookie + '='))
    ?.slice(preferenceCookie.length + 1);
  let preference = initialPreference;

  const controls = document.createElement('div');
  document.body.append(controls);
  const shadow = controls.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      :host { position: fixed; z-index: 10000; left: 12px; bottom: max(12px, env(safe-area-inset-bottom)); max-width: calc(100vw - 24px); color: #242d2a; font: 1rem/1.45 system-ui, sans-serif; }
      section, button { background: #f5f0e8; color: #242d2a; border: 1px solid #536a64; border-radius: 6px; }
      section { box-sizing: border-box; width: min(440px, calc(100vw - 24px)); max-height: 84vh; overflow: auto; padding: 16px; box-shadow: 0 4px 20px #0003; }
      h2 { font-size: 1.1rem; margin: 0; }
      p { margin: 8px 0 12px; }
      a { color: #244e47; }
      .buttons { display: flex; flex-wrap: wrap; gap: 8px; }
      button { padding: 7px 10px; min-height: 36px; font: inherit; cursor: pointer; }
      section button { background: #253e3c; color: #fff; }
      :focus-visible { outline: 2px solid #a34a24; outline-offset: 3px; }
    </style>
    <section aria-labelledby="analytics-title" hidden>
      <h2 id="analytics-title" tabindex="-1">Cookies στατιστικών</h2>
      <p>Με την άδειά σου, το more Drama χρησιμοποιεί το Google Analytics για να μετρά επισκέψεις και να καταλαβαίνει ποιες σελίδες διαβάζονται περισσότερο. Η Google λαμβάνει δεδομένα επίσκεψης και τα cookies στατιστικών διαρκούν έως 180 ημέρες.</p>
      <p>Μπορείς να αλλάξεις την επιλογή σου από τις «Ρυθμίσεις cookies». <a href="https://policies.google.com/technologies/partner-sites?hl=el" target="_blank" rel="noopener noreferrer">Πώς χρησιμοποιεί η Google τα δεδομένα</a></p>
      <div class="buttons">
        <button type="button" data-choice="denied">Απόρριψη στατιστικών</button>
        <button type="button" data-choice="granted">Αποδοχή στατιστικών</button>
      </div>
    </section>
    <button type="button" id="settings">Ρυθμίσεις cookies</button>
  `;
  const panel = shadow.querySelector('section');
  const settings = shadow.querySelector('#settings');
  const heading = shadow.querySelector('h2');

  function loadAnalytics() {
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    gtag('consent', 'default', {
      analytics_storage: 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
    gtag('consent', 'update', { analytics_storage: 'granted' });
    gtag('js', new Date());
    gtag('config', measurementId, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_expires: preferenceDays * 86400,
      cookie_update: false,
    });
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
    document.head.append(tag);
  }

  function applyPreference(next) {
    const previous = preference;
    preference = next;
    document.cookie = `${preferenceCookie}=${next}; Max-Age=${preferenceDays * 86400}; ${cookieScope}`;
    panel.hidden = true;
    settings.hidden = false;
    settings.focus();

    if (next === 'granted' && previous !== next) loadAnalytics();
    if (next === 'denied' && previous === 'granted') {
      window['ga-disable-' + measurementId] = true;
      for (const name of ['_ga', '_ga_' + measurementId.slice(2)]) {
        document.cookie = `${name}=; Max-Age=0; ${cookieScope}`;
        document.cookie = `${name}=; Max-Age=0; Domain=${location.hostname}; ${cookieScope}`;
      }
      location.reload();
    }
  }

  settings.addEventListener('click', () => {
    panel.hidden = false;
    settings.hidden = true;
    heading.focus();
  });
  for (const button of panel.querySelectorAll('button[data-choice]')) {
    button.addEventListener('click', () => applyPreference(button.dataset.choice));
  }

  if (preference === 'granted') loadAnalytics();
  if (preference !== 'granted' && preference !== 'denied') {
    panel.hidden = false;
    settings.hidden = true;
  }
})();
