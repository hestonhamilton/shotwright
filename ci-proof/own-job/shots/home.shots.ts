import { shot, walkthrough } from 'shotwright/capture'

walkthrough('home page', async ({ page }) => {
  await page.goto('/')
  await page.getByText('Redis says: PONG').waitFor()
  await shot(page, 'home')
})
