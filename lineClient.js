/* lineClient.js | LINE Messaging API */

import 'dotenv/config'
import { messagingApi } from '@line/bot-sdk'

const CHANNEL_ACCESS_TOKEN =
  process.env.LINE_CHANNEL_ACCESS_TOKEN

if (!CHANNEL_ACCESS_TOKEN) {
  console.warn(
    '[lineClient] LINE_CHANNEL_ACCESS_TOKEN が設定されていません'
  )
}

export const line = new messagingApi.MessagingApiClient({
  channelAccessToken: CHANNEL_ACCESS_TOKEN,
})

const MAX_PER_REQUEST = 5
const MAX_IMAGE_BYTES = 8 * 1024 * 1024

function toMessages(payload) {
  if (!payload) return []

  return (Array.isArray(payload) ? payload : [payload])
    .filter(Boolean)
    .map(m =>
      typeof m === 'string'
        ? { type: 'text', text: m }
        : m
    )
}

function logError(label, e) {
  console.error(label, {
    status: e?.statusCode || e?.status,
    name: e?.name,
  })
}

// ===== LINE返信 =====

export async function safeReply(replyToken, payload) {
  const messages = toMessages(payload)

  if (
    !replyToken ||
    !messages.length ||
    messages.length > MAX_PER_REQUEST
  ) {
    return false
  }

  try {
    await line.replyMessage({
      replyToken,
      messages,
    })

    return true

  } catch (e) {
    logError('[LINE reply error]', e)
    return false
  }
}

// ===== プッシュ送信 =====

export async function push(to, payload) {
  if (!to) return false

  const messages = toMessages(payload)

  try {
    for (
      let i = 0;
      i < messages.length;
      i += MAX_PER_REQUEST
    ) {
      await line.pushMessage({
        to,
        messages: messages.slice(i, i + MAX_PER_REQUEST),
      })
    }

    return messages.length > 0

  } catch (e) {
    logError('[LINE push error]', e)
    return false
  }
}

export async function pushChunks(
  to,
  texts = [],
  delayMs = 120
) {
  for (const t of texts) {
    if (!await push(to, t)) return false

    if (delayMs) {
      await new Promise(
        r => setTimeout(r, delayMs)
      )
    }
  }

  return true
}

// ===== Flexメッセージ =====

export async function pushFlex(to, flex) {
  if (!flex || typeof flex !== 'object') {
    return false
  }

  return push(
    to,
    flex.type === 'flex'
      ? flex
      : {
          type: 'flex',
          altText: 'メッセージ',
          contents: flex,
        }
  )
}

// ===== 画像・音声取得 =====

export async function getMessageContent(messageId) {
  if (!messageId || !CHANNEL_ACCESS_TOKEN) {
    throw new Error(
      'LINE content configuration missing'
    )
  }

  const res = await fetch(
    `https://api-data.line.me/v2/bot/message/${encodeURIComponent(messageId)}/content`,
    {
      headers: {
        Authorization: `Bearer ${CHANNEL_ACCESS_TOKEN}`,
      },
      signal: AbortSignal.timeout(12000),
      redirect: 'error',
    }
  )

  if (!res.ok || !res.body) {
    await res.body?.cancel().catch(() => {})

    throw new Error(
      `LINE content HTTP ${res.status}`
    )
  }

  const { Readable } = await import('node:stream')

  return Readable.fromWeb(res.body)
}

// ===== 画像形式の判定 =====

function detectMime(b) {
  if (
    b.length >= 3 &&
    b[0] === 0xff &&
    b[1] === 0xd8 &&
    b[2] === 0xff
  ) {
    return 'image/jpeg'
  }

  if (
    b.length >= 8 &&
    b.subarray(0, 8).equals(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    )
  ) {
    return 'image/png'
  }

  if (
    b.length >= 12 &&
    b.toString('ascii', 0, 4) === 'RIFF' &&
    b.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp'
  }

  if (
    b.length >= 6 &&
    ['GIF87a', 'GIF89a'].includes(
      b.toString('ascii', 0, 6)
    )
  ) {
    return 'image/gif'
  }

  return ''
}

// ===== AI読み取り用画像変換 =====
// 画像本体はDBやファイルに保存しない

export async function getImageDataUrl(messageId) {
  const stream = await getMessageContent(messageId)

  const chunks = []
  let size = 0

  try {
    for await (const chunk of stream) {
      const b = Buffer.isBuffer(chunk)
        ? chunk
        : Buffer.from(chunk)

      size += b.length

      if (size > MAX_IMAGE_BYTES) {
        const e = new Error('Image too large')
        e.code = 'IMAGE_TOO_LARGE'
        throw e
      }

      chunks.push(b)
    }

  } finally {
    stream.destroy()
  }

  const bytes = Buffer.concat(chunks)
  const mime = detectMime(bytes)

  if (!mime) {
    const e = new Error('Unsupported image')
    e.code = 'IMAGE_UNSUPPORTED'
    throw e
  }

  return `data:${mime};base64,${bytes.toString('base64')}`
}
