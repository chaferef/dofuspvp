import { Download } from 'lucide-react';
import { isStandaloneHtmlRuntime } from '../utils/assetUrl';

interface TitleOverlayProps {
  onStart: () => void;
}

export function TitleOverlay({ onStart }: TitleOverlayProps) {
  const showDownload = !isStandaloneHtmlRuntime();

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-[#0B0F14]/85 p-4 sm:p-6">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col items-center overflow-y-auto rounded-2xl border border-amber-500/30 bg-[#121821] px-5 py-7 text-center shadow-2xl sm:px-8 sm:py-10">
        {/* Bespoke inline SVG crest emblem */}
        <svg
          viewBox="0 0 96 72"
          className="mb-5 h-16 w-22"
          aria-hidden="true"
        >
          <path
            d="M16 54 L26 20 L48 36 L70 20 L80 54 Z"
            fill="#F59E0B"
            stroke="#FEF08A"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx="26" cy="17" r="4" fill="#FDE047" />
          <circle cx="48" cy="11" r="5" fill="#FDE047" />
          <circle cx="70" cy="17" r="4" fill="#FDE047" />
          <path d="M48 16 L48 36" stroke="#FEF08A" strokeWidth="2.5" />
          <rect x="14" y="56" width="68" height="7" rx="2" fill="#B45309" stroke="#FDE047" strokeWidth="1.5" />
        </svg>

        <h1 className="font-display text-3xl font-bold tracking-wide text-[#F7F1E3] sm:text-4xl" style={{ textWrap: 'balance' }}>
          Colina del Krosmoz
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-300">
          Arena táctica por turnos Rey de la Colina con las 19 clases de Dofus Unity. Entra desde el chat con{' '}
          <span className="font-mono-num text-amber-300">!pvp clase elemento</span>, desbloquea clases al caer tu rival y alcanza una racha de 10 victorias para obtener un título único.
        </p>

        <div className="mt-7 flex flex-col items-center gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="cursor-pointer rounded-lg bg-amber-500 px-8 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            Iniciar Arena
          </button>

          {showDownload && (
            <a
              href="/colina-del-krosmoz-demo.html"
              download="colina-del-krosmoz-demo.html"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600/80 bg-[#1A222E] px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-amber-400/70 hover:text-amber-200"
            >
              <Download className="h-3.5 w-3.5 text-amber-400" />
              <span>Descargar Demo Portátil (.html)</span>
            </a>
          )}
        </div>

        <p className="mt-6 text-xs text-slate-400">
          P Pausar / Reanudar · M Silenciar Audio · Enter Iniciar · !pvp yopuka multi
        </p>
      </div>
    </div>
  );
}
