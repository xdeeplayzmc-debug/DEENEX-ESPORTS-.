import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  OFFICIAL_INSTAGRAM_SUPPORT_URL,
  SUPPORT_BUTTON_LABELS,
  getSupportAnchorProps,
} from '../src/utils/supportLink';

const EXPECTED_INSTAGRAM_URL =
  'https://www.instagram.com/deenex.esports?lqvp=YXNsOGR2NmZxdXV6';

test('1. Official Instagram support URL matches exact provided link', () => {
  assert.equal(OFFICIAL_INSTAGRAM_SUPPORT_URL, EXPECTED_INSTAGRAM_URL);
  assert.equal(OFFICIAL_INSTAGRAM_SUPPORT_URL.startsWith('https://www.instagram.com/'), true);
});

test('2. Every Support label resolves to official HTTPS Instagram anchor for Android & Desktop', () => {
  assert.deepEqual(SUPPORT_BUTTON_LABELS, [
    'Support',
    'Customer Support',
    'Contact Support',
    'Get Help',
    'Help & Support',
    'Contact Us',
  ]);

  for (const label of SUPPORT_BUTTON_LABELS) {
    const attrs = getSupportAnchorProps(label);
    assert.equal(attrs.href, EXPECTED_INSTAGRAM_URL);
    assert.equal(attrs.target, '_blank');
    assert.equal(attrs.rel, 'noopener noreferrer');
    assert.ok(attrs['aria-label'].includes(label));
  }
});

test('3. Navigation, Footer, Home, Profile, Settings, Tournament, Lobby, and Guidelines render Support buttons pointing to SupportButton / getSupportAnchorProps without broken redirects', () => {
  const root = process.cwd();
  const componentChecks: Array<{ file: string; expectedTokens: string[] }> = [
    {
      file: 'src/components/SupportButton.tsx',
      expectedTokens: ['getSupportAnchorProps', '<a'],
    },
    {
      file: 'src/App.tsx',
      expectedTokens: ['getSupportAnchorProps(\'Support\')', 'label="Support"', 'label="Contact Us"', 'Admin Panel'],
    },
    {
      file: 'src/components/HomeView.tsx',
      expectedTokens: ['label="Support"', 'label="Contact Support"'],
    },
    {
      file: 'src/components/ProfileView.tsx',
      expectedTokens: ['label="Support"', 'label="Customer Support"', 'label="Contact Us"'],
    },
    {
      file: 'src/components/NotificationsDrawer.tsx',
      expectedTokens: ['label="Contact Support"'],
    },
    {
      file: 'src/components/RegisterView.tsx',
      expectedTokens: ['label="Help & Support"'],
    },
    {
      file: 'src/components/MatchLobbyView.tsx',
      expectedTokens: ['label="Support"', 'label="Contact Support"'],
    },
    {
      file: 'src/components/BeginnerGuidelinesView.tsx',
      expectedTokens: ['label="Help & Support"', 'label="Contact Us"'],
    },
  ];

  for (const check of componentChecks) {
    const fullPath = path.join(root, check.file);
    const content = fs.readFileSync(fullPath, 'utf8');
    for (const token of check.expectedTokens) {
      assert.ok(
        content.includes(token),
        `Expected ${check.file} to include ${token}`,
      );
    }
    assert.equal(
      content.includes('window.open('),
      false,
      `${check.file} must not use window.open`,
    );
    assert.equal(
      content.includes('instagram://'),
      false,
      `${check.file} must use official HTTPS link so Android falls back to browser cleanly`,
    );
  }
});
