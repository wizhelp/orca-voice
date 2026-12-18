export type Bot = { id: string; name: string; paired: boolean }
export const defaults = {
  bots: [] as Bot[],
  muted: false,
  volume: 35,
  speed: 105,
  idle: 300,
  en: 'en_US-ljspeech-high',
  es: 'es_ES-davefx-medium',
  readReplies: true
}
export type Options = typeof defaults
export type State = { options: Options; status: string }
export type Action =
  | { type: 'toggle'; id: string }
  | { type: 'update'; values: Partial<Omit<Options, 'bots'>> }
  | { type: 'preview'; language: 'en' | 'es' }
  | { type: 'skip' }
declare module 'orca' {
  interface PluginRequests {
    'voice.state': { output: State }
    'voice.bots': { output: Bot[] }
    'voice.action': { input: Action; output: State }
  }
  interface PluginPanelEvents {
    'voice.changed': State
  }
}
