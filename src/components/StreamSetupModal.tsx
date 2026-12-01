import { useEffect, useState } from 'react';
import { AlertTriangle, Bot, Check, Copy, Download, EyeOff, Link2, MonitorPlay, Radio, Unplug, X } from 'lucide-react';
import { isStandaloneHtmlRuntime } from '../utils/assetUrl';
import { buildPersonalizedObsHtml, isPrivatePreviewHost } from '../utils/obsExport';
import { normalizeTwitchChannel, type TwitchConnectionStatus } from '../utils/twitchIrc';

interface StreamSetupModalProps {
  isOpen: boolean;
  twitchChannel: string;
  twitchStatus: TwitchConnectionStatus;
  twitchError: string | null;
  autoHideSidebar: boolean;
  onClose: () => void;
  onConnectTwitch: (channel: string) => void;
  onDisconnectTwitch: () => void;
  onToggleAutoHideSidebar: () => void;
  onEnterStreamMode: () => void;
}

export function StreamSetupModal({
  isOpen,
  twitchChannel,
  twitchStatus,
  twitchError,
  autoHideSidebar,
  onClose,
  onConnectTwitch,
  onDisconnectTwitch,
  onToggleAutoHideSidebar,
  onEnterStreamMode,
}: StreamSetupModalProps) {
  const [channelInput, setChannelInput] = useState(twitchChannel);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedBotMsg, setCopiedBotMsg] = useState(false);
  const [obsMapOnly, setObsMapOnly] = useState(false);
  const [downloadingObs, setDownloadingObs] = useState(false);
  const [obsDownloadMsg, setObsDownloadMsg] = useState<string | null>(null);

  const botWelcomeTemplate =
    '¡Inicia el Rey de la Colina PvP! Para entrar escribe !pvp <clase> <elemento> (ej: !pvp yopuka multi · elementos: multi, fuego, agua, tierra, aire). ¡10 victorias seguidas = título único!';

  useEffect(() => {
    setChannelInput(twitchChannel);
  }, [twitchChannel]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const cleanChannel = normalizeTwitchChannel(channelInput || twitchChannel);
  const isStandalone = isStandaloneHtmlRuntime();
  const isPreviewUrl =
    typeof window !== 'undefined' && isPrivatePreviewHost(window.location.hostname);
  const baseOrigin =
    typeof window !== 'undefined'
      ? window.location.protocol === 'file:'
        ? window.location.href.split('?')[0].split('#')[0]
        : window.location.origin + window.location.pathname
      : '';
  const obsUrl = cleanChannel ? `${baseOrigin}?obs=1&channel=${encodeURIComponent(cleanChannel)}` : `${baseOrigin}?obs=1`;

  const handleCopyObsUrl = async () => {
    try {
      await navigator.clipboard.writeText(obsUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleDownloadObsHtml = async () => {
    if (downloadingObs) return;
    setDownloadingObs(true);
    setObsDownloadMsg(null);
    try {
      const response = await fetch('/colina-del-krosmoz-demo.html');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const baseHtml = await response.text();
      if (!baseHtml.includes('__IS_STANDALONE_HTML__')) {
        throw new Error('Invalid standalone payload');
      }
      const personalizedHtml = buildPersonalizedObsHtml(baseHtml, {
        obs: true,
        map: obsMapOnly,
        channel: cleanChannel,
      });

      const blob = new Blob([personalizedHtml], { type: 'text/html;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = 'colina-del-krosmoz-obs.html';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);

      setObsDownloadMsg(
        cleanChannel
          ? `Descargado colina-del-krosmoz-obs.html listo para #${cleanChannel}. En OBS marca "Archivo local" y selecciónalo.`
          : 'Descargado colina-del-krosmoz-obs.html. En OBS marca "Archivo local" y selecciónalo.',
      );
    } catch {
      setObsDownloadMsg('No se pudo generar el archivo OBS. Intenta nuevamente.');
    } finally {
      setDownloadingObs(false);
    }
  };

  const handleConnectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!channelInput.trim()) return;
    onConnectTwitch(channelInput);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stream-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-700 bg-[#121822] p-4 text-slate-100 shadow-2xl sm:p-5">
        <div className="flex items-center justify-between border-b border-slate-700/70 pb-3">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-purple-400" />
            <h2 id="stream-modal-title" className="font-display text-base font-bold text-amber-200">
              Integración Twitch & Modo OBS
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar configuración de stream"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-4 text-xs">
          {/* Live Twitch IRC Reader */}
          <div className="rounded-lg border border-purple-500/35 bg-[#171F2C] p-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-purple-200">1. Leer chat de Twitch en directo</span>
              <span
                className={`font-mono-num rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                  twitchStatus === 'connected'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : twitchStatus === 'connecting'
                      ? 'bg-amber-500/20 text-amber-300'
                      : twitchStatus === 'error'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-slate-700 text-slate-300'
                }`}
              >
                {twitchStatus === 'connected'
                  ? `Conectado: #${twitchChannel}`
                  : twitchStatus === 'connecting'
                    ? 'Conectando...'
                    : twitchStatus === 'error'
                      ? 'Error'
                      : 'Desconectado'}
              </span>
            </div>
            <p className="mt-1 text-slate-400">
              Conecta tu canal sin claves ni API keys: los mensajes{' '}
              <code className="text-amber-300">!pvp &lt;clase&gt; &lt;elemento&gt;</code> del chat entrarán automáticamente a la cola.
            </p>

            <form onSubmit={handleConnectSubmit} className="mt-2.5 flex items-center gap-2">
              <input
                type="text"
                value={channelInput}
                onChange={(e) => setChannelInput(e.target.value)}
                aria-label="Nombre del canal de Twitch"
                placeholder="tu_canal_de_twitch"
                className="min-w-0 flex-1 rounded-md border border-slate-600 bg-[#0D1218] px-2.5 py-1.5 text-xs text-slate-100 focus:border-purple-400 focus:outline-none"
              />
              {twitchStatus === 'connected' ? (
                <button
                  type="button"
                  onClick={onDisconnectTwitch}
                  className="flex items-center gap-1 rounded-md border border-rose-500/60 bg-rose-500/15 px-3 py-1.5 font-semibold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                >
                  <Unplug className="h-3.5 w-3.5" />
                  <span>Desconectar</span>
                </button>
              ) : (
                <button
                  type="submit"
                  className="rounded-md bg-purple-600 px-3 py-1.5 font-semibold text-white hover:bg-purple-500 cursor-pointer"
                >
                  Conectar Chat
                </button>
              )}
            </form>
            {twitchError && <p className="mt-1.5 text-[11px] text-rose-300">{twitchError}</p>}
          </div>

          {/* Bot recommendations */}
          <div className="rounded-lg border border-slate-700/80 bg-[#171F2C] p-3">
            <div className="flex items-center gap-1.5 font-semibold text-amber-200">
              <Bot className="h-3.5 w-3.5 text-amber-400" />
              <span>2. Bots recomendados para Twitch</span>
            </div>
            <ul className="mt-1.5 flex flex-col gap-1.5 text-slate-300">
              <li>
                <span className="font-semibold text-slate-100">Lectura de comandos:</span> No necesitas bot externo; el conector de arriba ya lee el chat IRC de Twitch en vivo.
              </li>
              <li>
                <span className="font-semibold text-slate-100">Streamer.bot (Recomendado) o Mix It Up:</span> Úsalos si quieres que un bot responda en tu chat, gestione canjes de Puntos de Canal para entrar a la arena o entregue recompensas automáticas al llegar a racha 10.
              </li>
              <li>
                <span className="font-semibold text-slate-100">Nightbot / StreamElements:</span> Útil para publicar las instrucciones o responder <code className="text-amber-300">!clases</code> en el chat de Twitch.
              </li>
            </ul>
            <div className="mt-2 flex items-center gap-2 border-t border-slate-700/60 pt-2">
              <input
                type="text"
                readOnly
                value={botWelcomeTemplate}
                aria-label="Mensaje de bienvenida para bot de Twitch"
                className="min-w-0 flex-1 rounded border border-slate-600 bg-[#0D1218] px-2 py-1 text-[11px] text-slate-300"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(botWelcomeTemplate);
                    setCopiedBotMsg(true);
                    window.setTimeout(() => setCopiedBotMsg(false), 2000);
                  } catch {
                    // ignore clipboard block
                  }
                }}
                className="flex shrink-0 items-center gap-1 rounded border border-slate-600 bg-[#1E2734] px-2 py-1 text-[11px] font-semibold text-slate-200 hover:border-amber-400 cursor-pointer"
              >
                {copiedBotMsg ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                <span>{copiedBotMsg ? 'Copiado' : 'Copiar msg'}</span>
              </button>
            </div>
          </div>

          {/* OBS Browser Source */}
          <div className="rounded-lg border border-slate-700/80 bg-[#171F2C] p-3">
            <div className="flex items-center gap-1.5 font-semibold text-sky-200">
              <Link2 className="h-3.5 w-3.5 text-sky-400" />
              <span>3. Fuente de Navegador en OBS (Fondo transparente)</span>
            </div>
            <p className="mt-1 text-slate-400">
              Muestra únicamente el mapa, mayor racha y los primeros 3 en fila (y con el botón <strong>Pantalla Completa</strong> o <code className="text-sky-300">&amp;map=1</code> oculta todo excepto el mapa).
            </p>

            {isPreviewUrl && (
              <div className="mt-2.5 flex items-start gap-2 rounded-md border border-amber-500/45 bg-amber-500/10 p-2.5 text-[11px] text-amber-100">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <div>
                  <p className="font-semibold text-amber-200">
                    ¿OBS pide Google Login o dice &quot;blocking a required security cookie&quot;?
                  </p>
                  <p className="mt-0.5 text-amber-100/85">
                    Este enlace de vista previa (<code className="text-amber-300">.run.app</code>) es privado y OBS no puede guardar esa cookie. <strong>No pegues la URL en OBS</strong>: descarga el archivo de abajo y en OBS marca <strong>Archivo local</strong>.
                  </p>
                </div>
              </div>
            )}

            {!isStandalone && (
              <div className="mt-2.5 rounded-md border border-sky-500/40 bg-sky-950/30 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sky-200">
                    Archivo local directo para OBS (Sin login ni hosting)
                  </span>
                  {cleanChannel && (
                    <span className="font-mono-num rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-purple-200">
                      #{cleanChannel}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-slate-300">
                  {cleanChannel
                    ? `Incluye modo OBS transparente y conexión automática a #${cleanChannel}.`
                    : 'Escribe tu canal arriba en el paso 1 para que se conecte automáticamente al abrirlo en OBS.'}
                </p>
                <label className="mt-2 flex cursor-pointer items-center gap-2 text-[11px] text-slate-200">
                  <input
                    type="checkbox"
                    checked={obsMapOnly}
                    onChange={(e) => setObsMapOnly(e.target.checked)}
                    className="h-3.5 w-3.5 cursor-pointer accent-sky-400"
                  />
                  <span>Solo mapa (ocultar Mayor Racha y Fila en OBS)</span>
                </label>
                <button
                  type="button"
                  onClick={handleDownloadObsHtml}
                  disabled={downloadingObs}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-sky-400 disabled:cursor-wait disabled:opacity-60 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>{downloadingObs ? 'Generando archivo OBS...' : 'Descargar HTML listo para OBS'}</span>
                </button>
                <p className="mt-1.5 text-[11px] text-slate-400">
                  En OBS: <strong>Fuentes → Navegador → Propiedades → marca &quot;Archivo local&quot; → Examinar</strong> y elige <code className="text-sky-300">colina-del-krosmoz-obs.html</code> (esto quita la URL privada).
                </p>
                {obsDownloadMsg && (
                  <p className="mt-1 text-[11px] font-medium text-emerald-300">{obsDownloadMsg}</p>
                )}
              </div>
            )}

            {!isPreviewUrl && (
              <div className="mt-2.5 flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={obsUrl}
                  aria-label="URL para OBS Browser Source"
                  className="font-mono-num min-w-0 flex-1 rounded-md border border-slate-600 bg-[#0D1218] px-2.5 py-1.5 text-[11px] text-slate-200"
                />
                <button
                  type="button"
                  onClick={handleCopyObsUrl}
                  className="flex items-center gap-1 rounded-md border border-slate-600 bg-[#1E2734] px-2.5 py-1.5 font-semibold text-slate-200 hover:border-sky-400 cursor-pointer"
                >
                  {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedUrl ? 'Copiado' : 'Copiar'}</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onEnterStreamMode();
              }}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-md bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              <MonitorPlay className="h-4 w-4" />
              <span>Activar Modo Stream (OBS) ahora</span>
            </button>
          </div>

          {/* Auto-hide chat & leaderboard when cursor leaves app */}
          <div className="rounded-lg border border-slate-700/80 bg-[#171F2C] p-3">
            <label className="flex cursor-pointer items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 font-semibold text-emerald-200">
                  <EyeOff className="h-3.5 w-3.5 text-emerald-400" />
                  <span>4. Ocultar chat y ranking sin cursor (OBS)</span>
                </div>
                <p className="mt-1 text-slate-400">
                  Oculta automáticamente la barra lateral de chat y tabla de posiciones cuando el cursor sale de la ventana, dejando la arena limpia para capturar.
                </p>
              </div>
              <input
                type="checkbox"
                checked={autoHideSidebar}
                onChange={onToggleAutoHideSidebar}
                aria-label="Ocultar chat y tabla de posiciones cuando el cursor sale de la aplicación"
                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-emerald-500"
              />
            </label>
          </div>

          {/* Portable single-file HTML demo download */}
          {!isStandalone && (
            <div className="rounded-lg border border-amber-500/35 bg-[#171F2C] p-3">
              <div className="flex items-center gap-1.5 font-semibold text-amber-200">
                <Download className="h-3.5 w-3.5 text-amber-400" />
                <span>5. Compartir Demo Portátil (Archivo único .html)</span>
              </div>
              <p className="mt-1 text-slate-400">
                Descarga un único archivo <code className="text-amber-300">.html</code> con todos los sprites y escenarios incrustados. Puedes enviarlo por Discord, WhatsApp o Drive para abrirlo con doble clic sin servidor ni cuenta.
              </p>
              <a
                href="/colina-del-krosmoz-demo.html"
                download="colina-del-krosmoz-demo.html"
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-md border border-amber-400/60 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200 transition-colors hover:bg-amber-500/25"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Descargar colina-del-krosmoz-demo.html</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
