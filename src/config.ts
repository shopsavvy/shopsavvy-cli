import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs"
import { join } from "path"
import { homedir } from "os"

export interface ShopSavvyConfig {
  apiKey?: string
}

function getConfigDir(): string {
  return join(homedir(), ".config", "shopsavvy")
}

function getConfigPath(): string {
  return join(getConfigDir(), "config.json")
}

export function loadConfig(): ShopSavvyConfig {
  const path = getConfigPath()
  if (!existsSync(path)) return {}
  try {
    return JSON.parse(readFileSync(path, "utf-8"))
  } catch {
    return {}
  }
}

export function saveConfig(config: ShopSavvyConfig): void {
  const dir = getConfigDir()
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
  writeFileSync(getConfigPath(), JSON.stringify(config, null, 2) + "\n", { mode: 0o600 })
}
