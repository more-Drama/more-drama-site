import { load } from 'cheerio';
import refinements from '../styles/preview-refinements.css?raw';
import imageSizes from '../templates/image-sizes.json';
import eventsData from '../data/events.json';
import programData from '../data/oneiroupoli-2026.json';
import olympiaData from '../data/olympia.json';
import weekendEditions from '../data/weekend-picks.json';
import { selectWeekendPicks } from './weekend.mjs';
import { publishedStories, sectionTemplates, storyUrl, withFinalSectionPaths, type Story } from './publication';

const templates = import.meta.glob('../templates/*.html', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

type EventItem = { id: string; date: string; time?: string; title: string; place: string; price: string; organizer?: string; desc: string; source?: string; verify?: string; christmas?: boolean; article?: { title: string; href: string } };
const DOW = ['Κυριακή', 'Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο'];
const MONTHS = ['Ιανουαρίου', 'Φεβρουαρίου', 'Μαρτίου', 'Απριλίου', 'Μαΐου', 'Ιουνίου', 'Ιουλίου', 'Αυγούστου', 'Σεπτεμβρίου', 'Οκτωβρίου', 'Νοεμβρίου', 'Δεκεμβρίου'];
// Το επίσημο πρόγραμμα της Ονειρούπολης ζει στο src/data/oneiroupoli-2026.json.
// Από εκεί βγαίνουν αυτόματα: μία καταχώριση ατζέντας ανά ημέρα, ξεχωριστές για τα μεγάλα (highlight)
// και τις παράλληλες εκδηλώσεις, καθώς και τα κουτιά «αυτή την εβδομάδα» στα άρθρα.
type ProgramItem = { date: string; time: string; place: string; text: string; title?: string; highlight?: boolean; parallel?: boolean };
export const PROGRAM_URL = '/culture/programma-oneiroupolis-drama/';
const program = programData as ProgramItem[];
const slugTime = (t: string) => t.replace(/[^0-9]/g, '').slice(0, 4);
const manual = (eventsData as EventItem[]).filter(event => event.source && !event.verify?.trim());
const programEvents: EventItem[] = [];
for (const date of [...new Set(program.filter(p => !p.parallel).map(p => p.date))]) {
  const day = program.filter(p => p.date === date && !p.parallel);
  programEvents.push({
    id: `oneiroupoli-programma-${date}`, date, time: day[0].time.slice(0, 5), title: 'Ονειρούπολη: το πρόγραμμα της ημέρας',
    place: 'Πλατεία Ελευθερίας & Δημοτικός Κήπος', price: 'Δωρεάν', organizer: 'Δήμος Δράμας', christmas: true,
    desc: day.map(p => `${p.time} · ${p.text}`).join(' '),
    source: 'Επίσημο πρόγραμμα Ονειρούπολης 2026–2027', article: { title: 'Πρόγραμμα Ονειρούπολης 2026–2027', href: PROGRAM_URL },
  });
}
for (const p of program.filter(p => p.title)) {
  if (manual.some(e => e.date === p.date && e.time === p.time)) continue;
  programEvents.push({
    id: `oneiroupoli-${p.date}-${slugTime(p.time)}${p.parallel ? '-p' + program.filter(q => q.parallel && q.date === p.date).indexOf(p) : ''}`,
    date: p.date, time: p.time, title: p.title!, place: p.place, price: 'Δωρεάν', organizer: p.parallel ? 'Παράλληλη εκδήλωση της Ονειρούπολης' : 'Δήμος Δράμας',
    desc: p.text, christmas: true, source: 'Επίσημο πρόγραμμα Ονειρούπολης 2026–2027', article: { title: 'Πρόγραμμα Ονειρούπολης 2026–2027', href: PROGRAM_URL },
  });
}
const allEvents = [...manual, ...programEvents].sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
function eventParts(e: EventItem) {
  const [y, m, d] = e.date.split('-').map(Number);
  const dow = DOW[new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay()];
  return { day: String(d), month: String(m).padStart(2, '0'), dow, long: `${dow} ${d} ${MONTHS[m - 1]}` };
}
const athensToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Athens' });
const eventSearch = allEvents.map(e => JSON.stringify([e.title, `/events/?view=month&anchor=${e.date}#event-${e.id}`])).join(', ');
const jsSafe = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');
const escape = (text: string) => text.replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));

// Inline markup in story text: **έντονα**, *πλάγια* and [κείμενο](/link/). Everything else is escaped.
function inline(text: string) {
  return escape(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\s][^*]*?)\*(?=$|[\s).,;:!])/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(LINK\)/g, '$1 [LINK]')
    .replace(/\[([^\]]+)\]\((\/[^)\s]*)\)/g, '<a href="$2">$1</a>')
    // Εξωτερικοί σύνδεσμοι (επίσημες πηγές) ανοίγουν σε νέα καρτέλα, με κανονικό follow.
    .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]*)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    // Εκκρεμότητες της σύνταξης ([ΕΠΙΒΕΒΑΙΩΣΗ…], [LINK…], [ΦΩΤΟ…]) φαίνονται τονισμένες στην προεπισκόπηση.
    // {{rating:4.4|344}} → χειρόγραφη βαθμολογία Google με αστεράκια και πλήθος κριτικών· {{rating:?}} = εκκρεμεί.
    .replace(/\{\{rating:([0-9.,?]+)(?:\|([0-9.]+))?\}\}/g, (_m, v: string, count?: string) => {
      const n = parseFloat(v.replace(',', '.'));
      if (isNaN(n)) return '<span class="handRating pending" aria-label="Βαθμολογία Google: εκκρεμεί"><span class="stars">☆☆☆☆☆</span> ;/5 <small>Google</small></span>'.replace(';', '?');
      const full = Math.round(n);
      const shown = n.toFixed(1).replace('.', ',');
      const reviews = count ? ` · ${count} κριτικές` : '';
      return `<span class="handRating" aria-label="Βαθμολογία Google ${shown} στα 5${count ? `, από ${count} κριτικές` : ''}"><span class="stars">${'★'.repeat(full)}${'☆'.repeat(5 - full)}</span> ${shown}/5${reviews} <small>Google</small></span>`;
    })
    .replace(/\[((?:ΕΠΙΒΕΒΑΙΩΣΗ|LINK|ΦΩΤΟ|ΣΗΜΕΙΩΣΗ|ΑΠΟΣΠΑΣΜΑ|ΒΙΝΤΕΟ|ΟΝΟΜΑ)[^\]]*)\]/g, '<mark class="todo">$1</mark>');
}
function placeholderHtml(image: Story['cover']) {
  const file = image.src.replace('/media/', '');
  return `<div class="imgPlaceholder" role="img" aria-label="${escape(image.alt)}" style="aspect-ratio:${image.width}/${image.height}"><span>Εδώ μπαίνει εικόνα</span><p>${escape(image.alt)}</p><code>${escape(file)}</code></div>`;
}
function imageHtml(image: Story['cover'], lazy = true) {
  if (image.placeholder) return placeholderHtml(image);
  const focus = image.focus ? ` style="object-position:${escape(image.focus)}"` : '';
  const natural = image.natural ? ' class="naturalPhoto"' : '';
  return `<img${natural} src="${escape(image.src)}" alt="${escape(image.alt)}" width="${image.width}" height="${image.height}"${focus} ${lazy ? 'loading="lazy"' : 'fetchpriority="high"'}>`;
}
const PAPERCLIP = '<svg class="clip" viewBox="0 0 30 80" aria-hidden="true"><path d="M21 22V60a8 8 0 0 1-16 0V14a6 6 0 0 1 12 0v42a3 3 0 0 1-6 0V22" fill="none" stroke="#8a9296" stroke-width="2.6" stroke-linecap="round"/></svg>';
function recipeHtml(block: Story['blocks'][number]) {
  const intro: string[] = [];
  const details: string[] = [];
  let photo = '';
  let card = '';
  for (const item of block.items) {
    if (item.type === 'image') {
      photo = `<figure class="clipped">${PAPERCLIP}${imageHtml(item.image)}<figcaption>${escape(item.image.caption)}</figcaption></figure>`;
    } else if (item.type === 'recipe') {
      card = `<div class="handRecipe"><h3>${escape(item.title)}</h3><p class="handLabel">Υλικά</p><ul>${item.ingredients.map(entry => `<li><label><input type="checkbox"><span>${escape(entry)}</span></label></li>`).join('')}</ul><p class="handLabel">Βήματα</p><ol>${item.steps.map(entry => `<li>${escape(entry)}</li>`).join('')}</ol></div>`;
    } else {
      const target = card ? details : intro;
      if (item.type === 'list') {
        const tag = item.ordered ? 'ol' : 'ul';
        target.push(`<${tag}>${item.items.map(entry => `<li>${escape(entry)}</li>`).join('')}</${tag}>`);
      } else if (item.type === 'heading') {
        target.push(card ? `<h3>${escape(item.text)}</h3>` : `<h2>${escape(item.text)}</h2>`);
      } else if (item.type === 'paragraph' || item.type === 'quote') {
        target.push(`<p class="answer">${escape(item.text)}</p>`);
      }
    }
  }
  return `<div class="recipe"><div class="recipeIntro">${intro.join('')}</div><div class="notebook">${photo}${card}</div><div class="recipeDetails">${details.join('')}</div></div>`;
}
// Ατζέντα μέσα σε άρθρο. Χτίζεται με όλα τα επερχόμενα· στον browser κρύβονται όσα πέρασαν
// και το «now» δείχνει την τρέχουσα εβδομάδα (ή τις πρώτες 7 μέρες, αν δεν έχει ξεκινήσει).
type AgendaRow = { date: string; time: string; title: string; place: string; text: string; href?: string; star?: boolean; parallel?: boolean };
function agendaRows(view: string): AgendaRow[] {
  const today = athensToday();
  const rows: AgendaRow[] = program.map(p => ({ date: p.date, time: p.time, title: p.title || '', place: p.place, text: p.text, star: p.highlight, parallel: p.parallel }));
  if (view !== 'full') {
    for (const e of manual.filter(e => e.christmas)) {
      // Αν η ίδια εκδήλωση υπάρχει ήδη στο επίσημο πρόγραμμα, δεν τη διπλασιάζουμε: απλώς γίνεται link.
      const same = rows.find(r => r.date === e.date && r.time === (e.time || ''));
      if (same) { same.href = `/event/?id=${e.id}`; same.star = true; if (!same.title) same.title = e.title; continue; }
      rows.push({ date: e.date, time: e.time || '', title: e.title, place: e.place, text: '', href: `/event/?id=${e.id}`, star: true });
    }
  } else {
    for (const e of manual.filter(e => e.christmas && !program.some(p => p.date === e.date && p.time === e.time))) rows.push({ date: e.date, time: e.time || '', title: e.title, place: e.place, text: e.desc, href: `/event/?id=${e.id}`, parallel: true });
  }
  return rows.filter(r => r.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
function dayLabel(date: string) { const [y, m, d] = date.split('-').map(Number); const dow = DOW[new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay()]; return `${dow} ${d} ${MONTHS[m - 1]}`; }
function agendaHtml(view: string) {
  const rows = agendaRows(view);
  const days = [...new Set(rows.map(r => r.date))];
  const row = (r: AgendaRow) => `<li class="${r.star ? 'star' : ''}${r.parallel ? ' parallel' : ''}"><time>${escape(r.time || '')}</time><div>${r.title ? `<strong>${r.href ? `<a href="${escape(r.href)}">${escape(r.title)}</a>` : escape(r.title)}</strong> ` : ''}${r.text ? `<span>${escape(r.text)}</span>` : ''}<small>${escape(r.place)}${r.parallel ? ' · Παράλληλη εκδήλωση' : ''}</small></div></li>`;
  const list = days.map(d => `<section class="agDay" data-date="${d}"><h3>${dayLabel(d)}</h3><ol>${rows.filter(r => r.date === d).map(row).join('')}</ol></section>`).join('');
  if (view === 'full') return `<div class="agendaFull" data-agenda="full">${list}<p class="agEmpty" hidden>Η Ονειρούπολη ολοκληρώθηκε για φέτος. Τα λέμε τον επόμενο χειμώνα!</p></div>`;
  return `<div class="agendaNow" data-agenda="now"><div class="agHead"><span class="agBow" aria-hidden="true">✦</span><p class="agKicker">Τώρα στην Ονειρούπολη</p><p class="agRange"></p></div>${list}<p class="agMore"><a href="${PROGRAM_URL}">Όλο το πρόγραμμα της Ονειρούπολης ↗</a> · <a href="/events/">Ατζέντα ↗</a></p></div>`;
}
const AGENDA_SCRIPT = `<script>(()=>{const t=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Athens'});const add=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};const fmt=d=>{const[y,m,dd]=d.split('-');return +dd+'/'+(+m)};for(const box of document.querySelectorAll('[data-agenda]')){const days=[...box.querySelectorAll('.agDay')];days.forEach(s=>{if(s.dataset.date<t)s.remove()});const left=[...box.querySelectorAll('.agDay')];if(box.dataset.agenda==='full'){if(!left.length)box.querySelector('.agEmpty').hidden=false;continue}if(!left.length){box.remove();continue}const dow=new Date(t+'T12:00:00Z').getUTCDay();let start=t,end=add(t,(7-dow)%7);if(left[0].dataset.date>end){start=left[0].dataset.date;end=add(start,6)}left.forEach(s=>{if(s.dataset.date>end)s.remove()});box.querySelector('.agRange').textContent=(start===t?'Αυτή την εβδομάδα · ':'Ξεκινά σύντομα · ')+fmt(start)+(end!==start?' – '+fmt(end):'')}})()</script>`;
// Πρόγραμμα κινηματογράφου Ολύμπια. Το src/data/olympia.json ενημερώνεται αυτόματα από το
// scripts/update-olympia.mjs (GitHub Action κάθε μέρα). Στο HTML μπαίνει όλη η εβδομάδα (Πέμπτη–Τετάρτη)·
// στον browser φαίνονται Παρασκευή–Κυριακή, μετά την Κυριακή οι μέρες ως την Τετάρτη, και αν το πρόγραμμα
// έχει λήξει, ένα σημείωμα με link στην πηγή.
type OlympiaFilm = { title: string; original?: string; genre?: string; duration?: string; schedule: string; shows: Record<string, string[]>; unparsed?: boolean };
const olympia = olympiaData as { source: string; weekStart: string; weekEnd: string; films: OlympiaFilm[] };
const OLYMPIA_PHONE = '2521 037237';
function cinemaHtml() {
  const { weekStart, weekEnd, films, source } = olympia;
  const days: string[] = [];
  for (let d = weekStart; d <= weekEnd; ) { days.push(d); const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); d = x.toISOString().slice(0, 10); }
  const weekend = days.slice(1, 4);
  // Οι τίτλοι έρχονται με κεφαλαία (χωρίς τόνους, σωστά για ελληνικά κεφαλαία) και μένουν έτσι.
  const title = (f: OlympiaFilm) => f.title;
  const section = (d: string) => {
    const rows = films.flatMap(f => (f.shows[d] || []).map(t => ({ t, f }))).sort((a, b) => a.t.localeCompare(b.t));
    if (!rows.length) return '';
    return `<section class="cnDay" data-date="${d}"${weekend.includes(d) ? '' : ' hidden'}><h3>${dayLabel(d)}</h3><ol>${rows.map(({ t, f }) => `<li><time>${t}</time><div><strong>${escape(title(f))}</strong><small>${escape([f.genre, f.duration].filter(Boolean).join(' · '))}</small></div></li>`).join('')}</ol></section>`;
  };
  const odd = films.filter(f => f.unparsed).map(f => `<li>${escape(title(f))}: ${escape(f.schedule)}</li>`).join('');
  return `<div class="cinemaNow" data-cinema data-start="${weekStart}" data-end="${weekEnd}"><div class="cnHead"><p class="cnKicker">Αυτό το Σαββατοκύριακο στο Ολύμπια</p><p class="cnRange">${dayLabel(weekend[0]).replace(/ [Α-Ωα-ωάέήίόύώϊϋΐΰ]+$/, '')} – ${dayLabel(weekend[2])}</p></div><div class="cnDays">${days.map(section).join('')}</div>${odd ? `<ul class="cnOdd">${odd}</ul>` : ''}<p class="cnStale" hidden>Το πρόγραμμα της νέας εβδομάδας ανεβαίνει κάθε Πέμπτη. Μέχρι να το δούμε εδώ, ρίξε μια ματιά στο <a href="${escape(source)}">freecinema.gr</a>.</p><p class="cnSource">Πηγή: <a href="${escape(source)}">freecinema.gr</a> · Τηλέφωνο Ολύμπια: <a href="tel:+30${OLYMPIA_PHONE.replace(/\s/g, '')}">${OLYMPIA_PHONE}</a>. Οι ώρες μπορεί να αλλάξουν, καλό είναι ένα τηλέφωνο πριν ξεκινήσεις.</p></div>`;
}
const CINEMA_SCRIPT = `<script>(()=>{const t=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Athens'});for(const box of document.querySelectorAll('[data-cinema]')){const days=[...box.querySelectorAll('.cnDay')];const k=box.querySelector('.cnKicker'),r=box.querySelector('.cnRange');if(t>box.dataset.end){days.forEach(s=>s.hidden=true);r.textContent='';k.textContent='Το σινεμά της εβδομάδας στο Ολύμπια';box.querySelector('.cnStale').hidden=false;continue}const wk=days.filter(s=>{const i=Math.round((new Date(s.dataset.date)-new Date(box.dataset.start))/864e5);return i>=1&&i<=3});let show=wk.filter(s=>s.dataset.date>=t);if(!show.length){show=days.filter(s=>s.dataset.date>=t);k.textContent='Μέχρι την Τετάρτη στο Ολύμπια';r.textContent=''}days.forEach(s=>s.hidden=!show.includes(s))}})()</script>`;
function blocksHtml(story: Story) {
  return story.blocks.map(block => {
    if (block.layout === 'recipe') return recipeHtml(block);
    const text: string[] = [];
    const pictures: string[] = [];
    for (const item of block.items) {
      if (item.type === 'list') {
        const tag = item.ordered ? 'ol' : 'ul';
        text.push(`<${tag} class="answer">${item.items.map(entry => `<li>${inline(entry)}</li>`).join('')}</${tag}>`);
      } else if (item.type === 'recipe') {
        continue;
      } else if (item.type === 'agenda') {
        text.push(agendaHtml(item.view));
      } else if (item.type === 'cinema') {
        text.push(cinemaHtml());
      } else if (item.type === 'youtube') {
        text.push(`<figure class="ytEmbed"><div class="ytFrame"><iframe src="https://www.youtube-nocookie.com/embed/${escape(item.id)}?rel=0" title="${escape(item.title)}" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div><figcaption>${inline(item.caption)}</figcaption></figure>`);
      } else if (item.type === 'moments') {
        text.push(`<div class="moments">${item.items.map(m => `<details class="moment"><summary><time${m.date ? ` datetime="${escape(m.date)}"` : ''}><b>${escape(m.day)}</b>${m.month ? `<i>${escape(m.month)}</i>` : ''}${m.weekday ? `<small>${escape(m.weekday)}</small>` : ''}</time><span><strong>${escape(m.title)}</strong>${m.meta ? `<small>${escape(m.meta)}</small>` : ''}</span></summary><p>${inline(m.text)}</p></details>`).join('')}</div>`);
      } else if (item.type === 'link') {
        text.push(`<p class="answer"><a href="${escape(item.href)}">${escape(item.text)} ↗</a></p>`);
      } else if (item.type === 'image') {
        const fig = `${imageHtml(item.image)}<figcaption>${escape(item.image.caption)}</figcaption>${item.image.text ? `<p class="imageStory">${escape(item.image.text)}</p>` : ''}</figure>`;
        pictures.push(`<figure>${fig}`);
        if (block.polaroids) continue;
        // Στο κινητό οι φωτογραφίες ενός κομματιού μπαίνουν εκεί που είναι στο κείμενο, όχι όλες μαζί στο τέλος.
        text.push(`<figure class="flowFig">${fig}`);
      } else {
        const tag = item.type === 'heading' ? 'h2' : item.type === 'quote' ? 'blockquote' : 'p';
        const className = item.type === 'quote' ? 'hand' : item.type === 'paragraph' ? 'answer' : '';
        // Ετικέτες όπως «Ιδανικό για:» ή «Σημαντικό:» στην αρχή παραγράφου γράφονται χειρόγραφα.
        const body = item.type === 'heading' ? escape(item.text) : inline(item.text).replace(/^<strong>([^<]{1,40}:)<\/strong>/, '<strong class="handNote">$1</strong>');
        text.push(`<${tag} class="${className}">${body}</${tag}>`);
      }
    }
    if (pictures.length < 2) for (let i = text.length - 1; i >= 0; i--) if (text[i].startsWith('<figure class="flowFig"')) text.splice(i, 1);
    let copy = text.length ? `<div>${text.join('')}</div>` : '';
    if (block.cards) {
      // Το πρώτο h2 είναι ο τίτλος της ενότητας. Κάθε επόμενο h2 γίνεται h3 και ανοίγει κάρτα.
      const head: string[] = [];
      const cards: string[][] = [];
      let seenTitle = false;
      for (const html of text) {
        if (html.startsWith('<h2')) {
          if (!seenTitle) { seenTitle = true; head.push(html); continue; }
          cards.push([html.replace(/^<h2/, '<h3').replace(/<\/h2>$/, '</h3>')]);
        } else if (cards.length) cards[cards.length - 1].push(html);
        else head.push(html);
      }
      copy = `<div>${head.join('')}<div class="cardGrid">${cards.map(c => `<section class="card">${c.join('')}</section>`).join('')}</div></div>`;
    }
    // Πολλές φωτογραφίες στο ίδιο κομμάτι: μπαίνουν μαζί σε μία στήλη, για να μη σπάει το πλέγμα.
    const pics = block.polaroids && pictures.length ? `<div class="polaroids">${pictures.join('')}</div>` : pictures.length > 1 ? `<div class="figStack">${pictures.join('')}</div>` : pictures.join('');
    const content = block.layout === 'closing' ? pics + copy : copy + pics;
    const classes = [block.layout, block.side === 'left' ? 'photoLeft' : '', block.wide || block.cards ? 'wide' : '', block.cards ? 'cards' : ''].filter(Boolean).join(' ');
    return `<div class="${classes}">${content}</div>`;
  }).join('');
}

// Πραγματικά άρθρα (όχι demo), με τη σειρά του `order`. Από εδώ γεμίζουν η αρχική, οι 5 κόσμοι,
// οι σελίδες των κόσμων και οι Οδηγοί. Τα παλιά εικονικά άρθρα της μακέτας δεν εμφανίζονται πουθενά.
type World = 'people' | 'finds' | 'lifestyle' | 'culture' | 'connection';
const WORLD_NAMES: Record<World, string> = { people: 'more People', finds: 'more Finds', lifestyle: 'more Lifestyle', culture: 'more Culture', connection: 'more Connection' };
const worldOf = (s: Story): World => s.world ?? (s.category === 'people' ? 'people' : 'culture');
async function sortedStories() {
  return (await publishedStories()).map(entry => entry.data)
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.title.localeCompare(b.title, 'el'));
}
const MOOD_NAMES: Record<string, string> = { kids: 'Με παιδιά', wine: 'Για κρασί', coffee: 'Για καφέ', shops: 'Για ψώνια', rain: 'Με βροχή', free: 'Δωρεάν' };
const COMING_SOON = 'Τα πρώτα άρθρα αυτού του κόσμου ετοιμάζονται.';

// Το «MORE DRAMA, less drama», το άτυπο About: κεντρικό feature της αρχικής.
const ABOUT_SLUG = 'more-drama-less-drama';

export async function preparePage(key: string, story?: Story) {
  const html = templates[`../templates/MORE-DRAMA-${key}.html`];
  const stories = await sortedStories();
  const people = stories.filter(entry => entry.category === 'people');
  const featureStory = people.find(entry => entry.slug === 'vasiliki-idrytria-more-drama') ?? people[0];
  const aboutStory = stories.find(entry => entry.slug === ABOUT_SLUG);
  const storyPaths = new Set(stories.map(storyUrl));
  const $ = load(withFinalSectionPaths(html));
  const isPeople = story?.category === 'people';
  const peopleStory = isPeople ? story : featureStory;
  const peopleLink = peopleStory ? storyUrl(peopleStory) : '/people/';
  if (key === 'guides') {
    $('.gmheading h2').text('Τι να κάνεις στη Δράμα;');
    $('.clear44').removeAttr('hidden').text('Κάνε κλικ εδώ για να δεις όλες τις επιλογές της πόλης')
      .wrap('<p class="guideInstructions"></p>')
      .after(' ή επάνω στο σχετικό κουτάκι για να δεις ανά κατηγορία.');
    $('script').each((_, el) => {
      const script = $(el);
      script.html((script.html() || '').replace("r.querySelector('.clear44').hidden=!selected", "r.querySelector('.clear44').hidden=false"));
    });
    // «Οι προτάσεις μας»: τα πραγματικά άρθρα, με τις διαθέσεις τους (πεδίο moods).
    const guided = stories.filter(s => s.moods?.length);
    const cols: string[][] = [[], [], []];
    guided.forEach((s, i) => cols[i % 3].push(`<article class="story44" data-moods="${s.moods!.join(' ')}"><a href="${storyUrl(s)}">${imageHtml(s.cover)}<small>${escape(s.kicker || WORLD_NAMES[worldOf(s)])}</small><h3>${escape(s.title)} ↗</h3></a><p>${escape(s.cardIntro)}</p></article>`));
    $('#guides43 .grid44').html(cols.map(c => `<div class="gcol">${c.join('')}</div>`).join(''));
    // Διάθεση χωρίς άρθρο: σημείωμα ότι ο οδηγός ετοιμάζεται, αντί για εικονικό περιεχόμενο.
    for (const mood of Object.keys(MOOD_NAMES)) {
      if (guided.some(s => s.moods!.includes(mood as never))) continue;
      $(`#guides43 .tip44[data-tip="${mood}"]`).html(`<h3>${MOOD_NAMES[mood]}: έρχεται σύντομα</h3><p>Ο οδηγός ${MOOD_NAMES[mood].toLowerCase()} ετοιμάζεται. Μέχρι τότε, δες όλες τις προτάσεις μας ή την ατζέντα της πόλης.</p>`).addClass('soon44');
    }
    // «Δωρεάν»: μόνο δωρεάν εκδηλώσεις της ατζέντας (price «Δωρεάν»), όχι άρθρα με μέρη που μπορεί να έχουν εισιτήριο.
    // Οι ημερήσιες εγγραφές της Ονειρούπολης γίνονται μία γραμμή, για να μη γεμίζει η λίστα με την ίδια εκδήλωση.
    // Οι παράλληλες εκδηλώσεις της Ονειρούπολης μπαίνουν μόνο αν το πρόγραμμα γράφει ρητά ελεύθερη είσοδο.
    const surelyFree = (e: EventItem) => e.price === 'Δωρεάν' && (!e.organizer?.startsWith('Παράλληλη') || /ελεύθερη|δωρεάν/i.test(e.desc || ''));
    const freeUpcoming = allEvents.filter(e => e.date >= athensToday() && surelyFree(e));
    const freeList = freeUpcoming.filter(e => !e.id.startsWith('oneiroupoli-programma-')).slice(0, 8);
    const oneiroupoliDays = freeUpcoming.filter(e => e.id.startsWith('oneiroupoli-programma-'));
    const freeItems = freeList.map(e => { const p = eventParts(e); return `<li data-date="${e.date}"><time datetime="${e.date}">${p.day.padStart(2, '0')}/${p.month}</time><span><a href="/event/?id=${escape(e.id)}">${escape(e.title)}</a></span></li>`; });
    if (oneiroupoliDays.length) {
      const last = eventParts(oneiroupoliDays[oneiroupoliDays.length - 1]);
      freeItems.push(`<li><time>έως ${last.day.padStart(2, '0')}/${last.month}</time><span><a href="/event/?id=${escape(oneiroupoliDays[0].id)}">Ονειρούπολη: ανοιχτή κάθε μέρα, με δωρεάν δράσεις</a></span></li>`);
    }
    $('#guides43 .tip44[data-tip="free"]').removeClass('soon44').html('<h3>Μόνο δωρεάν</h3><p>Εδώ μπαίνουν μόνο εκδηλώσεις χωρίς εισιτήριο. Για τις ώρες και τις λεπτομέρειες, πάτα στην καθεμία.</p>');
    $('#guides43 .grid44').after(`<section class="guideAgenda guideFree" data-tip="free" hidden aria-labelledby="guideFreeTitle"><div class="guideAgendaHead"><h2 id="guideFreeTitle">Δωρεάν εκδηλώσεις</h2><a href="/events/">Όλη η ατζέντα ↗</a></div>${freeItems.length ? `<ol>${freeItems.join('')}</ol>` : '<p>Αυτές τις μέρες δεν έχουμε δωρεάν εκδήλωση στην ατζέντα. Ξαναδές σύντομα.</p>'}<script>{const t=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Athens'});for(const li of document.querySelectorAll('.guideFree li[data-date]'))if(li.dataset.date<t)li.remove()}</script></section>`);
    const upcoming = allEvents.filter(e => e.date >= athensToday()).slice(0, 4)
      .map(e => { const p = eventParts(e); return [e.date, `${p.day.padStart(2, '0')}/${p.month}`, e.title]; });
    $('#guides43 .gindex > .gwrap').append(`<section class="guideAgenda" aria-labelledby="guideAgendaTitle"><div class="guideAgendaHead"><h2 id="guideAgendaTitle"><em>more</em> Events</h2><a href="/events/">Δες την ατζέντα ↗</a></div><ol>${upcoming.map(([date, label, title]) => `<li><time datetime="${date}">${label}</time><span>${escape(title)}</span></li>`).join('')}</ol></section>`);
  }
  if (key === 'worlds') {
    const destinations: Record<string, string> = {
      people: '/people/', finds: '/finds/',
      lifestyle: '/lifestyle/', culture: '/culture/',
      connection: '/connection/',
    };
    $('#worldIssue .overview > nav a').each((_, el) => {
      const destination = destinations[($(el).attr('href') || '').slice(1)];
      if (destination) $(el).attr('href', destination);
    });
    const feature = $('#people');
    if (featureStory) {
      feature.find('img').first().replaceWith(imageHtml(featureStory.cover));
      feature.find('h2').first().text(featureStory.title);
      feature.find('.copy > p').remove();
      feature.find('.copy h2').after(`<p>${escape(featureStory.cardIntro)}</p>`);
      feature.find('a.read').attr({ href: storyUrl(featureStory), 'aria-label': `Διάβασε περισσότερα: ${featureStory.title}` });
    } else {
      feature.remove();
    }
    // Τα θέματα κάτω από το «more people»: μόνο πραγματικά άρθρα, μοιρασμένα σε τρεις στήλες.
    const pieces = stories.filter(s => worldOf(s) !== 'people');
    const seen = new Set<World>();
    const piece = (s: Story) => {
      const w = worldOf(s);
      const id = seen.has(w) ? '' : ` id="${w}"`;
      seen.add(w);
      return `<article${id} class="piece">${imageHtml(s.cover)}<div class="copy"><div class="kicker">${WORLD_NAMES[w]}</div><h2><a class="read" href="${storyUrl(s)}">${escape(s.title)}</a></h2><p>${escape(s.cardIntro)}</p></div></article>`;
    };
    const columns: string[][] = [[], [], []];
    pieces.forEach((s, i) => columns[i % 3].push(piece(s)));
    $('.magGrid').html(columns.map(c => `<div class="newsColumn">${c.join('')}</div>`).join(''));
    $('#worldIssue .reading').remove();
    $('#worldIssue p.credit').text('Ορεινό εξώφυλλο: AI.');
    $('#issuePitch').wrap('<details class="worldContact"></details>');
    $('.worldContact').prepend('<summary>Επικοινώνησε μαζί μας ↗</summary>');
  }
  // Every page: the search index lists the real articles and the real events from src/data/events.json.
  const storySearch = stories.map(s => JSON.stringify([s.title, storyUrl(s)])).join(', ');
  $('script').each((_, el) => {
    const code = $(el).html() || '';
    if (!code.includes('for(const [label,href] of [')) return;
    $(el).html(code
      .replace(/\["[^"]*", "\/events\/\?view=month#event-\d+"\], /g, '')
      .replace('for(const [label,href] of [', `for(const [label,href] of [${storySearch ? storySearch + ', ' : ''}${eventSearch ? eventSearch + ', ' : ''}`));
  });
  if (key === 'events') {
    const pane = $('.listPane');
    pane.find('details.event').remove();
    pane.append(allEvents.map(e => {
      const p = eventParts(e);
      const meta = [e.time, e.place].filter(Boolean).join(' · ');
      return `<details class="event" id="event-${escape(e.id)}" data-date="${e.date}"><summary><time datetime="${e.date}"><b>${p.day}</b><i>/${p.month}</i><small>${p.dow}</small></time><span><strong>${escape(e.title)}</strong><small>${escape(meta)}</small></span></summary><p>${escape(e.desc)}</p><p><a class="eventLink" data-event="${escape(e.id)}" href="/event/?id=${escape(e.id)}">Δες την εκδήλωση ↗</a>${e.article && storyPaths.has(e.article.href) ? ` · <a class="eventStory" href="${escape(e.article.href)}">Διάβασε την ιστορία: ${escape(e.article.title)} ↗</a>` : ''}</p></details>`;
    }).join(''));
    $('script').each((_, el) => {
      const code = $(el).html() || '';
      if (!code.includes('const demoToday=')) return;
      $(el).html(code
        .replace('const demoToday=new Date(2026,10,16,12)', 'const demoToday=(()=>{const n=new Date();return new Date(n.getFullYear(),n.getMonth(),n.getDate(),12)})()')
        .replace('/^2026-11-([012][0-9]|30)$/', String.raw`/^\d{4}-\d{2}-\d{2}$/`));
    });
  }
  if (key === 'event') {
    const map = Object.fromEntries(allEvents.map(e => {
      const p = eventParts(e);
      return [e.id, { id: e.id, day: p.day, date: e.date, dow: p.dow, long: p.long, title: e.title, hour: e.time || 'Υπό επιβεβαίωση', place: e.place, price: e.price, desc: e.desc, organizer: e.organizer || '', article: e.article && storyPaths.has(e.article.href) ? e.article : null }];
    }));
    $('.detailMeta').text('');
    $('.intro').first().after('<p class="eventStory" hidden><a href="#"></a></p>');
    $('script').each((_, el) => {
      const code = $(el).html() || '';
      if (!code.includes('const events={')) return;
      $(el).html(code
        .replace(/const events=\{[\s\S]*?\};const qs/, () => `const events=${jsSafe(map)};const qs`)
        .replace("id=qs.get('id')||'21'", "id=qs.get('id')||''")
        .replace("anchor:qs.get('anchor')||'2026-11-16'", "anchor:qs.get('anchor')||e?.date||''")
        .replace("'#event-'+(e?.day||'')", "'#event-'+(e?.id||'')")
        .replace("n.dataset.field==='date'?e.dow+' '+e.day+' Νοεμβρίου':e[n.dataset.field]", "n.dataset.field==='date'?e.long:e[n.dataset.field]")
        .replace("document.querySelector('.intro').textContent=e.desc", "document.querySelector('.intro').textContent=e.desc;document.querySelector('.detailMeta').textContent=e.organizer?'Διοργάνωση: '+e.organizer:'';const st=document.querySelector('.eventStory');if(st&&e.article){st.hidden=false;const a=st.querySelector('a');a.href=e.article.href;a.textContent='Διάβασε την ιστορία: '+e.article.title+' ↗︎'}"));
    });
  }
  $('a[href="/people/i-poli-sta-cheria-tis/"]').attr('href', peopleLink);
  let title = $('title').text();
  let description = 'Άνθρωποι, ιστορίες και διαδρομές στη Δράμα από το more Drama.';
  if (key === 'story' && story) {
    $('.journal').addClass(isPeople ? 'peopleStory' : 'cultureStory').attr('data-journal', story.category);
    // Σειρά του more People (π.χ. NO DRAMA) δίπλα στον κόσμο.
    const series = isPeople && story.kicker && !/^more people$/i.test(story.kicker) ? ` · ${escape(story.kicker)}` : '';
    $('.coverInner > small').html((isPeople ? '<em>more</em> People' : '<em>more</em> Culture') + series);
    if (!isPeople) {
      $('.storyPitch').remove();
      $('.discoverMore').attr('href', '/culture/');
      $('.discoverMore small').html('<em>more</em> Culture');
      $('.discoverMore strong').text('Ανακάλυψε κι άλλες ιστορίες της πόλης ↗');
    }
    $('.discoverMore > img').remove();
    title = story.seo.title;
    description = story.seo.description;
    $('.journal h1').text(story.title);
    $('.signature').text(story.signature);
    // Η πρώτη πρόταση της εισαγωγής γράφεται στη χειρόγραφη Stefania· το υπόλοιπο μένει κανονικό.
    const leadMatch = story.intro.match(/^(.+?[.!;…])\s+(\S.*)$/s);
    $('.leadJ').html(leadMatch
      ? `<span class="leadHand">${escape(leadMatch[1])}</span> <span class="leadRest">${escape(leadMatch[2])}</span>`
      : `<span class="leadHand">${escape(story.intro)}</span>`);
    $('.folioJ span').text(story.displayDate);
    $('.coverJ > img').replaceWith(imageHtml(story.cover, false));
    $('.opening,.contactSheet,.closing,.recipe').remove();
    $('.noteJ').before(blocksHtml(story));
    if (story.blocks.some(b => b.items.some(i => i.type === 'agenda'))) $('body').append(AGENDA_SCRIPT);
    if (story.blocks.some(b => b.items.some(i => i.type === 'cinema'))) $('body').append(CINEMA_SCRIPT);
    if (story.credit) $('.leadJ').after(`<p class="creditJ">${escape(story.credit)}</p>`);
    if (story.disclaimer) $('.noteJ').text(story.disclaimer); else $('.noteJ').remove();
  }
  const worldPage = ({ 'more-finds': 'finds', 'more-lifestyle': 'lifestyle', 'more-culture': 'culture', 'more-connection': 'connection' } as Record<string, World>)[key];
  if (worldPage) {
    const list = stories.filter(s => worldOf(s) === worldPage);
    const card = (s: Story) => `<figure class="panel36"><a class="findThumb" href="${storyUrl(s)}" aria-label="${escape(s.title)}">${imageHtml(s.cover)}</a><figcaption><small>${escape(s.kicker || WORLD_NAMES[worldPage])}</small><h3><a href="${storyUrl(s)}">${escape(s.title)} ↗</a></h3><p>${escape(s.cardIntro)}</p></figcaption></figure>`;
    const split = $('.split36').first();
    split.next('.findCredit').remove();
    const [lead] = list;
    if (lead) {
      split.find('.splitcopy small').text(`Στο προσκήνιο · ${lead.kicker || WORLD_NAMES[worldPage]}`);
      split.find('.splitcopy h2').text(lead.title);
      split.find('.splitcopy p').text(lead.cardIntro);
      split.find('.readStory').attr('href', storyUrl(lead));
      split.find('figure > img').replaceWith(imageHtml(lead.cover));
      $('.topics .findsGrid').replaceWith(`<div class="cultureGrid">${list.map(card).join('')}</div>`);
    } else {
      split.remove();
      $('.topics .findsGrid').replaceWith(`<p class="worldSoon">${COMING_SOON}</p>`);
    }
    $('.pull37').remove();
  }
  if (key === 'more-people') {
    description = 'Γνώρισε τους ανθρώπους της Δράμας μέσα από συνεντεύξεις, πορτρέτα και ιστορίες του more People.';
    const card = (s: Story) => `<figure class="panel36"><a class="findThumb" href="/people/${s.slug}/" aria-label="${escape(s.title)}">${imageHtml(s.cover)}</a><figcaption><small>${escape(s.kicker || 'more People')}</small><h3><a href="/people/${s.slug}/">${escape(s.title)} ↗</a></h3><p>${escape(s.cardIntro)}</p></figcaption></figure>`;
    if (featureStory) {
      $('.splitcopy small').text(`Στο προσκήνιο · ${featureStory.kicker || 'more People'}`);
      $('.splitcopy h2').text(featureStory.title);
      $('.splitcopy p').text(featureStory.cardIntro);
      $('.split36 .readStory').attr('href', storyUrl(featureStory));
      $('.split36 figure > img').replaceWith(imageHtml(featureStory.cover));
      $('.topics .spread').replaceWith(`<div class="cultureGrid">${people.map(card).join('')}</div>`);
    } else {
      $('.split36, .peopleEd .pull37').remove();
      $('.topics .spread').replaceWith('<p class="worldSoon">Οι πρώτοι άνθρωποι που θα γνωρίσεις εδώ ετοιμάζονται. Έχεις κάποιον στο μυαλό σου; Πες μας παρακάτω.</p>');
    }
  }
  if (key === 'home') {
    title = 'more Drama | Ιστορίες και εκδηλώσεις στη Δράμα';
    $('.hero .cta').text('Αυτό το Σαββατοκύριακο ↓');
    const firstDay = new Date(`${athensToday()}T12:00:00Z`);
    const weekday = firstDay.getUTCDay();
    if (weekday >= 1 && weekday <= 4) firstDay.setUTCDate(firstDay.getUTCDate() + 5 - weekday);
    const lastDay = new Date(firstDay);
    lastDay.setUTCDate(lastDay.getUTCDate() + (7 - firstDay.getUTCDay()) % 7);
    const firstDate = firstDay.toISOString().slice(0, 10);
    const lastDate = lastDay.toISOString().slice(0, 10);
    const weekend = selectWeekendPicks(allEvents, weekendEditions, firstDate, lastDate) as EventItem[];
    const monthStart = new Date(Date.UTC(firstDay.getUTCFullYear(), firstDay.getUTCMonth(), 1));
    const daysInMonth = new Date(Date.UTC(firstDay.getUTCFullYear(), firstDay.getUTCMonth() + 1, 0)).getUTCDate();
    const monthLabel = new Intl.DateTimeFormat('el-GR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(monthStart);
    const calendar = $('#weekend .calendar');
    $('#weekend .month').text(monthLabel);
    calendar.attr('aria-label', `Ημερολόγιο · ${monthLabel}`).children(':not(.dow)').remove();
    calendar.append('<span></span>'.repeat((monthStart.getUTCDay() + 6) % 7));
    for (let day = 1; day <= daysInMonth; day++) {
      const date = `${firstDate.slice(0, 7)}-${String(day).padStart(2, '0')}`;
      calendar.append(weekend.some(event => event.date === date)
        ? `<button class="day circ" data-date="${date}" data-label="${escape(new Intl.DateTimeFormat('el-GR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z')))}" aria-label="Εκδηλώσεις στις ${day} · ${escape(monthLabel)}" aria-pressed="false">${day}</button>`
        : `<span class="day">${day}</span>`);
    }
    const items = $('#weekend .items');
    items.children('article').remove();
    items.children('#listTitle').after(weekend.length ? weekend.map(event => {
      const { day, dow } = eventParts(event);
      return `<article data-day="${day}" data-date="${event.date}"><div class="date">${day}<small>${dow.slice(0, 3).toUpperCase()}</small></div><div><h4><a href="/event/?id=${escape(event.id)}">${escape(event.title)}</a></h4><p>${escape([event.time, event.place].filter(Boolean).join(' · '))}</p></div></article>`;
    }).join('') : '');
    items.children('#listTitle').after(`<p data-weekend-empty${weekend.length ? ' hidden' : ''}>Οι επόμενες επιλογές μας ετοιμάζονται. Μέχρι τότε, δες όλη την ατζέντα.</p>`);
    // «Νέες περιπλανήσεις»: τρία πραγματικά άρθρα, πρώτα όσα έχουν ήδη φωτογραφία.
    // Το «MORE DRAMA, less drama» (το άτυπο About) είναι στο κεντρικό feature, άρα όχι και εδώ.
    const others = stories.filter(s => worldOf(s) !== 'people' && s.slug !== ABOUT_SLUG);
    const wander = [...others.filter(s => !s.cover.placeholder), ...others.filter(s => s.cover.placeholder)].slice(0, 3);
    // Η συνέντευξη της Βασιλικής μπαίνει στις περιπλανήσεις, στη θέση των καραβακιών (ή πρώτη, αν δεν υπάρχουν).
    if (featureStory && aboutStory) {
      const slot = wander.findIndex(s => s.slug.startsWith('karavakia-agias-varvaras'));
      if (slot >= 0) wander[slot] = featureStory; else wander.splice(0, 0, featureStory).length && wander.splice(3);
    }
    const wanderCaption = (s: Story) => `<figcaption><small>${escape(s.kicker || WORLD_NAMES[worldOf(s)])}</small><h3><a href="${storyUrl(s)}">${escape(s.title)}</a></h3><p>${escape(s.cardIntro)}</p></figcaption>`;
    const wanderImage = (s: Story) => `<a href="${storyUrl(s)}" tabindex="-1" aria-hidden="true">${imageHtml(s.cover).replace('<img ', '<img class="wanderphoto" ')}</a>`;
    ['.cutnight', '.cuttable'].forEach((sel, i) => {
      const s = wander[i];
      if (s) $(sel).html(wanderImage(s) + wanderCaption(s)); else $(sel).remove();
    });
    if (wander[2]) $('.cutwater').replaceWith(`<figure class="cutwaterStory"><div class="waterCrop">${wanderImage(wander[2])}</div>${wanderCaption(wander[2])}</figure>`);
    else $('.cutwater').remove();
    if (!wander.length) $('.cutpage').remove();
    // «more to Explore»: όλα τα πραγματικά άρθρα, ως κανονικοί σύνδεσμοι.
    $('#latest-blog .rail').html(stories.map(s => `<li><a class="readCard" href="${storyUrl(s)}"><span class="picture">${imageHtml(s.cover)}</span><small>${escape(s.kicker || WORLD_NAMES[worldOf(s)])} · ${escape(s.displayDate)}</small><strong>${escape(s.title)}</strong></a></li>`).join(''));
    $('#reader').remove();
    $('footer').first().html('<a href="/contact/">Συνεργασίες</a> · Τα φωτογραφικά κοντινά των διαθέσεων δημιουργήθηκαν με AI. Φωτογραφία: <a href="https://commons.wikimedia.org/wiki/File:Agia_Varvara_Park_and_Saint_Barbara_Church_in_Drama.jpg">Мико / Wikimedia Commons</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> · Περικοπή και σκίαση.');
    $('body').append('<script src="/wanderings-type.js"></script><script src="/home-type.js"></script>');
    const tip = $('#community form.tip');
    tip.children('label:not(.checkrow), textarea, input').wrapAll('<div class="tipFields"></div>');
    tip.children('details, .checkrow, button, small, output').wrapAll('<div class="tipActions"></div>');
    const intro = $('#community .communitygrid > div').first().addClass('tipIntro');
    tip.prepend(intro);
    const moods = ['kids', 'wine', 'coffee', 'shops', 'rain', 'free'];
    $('#mood-list .mood').each((i, el) => {
      const item = $(el);
      const label = item.clone().children().remove().end().text().trim();
      item.replaceWith(`<a class="mood" href="/guides/#${moods[i]}">${item.children('span').toString()}<b class="moodLabel">${escape(label)} ↗</b></a>`);
    });
    $('script').each((_, el) => {
      const code = $(el).html() || '';
      $(el).html(code.replace(/for\(const mood of document\.querySelectorAll\('\.mood'\)\).*?;\n/, '')
        .replace(/for\(const card of document\.querySelectorAll\('\.readCard'\)\)card\.onclick=.*?;\n/, ''));
    });
    $('#stories > .wrap > h2 > a').attr('aria-label', 'more People, more Stories.');
    $('#stories > .wrap > h2 em').text('People, more Stories.');
    description = 'Το more Drama συγκεντρώνει ιστορίες ανθρώπων, οδηγούς πόλης και εκδηλώσεις στη Δράμα.';
    // Στο κεντρικό feature της αρχικής: το «MORE DRAMA, less drama», αλλιώς η συνέντευξη της Βασιλικής.
    const homeFeature = aboutStory ?? featureStory;
    if (homeFeature) {
      if (aboutStory) $('#stories .feature .eyebrow').text('Γιατί more Drama');
      $('#stories .feature h3').text(homeFeature.title);
      $('#stories .feature p').text(homeFeature.cardIntro);
      $('#stories .feature small').text(homeFeature.displayDate);
      $('#stories .feature a').last().attr('href', storyUrl(homeFeature));
      $('#stories .portrait > figcaption').text(homeFeature.cover.caption || homeFeature.kicker || '');
      $('head').append(`<style>.picture.artisan{background-image:url("${escape(homeFeature.cover.src)}")!important}</style>`);
      $('.picture.artisan[role="img"]').attr('aria-label', homeFeature.cover.alt);
    } else {
      $('#stories .spread').replaceWith('<p>Οι ιστορίες του more People ετοιμάζονται.</p>');
    }
  }
  $('img').each((_, el) => {
    const img = $(el);
    const dimensions = (imageSizes as Record<string, number[]>)[img.attr('src') || ''];
    if (dimensions) img.attr({ width: dimensions[0], height: dimensions[1] });
    img.attr('decoding', 'async');
  });
  // Keep the approved navigation identical across the three migrated entry points.
  if (['home', 'story', 'more-people'].includes(key)) {
    const shared = load(withFinalSectionPaths(templates['../templates/MORE-DRAMA-more-people.html']));
    $('header').first().replaceWith(shared('header').first().toString());
  }
  $('.mast .deskdrop').each((_, el) => {
    const dropdown = $(el);
    dropdown.before('<a class="desk worlds-link" href="/worlds/">5 κόσμοι</a>');
    dropdown.children('summary').text('⌄').attr('aria-label', 'Άνοιγμα των πέντε κόσμων');
  });
  $('.mast a[href="/events/"]').text('Events');
  $('.mast .fly a[href="/worlds/"]').text('5 κόσμοι');
  $('.mast > nav > .findOpen').before('<a class="desk contact-link" href="/contact/">Contact Us</a>');
  $('.mast .mobdrop .findOpen').before('<a href="/contact/">Contact Us</a>');
  if (key === 'partners') {
    $('.partnerContact form').first().after('<p class="partnerMail">Ή γράψε μας απευθείας στο <a href="mailto:moredrama.gr@gmail.com">moredrama.gr@gmail.com</a></p>');
    $('.mast [aria-current="page"]').removeAttr('aria-current');
    $('.mast a[href="/contact/"]').attr('aria-current', 'page');
  }
  // Preserve the existing layout and map every form control to a stored field.
  const intakeNotice = 'Χρησιμοποιούμε τα στοιχεία που συμπληρώνεις για να διαχειριστούμε το αίτημά σου και να σου απαντήσουμε. Η υποβολή αποθηκεύεται στο Supabase και ειδοποίηση αποστέλλεται μέσω Cloudflare στο Gmail της ομάδας του more Drama. Κρατάμε τα στοιχεία της φόρμας και το αντίγραφο στο Gmail για έως 6 μήνες από την υποβολή. Για ερωτήσεις ή διαγραφή γράψε στο moredrama.gr@gmail.com.';
  $('form').each((_, el) => {
    const form = $(el);
    if (!form.find('input[type="email"]').length) return;
    form.attr({ 'data-intake': key, method: 'post', action: '/api/forms' });
    form.find('input[type="email"]').attr('name', 'email');
    form.find('textarea:not([name])').attr('name', 'message');
    form.find('select:not([name])').attr('name', 'reason');
    form.find('[data-company] input:not([name])').attr('name', 'company');
    form.find('input[type="checkbox"]').first().attr('name', 'terms');
    const newsletterChoice = form.find('input[type="checkbox"]').slice(1);
    if (newsletterChoice.length) {
      newsletterChoice.closest('label').remove();
      form.after('<p><a href="/newsletter/">Εγγραφή στο newsletter του more Drama</a></p>');
    }
    form.find('input:not([type]),input[type="text"]').attr('maxlength', '254');
    form.find('textarea').attr('maxlength', '6000');
    form.find('details summary').text('Πώς χρησιμοποιούμε τα στοιχεία σου');
    form.find('details p').text(intakeNotice);
    form.find('label').each((_, label) => {
      $(label).contents().each((_, node) => {
        if (node.type === 'text') node.data = node.data
          .replace('τους όρους δοκιμαστικής υποβολής', 'τη χρήση των στοιχείων μου για τη διαχείριση του αιτήματός μου')
          .replace('τους όρους της δοκιμαστικής εγγραφής', 'τη χρήση του email μου για το αίτημα εγγραφής');
      });
    });
    form.find('small').filter((_, small) => /δοκιμ|μακέτα/i.test($(small).text())).text('Τα στοιχεία αποθηκεύονται ιδιωτικά για τη διαχείριση της υποβολής σου.');
    if (!form.find('details').length) form.find('button').first().before(`<p class="intakeNotice">${escape(intakeNotice)}</p>`);
    form.find('output').empty().attr('aria-live', 'polite');
    form.append('<div data-intake-security></div><noscript>Για αποστολή ενεργοποίησε JavaScript ή γράψε στο moredrama.gr@gmail.com.</noscript>');
  });
  if ($('form[data-intake]').length) $('body').append('<script src="/form-intake.js" defer></script>');
  $('.mast .brand').html('<img src="/media/more-drama-logo-white-color.png" width="300" height="50" alt="more Drama" />').attr('aria-label', 'more Drama, αρχική');
  $('head').append('<style>' + refinements + '</style>');
  if (key === 'guides') $('body').append('<script src="/balance-guides.js"></script>');
  $('head').append('<style>.journal .opening img,.journal .closing img,.journal .contactSheet img,.journal .discoverMore img,.peopleEd .split36 img{height:auto}.peopleEd .split36 figure{display:flex;align-items:center}</style>');
  $('a,button,summary').find('*').addBack().contents().each((_, node) => {
    if (node.type === 'text' && node.data.includes('↗')) {
      $(node).replaceWith(escape(node.data.replaceAll(' ↗', '\u00A0↗')).replaceAll('↗', '<span class="linkArrow" aria-hidden="true">↗\uFE0E</span>'));
    }
  });
  $('script').each((_, el) => {
    const code = $(el).html() || '';
    if (code.includes('/people/i-poli-sta-cheria-tis/')) $(el).html(code.replaceAll('/people/i-poli-sta-cheria-tis/', peopleLink));
  });
  const sitePaths = new Set(['/', '/people/', '/newsletter/', ...Object.keys(sectionTemplates).map(slug => `/${slug}/`), ...storyPaths]);
  $('a[href^="/"], a[href^="https://more-drama.gr/"]').each((_, el) => {
    const link = $(el);
    const href = link.attr('href')!;
    if (href.startsWith('//')) return;
    const target = new URL(href, 'https://more-drama.gr');
    if (/^\/(media|fonts)\//.test(target.pathname)) return;
    const path = target.pathname.endsWith('/') ? target.pathname : `${target.pathname}/`;
    if (!sitePaths.has(path)) link.replaceWith(link.contents());
  });
  $('footer').first().append(' · <a href="/newsletter/">Newsletter</a>');
  const styles = $('style').map((_, el) => $(el).html()).get().join('\n');
  $('style,title,meta,link[rel="canonical"]').remove();
  return { title, description, styles, body: $('body').html() || '' };
}
