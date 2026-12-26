/**
 * Has `/men` open with the look that its owner keeps for everybody (README → The /men page → As it is kept): the page
 * says what that is, and its first picture is already of it. When the server that keeps the look does not answer, the
 * page is the one that was built.
 */

/** `voice` in src/config/site.ts, which only Vite can read. */
export const VOICE = 'https://ovoz-vf43zx.169-58-230-136.sslip.io'
/** So long the page waits for it, milliseconds: its scripts are on their way meanwhile. */
const PATIENCE = 2000

const PICTURE = /\/assets\/still-(wide|tall)-[\w-]+\.webp/g
const PRELOAD = /\s*<link rel="preload"[^>]*>/g

const centimetres = (it: unknown) => typeof it === 'number' && it > 5 && it < 40

/** What can be sent before the look is known, and the rest once it is: with that the first picture, and after it what is large, or on a slow line that would come first. */
export function dressed(html: string): [string, (look: unknown) => string] {
  const at = html.indexOf('</head>')
  const head = html.slice(0, at)
  const rest = (head.match(PRELOAD) ?? []).join('') + html.slice(at)
  return [
    head.replace(PRELOAD, ''),
    (look) => {
      const { version, up, chin } = (look ?? {}) as Record<string, unknown>
      if (typeof version !== 'string' || !/^[0-9a-f]{12}$/.test(version) || !centimetres(up) || !centimetres(chin)) return rest
      // As text in a page it must not end the element it is in.
      const said = JSON.stringify(look).replaceAll('<', '\\u003c')
      return `<style>:root{--up:${up};--chin:${chin}}</style><script type="application/json" id="look">${said}</script>${rest.replace(PICTURE, (_, shape) => `/look/${version}/${shape}.webp`)}`
    },
  ]
}

export default async function men(_: Request, context: { next: () => Promise<Response> }): Promise<Response> {
  const asked = fetch(`${VOICE}/look`, { signal: AbortSignal.timeout(PATIENCE) })
    .then((answer) => (answer.status === 200 ? answer.json() : null))
    .catch(() => null)
  const page = await context.next()
  if (page.status !== 200) return page
  const [first, last] = dressed(await page.text())
  const headers = new Headers(page.headers)
  // It is another page with every look.
  headers.delete('etag')
  headers.delete('content-length')
  const letters = new TextEncoder()
  const body = new ReadableStream({
    async start(sent) {
      sent.enqueue(letters.encode(first))
      sent.enqueue(letters.encode(last(await asked)))
      sent.close()
    },
  })
  return new Response(body, { status: 200, headers })
}

export const config = { path: ['/men', '/men/', '/men.html'], onError: 'bypass' }
