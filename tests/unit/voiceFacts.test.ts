import { expect, it } from 'vitest'
import { site } from '@/config/site'
import { projects } from '@/content/projects'
import { technologies } from '@/content/technologies'
import { uz } from '@/i18n/locales/uz'

/**
 * What the portrait of /men knows of the person it is of when it talks (server/voice): what the site says, and nothing
 * else, without the email address: it all goes to the service that thinks of the answers. The file is written from here: `npx vitest run voiceFacts -u` after one of these texts has changed.
 */
it('has told the voice what the site says of the person, and only that', async () => {
  const { about, building, common, contact, hero, philosophy, presence, skills } = uz
  const facts = [
    `Ism: ${site.name}, taxallusi ${site.handle}. ${common.role}. ${common.statement}`,
    ...Object.values(about.facts).map(({ label, value }) => `${label}: ${value}`),
    `${hero.metaSince}.`,
    '',
    ...about.paragraphs,
    ...about.principles.map(({ title, text }) => `${title}: ${text}`),
    `${philosophy.words.join(' ')} ${philosophy.closing} ${philosophy.note}`,
    '',
    `${skills.title}:`,
    ...technologies.map(({ id, name }) => `${name} (${skills.items[id].role}): ${skills.items[id].description}`),
    '',
    `${building.title}:`,
    ...Object.values(building.items).map(({ title, text }) => `${title}: ${text}`),
    '',
    `${uz.projects.title}:`,
    ...projects.map(({ id, title, technologies: made, year }) => {
      const { tagline, description } = uz.projects.items[id]
      return [`${title}: ${tagline}.`, description, made.length ? `${uz.projects.techLabel}: ${made.join(', ')}.` : '', year ? `${year}-yil.` : ''].filter(Boolean).join(' ')
    }),
    '',
    `${contact.title} ${contact.subtitle}`,
    `Telegram ${site.handles.telegram}: ${presence.platforms.telegram.text}`,
    `Instagram ${site.handles.instagram}: ${presence.platforms.instagram.text}`,
    `GitHub ${site.handles.github}: ${presence.platforms.github.text}`,
    '',
  ].join('\n')
  await expect(facts).toMatchFileSnapshot('../../server/voice/facts.txt')
})
