export interface ObsPresetConfig {
  obs?: boolean;
  map?: boolean;
  channel?: string;
}

export interface EmbeddedAssetsWindow extends Window {
  __EMBEDDED_ASSETS__?: Record<string, string>;
  __IS_STANDALONE_HTML__?: boolean;
  __OBS_PRESET__?: ObsPresetConfig;
}

export function resolveAssetUrl(assetPath: string): string {
  if (typeof window !== 'undefined') {
    const embedded = (window as EmbeddedAssetsWindow).__EMBEDDED_ASSETS__?.[assetPath];
    if (embedded) return embedded;
  }
  return assetPath;
}

export function isStandaloneHtmlRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.protocol === 'file:' ||
    Boolean((window as EmbeddedAssetsWindow).__IS_STANDALONE_HTML__)
  );
}

export function getObsPreset(): ObsPresetConfig {
  if (typeof window === 'undefined') return {};
  return (window as EmbeddedAssetsWindow).__OBS_PRESET__ ?? {};
}
