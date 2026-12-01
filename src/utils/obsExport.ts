import type { ObsPresetConfig } from './assetUrl';

export function isPrivatePreviewHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase();
  return (
    lower.endsWith('.run.app') ||
    lower.startsWith('ais-dev-') ||
    lower.startsWith('ais-pre-')
  );
}

export function buildPersonalizedObsHtml(baseHtml: string, preset: ObsPresetConfig): string {
  const safePayload = JSON.stringify({
    obs: preset.obs !== false,
    map: Boolean(preset.map),
    channel: (preset.channel ?? '').trim().replace(/^#+/, '').toLowerCase(),
  }).replace(/<\/script/gi, '<\\/script');

  const presetTag = `    <script>window.__OBS_PRESET__ = ${safePayload};</script>\n  </head>`;
  if (baseHtml.includes('</head>')) {
    return baseHtml.replace('</head>', () => presetTag);
  }
  return `<script>window.__OBS_PRESET__ = ${safePayload};</script>\n${baseHtml}`;
}
