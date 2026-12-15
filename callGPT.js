/* callGPT.js | OpenAI API (text / image) */
import 'dotenv/config'
import OpenAI from 'openai'

export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  timeout: 25000,
  maxRetries: 0,
})

const MODEL = 'gpt-6-luna'

export async function aiChat(messagesOrText, opts = {}) {
  const messages = Array.isArray(messagesOrText)
    ? messagesOrText
    : [{ role: 'user', content: String(messagesOrText || '') }]

  const maxTokens = Math.max(
    1,
    Math.min(4000, Number(opts.maxTokens) || 1200)
  )

  try {
    const res = await openai.chat.completions.create({
      model: MODEL,
      reasoning_effort: 'none',
      max_completion_tokens: maxTokens,
      store: false,
      messages,
      ...(opts.json
        ? { response_format: { type: 'json_object' } }
        : {}),
    }, {
      timeout: 25000,
      maxRetries: 0,
    })

    const choice = res.choices?.[0]

    const text =
      typeof choice?.message?.content === 'string'
        ? choice.message.content.trim()
        : ''

    if (!text || choice?.finish_reason === 'length') {
      return {
        ok: false,
        text: '',
        usage: res.usage || null,
      }
    }

    return {
      ok: true,
      text,
      usage: res.usage || null,
    }

  } catch (e) {
    console.error('[aiChat ERROR]', {
      status: e?.status,
      code: e?.code,
      name: e?.name,
    })

    return {
      ok: false,
      text: '',
    }
  }
}

export default aiChat
