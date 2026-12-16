import { publishedStories, sectionTemplates, storyUrl } from '../lib/publication';
import { individualEvents, eventUrl } from '../lib/events';
import { NEWSLETTER_PATH, sitemap } from '../lib/seo.js';

export async function GET() {
  const sections = Object.entries(sectionTemplates)
    .filter(([, template]) => template !== 'event')
    .map(([section]) => `/${section}/`);
  const stories = (await publishedStories()).map(({ data }) => storyUrl(data));
  return sitemap(['/', NEWSLETTER_PATH, '/people/', ...sections, ...stories, ...individualEvents.map(eventUrl)].sort());
}
