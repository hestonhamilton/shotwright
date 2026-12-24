import { connect } from 'node:net'
import { createServer } from 'node:http'

function ping() {
  return new Promise((resolve, reject) => {
    const socket = connect(6379, process.env.REDIS_HOST, () => socket.write('PING\r\n'))
    socket.setTimeout(2000, () => socket.destroy(new Error('redis timed out')))
    socket.once('data', (data) => {
      socket.end()
      const reply = data.toString().trim()
      if (reply.startsWith('+')) resolve(reply.slice(1))
      else reject(new Error(reply))
    })
    socket.once('error', reject)
    socket.once('close', () => reject(new Error('redis closed the connection')))
  })
}

createServer(async (_request, response) => {
  let status = 200
  let line
  try {
    line = `Redis says: ${await ping()}`
  } catch (error) {
    status = 503
    line = `Redis error: ${error.message}`
  }
  response.writeHead(status, { 'content-type': 'text/html; charset=utf-8' })
  response.end(`<!doctype html>
<html lang="en">
  <meta charset="utf-8" />
  <title>CI proof</title>
  <body style="font: 24px sans-serif; margin: 3rem">
    <h1>CI proof: started by webServer</h1>
    <p>${line}</p>
  </body>
</html>
`)
}).listen(3000, '0.0.0.0')

process.on('SIGTERM', () => process.exit(0))
