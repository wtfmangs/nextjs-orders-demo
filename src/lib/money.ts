const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const usdShort = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });

/** 123456 cents -> "$1,234.56". We keep money as integer cents everywhere and format only for display. */
export const formatCents = (cents: number) => usd.format(cents / 100);
export const formatCentsShort = (cents: number) => usdShort.format(cents / 100);
