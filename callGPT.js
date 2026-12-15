/*
 =========================
   callGPT.js｜AI呼び出し専用
   GPT-6 Luna
 =========================
*/

import 'dotenv/config'
import OpenAI from 'openai'

export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

const MODEL = 'gpt-6-luna'

export async function aiChat(messagesOrText, opts = {}) {
  const {
    maxTokens = 500,
    temperature = 0.4,
  } = opts

  const messages = Array.isArray(messagesOrText)
    ? messagesOrText
    : [{ role: 'user', content: String(messagesOrText || '') }]

  try {
    const res = await openai.chat.completions.create({
      model: MODEL,
      reasoning_effort: 'none',
      temperature,
      max_completion_tokens: maxTokens,
      messages,
    })

    const text = (res.choices?.[0]?.message?.content || '').trim()

    return {
      ok: true,
      text: text || 'うまく返せなかったから もう一度だけ送ってね',
    }
  } catch (e) {
    console.error('[aiChat ERROR]', e?.message || e)

    return {
      ok: false,
      text: 'うまく返せなかったから もう一度だけ送ってね',
    }
  }
}

export default aiChat
