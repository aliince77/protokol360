export function formatPhoneNumber(phone: string | null | undefined): string {
  const value = phone?.trim();
  if (!value) {
    return "";
  }

  const digits = value.replace(/\D/g, "");
  let nationalNumber: string;

  if (digits.length === 10 && !digits.startsWith("0")) {
    nationalNumber = digits;
  } else if (digits.length === 11 && digits.startsWith("0") && !digits.startsWith("00")) {
    nationalNumber = digits.slice(1);
  } else if (digits.length === 12 && digits.startsWith("90")) {
    nationalNumber = digits.slice(2);
  } else if (digits.length === 14 && digits.startsWith("0090")) {
    nationalNumber = digits.slice(4);
  } else {
    return value;
  }

  return `0 (${nationalNumber.slice(0, 3)}) ${nationalNumber.slice(3, 6)} ${nationalNumber.slice(6, 8)} ${nationalNumber.slice(8, 10)}`;
}

export function formatPhoneInput(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0090")) {
    digits = digits.slice(4);
  } else if (digits.startsWith("90") && digits.length > 10) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  digits = digits.slice(0, 10);
  if (!digits) return "";
  if (digits.length <= 3) {
    return `0 (${digits}`;
  }
  if (digits.length <= 6) {
    return `0 (${digits.slice(0, 3)}) ${digits.slice(3)}`;
  }
  if (digits.length <= 8) {
    return `0 (${digits.slice(0, 3)}) ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  return `0 (${digits.slice(0, 3)}) ${digits.slice(3, 6)} ${digits.slice(6, 8)} ${digits.slice(8, 10)}`;
}
