import { defineCheck } from 'orca/testing'
export default defineCheck({ fresh: {}, muted: { storage: { options: { muted: true } } } })
