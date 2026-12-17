import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChatMessage,
  GameMode,
  MultiplayerStatus,
  PlacedStructure,
  PlanetId,
  PublicRoomInfo,
  RemotePlayerState,
  SurfaceVehicleMode,
  WeaponId,
} from '../game/types';

const MP_NAME_KEY = 'odisea_mp_name_v1';
const MP_ROOM_KEY = 'odisea_mp_room_v1';
const MP_SERVER_KEY = 'odisea_mp_server_v1';
const MP_ENABLED_KEY = 'odisea_mp_enabled_v1';

export function resolveWsUrl(customInput?: string): string {
  const raw = (customInput ?? import.meta.env.VITE_MULTIPLAYER_URL ?? '').trim();
  if (raw) {
    if (raw.startsWith('ws://') || raw.startsWith('wss://')) {
      return raw.endsWith('/ws') ? raw : `${raw.replace(/\/+$/, '')}/ws`;
    }
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      const wsBase = raw.replace(/^http/, 'ws').replace(/\/+$/, '');
      return wsBase.endsWith('/ws') ? wsBase : `${wsBase}/ws`;
    }
    return `wss://${raw.replace(/\/+$/, '')}/ws`;
  }
  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }
  return '';
}

export function resolveApiBaseUrl(customInput?: string): string {
  const raw = (customInput ?? import.meta.env.VITE_MULTIPLAYER_URL ?? '').trim();
  if (raw) {
    if (raw.startsWith('wss://')) return raw.replace(/^wss:/, 'https:').replace(/\/ws\/?$/, '');
    if (raw.startsWith('ws://')) return raw.replace(/^ws:/, 'http:').replace(/\/ws\/?$/, '');
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw.replace(/\/ws\/?$/, '');
    return `https://${raw.replace(/\/ws\/?$/, '')}`;
  }
  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
    return window.location.origin;
  }
  return '';
}

function getInitialRoomCode(): string {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const sala = params.get('sala');
    if (sala) {
      const clean = sala.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
      if (clean) return clean;
    }
    try {
      const saved = localStorage.getItem(MP_ROOM_KEY);
      if (saved) return saved;
    } catch {
      // ignore
    }
  }
  return 'GALAXIA-1';
}

function getInitialPlayerName(): string {
  try {
    const saved = localStorage.getItem(MP_NAME_KEY);
    if (saved) return saved;
  } catch {
    // ignore
  }
  const suffix = Math.floor(100 + Math.random() * 899);
  return `Piloto-${suffix}`;
}

function getInitialServerUrl(): string {
  try {
    return localStorage.getItem(MP_SERVER_KEY) || '';
  } catch {
    return '';
  }
}

function getInitialEnabled(): boolean {
  try {
    const raw = localStorage.getItem(MP_ENABLED_KEY);
    if (raw !== null) return raw === 'true';
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    return window.location.protocol.startsWith('http') || Boolean(import.meta.env.VITE_MULTIPLAYER_URL);
  }
  return false;
}

export interface LocalSnapshot {
  mode: GameMode;
  planetId: PlanetId;
  vehicleMode: SurfaceVehicleMode;
  weapon: WeaponId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  speed: number;
  isMoving: boolean;
}

interface UseMultiplayerOptions {
  getInitialSnapshot: () => LocalSnapshot;
  getStructures: () => PlacedStructure[];
  onRemotePlayersChange: (players: RemotePlayerState[]) => void;
  onRemoteShot: (shot: {
    mode: GameMode;
    planetId: PlanetId;
    weapon: WeaponId;
    ox: number;
    oy: number;
    oz: number;
    dx: number;
    dy: number;
    dz: number;
  }) => void;
  onRoomStructuresMerge: (structures: PlacedStructure[], builderName?: string) => void;
}

export function useMultiplayer({
  getInitialSnapshot,
  getStructures,
  onRemotePlayersChange,
  onRemoteShot,
  onRoomStructuresMerge,
}: UseMultiplayerOptions) {
  const [enabled, setEnabled] = useState<boolean>(getInitialEnabled);
  const [status, setStatus] = useState<MultiplayerStatus>('disconnected');
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [playerName, setPlayerName] = useState<string>(getInitialPlayerName);
  const [roomCode, setRoomCode] = useState<string>(getInitialRoomCode);
  const [customServerUrl, setCustomServerUrl] = useState<string>(getInitialServerUrl);
  const [remotePlayers, setRemotePlayers] = useState<RemotePlayerState[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [publicRooms, setPublicRooms] = useState<PublicRoomInfo[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const remotePlayersRef = useRef<Map<string, RemotePlayerState>>(new Map());
  const retryDelayRef = useRef(1500);
  const playerIdRef = useRef<string | null>(null);

  const callbacksRef = useRef({
    getInitialSnapshot,
    getStructures,
    onRemotePlayersChange,
    onRemoteShot,
    onRoomStructuresMerge,
  });
  callbacksRef.current = {
    getInitialSnapshot,
    getStructures,
    onRemotePlayersChange,
    onRemoteShot,
    onRoomStructuresMerge,
  };

  useEffect(() => {
    try {
      localStorage.setItem(MP_NAME_KEY, playerName);
      localStorage.setItem(MP_ROOM_KEY, roomCode);
      localStorage.setItem(MP_SERVER_KEY, customServerUrl);
      localStorage.setItem(MP_ENABLED_KEY, String(enabled));
    } catch {
      // ignore
    }
  }, [playerName, roomCode, customServerUrl, enabled]);

  const syncRemoteList = useCallback(() => {
    const arr = Array.from(remotePlayersRef.current.values());
    setRemotePlayers(arr);
    callbacksRef.current.onRemotePlayersChange(arr);
  }, []);

  const refreshPublicRooms = useCallback(async () => {
    const apiBase = resolveApiBaseUrl(customServerUrl);
    if (!apiBase) return;
    try {
      const res = await fetch(`${apiBase}/api/rooms`, { method: 'GET' });
      if (!res.ok) return;
      const data = (await res.json()) as { rooms?: PublicRoomInfo[] };
      if (Array.isArray(data.rooms)) {
        setPublicRooms(data.rooms);
      }
    } catch {
      // ignore unreachable room directory
    }
  }, [customServerUrl]);

  useEffect(() => {
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    remotePlayersRef.current.clear();
    syncRemoteList();
    setPlayerId(null);
    playerIdRef.current = null;

    if (!enabled) {
      setStatus('disconnected');
      setErrorMsg(null);
      return;
    }

    const wsUrl = resolveWsUrl(customServerUrl);
    if (!wsUrl) {
      setStatus('error');
      setErrorMsg('Introduce la URL wss:// de tu servidor para jugar online desde APK');
      return;
    }

    let cancelled = false;

    const openSocket = () => {
      if (cancelled) return;
      setStatus('connecting');
      setErrorMsg(null);

      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        setStatus('error');
        setErrorMsg('URL de servidor WebSocket inválida');
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        retryDelayRef.current = 1500;
        const snap = callbacksRef.current.getInitialSnapshot();
        ws.send(
          JSON.stringify({
            type: 'join',
            name: playerName,
            roomCode,
            ...snap,
            structures: callbacksRef.current.getStructures(),
          }),
        );
      };

      ws.onmessage = (event) => {
        if (cancelled) return;
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = data.type;
        if (type === 'welcome') {
          const id = String(data.playerId || '');
          playerIdRef.current = id;
          setPlayerId(id);
          setStatus('connected');
          setErrorMsg(null);

          remotePlayersRef.current.clear();
          const list = Array.isArray(data.players) ? (data.players as RemotePlayerState[]) : [];
          for (const p of list) {
            if (p.id !== id) remotePlayersRef.current.set(p.id, p);
          }
          syncRemoteList();

          if (Array.isArray(data.chat)) {
            setChatMessages(data.chat as ChatMessage[]);
          }
          if (Array.isArray(data.structures)) {
            callbacksRef.current.onRoomStructuresMerge(data.structures as PlacedStructure[]);
          }
          void refreshPublicRooms();
        } else if (type === 'player:joined' || type === 'player:state') {
          const p = data.player as RemotePlayerState | undefined;
          if (!p || p.id === playerIdRef.current) return;
          remotePlayersRef.current.set(p.id, p);
          syncRemoteList();
        } else if (type === 'player:left') {
          const id = String(data.playerId || '');
          if (remotePlayersRef.current.delete(id)) {
            syncRemoteList();
          }
        } else if (type === 'player:fire') {
          if (String(data.playerId || '') === playerIdRef.current) return;
          callbacksRef.current.onRemoteShot({
            mode: (data.mode as GameMode) || 'surface',
            planetId: (data.planetId as PlanetId) || 'earth',
            weapon: (data.weapon as WeaponId) || 'plasma_rifle',
            ox: Number(data.ox) || 0,
            oy: Number(data.oy) || 0,
            oz: Number(data.oz) || 0,
            dx: Number(data.dx) || 0,
            dy: Number(data.dy) || 0,
            dz: Number(data.dz) || 1,
          });
        } else if (type === 'structure:placed') {
          const st = data.structure as PlacedStructure | undefined;
          const builder = typeof data.builderName === 'string' ? data.builderName : undefined;
          if (st) {
            callbacksRef.current.onRoomStructuresMerge([st], builder);
          }
        } else if (type === 'chat:message') {
          const msg = data.message as ChatMessage | undefined;
          if (msg) {
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              return [...prev.slice(-39), msg];
            });
          }
        } else if (type === 'error') {
          setErrorMsg(String(data.message || 'Error del servidor multijugador'));
          setStatus('error');
        }
      };

      ws.onerror = () => {
        if (cancelled) return;
        setStatus('error');
        setErrorMsg('No se pudo conectar al servidor online');
      };

      ws.onclose = () => {
        if (cancelled) return;
        wsRef.current = null;
        remotePlayersRef.current.clear();
        syncRemoteList();
        setPlayerId(null);
        playerIdRef.current = null;
        setStatus('connecting');
        const wait = retryDelayRef.current;
        retryDelayRef.current = Math.min(10000, Math.round(retryDelayRef.current * 1.5));
        reconnectTimerRef.current = window.setTimeout(openSocket, wait);
      };
    };

    openSocket();

    return () => {
      cancelled = true;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [enabled, roomCode, playerName, customServerUrl, syncRemoteList, refreshPublicRooms]);

  const sendState = useCallback((snapshot: LocalSnapshot) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: 'state', ...snapshot }));
  }, []);

  const sendShot = useCallback(
    (shot: {
      mode: GameMode;
      planetId: PlanetId;
      weapon: WeaponId;
      ox: number;
      oy: number;
      oz: number;
      dx: number;
      dy: number;
      dz: number;
    }) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify({ type: 'fire', ...shot }));
    },
    [],
  );

  const sendStructure = useCallback((structure: PlacedStructure) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: 'structure:place', structure }));
  }, []);

  const sendChat = useCallback((text: string) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const clean = text.trim();
    if (!clean) return;
    ws.send(JSON.stringify({ type: 'chat', text: clean }));
  }, []);

  const updateConnection = useCallback(
    (next: { enabled?: boolean; name?: string; roomCode?: string; serverUrl?: string }) => {
      if (next.name !== undefined) {
        setPlayerName(next.name.trim().slice(0, 20) || 'Explorador');
      }
      if (next.roomCode !== undefined) {
        const clean = next.roomCode
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, '')
          .slice(0, 16);
        setRoomCode(clean || 'GALAXIA-1');
      }
      if (next.serverUrl !== undefined) {
        setCustomServerUrl(next.serverUrl.trim());
      }
      if (next.enabled !== undefined) {
        setEnabled(next.enabled);
      }
    },
    [],
  );

  return {
    enabled,
    status,
    playerId,
    playerName,
    roomCode,
    customServerUrl,
    resolvedWsUrl: resolveWsUrl(customServerUrl),
    remotePlayers,
    chatMessages,
    publicRooms,
    errorMsg,
    sendState,
    sendShot,
    sendStructure,
    sendChat,
    refreshPublicRooms,
    updateConnection,
  };
}
