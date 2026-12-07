import type { ContactFieldItem, ProfileData } from '../types/portfolio';

const LEGACY_DEFAULT_LABEL_RE = /^(primary|alternate|additional)\s+(phone|email)$/i;

export function formatContactLabel(label?: string, index = 0): string {
  const trimmed = (label || '').trim();
  if (!trimmed) {
    return index === 0 ? 'Primary' : 'Alternate';
  }
  const match = trimmed.match(LEGACY_DEFAULT_LABEL_RE);
  if (match) {
    const word = match[1];
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  }
  return trimmed;
}

function normalizeLabel(item: ContactFieldItem, index: number): ContactFieldItem {
  return {
    ...item,
    label: formatContactLabel(item.label, index),
  };
}

export function promoteContactToPrimary(
  items: ContactFieldItem[],
  idx: number
): ContactFieldItem[] {
  if (idx <= 0 || idx >= items.length) return items;
  const picked = items[idx];
  const promotedLabel = /^(alternate|additional)(\s+(phone|email))?$/i.test(picked.label.trim())
    ? 'Primary'
    : formatContactLabel(picked.label, 0);
  const rest = items
    .filter((_, i) => i !== idx)
    .map((item, i) =>
      i === 0 && /^primary(\s+(phone|email))?$/i.test(item.label.trim())
        ? { ...item, label: 'Alternate' }
        : normalizeLabel(item, i + 1)
    );
  return [{ ...picked, label: promotedLabel }, ...rest];
}

export function getNormalizedPhones(profile: ProfileData): ContactFieldItem[] {
  if (Array.isArray(profile.phones)) {
    return profile.phones.map((item, idx) => normalizeLabel(item, idx));
  }
  const list: ContactFieldItem[] = [];
  if (profile.phone && profile.phone.trim() !== '') {
    list.push({ id: 'phone-primary', label: 'Primary', value: profile.phone });
  }
  if (profile.alternatePhone && profile.alternatePhone.trim() !== '') {
    list.push({ id: 'phone-alternate', label: 'Alternate', value: profile.alternatePhone });
  }
  return list;
}

export function getNormalizedEmails(profile: ProfileData): ContactFieldItem[] {
  if (Array.isArray(profile.emails)) {
    return profile.emails.map((item, idx) => normalizeLabel(item, idx));
  }
  const list: ContactFieldItem[] = [];
  if (profile.email && profile.email.trim() !== '') {
    list.push({ id: 'email-primary', label: 'Primary', value: profile.email });
  }
  if (profile.alternateEmail && profile.alternateEmail.trim() !== '') {
    list.push({ id: 'email-alternate', label: 'Alternate', value: profile.alternateEmail });
  }
  return list;
}

export function getNormalizedCustomFields(profile: ProfileData): ContactFieldItem[] {
  if (!Array.isArray(profile.customFields)) return [];
  return profile.customFields;
}

export function syncProfileContacts(
  profile: ProfileData,
  nextPhones: ContactFieldItem[],
  nextEmails: ContactFieldItem[],
  nextCustomFields?: ContactFieldItem[]
): ProfileData {
  const filledPhones = nextPhones.filter((item) => item.value.trim() !== '');
  const filledEmails = nextEmails.filter((item) => item.value.trim() !== '');
  return {
    ...profile,
    phones: nextPhones,
    emails: nextEmails,
    customFields: nextCustomFields ?? profile.customFields ?? [],
    phone: filledPhones[0]?.value.trim() || '',
    alternatePhone: filledPhones[1]?.value.trim() || '',
    email: filledEmails[0]?.value.trim() || '',
    alternateEmail: filledEmails[1]?.value.trim() || '',
  };
}
