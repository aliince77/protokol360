export function normalizeTurkishTitle(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("tr-TR")
    .split(/([\s'-]+)/)
    .map((part) =>
      /^[\s'-]+$/.test(part)
        ? part
        : part.charAt(0).toLocaleUpperCase("tr-TR") + part.slice(1)
    )
    .join("");
}

export function normalizeTurkishUpper(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLocaleUpperCase("tr-TR");
}
