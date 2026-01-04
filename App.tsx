
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { MotionDetector } from './services/motionDetection';
import NeonPanel from './components/NeonPanel';
import { AppStatus, SecurityLog } from './types';

declare var Peer: any;

const App: React.FC = () => {
  const [nodeId, setNodeId] = useState(() => localStorage.getItem('zurna_node_id') || "");
  const [view, setView] = useState<'landing' | 'processing' | 'dashboard' | 'selection'>('selection');
  const [status, setStatus] = useState<AppStatus>(AppStatus.STANDBY);
  const [logs, setLogs] = useState<SecurityLog[]>([]);
  const [isConnecting, setIsConnecting] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const peerInstance = useRef<any>(null);
  const dataConn = useRef<any>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const motionDetector = useRef(new MotionDetector());
  const wakeLock = useRef<any>(null);

  const PEER_PREFIX = "zurna_v3_";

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
      setNodeId(monitorTarget);
      initMonitor(monitorTarget);
    } else if (nodeId && view === 'selection') {
      const autoStart = setTimeout(() => {
        startBroadcasting();
      }, 800);
      return () => clearTimeout(autoStart);
    }
  }, []);

  const requestWakeLock = async () => {
    if ('wakeLock' in navigator) {
      try {
        wakeLock.current = await (navigator as any).wakeLock.request('screen');
      } catch (e) {}
    }
  };

  const startBroadcasting = async () => {
    if (!nodeId) return;
    localStorage.setItem('zurna_node_id', nodeId);
    const id = PEER_PREFIX + nodeId.toLowerCase().trim();
    
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'user', width: { ideal: 640 } }, 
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
        addLog("Neural Link Established", 'INFO');
      });
      
      peer.on('connection', (conn: any) => {
        dataConn.current = conn;
        addLog("Monitor Access Granted", 'WARNING');
      });

      peer.on('call', (call: any) => {
        call.answer(localStreamRef.current);
      });

      peerInstance.current = peer;
    } catch (e) {
      addLog("Hardware Failure: Check Permissions", 'CRITICAL');
      setView('selection');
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
      dataConn.current = conn;
      const call = peerInstance.current.call(targetId, new MediaStream());
      call.on('stream', (stream: MediaStream) => {
        setIsConnecting(false);
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = stream;
        setStatus(AppStatus.ACTIVE);
      });
    });

    conn.on('close', () => {
      setStatus(AppStatus.STANDBY);
      setTimeout(() => connectToTarget(targetName), 3000);
    });
  };

  const copyMonitorLink = () => {
    const url = `${window.location.origin}${window.location.pathname}?monitor=${nodeId}`;
    navigator.clipboard.writeText(url);
    setCopyFeedback(true);
    setTimeout(() => setCopyFeedback(false), 2000);
  };

  if (view === 'selection') {
    return (
      <div className="h-screen w-screen bg-[#020202] flex flex-col items-center justify-center p-10">
        <div className="orbitron text-6xl font-black text-[#00ffcc] mb-2 tracking-tighter drop-shadow-[0_0_15px_rgba(0,255,204,0.5)]">ZURNA</div>
        <div className="text-[10px] text-zinc-600 orbitron tracking-[0.6em] mb-12 uppercase opacity-50">Surveillance Core</div>
        
        <div className="w-full max-w-xs space-y-4">
          <input 
            placeholder="ENTER_DEVICE_ID" 
            className="w-full bg-black border border-[#00ffcc]/20 p-5 rounded text-center text-[#00ffcc] orbitron outline-none focus:border-[#00ffcc] transition-all"
            value={nodeId} onChange={e => setNodeId(e.target.value)}
          />
          <button 
            onClick={startBroadcasting} 
            className="w-full py-5 bg-[#00ffcc] text-black font-black orbitron rounded shadow-[0_0_25px_rgba(0,255,204,0.4)] active:scale-95 transition-transform"
          >
            START TRANSMITTING
          </button>
        </div>
      </div>
    );
  }

  if (view === 'processing') {
    return (
      <div className="h-screen w-screen bg-black flex flex-col items-center justify-center p-12 text-center">
        <video ref={videoRef} autoPlay playsInline muted className="hidden" />
        
        <div className="relative mb-16">
          <div className="w-40 h-40 border-2 border-[#00ffcc] rounded-full flex items-center justify-center bg-[#00ffcc]/5 shadow-[0_0_50px_rgba(0,255,204,0.1)]">
            <div className="text-[#00ffcc] orbitron text-xs font-bold tracking-[0.3em] animate-pulse">BROADCASTING</div>
          </div>
          <div className="absolute -top-2 -right-2 w-4 h-4 bg-red-600 rounded-full animate-ping"></div>
        </div>
        
        <div className="space-y-6 w-full max-w-sm">
          <div className="orbitron text-white/40 text-[10px] tracking-[0.4em] uppercase">DEVICE_ACTIVE: {nodeId}</div>
          
          <button 
            onClick={copyMonitorLink}
            className={`w-full py-4 border ${copyFeedback ? 'border-green-500 text-green-500' : 'border-[#00ffcc]/30 text-[#00ffcc]'} orbitron text-[10px] rounded transition-all uppercase tracking-widest`}
          >
            {copyFeedback ? 'LINK_COPIED' : 'COPY_MONITOR_LINK'}
          </button>

          <p className="text-zinc-700 text-[8px] orbitron leading-loose uppercase">
            The stream is live. Use the link above on your PC to view the feed remotely.
          </p>
        </div>

        <button 
          onClick={() => { localStorage.clear(); window.location.reload(); }}
          className="absolute bottom-12 text-zinc-800 text-[8px] orbitron hover:text-red-600 uppercase transition-colors"
        >
          Reset Configuration
        </button>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen bg-[#050505] text-[#00ffcc] flex flex-col font-mono">
      <div className="p-4 border-b border-[#00ffcc]/10 flex justify-between items-center bg-black/80 backdrop-blur-xl">
        <div className="flex items-center gap-4">
          <div className={`w-2 h-2 rounded-full ${status === AppStatus.ACTIVE ? 'bg-[#00ffcc] shadow-[0_0_10px_#00ffcc]' : 'bg-red-600 animate-pulse'}`}></div>
          <div className="orbitron text-[10px] font-bold tracking-[0.2em]">REMOTE_FEED: {nodeId.toUpperCase()}</div>
        </div>
      </div>

      <div className="flex-1 relative bg-black flex items-center justify-center overflow-hidden">
        <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-contain shadow-[0_0_100px_rgba(0,255,204,0.05)]" />
        
        {isConnecting && (
          <div className="absolute inset-0 bg-black/95 flex flex-col items-center justify-center z-50">
            <div className="w-12 h-12 border-2 border-[#00ffcc]/20 border-t-[#00ffcc] rounded-full animate-spin mb-6"></div>
            <div className="orbitron text-[9px] tracking-[0.5em] text-[#00ffcc] animate-pulse">SYNCING_NEURAL_TUNNEL</div>
          </div>
        )}
        
        {status !== AppStatus.ACTIVE && !isConnecting && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-12 text-center bg-black/90">
            <div className="orbitron text-red-500 text-xs mb-4 tracking-[0.3em]">NODE_NOT_RESPONDING</div>
            <div className="text-[8px] text-zinc-600 uppercase max-w-xs leading-relaxed">
              Waiting for transmitter {nodeId} to come online...
            </div>
          </div>
        )}
      </div>

      <div className="p-4 h-32 bg-black border-t border-[#00ffcc]/5 overflow-y-auto custom-scrollbar">
        {logs.map(l => (
          <div key={l.id} className="text-[9px] mb-1 flex gap-4 opacity-70">
            <span className="text-zinc-800">[{l.timestamp}]</span>
            <span className={l.type === 'WARNING' ? 'text-[#bc13fe]' : 'text-zinc-400'}>{l.event}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default App;
