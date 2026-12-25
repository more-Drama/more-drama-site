import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const image = z.object({
  src: z.string().startsWith('/media/'),
  alt: z.string(),
  width: z.number().positive(),
  height: z.number().positive(),
  caption: z.string(),
  text: z.string().optional(),
  focus: z.string().optional(),
  // true = η φωτογραφία δεν υπάρχει ακόμα· το src είναι το προγραμματισμένο SEO όνομα αρχείου.
  placeholder: z.boolean().optional(),
  // true = δείχνει ολόκληρη τη φωτογραφία, χωρίς κόψιμο από τη διάταξη.
  natural: z.boolean().optional(),
  // true = η εικόνα έχει ήδη δικό της πλαίσιο polaroid (π.χ. οι εικονογραφήσεις της Ονειρούπολης)· δεν μπαίνει δεύτερο λευκό πλαίσιο.
  framed: z.boolean().optional(),
});
const stories = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/stories', generateId: ({ entry }) => entry.replace(/\.json$/, '') }),
  schema: z.object({
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    status: z.enum(['draft', 'published']),
    category: z.enum(['people', 'culture']),
    kicker: z.string().optional(),
    // Η συντακτική ενότητα του άρθρου. Με guides εμφανίζεται στους Οδηγούς και στην αρχική.
    // Δεν αλλάζει το URL. Χωρίς τιμή: people → people, culture → culture.
    world: z.enum(['people', 'finds', 'lifestyle', 'culture', 'connection', 'guides']).optional(),
    // Διαθέσεις των Οδηγών όπου εμφανίζεται το άρθρο.
    moods: z.array(z.enum(['kids', 'food', 'nightlife', 'coffee', 'rain', 'christmas', 'trips', 'free'])).optional(),
    order: z.number().optional(),
    // true = το άρθρο ζει στη ρίζα (/<slug>/) αντί για /culture/<slug>/.
    rootUrl: z.boolean().optional(),
    // true = επινοημένο δείγμα σχεδίου· δεν εμφανίζεται στις λίστες.
    demo: z.boolean().optional(),
    credit: z.string().optional(),
    title: z.string().min(1),
    intro: z.string().min(1),
    cardIntro: z.string().min(1),
    signature: z.string(),
    author: z.string(),
    displayDate: z.string(),
    cover: image,
    blocks: z.array(z.object({
      layout: z.enum(['opening', 'contactSheet', 'closing', 'recipe', 'timeline']),
      // timeline: κάθε κομμάτι είναι μια στάση σε κάθετη γραμμή χρόνου (χρονιά + χειρόγραφη φράση, εναλλάξ δεξιά/αριστερά).
      year: z.string().optional(),
      yearImage: z.string().optional(),
      label: z.string().optional(),
      dark: z.boolean().optional(),
      // red: στάση σε κόκκινη λωρίδα (το κόκκινο του carousel).
      red: z.boolean().optional(),
      // Στο desktop: 'left' βάζει τη φωτογραφία αριστερά (στο κινητό μένει κείμενο και από κάτω φωτογραφία).
      side: z.enum(['left', 'right']).optional(),
      // true = το κείμενο πιάνει όλο το πλάτος του άρθρου.
      wide: z.boolean().optional(),
      // Κάθε heading μετά το πρώτο ανοίγει δική του κάρτα (πλέγμα με μικρές ενότητες).
      cards: z.boolean().optional(),
      // true = οι φωτογραφίες του κομματιού γίνονται polaroid με λευκό πλαίσιο, η μία λίγο πάνω στην άλλη.
      polaroids: z.boolean().optional(),
      items: z.array(z.discriminatedUnion('type', [
        z.object({ type: z.literal('image'), image }),
        z.object({ type: z.enum(['heading', 'paragraph', 'quote', 'callout']), text: z.string() }),
        z.object({ type: z.literal('list'), ordered: z.boolean().default(false), items: z.array(z.string()).min(1) }),
        z.object({ type: z.literal('link'), text: z.string(), href: z.string() }),
        z.object({ type: z.literal('agenda'), view: z.enum(['now', 'full']) }),
        // Πρόγραμμα Πολιτιστικού Κέντρου Ελευθερία. days = μόνο οι επόμενες Ν μέρες (κουτί «επόμενες μέρες»).
        z.object({ type: z.literal('eleftheria'), days: z.number().int().positive().max(14).optional() }),
        // Κουτί «Αυτό το Σαββατοκύριακο στο Ολύμπια», από το src/data/olympia.json (ενημερώνεται αυτόματα).
        z.object({ type: z.literal('cinema') }),
        // Video από YouTube (μόνο το id). Μπαίνει με youtube-nocookie και lazy loading· caption = πηγή/δημιουργός.
        z.object({ type: z.literal('youtube'), id: z.string().regex(/^[A-Za-z0-9_-]{11}$/), title: z.string(), caption: z.string() }),
        // Ατζέντα με post-it ημερομηνίας (όπως στη σελίδα events), με λεπτομέρειες που ανοίγουν.
        z.object({ type: z.literal('moments'), items: z.array(z.object({
          date: z.string().optional(), day: z.string(), month: z.string().optional(), weekday: z.string().optional(),
          title: z.string(), meta: z.string().optional(), text: z.string(),
        })).min(1) }),
        // Πρόγραμμα σε κουτί, σε όλο το πλάτος του άρθρου: μία γραμμή ανά εκδήλωση, με link στη σελίδα της στα Events.
        z.object({ type: z.literal('programme'), title: z.string(), text: z.string().optional(), note: z.string().optional(), rows: z.array(z.object({
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().optional(), title: z.string(), place: z.string(), href: z.string().optional(),
        })).min(1) }),
        // Πίνακας σε κουτί: μία γραμμή ανά μέρος, μία στήλη ανά μέρα. Στο κινητό κάθε γραμμή γίνεται κάρτα.
        z.object({ type: z.literal('dayGrid'), title: z.string(), text: z.string().optional(), days: z.array(z.string()).min(1), rows: z.array(z.object({
          name: z.string(), sub: z.string(), cells: z.array(z.string()),
        })).min(1) }),
        z.object({ type: z.literal('recipe'), title: z.string(), ingredients: z.array(z.string()).min(1), steps: z.array(z.string()).min(1) }),
      ])),
    })),
    seo: z.object({ title: z.string(), description: z.string(), keyword: z.string() }),
    // Ημερομηνίες για την Google (ISO, π.χ. 2026-12-20). updated = τελευταία ουσιαστική ενημέρωση.
    published: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    updated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    disclaimer: z.string(),
  }),
});
export const collections = { stories };
