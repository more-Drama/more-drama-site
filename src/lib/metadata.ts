import { SITE_ORIGIN } from './seo.js';
import type { Story } from './publication';
import { eventDateLabel, type EventItem } from './events';

export const sectionMeta: Record<string, { title: string; description: string }> = {
  events: {
    title: 'Εκδηλώσεις στη Δράμα σήμερα και το Σαββατοκύριακο | more Drama',
    description: 'Τι παίζει στη Δράμα σήμερα, αυτή την εβδομάδα ή το Σαββατοκύριακο; Διάλεξε μέρα στο ημερολόγιο και δες ώρες, χώρους και πληροφορίες για την είσοδο.',
  },
  guides: {
    title: 'Τι να κάνεις στη Δράμα | Οδηγοί πόλης · more Drama',
    description: 'Βόλτα με παιδιά, καφές, κρασί ή μια έξοδος με βροχή; Διάλεξε διάθεση και βρες ιδέες για τη Δράμα, μαζί με τις δωρεάν εκδηλώσεις της πόλης.',
  },
  worlds: {
    title: 'Γνώρισε τη Δράμα μέσα από τους πέντε κόσμους του more Drama',
    description: 'Ξεκίνα από ένα πρόσωπο, ένα στέκι ή μια ιστορία της πόλης. Περιηγήσου στους πέντε κόσμους του more Drama και διάλεξε την επόμενη στάση σου.',
  },
  'more-culture': {
    title: 'Πολιτισμός, ιστορία και έθιμα της Δράμας | more Culture',
    description: 'Από τα καραβάκια των ευχών στην Αγία Βαρβάρα μέχρι το Μαρμάρινο Σπίτι, γνώρισε τα έθιμα, τα κτίρια και τις ιστορίες που διαμόρφωσαν τη Δράμα.',
  },
  'more-lifestyle': {
    title: 'Έξοδος στη Δράμα | Φαγητό, καφές και βόλτες · more Lifestyle',
    description: 'Πού να φας, πού να πιεις καφέ ή κρασί και τι να κάνεις με τα παιδιά στη Δράμα. Ιδέες για τις μέρες που θέλεις να βγεις από το σπίτι.',
  },
  'more-finds': {
    title: 'Στέκια στη Δράμα | Πρότεινε το αγαπημένο σου · more Finds',
    description: 'Ποιο στέκι της Δράμας θα έδειχνες σε έναν φίλο που έρχεται πρώτη φορά; Στείλε στο more Finds το μέρος και τον λόγο που επιστρέφεις εκεί.',
  },
  'more-connection': {
    title: 'Παρέες και πρωτοβουλίες στη Δράμα | more Connection',
    description: 'Τι φέρνει τους ανθρώπους κοντά στη Δράμα; Μίλησέ μας για την παρέα σου, μια συνήθεια της γειτονιάς ή μια τοπική πρωτοβουλία που αξίζει να γνωρίσουμε.',
  },
  partners: {
    title: 'Επικοινωνία και προβολή επιχειρήσεων στη Δράμα | more Drama',
    description: 'Έχεις επιχείρηση ή διοργανώνεις μια εκδήλωση στη Δράμα; Δες τους τρόπους συνεργασίας και στείλε την πρότασή σου στην ομάδα του more Drama.',
  },
};

// Το Google κόβει τίτλους πάνω από ~60 χαρακτήρες: οι μεγάλοι κρατούν το πρώτο κομμάτι του ονόματος και σύντομη ημερομηνία.
const TITLE_MAX = 65;
function eventTitle(event: EventItem) {
  const [y, m, d] = event.date.split('-');
  const full = `${event.title} | Δράμα, ${d}/${m}/${y}`;
  if (full.length <= TITLE_MAX) return full;
  const suffix = ` | Δράμα, ${Number(d)}/${Number(m)}`;
  const room = TITLE_MAX - suffix.length;
  const balanced = (t: string) => (t.match(/«/g) || []).length === (t.match(/»/g) || []).length;
  if (event.title.length <= room) return event.title + suffix;
  // Πρώτα δοκιμάζει να κόψει σε φυσικό σημείο (άνω τελεία, παύλα, κόμμα), μετά σε λέξη.
  const cuts = [...event.title.matchAll(/:\s| – | - |, /g)].map(x => x.index!).filter(i => i >= 18 && i <= room);
  const natural = cuts.map(i => event.title.slice(0, i)).filter(balanced).pop();
  if (natural) return natural + suffix;
  // Ένα όνομα σε εισαγωγικά δεν μένει μισό: κλείνει ολόκληρο, ή σε κόμμα/άνω τελεία μέσα του, ή κόβεται πριν από αυτό.
  const open = event.title.lastIndexOf('«', room);
  const close = event.title.indexOf('»', open);
  if (open > 0 && close > room) {
    if (close < room + 6) return event.title.slice(0, close + 1) + suffix;
    const inner = [...event.title.slice(0, room + 4).matchAll(/,\s|:\s/g)].map(x => x.index!).filter(i => i > open + 3).pop();
    if (inner) return event.title.slice(0, inner) + '»' + suffix;
  }
  const words = event.title.split(' ');
  let short = '';
  for (const w of words) { if ((short + ' ' + w).trim().length > room - 1) break; short = (short + ' ' + w).trim(); }
  if (!balanced(short)) short = short.slice(0, short.lastIndexOf('«'));
  const loose = /\s+(?:του|της|των|τον|την|το|τα|τη|οι|ο|η|στο|στον|στην|στη|στα|στις|στους|με|και|&|για|από|σε|–|-|:)$/;
  while (loose.test(short)) short = short.replace(loose, '');
  return short.replace(/[\s,:–-]+$/, '') + '…' + suffix;
}

export function eventMeta(event: EventItem) {
  const date = `${eventDateLabel(event)} ${event.date.slice(0, 4)}`;
  const when = [date, event.schedule || event.time].filter(Boolean).join(', ');
  const admission = event.organizer?.startsWith('Παράλληλη') || !event.price || event.price === 'Δεν αναφέρεται' ? '' : ` Είσοδος ${event.price.toLocaleLowerCase('el')}.`;
  return {
    title: eventTitle(event),
    description: `${event.title} — ${when}. ${event.place}.${admission}`,
  };
}

// A local wall time needs the Athens offset for the event date, not the build date.
const athens = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Athens', timeZoneName: 'longOffset' });
export function eventTime(date: string, time?: string) {
  if (!time) return date;
  const clock = time.padStart(5, '0');
  const wall = Date.parse(`${date}T${clock}:00Z`);
  const offset = (ms: number) => athens.formatToParts(ms).find(p => p.type === 'timeZoneName')!.value.slice(3);
  const guess = Date.parse(`${date}T${clock}:00${offset(wall)}`);
  return `${date}T${clock}:00${offset(guess)}`;
}

function venue(event: EventItem) {
  const { place } = event;
  const address: Record<string, string> = {
    '@type': 'PostalAddress', addressCountry: 'GR', addressRegion: 'Δράμα',
  };
  if (place.includes('Χωριστής')) address.addressLocality = 'Χωριστή';
  else if (place.includes('Μυλοποτάμου')) address.addressLocality = 'Μυλοπόταμος';
  else if (place.includes('Ξηροποτάμου')) address.addressLocality = 'Ξηροπόταμος';
  else if (place !== 'Ktima Edonis') address.addressLocality = 'Δράμα';
  if (place.includes('Αγίας Βαρβάρας 5')) address.streetAddress = 'Αγίας Βαρβάρας 5';
  if (place.startsWith('Κεντρική σκηνή') && event.christmas) address.streetAddress = 'Πλατεία Ελευθερίας & Δημοτικός Κήπος';
  return { '@type': 'Place', name: place, address };
}

export function structuredData(url: string, story?: Story, event?: EventItem) {
  const base = { '@context': 'https://schema.org', url, inLanguage: 'el' };
  if (event) {
    const [start, end] = event.time?.match(/\b\d{1,2}:\d{2}\b/g) ?? [];
    return {
      ...base, '@type': 'Event', name: event.title, description: event.desc,
      startDate: eventTime(event.date, start),
      endDate: event.endDate ? eventTime(event.endDate, end) : !event.schedule && end ? eventTime(event.date, end) : undefined,
      location: venue(event),
      organizer: event.organizer && !event.organizer.startsWith('Παράλληλη εκδήλωση')
        ? { '@type': 'Organization', name: event.organizer } : undefined,
    };
  }
  if (!story) {
    // Η αρχική λέει στο Google το όνομα του site, για να εμφανίζεται «more Drama» αντί για more-drama.gr.
    return url === SITE_ORIGIN + '/' ? { ...base, '@type': 'WebSite', name: 'more Drama', alternateName: ['moredrama', 'more-drama.gr'] } : undefined;
  }
  const publisher = { '@type': 'Organization', name: 'more Drama', url: SITE_ORIGIN + '/' };
  if (story.rootUrl && story.slug === 'more-drama-less-drama') {
    return { ...base, '@type': 'AboutPage', name: story.title, description: story.seo.description, about: publisher };
  }
  return {
    ...base, '@type': 'Article', headline: story.title, description: story.seo.description,
    mainEntityOfPage: url, publisher,
    image: story.cover.placeholder ? undefined : SITE_ORIGIN + story.cover.src,
    datePublished: story.published ? story.published + 'T09:00:00+02:00' : undefined,
    dateModified: (story.updated || story.published) ? (story.updated || story.published) + 'T09:00:00+02:00' : undefined,
    author: story.author ? {
      '@type': story.author === 'Σύνταξη more Drama' ? 'Organization' : 'Person',
      name: story.author,
    } : undefined,
  };
}
