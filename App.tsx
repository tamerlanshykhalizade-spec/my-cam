
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { AppStatus, SecurityLog } from './types';

declare var Peer: any;

const App: React.FC = () => {
  // Константа для автоматического ID
  const TARGET_ID = "baranina";
  const PEER_PREFIX = "zurna_v3_";

  const [nodeId, setNodeId] = useState(TARGET_ID);
  const [view, setView] = useState<'selection' | 'processing' | 'dashboard'>('selection');
  const [status, setStatus] = useState<AppStatus>(AppStatus.STANDBY);
  const [logs, setLogs] = useState<SecurityLog[]>([]);
  const [isConnecting, setIsConnecting] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const peerInstance = useRef<any>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const wakeLock = useRef<any>(null);

  const addLog = useCallback((event: string, type: SecurityLog['type'] = 'INFO') => {
    const newLog: SecurityLog = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toLocaleTimeString(),
      event,
      type
    };
    setLogs(prev => [newLog, ...prev].slice(0, 50));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const monitorTarget = params.get('monitor');

    if (monitorTarget) {
      // Режим монитора (просмотр)
      setNodeId(monitorTarget);
      initMonitor(monitorTarget);
    } else {
      // Режим камеры (трансляция) - АВТОМАТИЧЕСКИЙ ЗАПУСК
      const timer = setTimeout(() => {
        startBroadcasting();
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, []);

  const requestWakeLock = async () => {
    if ('wakeLock' in navigator) {
      try {
        wakeLock.current = await (navigator as any).wakeLock.request('screen');
        addLog("Neural WakeLock Active", 'INFO');
      } catch (e) {
        addLog("WakeLock Failed", 'WARNING');
      }
    }
  };

  const startBroadcasting = async () => {
    const id = PEER_PREFIX + TARGET_ID;
    
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          facingMode: 'environment',
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }, 
        audio: true 
      });
      
      localStreamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;

      const peer = new Peer(id, {
        config: { 'iceServers': [{ 'urls': 'stun:stun.l.google.com:19302' }] }
      });

      peer.on('open', () => {
        setStatus(AppStatus.ACTIVE);
        setView('processing');
        requestWakeLock();
        addLog(`System Online: ${TARGET_ID}`, 'INFO');
      });
      
      peer.on('connection', (conn: any) => {
        addLog("Remote Link Established", 'WARNING');
      });

      peer.on('call', (call: any) => {
        call.answer(localStreamRef.current);
      });

      peerInstance.current = peer;
    } catch (e) {
      addLog("Hardware Denied", 'CRITICAL');
      console.error(e);
    }
  };

  const initMonitor = (targetId: string) => {
    const peer = new Peer();
    peerInstance.current = peer;
    setView('dashboard');
    peer.on('open', () => connectToTarget(targetId));
  };

  const connectToTarget = (targetName: string) => {
    if (!targetName || !peerInstance.current) return;
    setIsConnecting(true);
    const targetId = PEER_PREFIX + targetName.toLowerCase().trim();
    
    const conn = peerInstance.current.connect(targetId, { reliable: true });
    
    conn.on('open', () => {
      const call = peerInstance.current.call(targetId, new MediaStream());
      call.on('stream', (stream: MediaStream) => {
        setIsConnecting(false);
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = stream;
        setStatus(AppStatus.ACTIVE);
        addLog("Neural Feed Synchronized", 'INFO');
      });
    });

    conn.on('error', () => {
      addLog("Node Offline", 'CRITICAL');
      setIsConnecting(false);
      setTimeout(() => connectToTarget(targetName), 5000); // Retry loop
    });
  };

  const copyMonitorLink = () => {
    const baseUrl = window.location.href.split('?')[0];
    const url = `${baseUrl}?monitor=${TARGET_ID}`;
    navigator.clipboard.writeText(url);
    setCopyFeedback(true);
    setTimeout(() => setCopyFeedback(false), 2000);
  };

  if (view === 'selection') {
    return (
      <div className="h-screen w-screen bg-[#020202] flex flex-col items-center justify-center p-10">
        <div className="orbitron text-5xl font-black text-[#00ffcc] mb-4 animate-pulse">ZURNA</div>
        <div className="text-[10px] text-[#00ffcc]/50 orbitron tracking-[0.5em] uppercase">Booting Cam: {TARGET_ID}</div>
        <div className="mt-10 w-48 h-1 bg-zinc-900 overflow-hidden">
          <div className="h-full bg-[#00ffcc] animate-[loading_2s_ease-in-out_infinite]"></div>
        </div>
        <style>{`
          @keyframes loading {
            0% { transform: translateX(-100%); }
            100% { transform: translateX(100%); }
          }
        `}</style>
      </div>
    );
  }

  if (view === 'processing') {
    return (
      <div className="h-screen w-screen bg-black flex flex-col items-center justify-center p-8 relative overflow-hidden">
        <video ref={videoRef} autoPlay playsInline muted className="hidden" />
        
        <div className="w-64 h-64 border border-[#00ffcc]/20 rounded-full flex items-center justify-center relative">
          <div className="w-56 h-56 border border-[#00ffcc]/40 rounded-full flex items-center justify-center animate-pulse">
            <div className="text-[#00ffcc] orbitron text-[12px] font-bold tracking-[0.3em]">UPLOADING...</div>
          </div>
          <div className="absolute top-4 right-4 w-3 h-3 bg-red-600 rounded-full animate-ping"></div>
        </div>
        
        <div className="mt-12 space-y-4 w-full max-w-xs text-center">
          <div className="orbitron text-zinc-500 text-[9px] tracking-widest uppercase">Node Identifier</div>
          <div className="orbitron text-white text-2xl font-black">{TARGET_ID.toUpperCase()}</div>
          
          <button 
            onClick={copyMonitorLink}
            className={`mt-6 w-full py-4 border ${copyFeedback ? 'border-green-500 text-green-500' : 'border-[#00ffcc]/30 text-[#00ffcc]'} orbitron text-[10px] tracking-widest rounded bg-black/50 transition-all`}
          >
            {copyFeedback ? 'LINK_COPIED' : 'COPY_VIEW_LINK'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen bg-[#020202] text-[#00ffcc] flex flex-col font-mono">
      <div className="p-4 border-b border-[#00ffcc]/10 flex justify-between items-center bg-black">
        <div className="flex items-center gap-3">
          <div className={`w-2 h-2 rounded-full ${status === AppStatus.ACTIVE ? 'bg-[#00ffcc] shadow-[0_0_8px_#00ffcc]' : 'bg-red-600 animate-pulse'}`}></div>
          <div className="orbitron text-[10px] font-bold tracking-widest">FEED: {nodeId.toUpperCase()}</div>
        </div>
        <div className="text-[8px] orbitron text-zinc-600">P2P_TUNNEL_ACTIVE</div>
      </div>

      <div className="flex-1 relative bg-black flex items-center justify-center">
        <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-contain" />
        
        {isConnecting && (
          <div className="absolute inset-0 bg-black/90 flex flex-col items-center justify-center z-50">
            <div className="w-12 h-12 border-2 border-[#00ffcc]/20 border-t-[#00ffcc] rounded-full animate-spin mb-6"></div>
            <div className="orbitron text-[9px] tracking-[0.4em] text-[#00ffcc] animate-pulse">SYNCING_CHANNELS</div>
          </div>
        )}
      </div>

      <div className="p-3 h-24 bg-black border-t border-white/5 overflow-y-auto custom-scrollbar">
        {logs.map(l => (
          <div key={l.id} className="text-[8px] mb-1 flex gap-3 opacity-50">
            <span className="text-zinc-700">[{l.timestamp}]</span>
            <span className={l.type === 'CRITICAL' ? 'text-red-500' : 'text-zinc-400'}>{l.event}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default App;
