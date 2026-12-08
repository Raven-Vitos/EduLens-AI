/**
 * Серверные адаптеры LLM (OpenAI / Anthropic). Ключи читаются только на сервере из переменных окружения.
 * Модель получает только обезличенные, уже рассчитанные показатели и не выполняет SQL.
 */
export interface LlmResult { text: string; provider: string; model: string }

let envLoaded = false
function ensureEnv() {
  if (envLoaded || process.env.VITEST) return
  envLoaded = true
  try { process.loadEnvFile?.() } catch {}
}

function getAnthropicKey(): string {
  ensureEnv()
  return 'ANTHROPIC_API_KEY' in process.env
    ? (process.env.ANTHROPIC_API_KEY || '')
    : (process.env.API_KEY_CLAUDE_AI_AND_ROBOT_EDU || '')
}

function getOpenaiKey(): string {
  ensureEnv()
  return 'OPENAI_API_KEY' in process.env
    ? (process.env.OPENAI_API_KEY || '')
    : (process.env.API_KEY_OPENAI_AI_AND_ROBOT_EDU || '')
}

type Provider = 'openai' | 'anthropic'
const health: Partial<Record<Provider, 'working' | 'unavailable'>> = {}

export function aiStatus() {
  ensureEnv()
  const pref = (process.env.AI_PROVIDER || 'openai').toLowerCase()
  const hasAnthropic = !!getAnthropicKey()
  const hasOpenai = !!getOpenaiKey()
  const provider: Provider | null = pref === 'openai' ? (hasOpenai ? 'openai' : hasAnthropic ? 'anthropic' : null) : (hasAnthropic ? 'anthropic' : hasOpenai ? 'openai' : null)
  return { enabled: !!provider, provider, state: provider ? health[provider] ?? 'unchecked' : 'unconfigured' }
}

export async function callLlm(system: string, user: string, maxTokens = 1800): Promise<LlmResult | null> {
  const { provider } = aiStatus()
  if (!provider) return null
  try {
    const result = await requestLlm(provider, system, user, maxTokens)
    if (!result.text.trim()) throw new Error('Empty provider response')
    health[provider] = 'working'
    return result
  } catch (error) {
    health[provider] = 'unavailable'
    throw error
  }
}

async function requestLlm(provider: Provider, system: string, user: string, maxTokens: number): Promise<LlmResult> {
  if (provider === 'anthropic') {
    const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5'
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: AbortSignal.timeout(45000),
      headers: { 'content-type': 'application/json', 'x-api-key': getAnthropicKey(), 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] })
    })
    if (!res.ok) throw new Error(`Anthropic API: ${res.status}`)
    const j: any = await res.json()
    if (j.stop_reason === 'max_tokens') throw new Error('Anthropic response exceeded output limit')
    return { text: (j.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n'), provider, model }
  }
  const model = process.env.OPENAI_MODEL || 'gpt-4.1-mini'
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    signal: AbortSignal.timeout(45000),
    headers: { 'content-type': 'application/json', authorization: `Bearer ${getOpenaiKey()}` },
    body: JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] })
  })
  if (!res.ok) throw new Error(`OpenAI API: ${res.status}`)
  const j: any = await res.json()
  if (j.choices?.[0]?.finish_reason === 'length') throw new Error('OpenAI response exceeded output limit')
  return { text: j.choices?.[0]?.message?.content ?? '', provider, model }
}

export function extractJson(text: string): any | null {
  const m = text.match(/\{[\s\S]*\}/)
  if (!m) return null
  try { return JSON.parse(m[0]) } catch { return null }
}

export const answerLanguage = (lang?: string) => lang === 'kk'
  ? 'Пайдаланушы көретін барлық мәтінді тек қазақ тілінде жаз. Орысша мәтінді қайталама. JSON өрістерін, тақырып идентификаторларын және машиналық мәндерді өзгертпе.'
  : 'Весь пользовательский текст пиши на русском языке. Сохраняй ключи JSON и машинные идентификаторы.'

export function aiUnavailable(provider: string) {
  if (provider === 'openai' || provider === 'anthropic') health[provider] = 'unavailable'
}

export const GUARDRAILS = `Ты — аналитический помощник преподавателя в системе EduLens AI.
Правила: (1) все показатели уже рассчитаны алгоритмами — не пересчитывай и не придумывай числа, используй только переданные данные;
(2) ссылайся на конкретные показатели: тема, процент освоения, количество наблюдений; (3) явно отделяй «Наблюдения» (факты из данных) от «Гипотез» (возможных причин);
(4) не выставляй оценки, не принимай решений за преподавателя, не давай обучающимся негативных характеристик; (5) «недостаточно данных» не означает нулевой результат;
(6) гипотеза о причине требует проверки преподавателем. Низкий результат сам по себе не объясняет причину. Если данных мало, явно скажи об этом;
(7) пороги: <60% — требуется повторение, 60–79% — требуется закрепление, ≥80% — уверенное освоение (это аналитические ориентиры, а не оценки).`
