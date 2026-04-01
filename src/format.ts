const BOLD = "\x1b[1m"
const DIM = "\x1b[2m"
const GREEN = "\x1b[32m"
const YELLOW = "\x1b[33m"
const CYAN = "\x1b[36m"
const RED = "\x1b[31m"
const RESET = "\x1b[0m"

export function formatProduct(product: any): string {
  const lines: string[] = []
  const name = product.name || product.title || "Unknown Product"
  lines.push(`${BOLD}${name}${RESET}`)

  if (product.brand) lines.push(`  ${DIM}Brand:${RESET} ${product.brand}`)
  if (product.category) lines.push(`  ${DIM}Category:${RESET} ${product.category}`)
  if (product.upc || product.barcode) lines.push(`  ${DIM}Barcode:${RESET} ${product.upc || product.barcode}`)
  if (product.asin) lines.push(`  ${DIM}ASIN:${RESET} ${product.asin}`)
  if (product.rating) {
    const stars = "★".repeat(Math.round(product.rating)) + "☆".repeat(5 - Math.round(product.rating))
    lines.push(`  ${DIM}Rating:${RESET} ${stars} (${product.rating})`)
  }
  if (product.lowest_price != null || product.price != null) {
    const price = product.lowest_price ?? product.price
    lines.push(`  ${GREEN}$${Number(price).toFixed(2)}${RESET}`)
  }
  if (product.url || product.shopsavvy_url) {
    lines.push(`  ${DIM}${product.url || product.shopsavvy_url}${RESET}`)
  }

  return lines.join("\n")
}

export function formatOffers(result: any): string {
  const lines: string[] = []
  const product = result.data?.[0] || result.data || {}
  const offers = product.offers || product.data || []

  if (product.name || product.title) {
    lines.push(`${BOLD}${product.name || product.title}${RESET}`)
    lines.push("")
  }

  if (!offers.length) {
    lines.push("No offers found.")
    return lines.join("\n")
  }

  // Sort by price
  const sorted = [...offers].sort((a: any, b: any) => {
    const pa = parseFloat(a.price ?? a.price_retailer ?? Infinity)
    const pb = parseFloat(b.price ?? b.price_retailer ?? Infinity)
    return pa - pb
  })

  const rows = sorted.map((offer: any, i: number) => {
    const price = offer.price ?? offer.price_retailer
    const retailer = offer.retailer || offer.store || offer.merchant || "Unknown"
    const condition = offer.condition || ""
    const availability = offer.availability || offer.in_stock ? "In Stock" : ""
    const prefix = i === 0 ? `${GREEN}` : ""
    const suffix = i === 0 ? `${RESET}` : ""
    return [
      `${prefix}$${Number(price).toFixed(2)}${suffix}`,
      retailer,
      condition,
      availability,
    ]
  })

  lines.push(formatTable(["Price", "Retailer", "Condition", "Availability"], rows))
  lines.push("")
  lines.push(`${DIM}${sorted.length} offer${sorted.length === 1 ? "" : "s"} found${RESET}`)

  return lines.join("\n")
}

export function formatHistory(result: any, days: number): string {
  const lines: string[] = []
  const product = result.data?.[0] || result.data || {}
  const history = product.history || product.price_history || product.data || []

  if (product.name || product.title) {
    lines.push(`${BOLD}${product.name || product.title}${RESET}`)
    lines.push(`${DIM}Price history (last ${days} days)${RESET}`)
    lines.push("")
  }

  if (!history.length) {
    lines.push("No price history available.")
    return lines.join("\n")
  }

  // Find min/max for sparkline
  const prices = history.map((h: any) => parseFloat(h.price ?? h.price_retailer ?? h.min_price ?? 0)).filter((p: number) => p > 0)
  const minPrice = Math.min(...prices)
  const maxPrice = Math.max(...prices)
  const avgPrice = prices.reduce((a: number, b: number) => a + b, 0) / prices.length

  lines.push(`  ${GREEN}Low:${RESET}  $${minPrice.toFixed(2)}`)
  lines.push(`  ${RED}High:${RESET} $${maxPrice.toFixed(2)}`)
  lines.push(`  ${CYAN}Avg:${RESET}  $${avgPrice.toFixed(2)}`)
  lines.push("")

  // Show recent data points as table
  const recent = history.slice(-15)
  const rows = recent.map((h: any) => {
    const price = parseFloat(h.price ?? h.price_retailer ?? h.min_price ?? 0)
    const date = h.date || h.timestamp || ""
    const retailer = h.retailer || ""
    const isMin = price === minPrice
    const prefix = isMin ? GREEN : ""
    const suffix = isMin ? RESET : ""
    return [`${prefix}$${price.toFixed(2)}${suffix}`, date, retailer]
  })

  lines.push(formatTable(["Price", "Date", "Retailer"], rows))

  return lines.join("\n")
}

export function formatDeals(result: any): string {
  const lines: string[] = []
  const deals = result.data || []

  if (!deals.length) {
    lines.push("No deals found.")
    return lines.join("\n")
  }

  lines.push(`${BOLD}Current Deals${RESET}`)
  lines.push("")

  for (const deal of deals) {
    const title = deal.title || deal.name || "Untitled Deal"
    const grade = deal.grade ? ` ${gradeColor(deal.grade)}[${deal.grade}]${RESET}` : ""
    const votes = deal.votes != null ? ` ${DIM}(${deal.votes > 0 ? "+" : ""}${deal.votes})${RESET}` : ""
    lines.push(`  ${BOLD}${title}${RESET}${grade}${votes}`)
    if (deal.description) {
      const desc = deal.description.length > 100 ? deal.description.slice(0, 100) + "..." : deal.description
      lines.push(`  ${DIM}${desc}${RESET}`)
    }
    if (deal.url || deal.path) {
      const url = deal.url || `https://shopsavvy.com${deal.path}`
      lines.push(`  ${CYAN}${url}${RESET}`)
    }
    lines.push("")
  }

  return lines.join("\n")
}

function gradeColor(grade: string): string {
  if (grade.startsWith("A")) return GREEN
  if (grade.startsWith("B")) return YELLOW
  return RED
}

export function formatUsage(result: any): string {
  const lines: string[] = []
  const period = result.data?.current_period || result.data || {}

  lines.push(`${BOLD}API Usage${RESET}`)
  lines.push("")

  const used = period.credits_used ?? 0
  const limit = period.credits_limit ?? 0
  const remaining = Math.max(0, limit - used)
  const pct = limit > 0 ? Math.round((used / limit) * 100) : 0

  // Progress bar
  const barWidth = 30
  const filled = Math.round((pct / 100) * barWidth)
  const bar = "█".repeat(filled) + "░".repeat(barWidth - filled)
  const barColor = pct > 90 ? RED : pct > 70 ? YELLOW : GREEN

  lines.push(`  ${barColor}${bar}${RESET} ${pct}%`)
  lines.push(`  ${used.toLocaleString()} / ${limit.toLocaleString()} used`)
  lines.push(`  ${GREEN}${remaining.toLocaleString()}${RESET} remaining`)

  if (period.start_date || period.end_date) {
    lines.push("")
    lines.push(`  ${DIM}Period: ${period.start_date || "?"} to ${period.end_date || "?"}${RESET}`)
  }

  return lines.join("\n")
}

export function formatTable(headers: string[], rows: string[][]): string {
  if (!rows.length) return ""

  // Calculate column widths (strip ANSI for measurement)
  const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "")

  const colWidths = headers.map((h, i) => {
    const dataMax = rows.reduce((max, row) => Math.max(max, stripAnsi(row[i] || "").length), 0)
    return Math.max(stripAnsi(h).length, dataMax)
  })

  const lines: string[] = []

  // Header
  const headerLine = headers.map((h, i) => h.padEnd(colWidths[i])).join("  ")
  lines.push(`  ${DIM}${headerLine}${RESET}`)
  lines.push(`  ${DIM}${colWidths.map(w => "─".repeat(w)).join("  ")}${RESET}`)

  // Rows
  for (const row of rows) {
    const cells = row.map((cell, i) => {
      const visible = stripAnsi(cell || "")
      const padding = colWidths[i] - visible.length
      return (cell || "") + " ".repeat(Math.max(0, padding))
    })
    lines.push(`  ${cells.join("  ")}`)
  }

  return lines.join("\n")
}
