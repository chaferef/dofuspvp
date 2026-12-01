export interface ParsedTwitchChatMessage {
  channel: string;
  username: string;
  message: string;
}

export type TwitchConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export function normalizeTwitchChannel(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/(www\.)?twitch\.tv\//i, '')
    .replace(/^[@#]+/, '')
    .split(/[/?#\s]/)[0]
    .toLowerCase();
}

export function isTwitchPingLine(line: string): boolean {
  return line.startsWith('PING ');
}

export function parseTwitchIrcLine(rawLine: string): ParsedTwitchChatMessage | null {
  const line = rawLine.trim();
  if (!line) return null;

  let rest = line;
  let displayName: string | null = null;

  // Extract IRCv3 tags if present (e.g., @badge-info=...;display-name=Viewer;...)
  if (rest.startsWith('@')) {
    const spaceIdx = rest.indexOf(' ');
    if (spaceIdx === -1) return null;
    const tagStr = rest.slice(1, spaceIdx);
    rest = rest.slice(spaceIdx + 1).trimStart();
    for (const part of tagStr.split(';')) {
      if (part.startsWith('display-name=')) {
        const val = part.slice('display-name='.length).trim();
        if (val) displayName = val;
        break;
      }
    }
  }

  // Expect ":nick!nick@nick.tmi.twitch.tv PRIVMSG #channel :message"
  const match = rest.match(/^:([^!\s]+)![^\s]+\s+PRIVMSG\s+#([^\s]+)\s+:(.*)$/);
  if (!match) return null;

  const [, ircNick, channel, message] = match;
  return {
    channel: channel.toLowerCase(),
    username: displayName || ircNick,
    message: message.trim(),
  };
}

export interface TwitchBridgeCallbacks {
  onStatusChange: (status: TwitchConnectionStatus, detail?: string) => void;
  onPvpMessage: (username: string, message: string) => void;
}

export class TwitchChatBridge {
  private ws: WebSocket | null = null;
  private channel = '';
  private callbacks: TwitchBridgeCallbacks;

  constructor(callbacks: TwitchBridgeCallbacks) {
    this.callbacks = callbacks;
  }

  connect(rawChannel: string) {
    const clean = normalizeTwitchChannel(rawChannel);
    if (!clean) {
      this.callbacks.onStatusChange('error', 'Nombre de canal inválido.');
      return;
    }

    this.disconnect(false);
    this.channel = clean;
    this.callbacks.onStatusChange('connecting', clean);

    try {
      const ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
      this.ws = ws;

      ws.onopen = () => {
        if (this.ws !== ws) return;
        const anonNick = `justinfan${Math.floor(10000 + Math.random() * 89999)}`;
        ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
        ws.send('PASS SCHMOOPIIE');
        ws.send(`NICK ${anonNick}`);
        ws.send(`JOIN #${clean}`);
        this.callbacks.onStatusChange('connected', clean);
      };

      ws.onmessage = (event) => {
        if (this.ws !== ws) return;
        const payload = String(event.data ?? '');
        for (const rawLine of payload.split(/\r?\n/)) {
          const line = rawLine.trim();
          if (!line) continue;
          if (isTwitchPingLine(line)) {
            ws.send('PONG :tmi.twitch.tv');
            continue;
          }
          const parsed = parseTwitchIrcLine(line);
          if (parsed && parsed.message.toLowerCase().startsWith('!pvp')) {
            this.callbacks.onPvpMessage(parsed.username, parsed.message);
          }
        }
      };

      ws.onerror = () => {
        if (this.ws !== ws) return;
        this.callbacks.onStatusChange('error', 'No se pudo conectar al chat IRC de Twitch.');
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        this.ws = null;
        this.callbacks.onStatusChange('disconnected');
      };
    } catch {
      this.callbacks.onStatusChange('error', 'Error al abrir conexión WebSocket con Twitch.');
    }
  }

  disconnect(notify = true) {
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      old.onopen = null;
      old.onmessage = null;
      old.onerror = null;
      old.onclose = null;
      try {
        old.close();
      } catch {
        // ignore close errors
      }
    }
    this.channel = '';
    if (notify) {
      this.callbacks.onStatusChange('disconnected');
    }
  }

  getChannel() {
    return this.channel;
  }
}
