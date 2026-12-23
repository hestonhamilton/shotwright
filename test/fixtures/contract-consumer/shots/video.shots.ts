import { test } from '@playwright/test'
import { shot } from '../../../../dist/capture.js'

test('video per page', async ({ page, context, browser }) => {
  test.setTimeout(100_000) // Recording is slow on a loaded machine; this checks links, not speed.
  await page.setContent('<body style="background: green">fixture page</body>')
  await shot(page, 'video-fixture-page')
  const second = await context.newPage()
  await second.setContent('<body style="background: blue">second page</body>')
  await shot(second, 'video-second-page')
  const other = await browser.newContext()
  try {
    const unrecorded = await other.newPage()
    await unrecorded.setContent('<body style="background: red">new context</body>')
    await shot(unrecorded, 'video-new-context')
  } finally {
    await other.close()
  }
})
