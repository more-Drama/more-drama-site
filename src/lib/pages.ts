import { load } from 'cheerio';
import refinements from '../styles/preview-refinements.css?raw';
import imageSizes from '../templates/image-sizes.json';
import { allEvents, individualEvents, manual, program, eventParts, eventDateLabel, eventUrl, MONTHS, DOW, PROGRAM_URL, type EventItem } from './events';
import { sectionMeta, eventMeta } from './metadata';
import olympiaData from '../data/olympia.json';
import { eleftheriaHtml, ELEFTHERIA_SCRIPT } from './eleftheria-agenda.mjs';
import weekendEditions from '../data/weekend-picks.json';
import { eligibleEvent } from './weekend.mjs';
import { weekendView } from './weekend-view.mjs';
import { publishedStories, sectionTemplates, storyUrl, withFinalSectionPaths, type Story } from './publication';

const templates = import.meta.glob('../templates/*.html', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const athensToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Athens' });
const jsSafe = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');
const eventSearch = allEvents.map(e => jsSafe([e.title, eventUrl(e)])).join(', ');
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
  // natural: η αναλογία πάει και σε CSS μεταβλητή (--ar), ώστε η εικόνα να έχει μέγεθος ΠΡΙΝ φορτώσει.
  // Χωρίς αυτό, στο Safari (iPhone) η lazy εικόνα έμενε 0×0 μέσα στην polaroid και δεν φόρτωνε ποτέ.
  const styles = [
    image.focus ? `object-position:${escape(image.focus)}` : '',
    image.natural ? `--ar:${image.width}/${image.height}` : '',
  ].filter(Boolean).join(';');
  const style = styles ? ` style="${styles}"` : '';
  const natural = image.natural ? ' class="naturalPhoto"' : '';
  return `<img${natural} src="${escape(image.src)}" alt="${escape(image.alt)}" width="${image.width}" height="${image.height}"${style} ${lazy ? 'loading="lazy"' : 'fetchpriority="high"'}>`;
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
      if (same) { same.href = eventUrl(e); same.star = true; if (!same.title) same.title = e.title; continue; }
      rows.push({ date: e.date, time: e.time || '', title: e.title, place: e.place, text: '', href: eventUrl(e), star: true });
    }
  } else {
    for (const e of manual.filter(e => e.christmas && !program.some(p => p.date === e.date && p.time === e.time))) rows.push({ date: e.date, time: e.time || '', title: e.title, place: e.place, text: e.desc, href: eventUrl(e), parallel: true });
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
// κρατάμε τις μέρες από σήμερα και μετά και ανανεώνουμε την προβολή σε αποθηκευμένες σελίδες.
type OlympiaFilm = { title: string; original?: string; genre?: string; duration?: string; schedule: string; shows: Record<string, string[]>; unparsed?: boolean };
const olympia = olympiaData as { source: string; weekStart: string; weekEnd: string; films: OlympiaFilm[] };
const OLYMPIA_PHONE = '2521 037237';
function cinemaHtml() {
  const { weekStart, weekEnd, films, source } = olympia;
  const days: string[] = [];
  for (let d = weekStart; d <= weekEnd; ) { days.push(d); const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); d = x.toISOString().slice(0, 10); }
  const today = athensToday();
  const upcoming = days.filter(d => d >= today && films.some(f => f.shows[d]?.length));
  const range = upcoming.length > 1
    ? dayLabel(upcoming[0]) + ' – ' + dayLabel(upcoming.at(-1)!)
    : upcoming.length ? dayLabel(upcoming[0]) : '';
  // Οι τίτλοι έρχονται με κεφαλαία (χωρίς τόνους, σωστά για ελληνικά κεφαλαία) και μένουν έτσι.
  const title = (f: OlympiaFilm) => f.title;
  const section = (d: string) => {
    const rows = films.flatMap(f => (f.shows[d] || []).map(t => ({ t, f }))).sort((a, b) => a.t.localeCompare(b.t));
    if (!rows.length) return '';
    return `<section class="cnDay" data-date="${d}"><h3>${dayLabel(d)}</h3><ol>${rows.map(({ t, f }) => `<li><time>${t}</time><div><strong>${escape(title(f))}</strong><small>${escape([f.genre, f.duration].filter(Boolean).join(' · '))}</small></div></li>`).join('')}</ol></section>`;
  };
  const odd = films.filter(f => f.unparsed).map(f => `<li>${escape(title(f))}: ${escape(f.schedule)}</li>`).join('');
  return `<div class="cinemaNow" data-cinema data-start="${weekStart}" data-end="${weekEnd}"><div class="cnHead"><p class="cnKicker">Τι παίζει στο Ολύμπια</p><p class="cnRange">${range}</p></div><div class="cnDays">${upcoming.map(section).join('')}</div>${odd && today <= weekEnd ? `<ul class="cnOdd">${odd}</ul>` : ''}<p class="cnStale"${upcoming.length || (odd && today <= weekEnd) ? ' hidden' : ''}>Για τις επόμενες προβολές, δες το πρόγραμμα στο <a href="${escape(source)}">freecinema.gr</a>.</p><p class="cnSource">Πηγή: <a href="${escape(source)}">freecinema.gr</a> · Τηλέφωνο Ολύμπια: <a href="tel:+30${OLYMPIA_PHONE.replace(/\s/g, '')}">${OLYMPIA_PHONE}</a>. Οι ώρες μπορεί να αλλάξουν, καλό είναι ένα τηλέφωνο πριν ξεκινήσεις.</p></div>`;
}
const CINEMA_SCRIPT = `<script>
  function refreshCinema() {
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Athens' });
    for (const box of document.querySelectorAll('[data-cinema]')) {
      const labels = [];
      for (const day of box.querySelectorAll('.cnDay')) {
        day.hidden = day.dataset.date < today;
        if (!day.hidden) labels.push(day.querySelector('h3').textContent);
      }
      const extra = box.querySelector('.cnOdd');
      if (extra) extra.hidden = today > box.dataset.end;
      const range = box.querySelector('.cnRange');
      range.textContent = labels.length > 1 ? labels[0] + ' – ' + labels.at(-1) : labels[0] || '';
      range.hidden = !labels.length;
      box.querySelector('.cnStale').hidden = labels.length > 0 || (extra && !extra.hidden);
    }
  }
  refreshCinema();
  window.addEventListener('pageshow', refreshCinema);
  document.addEventListener('visibilitychange', refreshCinema);
</script>`;
// Στάση γραμμής χρόνου: στη μία πλευρά η χρονιά (πινελιά), η χειρόγραφη φράση και η εικόνα,
// στην άλλη το κείμενο. Στο κινητό η γραμμή πάει στην αριστερή άκρη και όλα μπαίνουν σε μία στήλη.
function timelineStopHtml(block: Story['blocks'][number], index: number) {
  const text: string[] = [];
  const pictures: string[] = [];
  for (const item of block.items) {
    if (item.type === 'image') {
      pictures.push(`<figure>${imageHtml(item.image)}<figcaption>${escape(item.image.caption)}</figcaption></figure>`);
    } else if (item.type === 'heading') {
      text.push(`<h2>${escape(item.text)}</h2>`);
    } else if (item.type === 'paragraph') {
      text.push(`<p class="answer">${inline(item.text)}</p>`);
    } else if (item.type === 'callout') {
      text.push(`<aside class="storyCallout"><p class="answer">${inline(item.text)}</p></aside>`);
    }
  }
  const year = block.year ? escape(block.year) : '';
  const yearArt = block.yearImage
    ? `<img class="tlYearArt" src="${escape(block.yearImage)}" alt="" width="500" height="240" loading="lazy"><span class="tlSr">${year}</span>`
    : year;
  const side = `<div class="tlSide">${year ? `<p class="tlYear">${yearArt}</p>` : ''}${block.label ? `<p class="tlLabel">${escape(block.label)}</p>` : ''}${pictures.join('')}</div>`;
  const classes = ['tlStop', index % 2 ? 'tlB' : 'tlA', block.dark ? 'tlDark' : '', block.red ? 'tlDark tlRed' : ''].filter(Boolean).join(' ');
  return `<section class="${classes}"><span class="tlMark" aria-hidden="true"></span>${side}<div class="tlText">${text.join('')}</div></section>`;
}

function blocksHtml(story: Story) {
  let stop = 0;
  return story.blocks.map((block, i) => {
    if (block.layout === 'timeline') {
      const prev = story.blocks[i - 1]?.layout === 'timeline';
      const next = story.blocks[i + 1]?.layout === 'timeline';
      if (!prev) stop = 0;
      return `${prev ? '' : '<div class="timeline">'}${timelineStopHtml(block, stop++)}${next ? '' : '</div>'}`;
    }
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
      } else if (item.type === 'callout') {
        text.push(`<aside class="storyCallout"><p class="answer">${inline(item.text)}</p></aside>`);
      } else if (item.type === 'eleftheria') {
        text.push(eleftheriaHtml(undefined, item.days));
      } else if (item.type === 'cinema') {
        text.push(cinemaHtml());
      } else if (item.type === 'youtube') {
        text.push(`<figure class="ytEmbed"><div class="ytFrame"><iframe src="https://www.youtube-nocookie.com/embed/${escape(item.id)}?rel=0" title="${escape(item.title)}" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div><figcaption>${inline(item.caption)}</figcaption></figure>`);
      } else if (item.type === 'moments') {
        text.push(`<div class="moments">${item.items.map(m => `<details class="moment"><summary><time${m.date ? ` datetime="${escape(m.date)}"` : ''}><b>${escape(m.day)}</b>${m.month ? `<i>${escape(m.month)}</i>` : ''}${m.weekday ? `<small>${escape(m.weekday)}</small>` : ''}</time><span><strong>${escape(m.title)}</strong>${m.meta ? `<small>${escape(m.meta)}</small>` : ''}</span></summary><p>${inline(m.text)}</p></details>`).join('')}</div>`);
      } else if (item.type === 'programme') {
        const part = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('el-GR', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
        text.push(`<section class="progBox"><h2>${escape(item.title)}</h2>${item.text ? `<p class="progLead">${inline(item.text)}</p>` : ''}<ol>${item.rows.map(r => `<li><time datetime="${r.date}"><b>${Number(r.date.slice(8))}/${Number(r.date.slice(5, 7))}</b><small>${part(r.date, { weekday: 'long' })}</small></time><div><strong>${r.href ? `<a href="${escape(r.href)}">${escape(r.title)}</a>` : escape(r.title)}</strong><small>${escape(r.place)}</small></div>${r.time ? `<span class="progTime">${escape(r.time)}</span>` : ''}</li>`).join('')}</ol>${item.note ? `<p class="progNote">${inline(item.note)}</p>` : ''}</section>`);
      } else if (item.type === 'dayGrid') {
        text.push(`<section class="progBox progGrid"><h2>${escape(item.title)}</h2>${item.text ? `<p class="progLead">${inline(item.text)}</p>` : ''}<table><thead><tr><th scope="col">Χωριό</th>${item.days.map(d => `<th scope="col">${escape(d)}</th>`).join('')}</tr></thead><tbody>${item.rows.map(r => `<tr><th scope="row">${escape(r.name)}<small>${escape(r.sub)}</small></th>${item.days.map((d, i) => `<td data-day="${escape(d)}"${r.cells[i] ? '' : ' class="isEmpty"'}>${r.cells[i] ? inline(r.cells[i]) : '<span aria-label="Δεν έχει">–</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></section>`);
      } else if (item.type === 'link') {
        text.push(`<p class="answer"><a href="${escape(item.href)}">${escape(item.text)} ↗</a></p>`);
      } else if (item.type === 'image') {
        const fig = `${imageHtml(item.image)}<figcaption>${escape(item.image.caption)}</figcaption>${item.image.text ? `<p class="imageStory">${escape(item.image.text)}</p>` : ''}</figure>`;
        pictures.push(`<figure${item.image.framed ? ' class="framed"' : ''}>${fig}`);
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
type StorySection = World | 'guides';
const WORLD_NAMES: Record<StorySection, string> = { people: 'more People', finds: 'more Finds', lifestyle: 'more Lifestyle', culture: 'more Culture', connection: 'more Connection', guides: 'Οδηγοί' };
const worldOf = (s: Story): StorySection => s.world ?? (s.category === 'people' ? 'people' : 'culture');
async function sortedStories() {
  return (await publishedStories()).map(entry => entry.data)
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.title.localeCompare(b.title, 'el'));
}
// Οι κατηγορίες των οδηγών (/guides/#<id>), με τη σειρά που εμφανίζονται στους οδηγούς και στην αρχική.
// Τα άρθρα μπαίνουν σε κατηγορία από το πεδίο moods της ιστορίας. Το «Δωρεάν» δείχνει ΜΟΝΟ δωρεάν εκδηλώσεις.
// Εποχική θέση: μία κατηγορία που αλλάζει με την εποχή (SMJ 16/12/2026). Μπαίνει η πρώτη της SEASONS
// που η σημερινή μέρα (ώρα Αθήνας, την ώρα του build) πέφτει μέσα στο διάστημα from–to (ΜΜ-ΗΗ, μπορεί να περνά την αλλαγή του χρόνου).
// Αλλιώς μπαίνει το «Με βροχή». Για νέα εποχή (π.χ. Απόκριες, καλοκαίρι), πρόσθεσε μια γραμμή εδώ και το id στο content.config.ts.
const SEASONS = [
  { id: 'christmas', label: 'Χριστούγεννα', from: '11-20', to: '01-07', img: '/media/odigoi-xristougenna-dentro-fotakia-chioni.webp', size: 1000, alt: 'Χιονισμένο χριστουγεννιάτικο δέντρο με κουκουνάρια και ζεστά φωτάκια, ενώ πέφτει χιόνι', tip: ['Γιορτές στη Δράμα', 'Η Ονειρούπολη, τα καραβάκια στα νερά της Αγίας Βαρβάρας, τα έθιμα του Δωδεκαημέρου και ό,τι άλλο κάνει τη Δράμα να μοιάζει με γιορτή αυτές τις μέρες.'] },
] as const;
const RAIN = { id: 'rain', label: 'Με βροχή', img: '/media/diathesi-me-vrochi-galotses.webp', size: 800, alt: 'Πράσινες γαλότσες και καμπαρντίνα πάνω από λακκούβα με βροχή και φθινοπωρινά φύλλα', tip: ['Η βροχή από το παράθυρο', 'Κράτησε τη βόλτα μικρή. Διάλεξε μια στάση για καφέ κοντά στις πηγές και παρατήρησε πώς αλλάζουν τα χρώματα στην πρόσοψη της καπναποθήκης.'] } as const;
const inSeason = (today: string, from: string, to: string) => { const md = today.slice(5); return from <= to ? md >= from && md <= to : md >= from || md <= to; };
const SEASONAL = SEASONS.find(x => inSeason(athensToday(), x.from, x.to)) ?? RAIN;
const GUIDE_MOODS = [
  { id: 'kids', label: 'Με παιδιά', img: '/media/diathesi-me-paidia-cheri-gonea.webp', size: 800, alt: 'Παιδικό χέρι κρατά το χέρι ενός γονιού σε βόλτα', tip: ['Περίπατος στις πηγές', 'Ξεκινήστε από τη γέφυρα της Αγίας Βαρβάρας. Αφήστε τα παιδιά να βρουν την ίδια εικόνα δύο φορές: μία στην όχθη και μία μέσα στο νερό.'] },
  { id: 'food', label: 'Για φαγητό', img: '/media/odigoi-fagito-taverna-trapezi-psathines-karekles.webp', size: 1000, alt: 'Ξύλινο τραπέζι ταβέρνας με ψάθινες καρέκλες σε αυλή, με πράσινα παντζούρια και κρεμαστά σκόρδα στον τοίχο', tip: ['Τι τρώμε απόψε;', 'Πίτσα με ξυλόφουρνο, μεζέδες σε παλιό ταβερνάκι ή κάτι γρήγορο στο χέρι. Τα μέρη που θα πρότεινες κι εσύ σε έναν φίλο που έρχεται στη Δράμα.'] },
  { id: 'nightlife', label: 'Drama Nightlife', img: '/media/odigoi-nightlife-propoli-potiria-krasi.webp', size: 1000, alt: 'Παρέα τσουγκρίζει ποτήρια με κόκκινο και λευκό κρασί πάνω από στρωμένο τραπέζι', tip: ['Η Δράμα μετά τις εννιά', 'Ένα ποτήρι δραμινό κρασί, τσίπουρο με παρέα ή ένα μπαρ για να κλείσει η βραδιά. Για τα οινοποιεία, κανόνισε πρώτα την ώρα της δοκιμής.'] },
  { id: 'coffee', label: 'Για καφέ', img: '/media/diathesi-gia-kafe-flitzani.webp', size: 160, alt: 'Φλιτζάνι καφέ με καϊμάκι σε μπλε-λευκό πιατάκι, πάνω σε μαρμάρινο τραπέζι', tip: ['Καφές και περπάτημα', 'Κάνε πρώτα έναν μικρό κύκλο γύρω από τα νερά της Αγίας Βαρβάρας και διάλεξε μετά τραπέζι, από τη μεριά που σου άρεσε περισσότερο η θέα.'] },
  SEASONAL,
  // Το «Με βροχή» μένει πάντα στους οδηγούς (SMJ 16/12/2026: 8 κάρτες, όχι 7). Όταν η εποχική θέση είναι ήδη η βροχή, δεν μπαίνει δεύτερη φορά.
  ...(SEASONAL.id === 'rain' ? [] : [RAIN]),
  { id: 'trips', label: 'Εκδρομές', img: '/media/odigoi-ekdromes-paidi-fotografiki-mixani-monopati.webp', size: 1000, alt: 'Παιδί με καπέλο φωτογραφίζει με μια μηχανή σε πράσινο μονοπάτι στην εξοχή', tip: ['Λίγο έξω από την πόλη', 'Χιόνι στο Φαλακρό, ζεστό νερό στις πηγές, ένα χωριό με τζάκι. Εξορμήσεις μιας μέρας από τη Δράμα, με ό,τι χρειάζεται να ξέρεις πριν φύγεις.'] },
  { id: 'free', label: 'Δωρεάν', img: '/media/diathesi-dorean-pinakida-open.webp', size: 800, alt: 'Ξύλινη πινακίδα OPEN σε τζαμαρία, κάτω από κλαδιά έλατου με κουκουνάρια', tip: ['Φωτογραφική βόλτα', 'Πάρε το κινητό σου και αναζήτησε τρεις λεπτομέρειες της πόλης: ένα παλιό γράμμα σε επιγραφή, μια αντανάκλαση και τη σκιά ενός μπαλκονιού.'] },
] as const;
const MOOD_NAMES: Record<string, string> = Object.fromEntries([...GUIDE_MOODS, RAIN, ...SEASONS].map(m => [m.id, m.label]));
// Παλιά links των οδηγών (πριν τις 16/12/2026) που οδηγούν πλέον σε νέα κατηγορία.
const MOOD_ALIASES: Record<string, string> = { wine: 'nightlife', shops: 'food' };
// Ποιο άρθρο είναι «Στο προσκήνιο» σε κάθε κόσμο. Χωρίς τιμή μπαίνει το πρώτο κατά `order`.
const WORLD_LEADS: Partial<Record<World, string>> = { culture: 'xeimerina-ethima-dodekaimerou-xoria-dramas-mpampougera-arapides-mpampinten' };
const COMING_SOON = 'Τα πρώτα άρθρα αυτού του κόσμου ετοιμάζονται.';

// Το «MORE DRAMA, less drama», το άτυπο About: κεντρικό feature της αρχικής.
const ABOUT_SLUG = 'more-drama-less-drama';

export async function preparePage(key: string, story?: Story, event?: EventItem) {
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
    $('#guides43 .gchoices').html(GUIDE_MOODS.map(m => `<a href="#${m.id}"><img alt="${escape(m.alt)}" width="${m.size}" height="${m.size}" src="${m.img}"><span>${escape(m.label)}</span></a>`).join(''));
    $('#guides43 .tip44').remove();
    $('#guides43 .gchoices').after(GUIDE_MOODS.map(m => `<div class="tip44" hidden data-tip="${m.id}"><h3>${escape(m.tip[0])}</h3><p>${escape(m.tip[1])}</p></div>`).join(''));
    // Τα παλιά #wine / #shops γίνονται #nightlife / #food πριν τρέξει το φίλτρο της σελίδας.
    $('#guides43').prepend(`<script>{const a=${JSON.stringify(MOOD_ALIASES)}[location.hash.slice(1)];if(a)history.replaceState(null,'','#'+a)}</script>`);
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
    const freeUpcoming = allEvents.filter(e => (e.endDate || e.date) >= athensToday() && surelyFree(e));
    const freeList = freeUpcoming.filter(e => !e.id.startsWith('oneiroupoli-programma-')).slice(0, 8);
    const oneiroupoliDays = freeUpcoming.filter(e => e.id.startsWith('oneiroupoli-programma-'));
    const freeItems = freeList.map(e => { const p = eventParts(e); const ongoing = e.endDate && e.date < athensToday(); const date = ongoing ? e.endDate! : e.date; const end = eventParts({ ...e, date }); return `<li data-date="${date}"${e.endDate ? ` data-end-date="${e.endDate}"` : ''}><time datetime="${date}">${ongoing ? `έως ${end.day}/${end.month}` : `${p.day.padStart(2, '0')}/${p.month}`}</time><span><a href="${eventUrl(e)}">${escape(e.title)}</a></span></li>`; });
    if (oneiroupoliDays.length) {
      const last = eventParts(oneiroupoliDays[oneiroupoliDays.length - 1]);
      freeItems.push(`<li><time>έως ${last.day.padStart(2, '0')}/${last.month}</time><span><a href="${eventUrl(oneiroupoliDays[0])}">Ονειρούπολη: ανοιχτή κάθε μέρα, με δωρεάν δράσεις</a></span></li>`);
    }
    $('#guides43 .tip44[data-tip="free"]').removeClass('soon44').html('<h3>Μόνο δωρεάν</h3><p>Εδώ μπαίνουν μόνο εκδηλώσεις χωρίς εισιτήριο. Για τις ώρες και τις λεπτομέρειες, πάτα στην καθεμία.</p>');
    $('#guides43 .grid44').after(`<section class="guideAgenda guideFree" data-tip="free" hidden aria-labelledby="guideFreeTitle"><div class="guideAgendaHead"><h2 id="guideFreeTitle">Δωρεάν εκδηλώσεις</h2><a href="/events/">Όλη η ατζέντα ↗</a></div>${freeItems.length ? `<ol>${freeItems.join('')}</ol>` : '<p>Αυτές τις μέρες δεν έχουμε δωρεάν εκδήλωση στην ατζέντα. Ξαναδές σύντομα.</p>'}<script>{const t=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Athens'});for(const li of document.querySelectorAll('.guideFree li[data-date]'))if((li.dataset.endDate||li.dataset.date)<t)li.remove()}</script></section>`);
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
    const pieces = stories.filter(s => !['people', 'guides'].includes(worldOf(s)));
    const seen = new Set<StorySection>();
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
  const storySearch = stories.map(s => jsSafe([s.title, storyUrl(s)])).join(', ');
  $('script').each((_, el) => {
    const code = $(el).html() || '';
    if (!code.includes('for(const [label,href] of [')) return;
    $(el).html(code
      .replace(/\["[^"]*", "\/events\/\?view=month#event-\d+"\], /g, '')
      .replace('for(const [label,href] of [', `for(const [label,href] of [${storySearch ? storySearch + ', ' : ''}${eventSearch ? eventSearch + ', ' : ''}`));
  });
  if (key === 'events') {
    $('a[data-view]').each((_, el) => {
      $(el).attr('href', `/events/#view=${$(el).attr('data-view')}`);
    });
    const pane = $('.listPane');
    pane.find('details.event').remove();
    pane.append(allEvents.map(e => {
      const p = eventParts(e);
      const meta = [e.endDate ? `Έως ${eventParts({ ...e, date: e.endDate }).day}/${eventParts({ ...e, date: e.endDate }).month}` : '', e.schedule || e.time, e.place, e.id.startsWith('eleftheria-') && e.price === 'Δωρεάν' ? 'Δωρεάν' : ''].filter(Boolean).join(' · ');
      return `<details class="event" id="event-${escape(e.id)}" data-date="${e.date}"${e.endDate ? ` data-end-date="${e.endDate}"` : ''}${e.schedule ? ' data-schedule="true"' : ''}><summary><time datetime="${e.date}"><b>${p.day}</b><i>/${p.month}</i><small>${p.dow}</small></time><span><strong>${escape(e.title)}</strong><small>${escape(meta)}</small></span></summary><p>${escape(e.desc)}</p><p><a class="eventLink" data-event="${escape(e.id)}" href="${eventUrl(e)}">Δες την εκδήλωση ↗</a>${e.article && storyPaths.has(e.article.href) ? ` · <a class="eventStory" href="${escape(e.article.href)}">Διάβασε την ιστορία: ${escape(e.article.title)} ↗</a>` : ''}</p></details>`;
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
    // Serve the full event in the HTML. The shared noindex page only handles
    // old bookmarks in local previews and the calendar's daily summaries.
    const details = (e: EventItem) => ({
      id: e.id, date: e.date, title: e.title, long: eventDateLabel(e),
      hour: e.schedule || e.time || 'Υπό επιβεβαίωση', place: e.place, price: e.price, desc: e.desc,
      organizer: e.organizer || '', article: e.article && storyPaths.has(e.article.href) ? e.article : null,
    });
    if (event) {
      const item = details(event);
      $('.ename').text(item.title);
      $('.detailMeta').text(item.organizer ? `Διοργάνωση: ${item.organizer}` : '');
      $('.intro').text(item.desc);
      for (const [field, value] of Object.entries({ date: item.long, hour: item.hour, place: item.place, price: item.price })) {
        $(`[data-field="${field}"]`).text(value);
      }
      if (item.article) {
        $('.eventStory').removeAttr('hidden').find('a').attr('href', item.article.href).text(`Διάβασε την ιστορία: ${item.article.title} ↗︎`);
      }
      // Οι χριστουγεννιάτικες εκδηλώσεις φέρνουν τα περισσότερα κλικ από την Google: στέλνουν τον αναγνώστη και στον οδηγό των γιορτών.
      const hub = '/culture/xristougenna-drama-oneiroupoli/';
      if (event.christmas && storyPaths.has(hub) && item.article?.href !== hub) {
        $('.eventStory').last().after(`<p class="eventStory eventGuide"><a href="${hub}">Όλος ο οδηγός: Χριστούγεννα στη Δράμα, με ωράριο, παγοδρόμιο και Πρωτοχρονιά ↗︎</a></p>`);
      }
      // Όσα γίνονται στην Ελευθερία στέλνουν τον αναγνώστη και στην ιστορία του κτιρίου.
      const venueStory = '/culture/kafeneio-eleftheria-drama/';
      if (event.id.startsWith('eleftheria-') && storyPaths.has(venueStory)) {
        $('.eventStory').last().after(`<p class="eventStory eventVenue"><a href="${venueStory}">Ο χώρος: η ιστορία του Καφενείου Ελευθερία ↗︎</a></p>`);
      }
      // Οι σελίδες εκδηλώσεων είναι ψηλά στο Google: στέλνουν τον αναγνώστη και στους οδηγούς της πόλης για πριν ή μετά.
      const outOfTown = /Πύργ|Καλή Βρύση|Δοξάτ|Γρανίτη|Οινότρια|Κύργια|Oenops|Μυλοποτάμ|Προσοτσάν|Φαλακρ|Αγγίτη|Βώλακ|Καλλιφύτ|Μεγαλόκαμπ|Περιθώρι|Κεφαλάρι|Μοναστηράκι|Ξηροπόταμ|Πετρούσα|Λιβαδερ|Νευροκόπ|Choros Drama|Ρέμα|Epavlis|Μικρόπολ|Πρωτοχώρ|Παγονέρι/;
      const hour = Number((event.time || '').split(':')[0]);
      const evening = hour >= 17;
      const nearby = evening
        ? { href: '/culture/koutoukia-drama/', text: 'Για μετά: φαγητό και τσίπουρο σε κουτούκια της πόλης ↗︎' }
        : { href: '/culture/cozy-kafe-drama/', text: 'Για πριν ή μετά: ζεστός καφές σε cozy καφέ της πόλης ↗︎' };
      if (event.time && !outOfTown.test(event.place) && storyPaths.has(nearby.href) && !(event.id.startsWith('eleftheria-') && !evening)) {
        $('.eventStory').last().after(`<p class="eventStory eventNearby"><a href="${nearby.href}">${nearby.text}</a></p>`);
      }
      // Από το Google έρχονται και σε εκδηλώσεις που πέρασαν: σημάδι «Έγινε» και οι επόμενες εκδηλώσεις, για να μη φύγει ο αναγνώστης.
      // Οι σελίδες χτίζονται στο deploy, οπότε το τι έχει περάσει το ξαναελέγχει και ο browser.
      const eventEnd = event.endDate || event.date;
      const doneLabel = (() => { const { day, month } = eventParts({ ...event, date: eventEnd }); return `${day}/${Number(month)}`; })();
      $('.ename').after(`<p class="eventDone" data-end="${eventEnd}"${eventEnd < athensToday() ? '' : ' hidden'}>Η εκδήλωση έγινε στις ${doneLabel}. <a href="#next-events">Δες τι παίζει τις επόμενες μέρες ↓</a></p>`);
      const nextEvents = individualEvents.filter(e => e.id !== event.id && (e.endDate || e.date) >= athensToday()).slice(0, 12);
      const nextItems = nextEvents.map(e => {
        const { day, month, dow } = eventParts(e);
        const meta = [e.schedule || e.time, e.place].filter(Boolean).join(' · ');
        // Ό,τι κρατά πολλές μέρες και έχει ήδη ξεκινήσει δείχνει «έως» και την τελευταία μέρα.
        const ongoing = e.endDate && e.date < athensToday() ? eventParts({ ...e, date: e.endDate }) : null;
        const when = ongoing ? `<b>έως ${ongoing.day}/${ongoing.month}</b>` : `<b>${day}/${month}</b> ${dow.slice(0, 3)}`;
        return `<li data-end="${e.endDate || e.date}"><time datetime="${e.date}">${when}</time><span><a href="${eventUrl(e)}">${escape(e.title)}</a><small>${escape(meta)}</small></span></li>`;
      }).join('');
      $('.detailBody').append(`<section class="nextEvents" id="next-events"><h2>Τι παίζει τις επόμενες μέρες</h2><ol>${nextItems}</ol><p><a href="/events/">Όλες οι εκδηλώσεις στη Δράμα ↗︎</a></p></section>`);
      $('head').append(`<style>.eventDone{margin:10px 0 18px;padding:12px 14px;background:color-mix(in srgb,#7a9ea6 18%,#f5f0e8);border-left:3px solid #3f6068;font-size:.95rem}.eventDone a{font-weight:600}.nextEvents{margin-top:44px;padding-top:22px;border-top:1px solid #2b2b2b33}.nextEvents h2{font-size:1.35rem;margin:0 0 14px}.nextEvents ol{list-style:none;margin:0 0 16px;padding:0}.nextEvents li{display:flex;gap:14px;padding:10px 0;border-bottom:1px solid #2b2b2b1a}.nextEvents li:nth-child(n+4){display:none}.nextEvents time{flex:0 0 74px;font-size:.9rem}.nextEvents span{display:flex;flex-direction:column}.nextEvents small{opacity:.75}</style>`);
      $('body').append(`<script>(()=>{const t=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Athens'});const d=document.querySelector('.eventDone');if(d)d.hidden=d.dataset.end>=t;const s=document.querySelector('.nextEvents');if(!s)return;let n=0;for(const li of s.querySelectorAll('li')){const show=li.dataset.end>=t&&n<3;if(show)n++;li.style.display=show?'flex':'none'}if(!n)s.querySelector('ol').remove()})()</script>`);
      const today = athensToday();
      const calendarDate = event.endDate && item.date <= today && event.endDate >= today ? today : item.date;
      $('.backEvents').attr('href', `/events/?view=month&anchor=${calendarDate}&day=${calendarDate}#event-${item.id}`);
      $('.detailBody').attr({ 'data-id': item.id, 'data-date': calendarDate });
    } else {
      const data = Object.fromEntries(allEvents.map(e => [e.id, details(e)]));
      $('.detailBody').after(`<script id="agenda-details" type="application/json">${jsSafe(data)}</script>`);
    }
  }
  $('a[href="/people/i-poli-sta-cheria-tis/"]').attr('href', peopleLink);
  const meta = event ? eventMeta(event) : sectionMeta[key];
  let title = meta?.title ?? $('title').text();
  let description = meta?.description ?? 'Ημερομηνία, ώρα, χώρος και πληροφορίες εισόδου για την εκδήλωση στη Δράμα.';
  if (key === 'story' && story) {
    $('.journal').addClass(isPeople ? 'peopleStory' : 'cultureStory').attr('data-journal', story.category);
    // Σειρά του more People (π.χ. NO DRAMA) δίπλα στον κόσμο.
    const series = isPeople && story.kicker && !/^more people$/i.test(story.kicker) ? ` · ${escape(story.kicker)}` : '';
    const isGuide = worldOf(story) === 'guides';
    const guideTopic = story.kicker?.replace(/^Οδηγός\s*·\s*/, '');
    const guideLabel = guideTopic ? `Οδηγοί · ${escape(guideTopic)}` : 'Οδηγοί';
    $('.coverInner > small').html((isGuide ? guideLabel : isPeople ? '<em>more</em> People' : '<em>more</em> Culture') + series);
    if (!isPeople) {
      $('.storyPitch').remove();
      $('.discoverMore').attr('href', isGuide ? '/guides/' : '/culture/');
      $('.discoverMore small').html(isGuide ? 'Οδηγοί' : '<em>more</em> Culture');
      $('.discoverMore strong').text(isGuide ? 'Δες κι άλλους οδηγούς για τη Δράμα ↗' : 'Ανακάλυψε κι άλλες ιστορίες της πόλης ↗');
    }
    if (isGuide) $('.folioJ a').attr('href', '/guides/').text('← Οι Οδηγοί');
    $('.discoverMore > img').remove();
    title = story.seo.title;
    description = story.seo.description;
    $('.journal h1').text(story.title);
    $('.signature').text(story.signature);
    // Η πρώτη πρόταση της εισαγωγής στοιχειοθετείται με τη MORE Handwritten.
    const leadMatch = story.intro.match(/^(.+?[.!;…])\s+(\S.*)$/s);
    $('.leadJ').html(leadMatch
      ? `<span class="leadHand">${escape(leadMatch[1])}</span> <span class="leadRest">${escape(leadMatch[2])}</span>`
      : `<span class="leadHand">${escape(story.intro)}</span>`);
    $('.folioJ span').text(story.displayDate);
    $('.coverJ > img').replaceWith(imageHtml(story.cover, false));
    $('.opening,.contactSheet,.closing,.recipe').remove();
    $('.noteJ').before(blocksHtml(story));
    if (story.blocks.some(b => b.items.some(i => i.type === 'agenda'))) $('body').append(AGENDA_SCRIPT);
    if (story.blocks.some(b => b.items.some(i => i.type === 'eleftheria'))) $('body').append(ELEFTHERIA_SCRIPT);
    if (story.blocks.some(b => b.items.some(i => i.type === 'cinema'))) $('body').append(CINEMA_SCRIPT);
    if (story.credit) $('.leadJ').after(`<p class="creditJ">${escape(story.credit)}</p>`);
    if (story.disclaimer) $('.noteJ').text(story.disclaimer); else $('.noteJ').remove();
  }
  const worldPage = ({
    'more-people': 'people',
    'more-finds': 'finds',
    'more-lifestyle': 'lifestyle',
    'more-culture': 'culture',
    'more-connection': 'connection',
  } as Record<string, World>)[key];
  if (worldPage) {
    const isPeopleWorld = worldPage === 'people';
    if (isPeopleWorld) {
      title = 'Άνθρωποι της Δράμας | Συνεντεύξεις και ιστορίες · more People';
      description = 'Γνώρισε τους ανθρώπους της Δράμας μέσα από συνεντεύξεις, πορτρέτα και ιστορίες του more People.';
    }
    const list = isPeopleWorld ? people : stories.filter(s => worldOf(s) === worldPage);
    const lead = isPeopleWorld ? featureStory : list.find(s => s.slug === WORLD_LEADS[worldPage]) ?? list[0];
    const split = $('.split36').first();
    const topics = $('.peopleEd .topics');
    const cards = topics.find('.findsGrid, .spread');
    split.next('.findCredit').remove();
    if (lead) {
      split.find('.splitcopy small').text(`Στο προσκήνιο · ${lead.kicker || WORLD_NAMES[worldPage]}`);
      split.find('.splitcopy h2').text(lead.title);
      split.find('.splitcopy p').text(lead.cardIntro);
      split.find('.readStory').attr('href', storyUrl(lead));
      split.find('figure > img').replaceWith(imageHtml(lead.cover));

      const remaining = list.filter(story => story !== lead);
      if (remaining.length) {
        const card = (s: Story) => `<figure class="panel36"><a class="findThumb" href="${storyUrl(s)}" aria-label="${escape(s.title)}">${imageHtml(s.cover)}</a><figcaption><small>${escape(s.kicker || WORLD_NAMES[worldPage])}</small><h3><a href="${storyUrl(s)}">${escape(s.title)} ↗</a></h3><p>${escape(s.cardIntro)}</p></figcaption></figure>`;
        cards.replaceWith(`<div class="cultureGrid">${remaining.map(card).join('')}</div>`);
      } else {
        topics.remove();
      }
    } else {
      split.remove();
      const emptyMessage = isPeopleWorld
        ? 'Οι πρώτοι άνθρωποι που θα γνωρίσεις εδώ ετοιμάζονται. Έχεις κάποιον στο μυαλό σου; Πες μας παρακάτω.'
        : COMING_SOON;
      cards.replaceWith(`<p class="worldSoon">${emptyMessage}</p>`);
    }
  }
  if (key === 'home') {
    title = 'more Drama | Ιστορίες και εκδηλώσεις στη Δράμα';
    const today = athensToday();
    const events = allEvents.filter(event => event.date >= today && eligibleEvent(event)).map(event => {
      const { id, date, time, source } = event;
      const { day, dow, long, month } = eventParts(event);
      const monthName = MONTHS[Number(month) - 1].slice(0, 3).toLocaleUpperCase('el');
      const details = [time, event.place].filter(Boolean).join(' · ');
      const card = `<article data-day="${day}" data-date="${date}">
        <div class="date"><time datetime="${date}" aria-label="${long}">${day}<small>${dow.slice(0, 3).toUpperCase()} ${monthName}</small></time></div>
        <div><h4><a href="${eventUrl(event)}">${escape(event.title)}</a></h4><p>${escape(details)}</p></div>
      </article>`;
      return { id, date, time, source, card };
    });
    const editions = weekendEditions.map(edition => ({
      featured: edition.featured,
      picks: edition.picks.map(({ eventId }) => ({ eventId })),
    }));
    const data = { events, editions };
    const view = weekendView(data);
    $('.hero .photo').attr('fetchpriority', 'high');
    $('.agendaOpen').attr('href', '/events/#view=month');
    $('.hero .cta').text(view.cta);
    $('#weekend .heading h2 em').text(view.heading);
    $('#weekend .month').text(view.month);
    const calendar = $('#weekend .calendar');
    calendar.attr('aria-label', `Ημερολόγιο · ${view.month}`).children(':not(.dow)').remove();
    calendar.append(view.calendar);
    const items = $('#weekend .items');
    items.children('article').remove();
    items.children('#listTitle').after(view.cards);
    items.children('#listTitle').after(`<p data-weekend-empty${view.cards ? ' hidden' : ''}>Οι επόμενες επιλογές μας ετοιμάζονται. Μέχρι τότε, δες όλη την ατζέντα.</p>`);
    $('#weekend').append(`<script type="application/json" id="weekend-data">${jsSafe(data)}</script>`);
    // «Νέες περιπλανήσεις»: τρία πραγματικά άρθρα, πρώτα όσα έχουν ήδη φωτογραφία.
    // Το «MORE DRAMA, less drama» (το άτυπο About) είναι στο κεντρικό feature, άρα όχι και εδώ.
    const others = stories.filter(s => !['people', 'guides'].includes(worldOf(s)) && s.slug !== ABOUT_SLUG);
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
    // «more to Explore»: βάλε ψηλά τα καινούρια και τα επίκαιρα άρθρα.
    // Κάθε δημοσίευση ή εποχική επικαιροποίηση ανανεώνει αυτή τη σειρά.
    const homePriority = [
      ...(today <= '2027-01-01' ? ['protoxronia-drama'] : []),
      'mouseia-drama',
      'vrochero-apogevma-sti-drama',
      'piges-agias-varvaras-drama',
      ...(today <= '2027-01-03' ? [
        'drama-choris-aftokinito',
        'xristougenna-drama-oneiroupoli',
        'programma-oneiroupolis-drama',
        'oneiroupoli-drama-dorean-draseis',
      ] : []),
      ...(today <= '2026-12-25' ? ['dora-apo-ti-drama'] : []),
      'marmarino-spiti-drama',
    ];
    const homeRank = new Map(homePriority.map((slug, index) => [slug, index]));
    const homeStories = [...stories].sort((a, b) => (homeRank.get(a.slug) ?? homeRank.size) - (homeRank.get(b.slug) ?? homeRank.size));
    $('#latest-blog .rail').html(homeStories.map(s => `<li><a class="readCard" href="${storyUrl(s)}"><span class="picture">${imageHtml(s.cover)}</span><small>${escape(s.kicker || WORLD_NAMES[worldOf(s)])} · ${escape(s.displayDate)}</small><strong>${escape(s.title)}</strong></a></li>`).join(''));
    $('#reader').remove();
    $('footer').first().html('<a href="/contact/">Συνεργασίες</a> · Τα φωτογραφικά κοντινά των διαθέσεων δημιουργήθηκαν με AI. Φωτογραφία: <a href="https://commons.wikimedia.org/wiki/File:Agia_Varvara_Park_and_Saint_Barbara_Church_in_Drama.jpg">Мико / Wikimedia Commons</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> · Περικοπή και σκίαση.');
    $('body').append('<script src="/wanderings-type.js"></script><script src="/home-type.js"></script>');
    const tip = $('#community form.tip');
    tip.children('label:not(.checkrow), textarea, input').wrapAll('<div class="tipFields"></div>');
    tip.children('details, .checkrow, button, small, output').wrapAll('<div class="tipActions"></div>');
    const intro = $('#community .communitygrid > div').first().addClass('tipIntro');
    tip.prepend(intro);
    // Οι κατηγορίες των οδηγών στην αρχική: ίδιες με τη σελίδα /guides/.
    $('#mood-list').html(GUIDE_MOODS.map(m => `<a class="mood" href="/guides/#${m.id}"><span><img alt="${escape(m.alt)}" width="${m.size}" height="${m.size}" src="${m.img}"></span><b class="moodLabel">${escape(m.label)} ↗</b></a>`).join(''));
    $('#city-guides .moodGuide').remove();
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
  const sitePaths = new Set(['/', '/people/', '/newsletter/', ...Object.keys(sectionTemplates).map(slug => `/${slug}/`), ...storyPaths, ...individualEvents.map(eventUrl)]);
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
