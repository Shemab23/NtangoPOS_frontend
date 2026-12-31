// Copy for the public partner directory: the home band, /partners and
// /partners/[slug]. Data comes from src/api/partners.ts (public endpoints).

export const partnersContent = {
  eyebrow: "Partner shops",
  title: "See what partner shops near you actually stock.",
  subtitle:
    "Every price here is the shop's own till price. Check what is on the shelf at each branch and whether the shop takes online orders before you travel.",
  homeBand: {
    eyebrow: "Partner shops",
    title: "Looking for something specific?",
    body: "Browse partner shops, compare real shelf prices, filter by branch, and see which shops accept online orders before you leave home.",
    cta: "Browse partner shops",
    secondary: "Search what you need",
    empty: "No partner shops are listed yet. Check back soon.",
    loading: "Loading partner shops.",
  },
  search: {
    label: "What are you looking for?",
    placeholder: "Search a shop, product or category — e.g. flour",
    submit: "Search",
    clear: "Clear",
    hintsLabel: "Try:",
  },
  filters: {
    onlineOnly: "Accepts online orders",
    allBranches: "All branches",
  },
  list: {
    all: (count: number) => `${count} partner ${count === 1 ? "shop" : "shops"}`,
    forQuery: (query: string, count: number) =>
      `${count} ${count === 1 ? "shop matches" : "shops match"} “${query}”`,
    loading: "Loading partner shops.",
  },
  card: {
    onlineOpen: "Online orders open",
    onlineClosed: "In-shop only",
    branches: (count: number) => `${count} ${count === 1 ? "branch" : "branches"}`,
    products: (count: number) => `${count} ${count === 1 ? "product" : "products"}`,
    viewShop: "View shop & prices",
    matchingLabel: "Found here:",
    noBranches: "No open branch listed",
    noLocation: "Rwanda",
  },
  detail: {
    back: "All partner shops",
    onlineOpen: "Accepts online orders",
    onlineClosed: "Online orders not open yet",
    onlineOpenNote:
      "This shop takes orders online. Send what you need on WhatsApp or call, and the shop will confirm price and pickup.",
    onlineClosedNote:
      "This shop does not take online orders yet. You can still visit or call the shop to check stock.",
    orderWhatsapp: "Order on WhatsApp",
    callShop: "Call the shop",
    branchTitle: "Shop by branch",
    branchHint: "Pick a branch to see only what is in stock there.",
    categoryTitle: "Category",
    searchLabel: "Search in this shop",
    searchPlaceholder: "e.g. flour, milk, soap",
    allCategories: "All categories",
    productTitle: "What they stock",
    priceLabel: "Shelf price",
    perUnit: (unit: string) => `per ${unit}`,
    inStock: "In stock",
    outOfStock: "Out of stock",
    outOfStockHere: "Out of stock at this branch",
    inStockHere: "In stock at this branch",
    inStockSomewhere: "In stock at another branch",
    filterNote: (branch: string) => `Showing only what is in stock at ${branch}.`,
    noProducts: "No products match these filters.",
    noProductsHint: "Try another category, another branch or a shorter search.",
    resultsAll: (count: number) => `${count} ${count === 1 ? "product" : "products"}`,
    resultsBranch: (count: number, branch: string) =>
      `${count} in stock at ${branch}`,
    emptyShop: "This shop has not published its product list yet.",
    noPhone: "No phone number published — ask at the counter.",
    stockAtBranch: (quantity: string, unit: string) => `${quantity} ${unit} on the shelf`,
    askOnWhatsapp: "Ask to order",
    updatedNote: "Prices come straight from the shop's till.",
  },
  offline: {
    title: "Showing the last copy saved on this device",
    body: "Prices and stock can change. Reconnect to refresh before you travel.",
    noCache: "Nothing is saved for this page yet. Connect to the internet to browse partner shops.",
    retry: "Try again",
    backHome: "Back to home",
  },
  errors: {
    listTitle: "We could not load partner shops",
    listBody: "The directory is not reachable right now. Please try again.",
    notFoundTitle: "Partner shop not found",
    notFoundBody: "This shop is not listed in the partner directory, or it was unlisted.",
    retry: "Try again",
  },
  searchHints: ["flour", "cooking oil", "soap", "milk", "rice", "sugar"],
  whatsappOrderMessage: (shopName: string, productName?: string) =>
    productName
      ? `Hi ${shopName}, I would like to order ${productName}. Is it in stock?`
      : `Hi ${shopName}, I would like to place an order.`,
} as const;
