(() => {
  const formId = '6b16551b0bc7d6da6b2c39d7';
  const container = document.getElementById(`fd-form-${formId}`);
  const script = document.createElement('script');
  script.type = 'module';
  script.src = 'https://assets.flodesk.com/universal.mjs';
  script.onerror = () => {
    document.getElementById('newsletter-unavailable').hidden = false;
  };
  window.FlodeskObject = 'fd';
  window.fd ||= function () { (window.fd.q ||= []).push(arguments); };
  window.fd('form', { formId, containerEl: `#${container.id}` });
  document.head.append(script);
})();
