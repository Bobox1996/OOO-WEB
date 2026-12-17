import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Cover } from './settings'

function readCovers(): Record<string, Cover> {
  try {
    return JSON.parse(readFileSync(join(process.cwd(), 'build/console-covers.json'), 'utf8'))
  } catch {
    return {}
  }
}

export const covers = readCovers()
