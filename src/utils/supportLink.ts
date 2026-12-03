export const OFFICIAL_INSTAGRAM_SUPPORT_URL =
  'https://www.instagram.com/deenex.esports?lqvp=YXNsOGR2NmZxdXV6';

export type SupportButtonLabel =
  | 'Support'
  | 'Customer Support'
  | 'Contact Support'
  | 'Get Help'
  | 'Help & Support'
  | 'Contact Us';

export const SUPPORT_BUTTON_LABELS: readonly SupportButtonLabel[] = [
  'Support',
  'Customer Support',
  'Contact Support',
  'Get Help',
  'Help & Support',
  'Contact Us',
] as const;

export interface SupportAnchorAttributes {
  href: string;
  target: '_blank';
  rel: 'noopener noreferrer';
  'aria-label': string;
  'data-support-link': 'official-instagram';
}

/**
 * Returns anchor attributes that always point directly to the official
 * DeeNex Esports Instagram URL. Standard HTTPS target="_blank" links
 * trigger Android App Links to open the Instagram app if installed and
 * cleanly fall back to the mobile or desktop browser otherwise.
 */
export function getSupportAnchorProps(label: SupportButtonLabel): SupportAnchorAttributes {
  return {
    href: OFFICIAL_INSTAGRAM_SUPPORT_URL,
    target: '_blank',
    rel: 'noopener noreferrer',
    'aria-label': `${label} — Open official DeeNex Esports Instagram`,
    'data-support-link': 'official-instagram',
  };
}
