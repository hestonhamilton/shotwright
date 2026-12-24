import { defineShotsConfig } from 'shotwright'

const remote = process.env.SHOTWRIGHT_BASE_URL

export default defineShotsConfig({
  shotsDir: 'shots',
  use: { baseURL: remote || 'http://localhost:3000' },
  webServer: remote
    ? undefined
    : {
        command: 'npm run dev',
        url: 'http://localhost:3000',
        reuseExistingServer: !process.env.CI,
      },
})
