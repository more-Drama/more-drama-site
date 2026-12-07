import { getCollection, type CollectionEntry } from 'astro:content';

export type Story = CollectionEntry<'stories'>['data'];

// These sections are included in the release candidate for review.
export const sectionTemplates = {
  events: 'events',
  event: 'event',
  guides: 'guides',
  worlds: 'worlds',
  finds: 'more-finds',
  lifestyle: 'more-lifestyle',
  culture: 'more-culture',
  connection: 'more-connection',
  contact: 'partners',
};

const legacySections = new Map(Object.entries(sectionTemplates).map(([slug, template]) => [`/preview/${template}/`, `/${slug}/`]));

export function withFinalSectionPaths(html: string) {
  return html.replace(/\/preview\/[a-z-]+\//g, path => legacySections.get(path) ?? path);
}

export function publishedStories() {
  return getCollection('stories', ({ data }) => data.status === 'published' && !data.demo);
}

export function storyUrl(story: Story) {
  return story.category === 'people' ? `/people/${story.slug}/` : story.rootUrl ? `/${story.slug}/` : `/culture/${story.slug}/`;
}
