import { defineShotsConfig } from 'shotwright'

export default defineShotsConfig({
  shotsDir: 'shots',
  use: { baseURL: 'http://localhost:3000' },
  webServer: {
    command: 'docker compose up --build',
    url: 'http://localhost:3000',
    // A cold image build counts against this; the default is 60000 ms.
    timeout: process.env.CI ? 600_000 : 60_000,
    reuseExistingServer: !process.env.CI,
    stdout: 'pipe',
    // Lets Compose stop its containers instead of being killed.
    gracefulShutdown: { signal: 'SIGTERM', timeout: 30_000 },
  },
})
