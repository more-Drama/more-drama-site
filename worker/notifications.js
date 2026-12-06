const recipient = 'moredrama.gr@gmail.com';
const pages = {
  home: 'Η δική σου Δράμα', partners: 'Contact Us', events: 'Newsletter',
  guides: 'Οδηγοί', story: 'Συνέντευξη', worlds: 'Πέντε κόσμοι',
  'more-people': 'People', 'more-finds': 'Finds', 'more-culture': 'Culture',
  'more-lifestyle': 'Lifestyle', 'more-connection': 'Connection',
};
const labels = {
  contact: 'Όνομα', email: 'Email', phone: 'Τηλέφωνο', company: 'Επιχείρηση ή οργανισμός',
  location: 'Πόλη / περιοχή', profile: 'Ιδιότητα', format: 'Υπηρεσία', budget: 'Budget',
  date: 'Επιθυμητή ημερομηνία', reason: 'Ενδιαφέρον', subject: 'Θέμα ή πρόσωπο',
  idea: 'Ιδέα', message: 'Μήνυμα',
};

// Only the worker chooses the envelope. Never put submitted text in HTML or the subject.
export async function notify(env, row, table, headers, fetcher) {
  const lines = Object.entries(labels).filter(([key]) => row.fields[key])
    .map(([key, label]) => label + ' — ' + row.fields[key]);
  const message = {
    from: { name: 'more Drama', email: 'forms@notify.more-drama.gr' },
    to: recipient,
    replyTo: row.email,
    subject: `${env.FORMS_PREVIEW_HOST ? '[Δοκιμή] ' : ''}more Drama · ${pages[row.source]} · ${row.id.slice(0, 8)}`,
    text: [
      'Νέο αίτημα από τη φόρμα ' + pages[row.source],
      'Κωδικός ' + row.id,
      'Ενδιαφέρον για newsletter — ' + (row.newsletter_requested ? 'Ναι, εκκρεμεί επιβεβαίωση' : 'Όχι'),
      'Η διεύθυνση απάντησης δηλώθηκε από τον επισκέπτη και δεν έχει επαληθευτεί.',
      '', ...lines,
    ].join('\n'),
  };
  let status = 'failed';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await env.FORM_MAIL.send(message);
      status = 'sent';
      break;
    } catch (err) {
      if (attempt || !['E_RATE_LIMIT_EXCEEDED','E_INTERNAL_SERVER_ERROR','E_EMAIL_SENDING_NOT_READY'].includes(err?.code)) break;
      await new Promise(resolve => setTimeout(resolve, 1500));
    }
  }
  // 'sent' means accepted by the provider. Failure to notify never undoes storage.
  try {
    const result = await fetcher(`${table}?id=eq.${row.id}&notification_status=eq.pending`, {
      method: 'PATCH', headers, body: JSON.stringify({notification_status:status}),
      signal: AbortSignal.timeout(8000),
    });
    if (!result.ok) throw Error();
  } catch { console.error('Form notification status update failed'); }
  if (status === 'failed') console.error('Form notification failed');
}
