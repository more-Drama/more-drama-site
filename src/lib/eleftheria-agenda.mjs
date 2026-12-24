// Πολιτιστικό Κέντρο Ελευθερία · Ονειρούπολη 2026–2027
// Πηγή ημερομηνιών/ωρών: αφίσα προγράμματος του Πολιτιστικού Κέντρου.
export const events = [
  [
    "2026-12-11",
    "18:30",
    "Ενημέρωση από τον Ερυθρό Σταυρό για τα ατυχήματα στο σπίτι"
  ],
  [
    "2026-12-12",
    "20:00",
    "Παρουσίαση βιβλίου «Άσ’ το, θα πάρω γάτα» – Ελίζα Χριστοπούλου"
  ],
  [
    "2026-12-15",
    "20:30",
    "Βραδιά αφήγησης: Το θαύμα των Χριστουγέννων"
  ],
  [
    "2026-12-17",
    "18:00",
    "Τι γεύση έχουν τα Χριστούγεννα; Διατροφή, παράδοση και η χαρά της απόλαυσης"
  ],
  [
    "2026-12-18",
    "20:30",
    "Παιχνίδι μυστηρίου για ενήλικες"
  ],
  [
    "2026-12-20",
    "20:30",
    "Θεατρικό δρώμενο «Ραδιοφωνικά Χριστούγεννα»"
  ],
  [
    "2026-12-21",
    "19:00",
    "Ωδή στην ποίηση των Χριστουγέννων"
  ],
  [
    "2026-12-22",
    "18:30",
    "Παρουσίαση παιδικού βιβλίου «Η τυχερή μου μέρα» – Χρυσούλα Καρολίδου"
  ],
  [
    "2026-12-23",
    "18:30",
    "Ομιλία – συζήτηση «Ελευθερία: Η ιστορία ενός κτιρίου, η μνήμη μιας πόλης» – Δρ. Σαπφώ Αγγελούδη-Ζαρκάδα, αρχιτέκτων ΑΠΘ"
  ],
  [
    "2026-12-24",
    "11:30",
    "Εργαστήριο κολάζ για παιδιά"
  ],
  [
    "2026-12-27",
    "20:30",
    "Διαδραστική θεατρική παράσταση «Η Λίστα» με τον Θεόδωρο Νικολαΐδη"
  ],
  [
    "2026-12-28",
    "11:30 & 12:30",
    "Μια φορά κι έναν καιρό: αφήγηση παραμυθιών"
  ],
  [
    "2026-12-28",
    "19:30",
    "Παρουσίαση παιδικού βιβλίου «Η αλφαβήτα της φαντασίας» – Σεβαστή Χατζησαββίδου",
    // Η αφίσα του βιβλίου γράφει 19:30 (το αρχικό πρόγραμμα έγραφε 18:30). Το id μένει ίδιο για να μη σπάσει το URL.
    "eleftheria-2026-12-28-1830"
  ],
  [
    "2026-12-29",
    "18:30",
    "Παρουσίαση βιβλίου «Άνοιξε τα μάτια» – Βασίλης Τερζόπουλος"
  ],
  [
    "2026-12-30",
    "18:30",
    "Παρουσίαση παιδικού βιβλίου «ΧΑΝ» – Νίκος Τογγιαλίδης"
  ],
  [
    "2026-12-31",
    "11:00",
    "Αφήγηση χριστουγεννιάτικων παραμυθιών"
  ],
  [
    "2027-01-02",
    "13:00",
    "Πάρτι υποδοχής του νέου έτους"
  ],
  [
    "2027-01-03",
    "11:00–12:00 & 12:30–13:00",
    "Εργαστήρι ζωγραφικής για παιδιά"
  ],
  [
    "2027-01-03",
    "19:00",
    "Milonga με τους CHORODRAMA"
  ]
];
export const tasting = [
  [
    "2026-12-12",
    "2026-12-13",
    "Κτήμα Γκαϊτατζή & Johnnies’ Beer"
  ],
  [
    "2026-12-19",
    "2026-12-20",
    "Κτήμα Κώστα Λαζαρίδη & Χαρίκκος Αποστάγματα"
  ],
  [
    "2026-12-26",
    "2026-12-27",
    "Μικροοινοποιία Ευτυχία Μιχαηλίδου & Nico Lazaridi"
  ],
  [
    "2027-01-02",
    "2027-01-03",
    "Oenops Wines & Κτήμα Μανωλεσάκη"
  ]
];
export const exhibits = [
  [
    "2026-12-16",
    "2026-12-22",
    "Έκθεση φωτογραφίας, installation και workshops"
  ],
  [
    "2026-12-17",
    "2026-12-23",
    "Έκθεση χειροποίητου κοσμήματος"
  ],
  [
    "2026-12-23",
    "2026-12-31",
    "Έκθεση εικαστικών τεχνών"
  ]
];
export const SOURCE = 'https://oneiroupolidramas.com/programma/anoixe-tis-pyles-tou-sto-koino-to-kafeneio-eleftheria-sto-plaisio-tis-oneiroupolis/';
const esc = s => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shortDate = d => { const [,m,day] = d.split('-'); return +day+'/'+(+m); };
const dateRange = (a,b) => a.slice(0,7) === b.slice(0,7) ? `${+a.slice(8)}–${shortDate(b)}` : `${shortDate(a)}–${shortDate(b)}`;
export const athensDate = () => new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Athens'});
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
// days = προαιρετικό παράθυρο ημερών από σήμερα (π.χ. 3 = σήμερα και οι δύο επόμενες).
// Χωρίς days δείχνει όλο το πρόγραμμα που δεν έχει περάσει.
export function eleftheriaHtml(today = athensDate(), days) {
  const limit = days ? addDays(today, days - 1) : '';
  const section = (title, rows, note = '') => {
    const active = rows.filter(r => r.end >= today && (!limit || r.start <= limit));
    if (!active.length) return '';
    return `<section class="elSection"><h3>${esc(title)}</h3>${note ? `<p class="elNote">${esc(note)}</p>` : ''}<ol>${active.map(r => `<li data-start="${r.start}" data-end="${r.end}"><div class="elWhen"><time datetime="${r.start}">${r.start === r.end ? shortDate(r.start) : dateRange(r.start,r.end)}</time>${r.time ? `<span>${esc(r.time)}</span>` : ''}</div><div>${esc(r.text)}</div></li>`).join('')}</ol></section>`;
  };
  const sections = [
    section('Εκδηλώσεις', events.map(([start,time,text]) => ({start,end:start,time,text}))),
    section('Σαββατοκύριακα γευσιγνωσίας', tasting.map(([start,end,text]) => ({start,end,text}))),
    section('Εκθέσεις', exhibits.map(([start,end,text]) => ({start,end,text})), 'Ώρες λειτουργίας: 11:00–13:00 και 17:30–20:30'),
  ].join('');
  if (days) {
    return `<section id="epomenes-meres-eleftheria" class="agendaNow eleftheriaAgenda elSoon" aria-labelledby="titlos-epomenes-meres-eleftheria" data-eleftheria data-days="${days}"><div class="agHead"><h2 id="titlos-epomenes-meres-eleftheria" class="elTitle">Τις επόμενες ${days} μέρες στην Ελευθερία</h2><p class="elNote"><strong>Δωρεάν συμμετοχή σε όλες τις δράσεις</strong></p></div>${sections}<p class="elEmpty"${sections?' hidden':''}>Δεν υπάρχει δράση στην Ελευθερία αυτές τις μέρες.</p><p class="elSource"><a href="#programma-eleftherias">Όλο το πρόγραμμα, πιο κάτω ↓</a></p></section>`;
  }
  return `<section id="programma-eleftherias" class="agendaNow eleftheriaAgenda" aria-labelledby="titlos-programmatos-eleftherias" data-eleftheria><div class="agHead"><h2 id="titlos-programmatos-eleftherias" class="elTitle">Πρόγραμμα στην Ελευθερία</h2><p class="agRange">Πολιτιστικό Κέντρο Ελευθερία · 11/12/2026–3/1/2027</p><p class="elNote"><strong>Δωρεάν συμμετοχή σε όλες τις δράσεις</strong></p></div>${sections}<p class="elEmpty"${sections?' hidden':''}>Το πρόγραμμα της Ελευθερίας ολοκληρώθηκε για φέτος.</p><p class="elSource">Πηγή: αφίσα προγράμματος του Πολιτιστικού Κέντρου · <a href="${SOURCE}" target="_blank" rel="noopener">Ονειρούπολη</a>. Το πρόγραμμα ενδέχεται να τροποποιηθεί. <a href="/events/">Δες όλες τις εκδηλώσεις στην ατζέντα</a>.</p></section>`;
}
// Η σελίδα χτίζεται μία φορά. Στον browser το script κρύβει όσα πέρασαν· στο κουτί «επόμενες μέρες»
// ξαναγεμίζει τις γραμμές από το πλήρες πρόγραμμα της ίδιας σελίδας (αν υπάρχει) και κρατά μόνο όσες
// πέφτουν στο παράθυρο, ώστε να μένει σωστό και τις μέρες μετά το build.
export const ELEFTHERIA_SCRIPT = `<script>(()=>{const t=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Athens'});const add=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};const full=document.getElementById('programma-eleftherias');for(const box of document.querySelectorAll('[data-eleftheria]')){const n=+box.dataset.days||0;const lim=n?add(t,n-1):'';if(n&&full){box.querySelectorAll('.elSection').forEach(s=>s.remove());const anchor=box.querySelector('.elEmpty');full.querySelectorAll('.elSection').forEach(fs=>box.insertBefore(fs.cloneNode(true),anchor))}box.querySelectorAll('li[data-end]').forEach(row=>{if(row.dataset.end<t||(lim&&row.dataset.start>lim))row.remove()});box.querySelectorAll('.elSection').forEach(section=>{if(!section.querySelector('li'))section.remove()});box.querySelector('.elEmpty').hidden=!!box.querySelector('.elSection')}})()</script>`;

export const ELEFTHERIA_PLACE = 'Πολιτιστικό Κέντρο Ελευθερία';
const baseEvent = {
  place: ELEFTHERIA_PLACE,
  // Η δωρεάν συμμετοχή σε όλες τις δράσεις επιβεβαιώθηκε από τη σύνταξη (18/12/2026).
  price: 'Δωρεάν',
  christmas: true,
  source: 'Αφίσα προγράμματος Πολιτιστικού Κέντρου Ελευθερία · Ονειρούπολη 2026–2027 · ' + SOURCE,
  article: { title: 'Πρόγραμμα Ονειρούπολης 2026–2027', href: '/culture/programma-oneiroupolis-drama/' },
};
// Μία καταχώριση ανά δράση. Οι εκθέσεις και οι γευσιγνωσίες έχουν
// ημερομηνία λήξης, όχι αντίγραφα σε κάθε ημέρα του ημερολογίου.
export function eleftheriaEvents() {
  const special = events.map(([date, schedule, title, id]) => {
    const multiple = schedule.includes('&');
    const time = multiple ? schedule.match(/\d{2}:\d{2}/)[0] : schedule;
    return {
      ...baseEvent, id: id || `eleftheria-${date}-${time.replace(/\D/g,'')}`, date, title, time,
      ...(multiple ? { schedule } : {}),
      desc: `${title}, στο Πολιτιστικό Κέντρο Ελευθερία στο πλαίσιο της Ονειρούπολης.${multiple ? ' Ώρες: ' + schedule + '.' : ''} Το πρόγραμμα ενδέχεται να τροποποιηθεί.`,
    };
  });
  const tastings = tasting.map(([date,endDate,participants]) => ({
    ...baseEvent, id: `eleftheria-gefsignosia-${date}`, date, endDate,
    title: `Γευσιγνωσία στην Ελευθερία: ${participants}`,
    desc: `Σαββατοκύριακο γευσιγνωσίας με ${participants} στο Πολιτιστικό Κέντρο Ελευθερία. Οι ώρες δεν αναφέρονται στην αφίσα. Το πρόγραμμα ενδέχεται να τροποποιηθεί.`,
  }));
  const exhibitions = exhibits.map(([date,endDate,title]) => ({
    ...baseEvent, id: `eleftheria-ekthesi-${date}`, date, endDate, title,
    schedule: '11:00–13:00 & 17:30–20:30',
    desc: `${title} στο Πολιτιστικό Κέντρο Ελευθερία. Ώρες επισκέψεων: 11:00–13:00 και 17:30–20:30. Το πρόγραμμα ενδέχεται να τροποποιηθεί.`,
  }));
  return [...special,...tastings,...exhibitions];
}
