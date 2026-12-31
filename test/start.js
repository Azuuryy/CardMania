import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

// Each browser test runs its own server on a free port, so they can run side by side.
export async function start() {
  const server = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1', CARDMANIA_DB: ':memory:' },
  })
  const [output] = await once(server.stdout, 'data')
  const url = 'http://127.0.0.1:' + output.toString().trim().split(' ').at(-1)
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
  await mkdir('.test-output', { recursive: true })
  const errors = []
  return {
    url,
    async page(width, height, options = {}) {
      const context = await browser.newContext({ viewport: { width, height }, ...options })
      const p = await context.newPage()
      p.setDefaultTimeout(process.env.CI ? 12000 : 4500)
      p.on('pageerror', (err) => errors.push(err.message))
      await p.goto(url)
      await p.evaluate(() => document.fonts.ready)
      return p
    },
    async stop() {
      await browser.close()
      server.kill()
      assert.deepEqual(errors, [])
    },
  }
}
export const action = (p, a) =>
  p
    .locator('[data-action="' + a + '"]')
    .first()
    .click()
export const submit = (p) => p.locator('dialog button[type=submit]').click()
export const fit = async (p) =>
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'débordement')
