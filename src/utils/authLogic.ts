export function normalizeIndianPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  let tenDigits = digits;
  if (digits.length === 14 && digits.startsWith('0091')) {
    tenDigits = digits.slice(4);
  } else if (digits.length === 13 && digits.startsWith('910')) {
    tenDigits = digits.slice(3);
  } else if (digits.length === 12 && digits.startsWith('91')) {
    tenDigits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    tenDigits = digits.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(tenDigits)) {
    return null;
  }
  return tenDigits;
}

export function normalizeClientId(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 20);
}

export function normalizeEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  if (!email || email.length > 120) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return null;
  }
  return email;
}

export function deriveNameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? '';
  const cleaned = local
    .replace(/[._-]+/g, ' ')
    .replace(/[^a-zA-Z\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
  return cleaned.length >= 2 ? cleaned : 'Brahmastra Client';
}

export function maskMobileNumber(phone: string): string {
  const norm = normalizeIndianPhone(phone);
  if (!norm) return phone;
  return `${norm.slice(0, 2)}XXXXXX${norm.slice(-2)}`;
}

export function buildClientInviteLink(
  baseOrigin: string,
  options?: { clientId?: string; blockId?: string; installPrompt?: boolean },
): string {
  try {
    const url = new URL(baseOrigin || 'https://brahmastra.app');
    url.pathname = '/';
    url.searchParams.set('tab', 'calls');
    if (options?.installPrompt !== false) {
      url.searchParams.set('install', '1');
    }
    if (options?.blockId && options.blockId !== 'all') {
      url.searchParams.set('block', options.blockId);
    }
    if (options?.clientId) {
      url.searchParams.set('clientId', normalizeClientId(options.clientId));
    }
    return url.toString();
  } catch {
    return baseOrigin;
  }
}
