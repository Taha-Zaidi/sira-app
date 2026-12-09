// fetch() ke ReadableStream se Server-Sent Events parse karta hai.
// (EventSource custom Authorization header nahi bhej sakta, isliye token URL mein dalne ke
//  bajaye fetch-streaming use hoti hai.)

function parseSSEBuffer(buffer) {
  const events = []
  const parts = buffer.replace(/\r\n/g, '\n').split('\n\n')
  const rest = parts.pop() // aakhri hissa adhoora ho sakta hai

  for (const block of parts) {
    let event = 'message'
    const dataLines = []
    for (const line of block.split('\n')) {
      if (!line || line.startsWith(':')) continue // comment / heartbeat
      const idx = line.indexOf(':')
      const field = idx === -1 ? line : line.slice(0, idx)
      let value = idx === -1 ? '' : line.slice(idx + 1)
      if (value.startsWith(' ')) value = value.slice(1)
      if (field === 'event') event = value
      else if (field === 'data') dataLines.push(value)
    }
    if (dataLines.length) events.push({ event, data: dataLines.join('\n') })
  }

  return { events, rest }
}

export async function readSSE(body, onEvent) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const { events, rest } = parseSSEBuffer(buffer)
      buffer = rest
      events.forEach(onEvent)
    }
  } finally {
    try {
      reader.releaseLock()
    } catch {
      /* ignore */
    }
  }
}
