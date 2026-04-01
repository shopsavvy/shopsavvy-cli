#!/usr/bin/env bun
import { parseArgs } from "util"
import { ShopSavvyDataAPI } from "@shopsavvy/sdk"
import { loadConfig, saveConfig } from "./config"
import { formatProduct, formatOffers, formatHistory, formatDeals, formatUsage, formatTable } from "./format"

const VERSION = "1.0.0"

const HELP = `
shopsavvy - Price comparison from your terminal

Usage:
  shopsavvy <command> [options]

Commands:
  search <query>           Search for products
  price <identifier>       Get current prices from all retailers
  history <identifier>     Get price history over time
  deals                    Browse current deals
  monitor <identifier>     Schedule a product for price monitoring
  unmonitor <identifier>   Remove a product from monitoring
  monitored                List all monitored products
  usage                    Check your API usage
  config set-key <key>     Save your API key
  config show              Show current configuration
  config clear             Remove saved API key
  help                     Show this help message
  version                  Show version

Options:
  --limit, -l <n>          Max results (default: 10)
  --retailer, -r <name>    Filter by retailer
  --days, -d <n>           Days of history (default: 30)
  --schedule, -s <freq>    Monitor frequency: hourly, daily, weekly (default: daily)
  --sort <method>          Deal sort: hot, new, top (default: hot)
  --json                   Output raw JSON
  --no-color               Disable colors

Identifiers:
  Barcode (UPC/EAN), ASIN, product URL, model number, or MPN

Examples:
  shopsavvy search "AirPods Pro"
  shopsavvy price B0D1XD1ZV3
  shopsavvy history 194253392798 --days 90
  shopsavvy deals --sort new --limit 5
  shopsavvy monitor B0D1XD1ZV3 --schedule hourly
  shopsavvy config set-key ss_live_your_key_here
`

function getClient(): ShopSavvyDataAPI {
  const config = loadConfig()
  const apiKey = process.env.SHOPSAVVY_API_KEY || config.apiKey
  if (!apiKey) {
    console.error("No API key configured.")
    console.error("")
    console.error("Set your key with:")
    console.error("  shopsavvy config set-key YOUR_KEY")
    console.error("")
    console.error("Or set the SHOPSAVVY_API_KEY environment variable.")
    console.error("")
    console.error("Get your API key at https://shopsavvy.com/data")
    process.exit(1)
  }
  return new ShopSavvyDataAPI({ apiKey })
}

async function cmdSearch(query: string, opts: { limit: number; json: boolean }) {
  const client = getClient()
  const result = await client.searchProducts(query, { limit: opts.limit })
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2))
    return
  }
  if (!result.data?.length) {
    console.log("No products found.")
    return
  }
  console.log(`Found ${result.data.length} product${result.data.length === 1 ? "" : "s"}:\n`)
  for (const product of result.data) {
    console.log(formatProduct(product))
    console.log("")
  }
}

async function cmdPrice(identifier: string, opts: { retailer?: string; json: boolean }) {
  const client = getClient()
  const result = await client.getCurrentOffers(identifier, opts.retailer ? { retailer: opts.retailer } : undefined)
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2))
    return
  }
  console.log(formatOffers(result))
}

async function cmdHistory(identifier: string, opts: { days: number; retailer?: string; json: boolean }) {
  const client = getClient()
  const end = new Date()
  const start = new Date()
  start.setDate(start.getDate() - opts.days)
  const startStr = start.toISOString().split("T")[0]
  const endStr = end.toISOString().split("T")[0]
  const result = await client.getPriceHistory(identifier, startStr, endStr, opts.retailer ? { retailer: opts.retailer } : undefined)
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2))
    return
  }
  console.log(formatHistory(result, opts.days))
}

async function cmdDeals(opts: { limit: number; sort: string; json: boolean }) {
  const client = getClient()
  const result = await client.getDeals({ limit: opts.limit, sort: opts.sort as any })
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2))
    return
  }
  console.log(formatDeals(result))
}

async function cmdMonitor(identifier: string, opts: { schedule: string; json: boolean }) {
  const client = getClient()
  const result = await client.scheduleProductMonitoring(identifier, opts.schedule as any)
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2))
    return
  }
  console.log(`Monitoring scheduled (${opts.schedule}) for: ${identifier}`)
}

async function cmdUnmonitor(identifier: string, opts: { json: boolean }) {
  const client = getClient()
  const result = await client.removeProductFromSchedule(identifier)
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2))
    return
  }
  console.log(`Monitoring removed for: ${identifier}`)
}

async function cmdMonitored(opts: { json: boolean }) {
  const client = getClient()
  const result = await client.getScheduledProducts()
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2))
    return
  }
  if (!result.data?.length) {
    console.log("No products being monitored.")
    return
  }
  console.log(`Monitoring ${result.data.length} product${result.data.length === 1 ? "" : "s"}:\n`)
  const rows = result.data.map((p: any) => [
    p.identifier || p.id || "—",
    p.name || p.title || "—",
    p.schedule || "—",
  ])
  console.log(formatTable(["Identifier", "Product", "Schedule"], rows))
}

async function cmdUsage(opts: { json: boolean }) {
  const client = getClient()
  const result = await client.getUsage()
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2))
    return
  }
  console.log(formatUsage(result))
}

function cmdConfigSetKey(key: string) {
  if (!key) {
    console.error("Usage: shopsavvy config set-key YOUR_API_KEY")
    process.exit(1)
  }
  const config = loadConfig()
  config.apiKey = key
  saveConfig(config)
  const masked = key.slice(0, 10) + "..." + key.slice(-4)
  console.log(`API key saved: ${masked}`)
  console.log(`Stored in: ~/.config/shopsavvy/config.json`)
}

function cmdConfigShow() {
  const config = loadConfig()
  const envKey = process.env.SHOPSAVVY_API_KEY
  console.log("Configuration:")
  console.log("")
  if (config.apiKey) {
    const masked = config.apiKey.slice(0, 10) + "..." + config.apiKey.slice(-4)
    console.log(`  Saved key:  ${masked}`)
  } else {
    console.log("  Saved key:  (none)")
  }
  if (envKey) {
    const masked = envKey.slice(0, 10) + "..." + envKey.slice(-4)
    console.log(`  Env key:    ${masked} (SHOPSAVVY_API_KEY)`)
  }
  console.log(`  Config dir: ~/.config/shopsavvy/`)
}

function cmdConfigClear() {
  const config = loadConfig()
  delete config.apiKey
  saveConfig(config)
  console.log("API key removed.")
}

async function main() {
  const args = process.argv.slice(2)

  if (args.length === 0 || args[0] === "help" || args[0] === "--help" || args[0] === "-h") {
    console.log(HELP)
    process.exit(0)
  }

  if (args[0] === "version" || args[0] === "--version" || args[0] === "-v") {
    console.log(`shopsavvy ${VERSION}`)
    process.exit(0)
  }

  const command = args[0]
  const restArgs = args.slice(1)

  // Parse common flags
  const hasJson = restArgs.includes("--json")
  const filteredArgs = restArgs.filter(a => a !== "--json" && a !== "--no-color")

  // Extract flag values
  function getFlagValue(flags: string[], names: string[]): string | undefined {
    for (let i = 0; i < flags.length; i++) {
      for (const name of names) {
        if (flags[i] === name && i + 1 < flags.length) return flags[i + 1]
        if (flags[i].startsWith(name + "=")) return flags[i].split("=")[1]
      }
    }
    return undefined
  }

  const limit = parseInt(getFlagValue(filteredArgs, ["--limit", "-l"]) || "10", 10)
  const retailer = getFlagValue(filteredArgs, ["--retailer", "-r"])
  const days = parseInt(getFlagValue(filteredArgs, ["--days", "-d"]) || "30", 10)
  const schedule = getFlagValue(filteredArgs, ["--schedule", "-s"]) || "daily"
  const sort = getFlagValue(filteredArgs, ["--sort"]) || "hot"

  // Get positional args (not flags)
  const positional: string[] = []
  let skipNext = false
  for (let i = 0; i < filteredArgs.length; i++) {
    if (skipNext) { skipNext = false; continue }
    if (filteredArgs[i].startsWith("-")) {
      if (!filteredArgs[i].includes("=")) skipNext = true
      continue
    }
    positional.push(filteredArgs[i])
  }

  try {
    switch (command) {
      case "search":
      case "s": {
        const query = positional.join(" ")
        if (!query) {
          console.error("Usage: shopsavvy search <query>")
          process.exit(1)
        }
        await cmdSearch(query, { limit, json: hasJson })
        break
      }
      case "price":
      case "p": {
        if (!positional[0]) {
          console.error("Usage: shopsavvy price <identifier>")
          process.exit(1)
        }
        await cmdPrice(positional[0], { retailer, json: hasJson })
        break
      }
      case "history":
      case "h": {
        if (!positional[0]) {
          console.error("Usage: shopsavvy history <identifier>")
          process.exit(1)
        }
        await cmdHistory(positional[0], { days, retailer, json: hasJson })
        break
      }
      case "deals":
      case "d": {
        await cmdDeals({ limit, sort, json: hasJson })
        break
      }
      case "monitor": {
        if (!positional[0]) {
          console.error("Usage: shopsavvy monitor <identifier>")
          process.exit(1)
        }
        await cmdMonitor(positional[0], { schedule, json: hasJson })
        break
      }
      case "unmonitor": {
        if (!positional[0]) {
          console.error("Usage: shopsavvy unmonitor <identifier>")
          process.exit(1)
        }
        await cmdUnmonitor(positional[0], { json: hasJson })
        break
      }
      case "monitored": {
        await cmdMonitored({ json: hasJson })
        break
      }
      case "usage":
      case "u": {
        await cmdUsage({ json: hasJson })
        break
      }
      case "config": {
        const sub = positional[0]
        if (sub === "set-key") {
          cmdConfigSetKey(positional[1])
        } else if (sub === "show") {
          cmdConfigShow()
        } else if (sub === "clear") {
          cmdConfigClear()
        } else {
          console.error("Usage: shopsavvy config <set-key|show|clear>")
          process.exit(1)
        }
        break
      }
      default:
        console.error(`Unknown command: ${command}`)
        console.error("Run 'shopsavvy help' for usage.")
        process.exit(1)
    }
  } catch (err: any) {
    if (err.response?.status === 401 || err.message?.includes("auth")) {
      console.error("Authentication failed. Check your API key.")
      console.error("  shopsavvy config set-key YOUR_KEY")
      process.exit(1)
    }
    if (err.response?.status === 429) {
      console.error("Rate limited. Please wait a moment and try again.")
      process.exit(1)
    }
    console.error(`Error: ${err.message || err}`)
    process.exit(1)
  }
}

main()
