export type Engine = 'kokoro' | 'piper' | 'mac' | 'eleven'
export type Choice = { id: string; name: string }
export type Account = { connected: boolean; voices: Choice[]; error?: string }
export const styles = {
  en: ['af_heart', 'am_michael', 'bf_emma', 'bm_george'],
  es: ['piper', 'ef_dora', 'em_alex']
}
export type Avatar = { image: string } | { emoji: string }
export type Bot = { id: string; name: string; paired: boolean }
export const defaults = {
  bots: [] as Bot[],
  muted: false,
  volume: 35,
  speed: 95,
  pauses: 'natural' as 'short' | 'natural' | 'long',
  engine: 'kokoro' as Engine,
  kokoroEn: styles.en[0],
  kokoroEs: styles.es[0],
  macEn: '',
  macEs: '',
  elevenEn: '',
  elevenEs: '',
  idle: 300,
  en: 'en_US-ljspeech-high',
  es: 'es_ES-davefx-medium',
  readReplies: true,
  mail: false
}
export type Options = typeof defaults
export type State = {
  options: Options
  status: string
  last: Record<string, string>
  active?: string
  reading?: { id: string; text: string; offset: number }
  warning?: string
  skips?: string[]
}
export type Action =
  | { type: 'toggle'; id: string }
  | { type: 'update'; values: Partial<Omit<Options, 'bots'>> }
  | { type: 'preview'; language: 'en' | 'es' }
  | { type: 'test'; id: string }
  | { type: 'skip' }
declare module 'orca' {
  interface PluginRequests {
    'voice.state': { output: State }
    'voice.account': { output: Account }
    'voice.system': { output: { en: Choice[]; es: Choice[] } }
    'voice.present': { output: boolean }
    'voice.avatar': { input: { id: string }; output: Avatar | null }
    'voice.bots': { output: Bot[] }
    'voice.action': { input: Action; output: State }
  }
  interface PluginPanelEvents {
    'voice.changed': State
    'voice.cursor': { id: string; offset: number }
  }
}
