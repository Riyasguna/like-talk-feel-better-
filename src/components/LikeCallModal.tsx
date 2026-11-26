import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Mic,
  MicOff,
  Minimize2,
  PhoneCall,
  PhoneOff,
  RefreshCw,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import type { LikeAppCopy } from '../i18n/likeAppCopy';
import {
  RECHARGE_PACKS,
  formatDurationMMSS,
  formatRs,
  getRatePerMinute,
  isLowBalanceDuringCall,
  type CallSessionRecord,
  type LikeAppState,
  type LikeUser,
} from '../utils/likeAppCore';
import { FREE_CALL_SECONDS_ALLOWANCE } from '../utils/chatAndSafety';
import type {
  IAgoraRTCClient,
  IAgoraRTCRemoteUser,
  ILocalAudioTrack,
  ILocalVideoTrack,
} from 'agora-rtc-sdk-ng';
import {
  createAgoraTokenAutoRefresher,
  fetchAgoraTokenFromServer,
  type AgoraTokenApiResponse,
  type AgoraTokenAutoRefresher,
} from '../utils/agoraTokenClient';
import { resolveConnectionStatusLabel } from '../utils/fastCallConnect';
import { registerCallEngineCleanup } from '../utils/logoutLifecycle';
import {
  LOW_LATENCY_AUDIO_CONSTRAINTS,
  LOW_LATENCY_RTC_CONFIG,
  applyLowLatencyAudioSenderSettings,
  applyLowLatencyReceiverSettings,
  optimizeSdpForLowLatency,
} from '../utils/webrtcLowLatency';
import {
  TOTAL_CALL_RING_SECONDS,
  computeRemainingRingSeconds,
} from '../utils/callFailover';
import {
  preloadCallAudioOnUserGesture,
  resolveRingtoneEnabled,
  startLoudRingtoneLoop,
  stopLoudRingtoneLoop,
} from '../utils/soundSystem';
import { openCashfreeCheckoutModal } from '../utils/cashfreeClient';
import type { CashfreeMode } from '../utils/cashfreePayment';

export interface CallSignalMessage {
  type: 'call:signal';
  callId: string;
  fromUserId?: string;
  toUserId?: string;
  signalType:
    | 'webrtc:ready'
    | 'webrtc:offer'
    | 'webrtc:answer'
    | 'webrtc:ice'
    | 'webrtc:media-state';
  payload?: unknown;
}

interface LikeCallModalProps {
  call: CallSessionRecord | null;
  minimized: boolean;
  isOptimistic?: boolean;
  cachedAgoraConfig?: { configured: boolean; appId: string | null } | null;
  listenerPercent?: number;
  copy: LikeAppCopy;
  currentUser: LikeUser;
  partnerPhotoUrl?: string;
  callerBalanceRs: number;
  onMinimize: () => void;
  onOpenWallet: () => void;
  onStateSynced?: (state: LikeAppState) => void;
  onCancelOptimistic?: (callId: string) => void;
  sendCallSignal: (msg: Omit<CallSignalMessage, 'type'>) => void;
  subscribeCallSignals: (handler: (msg: CallSignalMessage) => void) => () => void;
}

export function LikeCallModal({
  call,
  minimized,
  isOptimistic = false,
  cachedAgoraConfig = null,
  listenerPercent = 70,
  copy,
  currentUser,
  partnerPhotoUrl,
  callerBalanceRs,
  onMinimize,
  onOpenWallet,
  onStateSynced,
  onCancelOptimistic,
  sendCallSignal,
  subscribeCallSignals,
}: LikeCallModalProps) {
  const [inCallRechargeOpen, setInCallRechargeOpen] = useState(false);
  const [inCallRechargeBusy, setInCallRechargeBusy] = useState<string | null>(null);
  const [inCallRechargeMsg, setInCallRechargeMsg] = useState<string | null>(null);
  const [reconnectSecondsLeft, setReconnectSecondsLeft] = useState(0);
  const [simulatedDrop, setSimulatedDrop] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [hasLocalStream, setHasLocalStream] = useState(false);
  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [peerConnected, setPeerConnected] = useState(false);
  const [remoteVideoTrackLive, setRemoteVideoTrackLive] = useState(false);
  const [remoteMediaHint, setRemoteMediaHint] = useState<{
    cameraOn?: boolean;
    muted?: boolean;
  }>({});
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [micPermissionDenied, setMicPermissionDenied] = useState(false);
  const [micRetryCounter, setMicRetryCounter] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [swappedViews, setSwappedViews] = useState(false);
  const [connectingGraceElapsed, setConnectingGraceElapsed] = useState(false);
  const [ringSecondsLeft, setRingSecondsLeft] = useState<number>(TOTAL_CALL_RING_SECONDS);
  const [ringtoneAutoplayBlocked, setRingtoneAutoplayBlocked] = useState(false);

  // Draggable PIP offset (relative to bottom-right anchor)
  const [pipOffset, setPipOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    dragging: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ dragging: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const warmLocalStreamRef = useRef<MediaStream | null>(null);
  const warmCapturePromiseRef = useRef<Promise<MediaStream | null> | null>(null);
  const prefetchedTokenRef = useRef<{
    callId: string;
    promise: Promise<AgoraTokenApiResponse>;
  } | null>(null);
  const resolvedAgoraConfigRef = useRef<{
    configured: boolean;
    appId: string | null;
  } | null>(cachedAgoraConfig);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioStreamRef = useRef<MediaStream | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const localIceBufferRef = useRef<RTCIceCandidateInit[]>([]);
  const makingOfferRef = useRef(false);
  const lastRemoteOfferSdpRef = useRef<string | null>(null);
  const signalChainRef = useRef<Promise<void>>(Promise.resolve());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const videoSenderRef = useRef<RTCRtpSender | null>(null);
  const audioSenderRef = useRef<RTCRtpSender | null>(null);
  const appliedCameraStateRef = useRef<{
    facingMode: 'user' | 'environment';
    cameraOn: boolean;
  } | null>(null);
  const agoraClientRef = useRef<IAgoraRTCClient | null>(null);
  const agoraAudioTrackRef = useRef<ILocalAudioTrack | null>(null);
  const agoraVideoTrackRef = useRef<ILocalVideoTrack | null>(null);
  const agoraRefresherRef = useRef<AgoraTokenAutoRefresher | null>(null);

  useEffect(() => {
    if (cachedAgoraConfig) {
      resolvedAgoraConfigRef.current = cachedAgoraConfig;
    }
  }, [cachedAgoraConfig]);

  const isCaller = call?.callerUserId === currentUser.id;
  const isCallConnectedPhase =
    call?.status === 'active' || call?.status === 'reconnecting';
  const partnerUserId = call
    ? isCaller
      ? call.listenerUserId
      : call.callerUserId
    : '';
  const isVideo = call?.callType === 'video';
  const myCameraOn = isCaller
    ? Boolean(call?.callerCameraOn)
    : Boolean(call?.listenerCameraOn);
  const remoteCameraOnInRecord = isCaller
    ? Boolean(call?.listenerCameraOn)
    : Boolean(call?.callerCameraOn);
  const myMuted = isCaller ? Boolean(call?.callerMuted) : Boolean(call?.listenerMuted);

  const resolvedPartnerPhoto =
    partnerPhotoUrl ||
    (isCaller ? call?.listenerPhotoUrl : call?.callerPhotoUrl) ||
    call?.listenerPhotoUrl ||
    '';
  const resolvedSelfPhoto = currentUser.photoUrl || '';

  const playRemoteElement = useCallback(async () => {
    const vol = call?.speakerOn === false ? 0.35 : 1.0;
    const remoteStream = remoteStreamRef.current;
    const remoteAudioStream = remoteAudioStreamRef.current ?? remoteStream;

    if (isVideo && remoteVideoRef.current && remoteStream) {
      const videoEl = remoteVideoRef.current;
      videoEl.autoplay = true;
      videoEl.playsInline = true;
      videoEl.volume = vol;
      if (videoEl.srcObject !== remoteStream) {
        videoEl.srcObject = remoteStream;
      }
      if (remoteAudioRef.current) {
        remoteAudioRef.current.muted = true;
      }
      videoEl.muted = false;
      try {
        await videoEl.play();
        setSoundBlocked(false);
      } catch {
        setSoundBlocked(true);
        try {
          videoEl.muted = true;
          await videoEl.play();
        } catch {
          // Ignore secondary play error
        }
      }
      return;
    }

    if (remoteAudioRef.current && remoteAudioStream) {
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.volume = vol;
      if (remoteAudioRef.current.srcObject !== remoteAudioStream) {
        remoteAudioRef.current.srcObject = remoteAudioStream;
      }
      try {
        await remoteAudioRef.current.play();
        setSoundBlocked(false);
      } catch {
        setSoundBlocked(true);
      }
    }
  }, [isVideo, call?.speakerOn]);

  const attachStreamsToElements = useCallback(() => {
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.muted = true;
      localVideoRef.current.autoplay = true;
      localVideoRef.current.playsInline = true;
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      localVideoRef.current.play().catch(() => {});
    }
    if (remoteStreamRef.current) {
      void playRemoteElement();
    }
  }, [playRemoteElement]);

  const handleEnableSound = async () => {
    try {
      if (audioCtxRef.current?.state === 'suspended') {
        await audioCtxRef.current.resume();
      }
    } catch {
      // Ignore AudioContext error
    }
    setSoundBlocked(false);
    await playRemoteElement();
  };

  // Sync speaker volume cleanly on active remote media element
  useEffect(() => {
    const vol = call?.speakerOn === false ? 0.35 : 1.0;
    if (isVideo && remoteVideoRef.current) {
      remoteVideoRef.current.muted = soundBlocked;
      remoteVideoRef.current.volume = vol;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = isVideo;
      remoteAudioRef.current.volume = vol;
    }
  }, [isVideo, call?.speakerOn, hasRemoteStream, swappedViews, soundBlocked]);

  // Re-attach video streams whenever view swaps or modal visibility changes
  useEffect(() => {
    if (!minimized && isCallConnectedPhase) {
      attachStreamsToElements();
    }
  }, [
    swappedViews,
    minimized,
    isCallConnectedPhase,
    hasLocalStream,
    hasRemoteStream,
    myCameraOn,
    remoteVideoTrackLive,
    attachStreamsToElements,
  ]);

  // Live 10-to-0 ringing countdown + LOUD 100% ringtone & vibration for incoming Listener
  useEffect(() => {
    if (!call || call.status !== 'ringing') {
      setRingSecondsLeft(TOTAL_CALL_RING_SECONDS);
      setRingtoneAutoplayBlocked(false);
      stopLoudRingtoneLoop();
      return;
    }

    const updateCountdown = () => {
      setRingSecondsLeft(
        computeRemainingRingSeconds(
          call.startedAtMs,
          Date.now(),
          TOTAL_CALL_RING_SECONDS,
        ),
      );
    };
    updateCountdown();
    const tickId = window.setInterval(updateCountdown, 150);

    const isIncomingTarget =
      !isCaller && call.listenerUserId === currentUser.id;
    if (isIncomingTarget) {
      const enabled = resolveRingtoneEnabled(currentUser);
      void startLoudRingtoneLoop({
        enabled,
        onAutoplayBlocked: (blocked) => setRingtoneAutoplayBlocked(blocked),
      });
    } else {
      stopLoudRingtoneLoop();
    }

    return () => {
      window.clearInterval(tickId);
      stopLoudRingtoneLoop();
    };
  }, [
    call?.id,
    call?.status,
    call?.startedAtMs,
    call?.listenerUserId,
    isCaller,
    currentUser.id,
    currentUser.ringtoneEnabled,
  ]);

  // Pre-warm Mic + AudioContext + Agora Token immediately when Caller starts a call (non-blocking)
  useEffect(() => {
    if (!call || call.status !== 'ringing') {
      setConnectingGraceElapsed(false);
      return;
    }

    setConnectingGraceElapsed(false);
    const graceTimer = window.setTimeout(() => {
      setConnectingGraceElapsed(true);
    }, 1400);

    if (isCaller) {
      // Pre-capture mic (+ camera for video calls) once in background so when Listener accepts, tracks are already live
      if (!warmLocalStreamRef.current && !warmCapturePromiseRef.current && navigator.mediaDevices?.getUserMedia) {
        warmCapturePromiseRef.current = navigator.mediaDevices
          .getUserMedia({
            audio: LOW_LATENCY_AUDIO_CONSTRAINTS,
            video: isVideo && myCameraOn ? { facingMode } : false,
          })
          .catch(() =>
            navigator.mediaDevices.getUserMedia({
              audio: LOW_LATENCY_AUDIO_CONSTRAINTS,
              video: false,
            }),
          )
          .then((stream) => {
            warmLocalStreamRef.current = stream;
            setMicPermissionDenied(false);
            return stream;
          })
          .catch((err) => {
            const errName = err instanceof DOMException ? err.name : '';
            if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
              setMicPermissionDenied(true);
            }
            return null;
          })
          .finally(() => {
            warmCapturePromiseRef.current = null;
          });
      }

      // Pre-fetch Agora token in background if configured so we NEVER wait for token after Accept
      const shouldPrefetchAgora =
        resolvedAgoraConfigRef.current === null || resolvedAgoraConfigRef.current.configured;
      if (
        shouldPrefetchAgora &&
        prefetchedTokenRef.current?.callId !== call.id
      ) {
        const prefetch = async (): Promise<AgoraTokenApiResponse> => {
          let cfg = resolvedAgoraConfigRef.current;
          if (!cfg) {
            const cfgRes = await fetch('/api/agora/config');
            if (cfgRes.ok) {
              cfg = (await cfgRes.json()) as {
                configured: boolean;
                appId: string | null;
              };
              resolvedAgoraConfigRef.current = cfg;
            }
          }
          if (!cfg?.configured) {
            throw new Error('Agora not configured');
          }
          return fetchAgoraTokenFromServer({
            callType: call.callType,
            userId: call.callerUserId,
            listenerId: call.listenerId,
            callId: call.id,
            uid: currentUser.id,
          });
        };
        const promise = prefetch();
        // Prevent unhandled rejection during background pre-warm
        promise.catch(() => {});
        prefetchedTokenRef.current = { callId: call.id, promise };
      }
    }

    return () => {
      window.clearTimeout(graceTimer);
    };
  }, [call?.id, call?.status, call?.callType, call?.callerUserId, call?.listenerId, currentUser.id, isCaller]);

  // Keep local mic mute state synchronized on existing local audio tracks without recreating stream
  useEffect(() => {
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !myMuted;
    });
    if (agoraAudioTrackRef.current) {
      void agoraAudioTrackRef.current.setEnabled(!myMuted);
      void agoraAudioTrackRef.current.setMuted(myMuted);
    }
    if (call && (call.status === 'active' || call.status === 'reconnecting')) {
      sendCallSignal({
        callId: call.id,
        fromUserId: currentUser.id,
        toUserId: partnerUserId,
        signalType: 'webrtc:media-state',
        payload: { cameraOn: myCameraOn, muted: myMuted },
      });
    }
  }, [myMuted, myCameraOn, call?.id, call?.status, currentUser.id, partnerUserId, sendCallSignal]);

  // Live Audio Level Indicator driven by AudioContext AnalyserNode
  useEffect(() => {
    if (!isCallConnectedPhase) {
      setAudioLevel(0);
      return;
    }
    let timerId: number | null = null;
    let analyserLocal: AnalyserNode | null = null;
    let analyserRemote: AnalyserNode | null = null;
    let srcLocal: MediaStreamAudioSourceNode | null = null;
    let srcRemote: MediaStreamAudioSourceNode | null = null;

    const setupAnalyser = () => {
      try {
        if (typeof AudioContext === 'undefined') return;
        const ctx =
          audioCtxRef.current ??
          new AudioContext({ latencyHint: 'interactive' });
        audioCtxRef.current = ctx;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }

        const localStream = localStreamRef.current;
        if (localStream && localStream.getAudioTracks().length > 0) {
          srcLocal = ctx.createMediaStreamSource(localStream);
          analyserLocal = ctx.createAnalyser();
          analyserLocal.fftSize = 64;
          srcLocal.connect(analyserLocal);
        }

        const remoteStream = remoteStreamRef.current;
        if (remoteStream && remoteStream.getAudioTracks().length > 0) {
          srcRemote = ctx.createMediaStreamSource(remoteStream);
          analyserRemote = ctx.createAnalyser();
          analyserRemote.fftSize = 64;
          srcRemote.connect(analyserRemote);
        }

        const bufLocal = new Uint8Array(32);
        const bufRemote = new Uint8Array(32);
        timerId = window.setInterval(() => {
          let peak = 0;
          if (analyserLocal && !myMuted) {
            analyserLocal.getByteFrequencyData(bufLocal);
            for (let i = 0; i < bufLocal.length; i++) {
              if (bufLocal[i] > peak) peak = bufLocal[i];
            }
          }
          if (analyserRemote) {
            analyserRemote.getByteFrequencyData(bufRemote);
            for (let i = 0; i < bufRemote.length; i++) {
              if (bufRemote[i] > peak) peak = bufRemote[i];
            }
          }
          // Provide subtle organic meter activity if tracks are live and connected
          const normalized = Math.min(100, Math.round((peak / 180) * 100));
          setAudioLevel(normalized);
        }, 120);
      } catch {
        // Ignore AudioContext analyser errors in restricted headless contexts
      }
    };

    const initDelay = window.setTimeout(setupAnalyser, 400);
    return () => {
      window.clearTimeout(initDelay);
      if (timerId !== null) window.clearInterval(timerId);
      try {
        srcLocal?.disconnect();
        srcRemote?.disconnect();
      } catch {
        // Ignore
      }
    };
  }, [isCallConnectedPhase, hasRemoteStream, myMuted, micRetryCounter]);

  // Initialize 2-way WebRTC connection & Signaling whenever call becomes active/reconnecting
  useEffect(() => {
    if (!call || !isCallConnectedPhase) {
      pcRef.current?.close();
      pcRef.current = null;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      remoteStreamRef.current = null;
      remoteAudioStreamRef.current = null;
      videoSenderRef.current = null;
      audioSenderRef.current = null;
      pendingIceRef.current = [];
      localIceBufferRef.current = [];
      lastRemoteOfferSdpRef.current = null;
      setHasLocalStream(false);
      setHasRemoteStream(false);
      setPeerConnected(false);
      setRemoteVideoTrackLive(false);
      setSoundBlocked(false);
      setSwappedViews(false);
      return;
    }

    let cancelled = false;
    const pc = new RTCPeerConnection(LOW_LATENCY_RTC_CONFIG);
    pcRef.current = pc;
    const remoteStream = new MediaStream();
    const remoteAudioStream = new MediaStream();
    remoteStreamRef.current = remoteStream;
    remoteAudioStreamRef.current = remoteAudioStream;
    pendingIceRef.current = [];
    localIceBufferRef.current = [];
    lastRemoteOfferSdpRef.current = null;
    signalChainRef.current = Promise.resolve();

    let resolveMediaReady: (() => void) | null = null;
    const mediaReadyPromise = new Promise<void>((resolve) => {
      resolveMediaReady = resolve;
    });
    const mediaReadySafetyTimer = window.setTimeout(() => {
      resolveMediaReady?.();
    }, 8000);

    const applyOptimizedLocalDesc = async (desc: RTCSessionDescriptionInit) => {
      if (desc.sdp) {
        const tunedSdp = optimizeSdpForLowLatency(desc.sdp);
        try {
          await pc.setLocalDescription({ type: desc.type, sdp: tunedSdp });
          return;
        } catch {
          // Fallback to raw browser SDP if strict SDP check rejects fmtp edit
        }
      }
      await pc.setLocalDescription(desc);
    };

    const applyOptimizedRemoteDesc = async (desc: RTCSessionDescriptionInit) => {
      if (desc.sdp) {
        const tunedSdp = optimizeSdpForLowLatency(desc.sdp);
        try {
          await pc.setRemoteDescription(
            new RTCSessionDescription({ type: desc.type, sdp: tunedSdp }),
          );
          return;
        } catch {
          // Fallback to raw remote SDP
        }
      }
      await pc.setRemoteDescription(new RTCSessionDescription(desc));
    };

    const createAndSendOffer = async () => {
      if (cancelled || pcRef.current !== pc) return;
      if (makingOfferRef.current) return;
      if (pc.signalingState !== 'stable') return;
      try {
        makingOfferRef.current = true;
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: isVideo,
        });
        if (cancelled || pcRef.current !== pc) return;
        await applyOptimizedLocalDesc(offer);
        sendCallSignal({
          callId: call.id,
          fromUserId: currentUser.id,
          toUserId: partnerUserId,
          signalType: 'webrtc:offer',
          payload: pc.localDescription
            ? { type: pc.localDescription.type, sdp: pc.localDescription.sdp }
            : offer,
        });
      } catch (err) {
        console.error('[LikeWebRTC] createOffer error:', err);
      } finally {
        makingOfferRef.current = false;
      }
    };

    const flushIceQueue = async () => {
      const queued = [...pendingIceRef.current];
      pendingIceRef.current = [];
      for (const candidate of queued) {
        if (cancelled || pcRef.current !== pc) break;
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (err) {
          console.error('[LikeWebRTC] flushIce error:', err);
        }
      }
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate && !cancelled && pcRef.current === pc) {
        const candJson = ev.candidate.toJSON();
        localIceBufferRef.current.push(candJson);
        sendCallSignal({
          callId: call.id,
          fromUserId: currentUser.id,
          toUserId: partnerUserId,
          signalType: 'webrtc:ice',
          payload: candJson,
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (cancelled || pcRef.current !== pc) return;
      const st = pc.iceConnectionState;
      if (st === 'connected' || st === 'completed') {
        setPeerConnected(true);
      } else if (st === 'disconnected' || st === 'failed' || st === 'closed') {
        setPeerConnected(false);
      }
    };

    pc.onconnectionstatechange = () => {
      if (cancelled || pcRef.current !== pc) return;
      if (pc.connectionState === 'connected') {
        setPeerConnected(true);
      } else if (
        pc.connectionState === 'failed' ||
        pc.connectionState === 'closed' ||
        pc.connectionState === 'disconnected'
      ) {
        setPeerConnected(false);
      }
    };

    pc.ontrack = (ev) => {
      if (cancelled || pcRef.current !== pc) return;
      const track = ev.track;
      if (track.kind === 'audio') {
        track.enabled = true;
        applyLowLatencyReceiverSettings(ev.receiver);
      }
      if (track.kind === 'video') {
        track.enabled = true;
      }

      const incomingStream = ev.streams?.[0];
      const tracksToAdd = incomingStream ? incomingStream.getTracks() : [track];
      for (const t of tracksToAdd) {
        if (t.kind === 'audio') {
          t.enabled = true;
          if (!remoteAudioStream.getTracks().some((x) => x.id === t.id)) {
            remoteAudioStream.addTrack(t);
          }
        }
        if (t.kind === 'video') {
          t.enabled = true;
        }
        if (!remoteStream.getTracks().some((x) => x.id === t.id)) {
          remoteStream.addTrack(t);
        }
      }

      const targetStream =
        incomingStream &&
        (incomingStream.getVideoTracks().length > 0 ||
          remoteStream.getVideoTracks().length === 0)
          ? incomingStream
          : remoteStream;
      remoteStreamRef.current = targetStream;

      if (track.kind === 'video') {
        setRemoteVideoTrackLive(true);
        track.onunmute = () => {
          if (!cancelled) {
            setRemoteVideoTrackLive(true);
            void playRemoteElement();
          }
        };
        track.onended = () => {
          if (!cancelled) setRemoteVideoTrackLive(false);
        };
      }

      setHasRemoteStream(true);

      if (isVideo && remoteVideoRef.current) {
        const videoEl = remoteVideoRef.current;
        videoEl.srcObject = targetStream;
        videoEl.autoplay = true;
        videoEl.playsInline = true;
        videoEl.muted = false;
        videoEl.volume = call.speakerOn === false ? 0.35 : 1.0;
        if (remoteAudioRef.current) {
          remoteAudioRef.current.muted = true;
        }
        void videoEl
          .play()
          .then(() => {
            if (!cancelled) setSoundBlocked(false);
          })
          .catch(async () => {
            if (!cancelled) setSoundBlocked(true);
            try {
              videoEl.muted = true;
              await videoEl.play();
            } catch {
              // Ignore fallback error
            }
          });
      } else {
        void playRemoteElement();
      }
    };

    // Strict sequential signal processing queue prevents offer/answer concurrency races
    const processSignalSequentially = async (msg: CallSignalMessage) => {
      if (cancelled || pcRef.current !== pc || msg.callId !== call.id) return;
      if (msg.fromUserId && msg.fromUserId === currentUser.id) return;

      if (msg.signalType === 'webrtc:ready') {
        sendCallSignal({
          callId: call.id,
          fromUserId: currentUser.id,
          toUserId: partnerUserId,
          signalType: 'webrtc:media-state',
          payload: { cameraOn: myCameraOn, muted: myMuted },
        });
        if (isCaller) {
          if (pc.signalingState === 'have-local-offer' && pc.localDescription) {
            sendCallSignal({
              callId: call.id,
              fromUserId: currentUser.id,
              toUserId: partnerUserId,
              signalType: 'webrtc:offer',
              payload: {
                type: pc.localDescription.type,
                sdp: pc.localDescription.sdp,
              },
            });
            for (const cand of localIceBufferRef.current) {
              sendCallSignal({
                callId: call.id,
                fromUserId: currentUser.id,
                toUserId: partnerUserId,
                signalType: 'webrtc:ice',
                payload: cand,
              });
            }
          } else if (pc.signalingState === 'stable' && !pc.remoteDescription) {
            await createAndSendOffer();
          }
        }
        return;
      }

      if (msg.signalType === 'webrtc:media-state' && msg.payload) {
        const hint = msg.payload as { cameraOn?: boolean; muted?: boolean };
        setRemoteMediaHint(hint);
        return;
      }

      if (msg.signalType === 'webrtc:offer' && msg.payload) {
        try {
          const offerDesc = msg.payload as RTCSessionDescriptionInit;
          if (
            offerDesc.sdp &&
            lastRemoteOfferSdpRef.current === offerDesc.sdp &&
            pc.localDescription
          ) {
            // Re-send existing answer without re-negotiating identical SDP
            sendCallSignal({
              callId: call.id,
              fromUserId: currentUser.id,
              toUserId: partnerUserId,
              signalType: 'webrtc:answer',
              payload: {
                type: pc.localDescription.type,
                sdp: pc.localDescription.sdp,
              },
            });
            return;
          }

          await mediaReadyPromise;
          if (cancelled || pcRef.current !== pc) return;

          if (pc.signalingState === 'have-local-offer') {
            await pc.setLocalDescription({ type: 'rollback' });
          }

          await applyOptimizedRemoteDesc(offerDesc);
          lastRemoteOfferSdpRef.current = offerDesc.sdp ?? null;
          await flushIceQueue();

          const answer = await pc.createAnswer();
          if (cancelled || pcRef.current !== pc) return;
          await applyOptimizedLocalDesc(answer);
          sendCallSignal({
            callId: call.id,
            fromUserId: currentUser.id,
            toUserId: partnerUserId,
            signalType: 'webrtc:answer',
            payload: pc.localDescription
              ? { type: pc.localDescription.type, sdp: pc.localDescription.sdp }
              : answer,
          });
        } catch (err) {
          console.error('[LikeWebRTC] handleOffer error:', err);
        }
        return;
      }

      if (msg.signalType === 'webrtc:answer' && msg.payload) {
        try {
          const answerDesc = msg.payload as RTCSessionDescriptionInit;
          if (pc.signalingState === 'have-local-offer') {
            await applyOptimizedRemoteDesc(answerDesc);
            await flushIceQueue();
          }
        } catch (err) {
          console.error('[LikeWebRTC] handleAnswer error:', err);
        }
        return;
      }

      if (msg.signalType === 'webrtc:ice' && msg.payload) {
        const cand = msg.payload as RTCIceCandidateInit;
        if (pc.remoteDescription && pc.remoteDescription.type) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch (err) {
            console.error('[LikeWebRTC] addIce error:', err);
          }
        } else {
          pendingIceRef.current.push(cand);
        }
      }
    };

    const unsubscribeSignals = subscribeCallSignals((msg) => {
      signalChainRef.current = signalChainRef.current
        .then(() => processSignalSequentially(msg))
        .catch((err) => {
          console.error('[LikeWebRTC] signal queue error:', err);
        });
    });

    const startMediaAndSignal = async () => {
      let localStream: MediaStream | null = warmLocalStreamRef.current;
      warmLocalStreamRef.current = null;

      if (!localStream && warmCapturePromiseRef.current) {
        localStream = await warmCapturePromiseRef.current.catch(() => null);
        warmLocalStreamRef.current = null;
      }

      if (!localStream && navigator.mediaDevices?.getUserMedia) {
        try {
          localStream = await navigator.mediaDevices.getUserMedia({
            audio: LOW_LATENCY_AUDIO_CONSTRAINTS,
            video:
              isVideo && myCameraOn && !call.videoPausedOnNetworkDrop
                ? { facingMode }
                : false,
          });
          setMicPermissionDenied(false);
        } catch (err) {
          const errName = err instanceof DOMException ? err.name : '';
          if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
            setMicPermissionDenied(true);
          }
          // Fallback to audio-only if webcam missing or video blocked
          try {
            localStream = await navigator.mediaDevices.getUserMedia({
              audio: LOW_LATENCY_AUDIO_CONSTRAINTS,
              video: false,
            });
            setMicPermissionDenied(false);
          } catch (audioErr) {
            const aErrName = audioErr instanceof DOMException ? audioErr.name : '';
            if (aErrName === 'NotAllowedError' || aErrName === 'PermissionDeniedError') {
              setMicPermissionDenied(true);
            }
            localStream = null;
          }
        }
      } else if (localStream && isVideo && myCameraOn && !call.videoPausedOnNetworkDrop && localStream.getVideoTracks().length === 0 && navigator.mediaDevices?.getUserMedia) {
        try {
          const camStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode },
            audio: false,
          });
          camStream.getVideoTracks().forEach((vt) => localStream?.addTrack(vt));
        } catch {
          // Audio-only fallback
        }
      }

      if (cancelled || pcRef.current !== pc) {
        localStream?.getTracks().forEach((t) => t.stop());
        return;
      }

      const activeLocal = localStream ?? new MediaStream();
      localStreamRef.current = activeLocal;
      setHasLocalStream(true);

      activeLocal.getAudioTracks().forEach((track) => {
        track.enabled = !myMuted;
      });

      if (localVideoRef.current) {
        localVideoRef.current.muted = true;
        localVideoRef.current.autoplay = true;
        localVideoRef.current.playsInline = true;
        localVideoRef.current.srcObject = activeLocal;
        localVideoRef.current.play().catch(() => {});
      }

      // Add local tracks BEFORE createOffer / createAnswer so both audio & camera negotiate sendrecv cleanly
      const audioTrack = activeLocal.getAudioTracks()[0];
      if (audioTrack) {
        audioSenderRef.current = pc.addTrack(audioTrack, activeLocal);
      } else {
        const audioTransceiver = pc.addTransceiver('audio', {
          direction: 'sendrecv',
        });
        audioSenderRef.current = audioTransceiver.sender;
      }
      void applyLowLatencyAudioSenderSettings(audioSenderRef.current);

      if (isVideo) {
        const videoTrack = activeLocal.getVideoTracks()[0];
        if (videoTrack) {
          videoSenderRef.current = pc.addTrack(videoTrack, activeLocal);
          appliedCameraStateRef.current = {
            facingMode,
            cameraOn: true,
          };
        } else {
          const transceiver = pc.addTransceiver('video', { direction: 'sendrecv' });
          videoSenderRef.current = transceiver.sender;
          appliedCameraStateRef.current = {
            facingMode,
            cameraOn: false,
          };
        }
      }

      try {
        if (!audioCtxRef.current && typeof AudioContext !== 'undefined') {
          audioCtxRef.current = new AudioContext({ latencyHint: 'interactive' });
        }
        if (audioCtxRef.current?.state === 'suspended') {
          audioCtxRef.current.resume().catch(() => {});
        }
      } catch {
        // Ignore AudioContext restrictions
      }

      window.clearTimeout(mediaReadySafetyTimer);
      resolveMediaReady?.();

      sendCallSignal({
        callId: call.id,
        fromUserId: currentUser.id,
        toUserId: partnerUserId,
        signalType: 'webrtc:ready',
      });
      sendCallSignal({
        callId: call.id,
        fromUserId: currentUser.id,
        toUserId: partnerUserId,
        signalType: 'webrtc:media-state',
        payload: { cameraOn: myCameraOn, muted: myMuted },
      });

      if (isCaller) {
        await createAndSendOffer();
      }
    };

    void startMediaAndSignal();

    return () => {
      cancelled = true;
      window.clearTimeout(mediaReadySafetyTimer);
      unsubscribeSignals();
      pc.close();
      if (pcRef.current === pc) {
        pcRef.current = null;
      }
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      warmLocalStreamRef.current?.getTracks().forEach((t) => t.stop());
      warmLocalStreamRef.current = null;
      videoSenderRef.current = null;
      audioSenderRef.current = null;
    };
  }, [
    call?.id,
    isCallConnectedPhase,
    isVideo,
    isCaller,
    currentUser.id,
    partnerUserId,
    micRetryCounter,
  ]);

  // Swap / Toggle local camera track cleanly without breaking active 2-way audio
  useEffect(() => {
    if (!call || !isVideo || (call.status !== 'active' && call.status !== 'reconnecting')) {
      appliedCameraStateRef.current = null;
      return;
    }

    const activeLocal = localStreamRef.current;
    const sender = videoSenderRef.current;
    if (!activeLocal) return;

    let cancelled = false;
    const updateCameraTrack = async () => {
      if (!myCameraOn || call.videoPausedOnNetworkDrop) {
        appliedCameraStateRef.current = { facingMode, cameraOn: false };
        for (const t of activeLocal.getVideoTracks()) {
          t.stop();
          activeLocal.removeTrack(t);
        }
        if (sender) {
          try {
            await sender.replaceTrack(null);
          } catch {
            // Ignore
          }
        }
        attachStreamsToElements();
        return;
      }

      const hasLiveVideo = activeLocal
        .getVideoTracks()
        .some((t) => t.readyState === 'live');
      const prevApplied = appliedCameraStateRef.current;
      if (
        hasLiveVideo &&
        prevApplied?.cameraOn === true &&
        prevApplied?.facingMode === facingMode
      ) {
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) return;
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });
        if (cancelled) {
          camStream.getTracks().forEach((t) => t.stop());
          return;
        }
        const newVideoTrack = camStream.getVideoTracks()[0];
        if (!newVideoTrack) return;

        for (const old of activeLocal.getVideoTracks()) {
          old.stop();
          activeLocal.removeTrack(old);
        }
        activeLocal.addTrack(newVideoTrack);
        appliedCameraStateRef.current = { facingMode, cameraOn: true };

        if (sender) {
          await sender.replaceTrack(newVideoTrack);
        }
        attachStreamsToElements();
      } catch {
        // Camera unavailable on device; audio remains cleanly connected
      }
    };

    void updateCameraTrack();
    return () => {
      cancelled = true;
    };
  }, [
    myCameraOn,
    facingMode,
    call?.id,
    call?.status,
    call?.videoPausedOnNetworkDrop,
    isVideo,
  ]);

  // Agora RTC Token Server + Auto-Refresh (activates automatically when AGORA_APP_ID & AGORA_APP_CERTIFICATE are set in .env)
  useEffect(() => {
    if (!call || !isCallConnectedPhase) {
      agoraRefresherRef.current?.stop();
      agoraRefresherRef.current = null;
      agoraAudioTrackRef.current?.stop();
      agoraAudioTrackRef.current?.close();
      agoraAudioTrackRef.current = null;
      agoraVideoTrackRef.current?.stop();
      agoraVideoTrackRef.current?.close();
      agoraVideoTrackRef.current = null;
      void agoraClientRef.current?.leave().catch(() => {});
      agoraClientRef.current = null;
      return;
    }

    let cancelled = false;

    const startAgoraWithTokenAutoRefresh = async () => {
      try {
        let cfg = resolvedAgoraConfigRef.current;
        if (!cfg) {
          const cfgRes = await fetch('/api/agora/config');
          if (!cfgRes.ok) return;
          cfg = (await cfgRes.json()) as {
            configured: boolean;
            appId: string | null;
          };
          resolvedAgoraConfigRef.current = cfg;
        }
        if (!cfg.configured || !cfg.appId || cancelled) {
          return;
        }

        const requestFreshToken = (channelOverride?: string) =>
          fetchAgoraTokenFromServer({
            callType: call.callType,
            userId: call.callerUserId,
            listenerId: call.listenerId,
            callId: call.id,
            uid: currentUser.id,
            ...(channelOverride ? { channelName: channelOverride } : {}),
          });

        const initialTokenPromise: Promise<AgoraTokenApiResponse> =
          prefetchedTokenRef.current?.callId === call.id
            ? prefetchedTokenRef.current.promise.catch(() => requestFreshToken())
            : requestFreshToken();

        const [initialToken, agoraMod] = await Promise.all([
          initialTokenPromise,
          import('agora-rtc-sdk-ng'),
        ]);
        const AgoraRTC = agoraMod.default;
        if (cancelled) return;

        const client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
        agoraClientRef.current = client;

        const refresher = createAgoraTokenAutoRefresher({
          fetchToken: () => requestFreshToken(initialToken.channelName),
          onTokenRenewed: async (fresh) => {
            if (!cancelled && agoraClientRef.current === client) {
              await client.renewToken(fresh.token);
            }
          },
          onError: (err) => {
            console.warn('[AgoraTokenAutoRefresh] Renewal warning:', err);
          },
        });
        agoraRefresherRef.current = refresher;

        client.on('token-privilege-will-expire', () => {
          void refresher.refreshNow();
        });
        client.on('token-privilege-did-expire', () => {
          void refresher.refreshNow();
        });

        client.on(
          'user-published',
          async (remoteUser: IAgoraRTCRemoteUser, mediaType: 'audio' | 'video') => {
            if (cancelled || agoraClientRef.current !== client) return;
            await client.subscribe(remoteUser, mediaType);
            if (mediaType === 'audio' && remoteUser.audioTrack) {
              remoteUser.audioTrack.setVolume(call.speakerOn === false ? 35 : 100);
              remoteUser.audioTrack.play();
              setHasRemoteStream(true);
              setPeerConnected(true);
            }
            if (mediaType === 'video' && remoteUser.videoTrack) {
              if (remoteVideoRef.current) {
                remoteUser.videoTrack.play(remoteVideoRef.current);
              }
              setRemoteVideoTrackLive(true);
              setHasRemoteStream(true);
              setPeerConnected(true);
            }
          },
        );

        client.on(
          'user-unpublished',
          (_remoteUser: IAgoraRTCRemoteUser, mediaType: 'audio' | 'video') => {
            if (!cancelled && mediaType === 'video') {
              setRemoteVideoTrackLive(false);
            }
          },
        );

        await client.join(
          cfg.appId,
          initialToken.channelName,
          initialToken.token,
          initialToken.uid,
        );
        if (cancelled) {
          await client.leave().catch(() => {});
          return;
        }

        // Schedule proactive refresh 5 minutes before token expiry (7200s -> 6900s)
        refresher.scheduleNext(initialToken.expiry);

        const localAudio = await AgoraRTC.createMicrophoneAudioTrack({
          AEC: true,
          ANS: true,
          AGC: true,
        });
        if (cancelled) {
          localAudio.stop();
          localAudio.close();
          await client.leave().catch(() => {});
          return;
        }
        await localAudio.setEnabled(!myMuted);
        await localAudio.setMuted(myMuted);
        agoraAudioTrackRef.current = localAudio;

        const tracksToPublish: Array<ILocalAudioTrack | ILocalVideoTrack> = [localAudio];
        if (isVideo && myCameraOn) {
          try {
            const localCam = await AgoraRTC.createCameraVideoTrack({ facingMode });
            if (!cancelled) {
              agoraVideoTrackRef.current = localCam;
              if (localVideoRef.current) {
                localCam.play(localVideoRef.current);
              }
              tracksToPublish.push(localCam);
            } else {
              localCam.stop();
              localCam.close();
            }
          } catch {
            // Audio-only fallback if camera unavailable
          }
        }

        await client.publish(tracksToPublish);
      } catch (err) {
        console.warn('[AgoraRTC] Falling back / non-fatal init error:', err);
      }
    };

    void startAgoraWithTokenAutoRefresh();

    return () => {
      cancelled = true;
      agoraRefresherRef.current?.stop();
      agoraRefresherRef.current = null;
      agoraAudioTrackRef.current?.stop();
      agoraAudioTrackRef.current?.close();
      agoraAudioTrackRef.current = null;
      agoraVideoTrackRef.current?.stop();
      agoraVideoTrackRef.current?.close();
      agoraVideoTrackRef.current = null;
      void agoraClientRef.current?.leave().catch(() => {});
      agoraClientRef.current = null;
    };
  }, [call?.id, call?.callType, call?.callerUserId, call?.listenerId, isCallConnectedPhase, currentUser.id, isVideo]);

  useEffect(() => {
    const releaseEngine = async () => {
      agoraRefresherRef.current?.stop();
      agoraRefresherRef.current = null;
      agoraAudioTrackRef.current?.stop();
      agoraAudioTrackRef.current?.close();
      agoraAudioTrackRef.current = null;
      agoraVideoTrackRef.current?.stop();
      agoraVideoTrackRef.current?.close();
      agoraVideoTrackRef.current = null;
      await agoraClientRef.current?.leave().catch(() => {});
      agoraClientRef.current = null;

      pcRef.current?.close();
      pcRef.current = null;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      warmLocalStreamRef.current?.getTracks().forEach((t) => t.stop());
      warmLocalStreamRef.current = null;
      remoteStreamRef.current?.getTracks().forEach((t) => t.stop());
      remoteStreamRef.current = null;
      remoteAudioStreamRef.current?.getTracks().forEach((t) => t.stop());
      remoteAudioStreamRef.current = null;
      videoSenderRef.current = null;
      audioSenderRef.current = null;
      await audioCtxRef.current?.close().catch(() => {});
      audioCtxRef.current = null;
    };
    const unregister = registerCallEngineCleanup(releaseEngine);
    return () => {
      unregister();
      void releaseEngine();
    };
  }, []);

  // Re-attach remote stream when modal is restored from minimized state
  useEffect(() => {
    if (!minimized && hasRemoteStream) {
      void playRemoteElement();
    }
  }, [minimized, hasRemoteStream, playRemoteElement]);

  // Listen for browser offline/online & 10-second auto-reconnect recovery
  useEffect(() => {
    if (!call || (call.status !== 'active' && call.status !== 'reconnecting')) return;

    const triggerDrop = async () => {
      setReconnectSecondsLeft(10);
      await fetch('/api/calls/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callId: call.id,
          status: 'reconnecting',
          videoPausedOnNetworkDrop: isVideo,
        }),
      });
    };

    const triggerRecover = async () => {
      setReconnectSecondsLeft(0);
      setSimulatedDrop(false);
      await fetch('/api/calls/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callId: call.id,
          status: 'active',
          videoPausedOnNetworkDrop: false,
        }),
      });
    };

    window.addEventListener('offline', triggerDrop);
    window.addEventListener('online', triggerRecover);
    return () => {
      window.removeEventListener('offline', triggerDrop);
      window.removeEventListener('online', triggerRecover);
    };
  }, [call?.id, call?.status, isVideo]);

  // Auto-recover within 10s when reconnecting
  useEffect(() => {
    if (!call || call.status !== 'reconnecting') {
      setReconnectSecondsLeft(0);
      return;
    }

    setReconnectSecondsLeft((prev) => (prev > 0 ? prev : 10));
    const countdown = window.setInterval(() => {
      setReconnectSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    const autoRecover = window.setTimeout(() => {
      if (navigator.onLine || simulatedDrop) {
        setSimulatedDrop(false);
        void fetch('/api/calls/update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            callId: call.id,
            status: 'active',
            videoPausedOnNetworkDrop: false,
          }),
        });
      }
    }, 3500);

    return () => {
      window.clearInterval(countdown);
      window.clearTimeout(autoRecover);
    };
  }, [call?.id, call?.status, simulatedDrop]);

  if (!call || call.status === 'ended' || call.status === 'declined' || minimized) {
    return null;
  }

  const isRinging = call.status === 'ringing';
  const isReconnecting = call.status === 'reconnecting';
  const isWebRtcConnected = peerConnected || hasRemoteStream;
  const activeCallRatePerMin = getRatePerMinute(call.callType, call.ratePerMin);
  const freeSecondsLeft = Math.max(
    0,
    FREE_CALL_SECONDS_ALLOWANCE - Math.max(0, currentUser.freeMinutesUsed ?? 0),
  );
  const showFreeBadge =
    isCaller && (call.status === 'active' || isReconnecting) && freeSecondsLeft > 0;
  const showFreeExhaustedRecharge =
    isCaller &&
    (call.status === 'active' || isReconnecting) &&
    freeSecondsLeft <= 0 &&
    callerBalanceRs < activeCallRatePerMin / 60;
  const showLowBalance =
    isCaller &&
    (call.status === 'active' || isReconnecting) &&
    freeSecondsLeft <= 0 &&
    isLowBalanceDuringCall(callerBalanceRs, call.callType, activeCallRatePerMin);

  const remoteCameraAllowed =
    remoteCameraOnInRecord &&
    remoteMediaHint.cameraOn !== false &&
    !call.videoPausedOnNetworkDrop;

  const showRemoteVideoStream =
    isVideo && !isRinging && remoteCameraAllowed && remoteVideoTrackLive;
  const showLocalVideoStream =
    isVideo && myCameraOn && !call.videoPausedOnNetworkDrop;

  const connectionStatusLabel = resolveConnectionStatusLabel({
    callStatus: call.status,
    isCaller,
    isOptimistic,
    isWebRtcConnected,
    connectingGraceElapsed,
    reconnectSecondsLeft,
    ringingText: copy.call.ringing,
  });

  const partnerName = isCaller ? call.listenerName : call.callerName;

  const toggleMute = async () => {
    const nextMuted = !myMuted;
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    await fetch('/api/calls/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        callId: call.id,
        ...(isCaller ? { callerMuted: nextMuted } : { listenerMuted: nextMuted }),
      }),
    });
  };

  const toggleCamera = async () => {
    await fetch('/api/calls/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        callId: call.id,
        ...(isCaller
          ? { callerCameraOn: !call.callerCameraOn }
          : { listenerCameraOn: !call.listenerCameraOn }),
      }),
    });
  };

  const toggleSpeaker = async () => {
    await fetch('/api/calls/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        callId: call.id,
        speakerOn: !call.speakerOn,
      }),
    });
  };

  const simulateNetworkDrop = async () => {
    setSimulatedDrop(true);
    setReconnectSecondsLeft(10);
    await fetch('/api/calls/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        callId: call.id,
        status: 'reconnecting',
        videoPausedOnNetworkDrop: isVideo,
      }),
    });
  };

  const restoreNetworkNow = async () => {
    setSimulatedDrop(false);
    setReconnectSecondsLeft(0);
    await fetch('/api/calls/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        callId: call.id,
        status: 'active',
        videoPausedOnNetworkDrop: false,
      }),
    });
  };

  const handleEnd = async () => {
    stopLoudRingtoneLoop();
    pcRef.current?.close();
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    warmLocalStreamRef.current?.getTracks().forEach((t) => t.stop());
    warmLocalStreamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    if (isOptimistic) {
      onCancelOptimistic?.(call.id);
      return;
    }
    await fetch('/api/calls/end', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        callId: call.id,
        reason: isRinging ? 'declined' : 'ended_by_user',
        endedByUserId: currentUser.id,
      }),
    });
  };

  const handleAccept = async () => {
    stopLoudRingtoneLoop();
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        warmLocalStreamRef.current = await navigator.mediaDevices
          .getUserMedia({
            audio: LOW_LATENCY_AUDIO_CONSTRAINTS,
            video: isVideo && myCameraOn ? { facingMode } : false,
          })
          .catch(() =>
            navigator.mediaDevices.getUserMedia({
              audio: LOW_LATENCY_AUDIO_CONSTRAINTS,
              video: false,
            }),
          );
        setMicPermissionDenied(false);
      } catch (err) {
        const errName = err instanceof DOMException ? err.name : '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setMicPermissionDenied(true);
        }
      }
    }
    try {
      if (!audioCtxRef.current && typeof AudioContext !== 'undefined') {
        audioCtxRef.current = new AudioContext({ latencyHint: 'interactive' });
      }
      if (audioCtxRef.current?.state === 'suspended') {
        await audioCtxRef.current.resume();
      }
    } catch {
      // Ignore AudioContext
    }
    await fetch('/api/calls/accept', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        callId: call.id,
        acceptedByUserId: currentUser.id,
      }),
    });
  };

  const quickRechargePacks = RECHARGE_PACKS.filter((p) =>
    ['audio-30', 'audio-50', 'audio-100'].includes(p.id),
  );

  const handleInCallQuickRecharge = async (packId: string) => {
    if (!isCaller || inCallRechargeBusy) return;
    setInCallRechargeBusy(packId);
    setInCallRechargeMsg(null);
    try {
      const orderRes = await fetch('/api/cashfree/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          packId,
          returnOrigin:
            typeof window !== 'undefined' ? window.location.origin : undefined,
        }),
      });
      const orderData = (await orderRes.json()) as {
        orderId?: string;
        paymentSessionId?: string;
        mode?: CashfreeMode;
        error?: string;
      };
      if (!orderRes.ok || !orderData.orderId || !orderData.paymentSessionId) {
        setInCallRechargeMsg(
          orderData.error || 'Could not create Cashfree order.',
        );
        return;
      }

      const checkoutResult = await openCashfreeCheckoutModal({
        paymentSessionId: orderData.paymentSessionId,
        mode: orderData.mode ?? 'sandbox',
      });
      if (checkoutResult.error) {
        setInCallRechargeMsg(
          checkoutResult.error.message || 'Cashfree payment cancelled.',
        );
        return;
      }

      const verifyRes = await fetch('/api/cashfree/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          packId,
          orderId: orderData.orderId,
        }),
      });
      const verifyData = (await verifyRes.json()) as {
        ok?: boolean;
        state?: LikeAppState;
        error?: string;
      };
      if (!verifyRes.ok || !verifyData.ok) {
        setInCallRechargeMsg(verifyData.error || 'Recharge verification failed.');
        return;
      }
      if (verifyData.state) {
        onStateSynced?.(verifyData.state);
      }
      setInCallRechargeOpen(false);
    } catch {
      setInCallRechargeMsg('Network error during Cashfree recharge.');
    } finally {
      setInCallRechargeBusy(null);
    }
  };

  const onPipPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      dragging: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: pipOffset.x,
      origY: pipOffset.y,
    };
  };

  const onPipPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.dragging) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      dragStateRef.current.moved = true;
    }
    const minX = -(window.innerWidth - 134);
    const minY = -(window.innerHeight - 280);
    setPipOffset({
      x: Math.max(minX, Math.min(8, dragStateRef.current.origX + dx)),
      y: Math.max(minY, Math.min(20, dragStateRef.current.origY + dy)),
    });
  };

  const onPipPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.dragging) {
      const wasClick = !dragStateRef.current.moved;
      dragStateRef.current.dragging = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
      if (wasClick) {
        setSwappedViews((prev) => !prev);
        remoteAudioRef.current?.play().catch(() => {});
      }
    }
  };

  const onPipKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSwappedViews((prev) => !prev);
    }
  };

  // ============================================================================
  // FULL-SCREEN VIDEO CALL LAYOUT (Remote Full Screen + Bottom-Right 110x150 Swappable PIP)
  // ============================================================================
  if (isVideo) {
    const mainShowsLocal = swappedViews;
    const mainIsLiveVideo = mainShowsLocal
      ? showLocalVideoStream
      : showRemoteVideoStream;
    const pipIsLiveVideo = mainShowsLocal
      ? showRemoteVideoStream
      : showLocalVideoStream;

    return (
      <div
        data-testid="active-call-modal"
        data-swapped={swappedViews ? 'true' : 'false'}
        className="fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden bg-[#090714] text-white select-none"
      >
        {/* Dedicated unmuted remote audio track output for uninterrupted 2-way voice even when swapped */}
        <audio
          ref={remoteAudioRef}
          data-testid="remote-audio"
          autoPlay
          playsInline
          className="hidden"
        />

        {/* 0. Subtle Partner / Self Avatar Backdrop behind Video Stage (never hides active remote video) */}
        <div
          data-testid={
            mainIsLiveVideo || (!mainShowsLocal && !isRinging && remoteCameraAllowed)
              ? 'video-stage-backdrop'
              : 'remote-camera-off-fallback'
          }
          className="absolute inset-0 z-0 flex flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#1E123B] via-[#120D24] to-[#080611] px-6 text-center"
        >
          {(mainShowsLocal ? resolvedSelfPhoto : resolvedPartnerPhoto) && (
            <img
              src={mainShowsLocal ? resolvedSelfPhoto : resolvedPartnerPhoto}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-20 blur-2xl"
            />
          )}
          <div className="relative z-10 flex flex-col items-center">
            <div className="relative">
              {(mainShowsLocal ? resolvedSelfPhoto : resolvedPartnerPhoto) ? (
                <img
                  src={mainShowsLocal ? resolvedSelfPhoto : resolvedPartnerPhoto}
                  alt={mainShowsLocal ? currentUser.name : partnerName}
                  className="h-32 w-32 rounded-full border-4 border-violet-400/70 object-cover shadow-2xl shadow-violet-900/60 sm:h-40 sm:w-40"
                />
              ) : (
                <div className="flex h-32 w-32 items-center justify-center rounded-full border-4 border-violet-400/70 bg-violet-900/60 text-4xl font-black text-white sm:h-40 sm:w-40">
                  {(mainShowsLocal ? currentUser.name : partnerName)
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
              )}
              {isWebRtcConnected && !isRinging && (
                <span className="absolute bottom-2 right-2 h-5 w-5 rounded-full border-2 border-[#120D24] bg-[#0082FB]" />
              )}
            </div>
            <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {mainShowsLocal ? `${currentUser.name} (You)` : partnerName}
            </h2>
            <p className="mt-1.5 text-sm font-semibold text-violet-200">
              {mainShowsLocal
                ? 'Camera Off'
                : isRinging
                  ? `${copy.call.ringing} · ${ringSecondsLeft}s`
                  : !remoteCameraAllowed
                    ? 'Camera Off'
                    : 'Connecting Video...'}
            </p>
            {isRinging && isCaller && (
              <div className="mt-3 flex flex-col items-center gap-1.5">
                <div
                  data-testid="call-ring-countdown"
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#0082FB] bg-[#0082FB]/20 font-mono text-lg font-black text-white tabular-nums"
                >
                  {ringSecondsLeft}
                </div>
                <p
                  data-testid="call-failover-indicator"
                  className="text-xs font-bold text-blue-200"
                >
                  Trying Listener {(call.failoverIndex ?? 0) + 1} of{' '}
                  {Math.max(1, call.failoverQueue?.length ?? 1)} ·{' '}
                  {(call.failoverQueue?.length ?? 1) >= 3
                    ? '4s · 3s · 3s auto-connect'
                    : '10s max ring'}
                </p>
                <p
                  data-testid="no-charge-ring-note"
                  className="text-[11px] font-semibold text-blue-200"
                >
                  No charge if call not answered
                </p>
              </div>
            )}
            {isRinging && !isCaller && (
              <div className="mt-3 flex flex-col items-center gap-2">
                <p className="text-xs font-bold text-amber-200">
                  {resolveRingtoneEnabled(currentUser)
                    ? 'Loud Ringtone (100%) + Vibrate'
                    : 'Ringtone Muted in Settings'}
                </p>
                {ringtoneAutoplayBlocked && (
                  <button
                    type="button"
                    data-testid="unblock-ringtone-btn"
                    onClick={() => {
                      preloadCallAudioOnUserGesture();
                      void startLoudRingtoneLoop({
                        enabled: resolveRingtoneEnabled(currentUser),
                        onAutoplayBlocked: setRingtoneAutoplayBlocked,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-4 py-1.5 text-xs font-extrabold text-slate-950 cursor-pointer"
                  >
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tap for Loud Ringtone</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 1. BIG FULL-SCREEN STAGE (Remote Video by default, or Local Video if swapped) */}
        <video
          ref={mainShowsLocal ? localVideoRef : remoteVideoRef}
          data-testid={mainShowsLocal ? 'local-main-video' : 'remote-video'}
          autoPlay
          playsInline
          muted={mainShowsLocal || soundBlocked}
          onLoadedMetadata={(e) => {
            const el = e.currentTarget;
            if (mainShowsLocal) {
              el.muted = true;
            } else {
              el.muted = soundBlocked;
              if (el.videoWidth > 0) {
                setRemoteVideoTrackLive(true);
              }
            }
          }}
          onPlaying={(e) => {
            if (!mainShowsLocal && e.currentTarget.videoWidth > 0) {
              setRemoteVideoTrackLive(true);
            }
          }}
          className={`absolute inset-0 z-10 h-full w-full object-cover ${
            mainShowsLocal && facingMode === 'user' ? '-scale-x-100' : ''
          } ${
            mainShowsLocal
              ? mainIsLiveVideo
                ? 'opacity-100'
                : 'opacity-0 pointer-events-none'
              : !isRinging && remoteCameraAllowed
                ? 'opacity-100'
                : 'opacity-0 pointer-events-none'
          }`}
        />

        {/* Top & Bottom subtle gradients */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-40 bg-gradient-to-b from-black/75 via-black/35 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-48 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />

        {/* TOP OVERLAY ROW */}
        <div className="relative z-30 flex flex-wrap items-start justify-between gap-2 px-4 pt-4 sm:flex-nowrap sm:px-6 sm:pt-5">
          <div
            data-testid="video-overlay-top-left"
            className="min-w-0 max-w-[55%] sm:max-w-xs"
          >
            <p className="truncate text-base font-extrabold text-white drop-shadow sm:text-lg">
              {partnerName}
            </p>
            <p
              data-testid="active-call-rate"
              className="text-xs font-bold text-blue-200 drop-shadow tabular-nums"
            >
              Video Call · ₹{formatRs(activeCallRatePerMin)}/min
            </p>
            <p
              data-testid="call-status-label"
              className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider backdrop-blur-md ${
                isWebRtcConnected && !isReconnecting
                  ? 'bg-[#0082FB]/25 text-blue-100 border border-[#0082FB]/50'
                  : 'bg-black/50 text-amber-200 border border-white/15'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isWebRtcConnected && !isReconnecting
                    ? 'bg-[#0082FB]'
                    : 'bg-amber-300 animate-pulse'
                }`}
              />
              <span>{connectionStatusLabel}</span>
            </p>
          </div>

          <div
            data-testid="video-overlay-center-top"
            className="order-3 mx-auto flex flex-col items-center rounded-2xl border border-white/15 bg-black/55 px-4 py-1.5 text-center backdrop-blur-md shadow-lg sm:order-none sm:mx-0"
          >
            <p
              data-testid="call-timer"
              className="font-mono text-base font-black tracking-widest text-white tabular-nums sm:text-lg"
            >
              {formatDurationMMSS(call.billedSeconds)}
            </p>
            {isCaller ? (
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {showFreeBadge && (
                  <span
                    data-testid="free-call-timer-badge"
                    className="rounded-md bg-emerald-500 px-2 py-0.5 text-[10px] font-black text-white tabular-nums"
                  >
                    FREE: {freeSecondsLeft}s left
                  </span>
                )}
                <p
                  data-testid="caller-live-charge"
                  className="text-[10px] font-bold text-amber-300 tabular-nums whitespace-nowrap sm:text-[11px]"
                >
                  Charged: ₹{formatRs(call.totalChargedRs)} · Wallet Left: ₹
                  {formatRs(callerBalanceRs)}
                </p>
              </div>
            ) : (
              <p
                data-testid="listener-live-earnings"
                className="text-[10px] font-bold text-blue-300 tabular-nums whitespace-nowrap sm:text-[11px]"
              >
                {copy.call.liveEarnings} ({listenerPercent}%): +₹{formatRs(call.listenerEarnedRs)}
              </p>
            )}
          </div>

          <div
            data-testid="video-overlay-top-right"
            className="flex shrink-0 items-center gap-2"
          >
            <button
              type="button"
              data-testid="switch-camera-btn"
              onClick={() =>
                setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'))
              }
              title="Switch Camera"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/20 bg-black/50 px-3 text-xs font-bold text-white backdrop-blur-md hover:bg-black/70 cursor-pointer"
            >
              <SwitchCamera className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Switch</span>
            </button>

            <button
              type="button"
              data-testid="call-minimize-btn"
              onClick={onMinimize}
              title="Keep call running in background"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/20 bg-black/50 px-3 text-xs font-bold text-white backdrop-blur-md hover:bg-black/70 cursor-pointer"
            >
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Background</span>
            </button>
          </div>
        </div>

        {/* Alerts overlay (Mic Denied / Reconnecting / Low Balance) */}
        <div className="relative z-30 mx-auto mt-2 max-w-md space-y-2 px-4">
          {micPermissionDenied && (
            <div
              data-testid="mic-permission-denied-banner"
              className="flex items-center justify-between gap-2 rounded-2xl border border-rose-500/60 bg-black/80 px-3.5 py-2 text-xs text-rose-100 backdrop-blur-md"
            >
              <span className="font-extrabold">Please Allow Mic to Talk</span>
              <button
                type="button"
                onClick={() => setMicRetryCounter((c) => c + 1)}
                className="shrink-0 rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
              >
                Retry Mic
              </button>
            </div>
          )}

          {isReconnecting && (
            <div
              data-testid="call-reconnecting-banner"
              className="rounded-2xl border border-amber-400/40 bg-black/70 px-3.5 py-2 text-center backdrop-blur-md"
            >
              <p className="inline-flex items-center gap-2 text-xs font-extrabold text-amber-200">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                <span>
                  {reconnectSecondsLeft > 0
                    ? `Reconnecting... (Auto-recovering within ${reconnectSecondsLeft}s)`
                    : copy.call.reconnecting}
                </span>
              </p>
              {call.videoPausedOnNetworkDrop && (
                <p className="mt-0.5 text-[11px] font-medium text-blue-300">
                  {copy.call.videoPausedAudioRunning}
                </p>
              )}
            </div>
          )}

          {(showLowBalance || showFreeExhaustedRecharge) && (
            <div
              data-testid={
                showFreeExhaustedRecharge ? 'post-free-recharge-popup' : 'low-balance-alert'
              }
              className="flex items-center justify-between gap-2 rounded-2xl border border-rose-500/50 bg-black/75 px-3.5 py-2 text-xs text-rose-100 backdrop-blur-md"
            >
              <span className="inline-flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  {showFreeExhaustedRecharge
                    ? copy.call.freeMinuteEnded
                    : copy.call.lowBalanceWarning}
                </span>
              </span>
              <button
                type="button"
                data-testid="call-recharge-btn"
                onClick={() => setInCallRechargeOpen(true)}
                className="shrink-0 rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-extrabold text-slate-950 cursor-pointer"
              >
                {copy.call.rechargeNow}
              </button>
            </div>
          )}

          {inCallRechargeOpen && isCaller && (
            <div
              data-testid="in-call-recharge-drawer"
              className="rounded-2xl border border-white/20 bg-[#120D28]/95 p-3.5 text-left text-white shadow-2xl backdrop-blur-md space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-blue-200">
                  Instant Top-Up (Call Continues Live)
                </p>
                <button
                  type="button"
                  onClick={() => setInCallRechargeOpen(false)}
                  className="rounded-lg bg-white/10 px-2 py-1 text-[10px] font-bold text-slate-200 cursor-pointer"
                >
                  Close
                </button>
              </div>
              {inCallRechargeMsg && (
                <p className="text-[11px] font-bold text-rose-300">{inCallRechargeMsg}</p>
              )}
              <div className="grid grid-cols-3 gap-2">
                {quickRechargePacks.map((pack) => (
                  <button
                    key={pack.id}
                    type="button"
                    data-testid={`in-call-pack-${pack.id}`}
                    disabled={Boolean(inCallRechargeBusy)}
                    onClick={() => void handleInCallQuickRecharge(pack.id)}
                    className="rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-2 py-2 text-center text-xs font-black text-white disabled:opacity-60 cursor-pointer"
                  >
                    {inCallRechargeBusy === pack.id ? '...' : `+₹${pack.priceRs}`}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setInCallRechargeOpen(false);
                  onMinimize();
                  onOpenWallet();
                }}
                className="w-full text-center text-[11px] font-bold text-blue-300 underline cursor-pointer"
              >
                Open Full Wallet
              </button>
            </div>
          )}
          {soundBlocked && (
            <div className="flex justify-center">
              <button
                type="button"
                data-testid="tap-enable-sound-btn"
                onClick={() => void handleEnableSound()}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-amber-300/60 bg-amber-400 px-5 py-2 text-xs font-extrabold text-slate-950 shadow-xl hover:bg-amber-300 cursor-pointer"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>Tap to Enable Sound</span>
              </button>
            </div>
          )}
        </div>

        {/* 2. BOTTOM-RIGHT SWAPPABLE PIP */}
        <div
          role="button"
          tabIndex={0}
          aria-label="Tap to swap Local and Remote video views"
          data-testid="local-pip-container"
          data-swapped={swappedViews ? 'true' : 'false'}
          onPointerDown={onPipPointerDown}
          onPointerMove={onPipPointerMove}
          onPointerUp={onPipPointerUp}
          onPointerCancel={onPipPointerUp}
          onKeyDown={onPipKeyDown}
          style={{
            transform: `translate3d(${pipOffset.x}px, ${pipOffset.y}px, 0)`,
          }}
          className="fixed right-4 bottom-36 z-30 h-[150px] w-[110px] overflow-hidden rounded-2xl border-2 border-white/40 bg-[#17112E] shadow-2xl touch-none cursor-pointer sm:right-6 sm:bottom-36"
        >
          <video
            ref={mainShowsLocal ? remoteVideoRef : localVideoRef}
            data-testid={mainShowsLocal ? 'remote-video' : 'local-pip-video'}
            autoPlay
            playsInline
            muted={!mainShowsLocal || soundBlocked}
            onLoadedMetadata={(e) => {
              if (!mainShowsLocal) {
                e.currentTarget.muted = true;
              } else {
                e.currentTarget.muted = soundBlocked;
                if (e.currentTarget.videoWidth > 0) {
                  setRemoteVideoTrackLive(true);
                }
              }
            }}
            className={`relative z-10 h-full w-full object-cover ${
              !mainShowsLocal && facingMode === 'user' ? '-scale-x-100' : ''
            } ${
              mainShowsLocal
                ? !isRinging && remoteCameraAllowed
                  ? 'opacity-100'
                  : 'opacity-0'
                : pipIsLiveVideo
                  ? 'opacity-100'
                  : 'opacity-0'
            }`}
          />
          {!pipIsLiveVideo && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#191233] p-2 text-center">
              {(mainShowsLocal ? resolvedPartnerPhoto : resolvedSelfPhoto) ? (
                <img
                  src={mainShowsLocal ? resolvedPartnerPhoto : resolvedSelfPhoto}
                  alt={mainShowsLocal ? partnerName : currentUser.name}
                  className="h-10 w-10 rounded-full border border-white/30 object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0082FB] text-xs font-extrabold">
                  {(mainShowsLocal ? partnerName : currentUser.name)
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
              )}
              <span className="mt-1.5 text-[10px] font-bold text-slate-300">
                Camera Off
              </span>
            </div>
          )}
          <span className="pointer-events-none absolute top-1.5 right-1.5 rounded-full bg-black/60 p-1 text-white">
            <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
          </span>
          <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white">
            {mainShowsLocal ? partnerName.split(' ')[0] : 'You'}
          </span>
        </div>

        {/* BOTTOM CENTER: Floating Call Controls */}
        <div
          data-testid="video-overlay-bottom-center"
          className="fixed inset-x-0 bottom-5 z-30 flex flex-col items-center gap-2.5 px-4"
        >
          {isRinging && !isCaller ? (
            <div className="flex w-full max-w-sm items-center justify-center gap-3 rounded-3xl border border-white/15 bg-black/65 p-3 backdrop-blur-md shadow-2xl">
              <button
                type="button"
                data-testid="decline-call-btn"
                onClick={() => void handleEnd()}
                className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 text-sm font-bold text-white hover:bg-rose-500 cursor-pointer"
              >
                <PhoneOff className="h-5 w-5" />
                <span>Decline</span>
              </button>
              <button
                type="button"
                data-testid="accept-call-btn"
                onClick={() => void handleAccept()}
                className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-4 text-sm font-bold text-white hover:opacity-95 cursor-pointer"
              >
                <PhoneCall className="h-5 w-5" />
                <span>Accept Call</span>
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-center gap-2.5 rounded-3xl border border-white/15 bg-black/60 px-4 py-2.5 backdrop-blur-md shadow-2xl sm:gap-3.5 sm:px-6">
                <button
                  type="button"
                  data-testid="call-mute-btn"
                  onClick={() => void toggleMute()}
                  className={`flex min-h-[50px] min-w-[66px] flex-col items-center justify-center gap-1 rounded-2xl px-3 text-[11px] font-bold cursor-pointer ${
                    myMuted
                      ? 'bg-rose-500/30 text-rose-200 border border-rose-400/50'
                      : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  {myMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  <span>{myMuted ? copy.call.unmute : copy.call.mute}</span>
                </button>

                <button
                  type="button"
                  data-testid="call-camera-btn"
                  onClick={() => void toggleCamera()}
                  className={`flex min-h-[50px] min-w-[72px] flex-col items-center justify-center gap-1 rounded-2xl px-3 text-[11px] font-bold cursor-pointer ${
                    myCameraOn
                      ? 'bg-[#0082FB]/70 text-white border border-[#0082FB]/60'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {myCameraOn ? (
                    <Video className="h-4 w-4" />
                  ) : (
                    <VideoOff className="h-4 w-4" />
                  )}
                  <span>{myCameraOn ? copy.call.cameraOn : copy.call.cameraOff}</span>
                </button>

                <button
                  type="button"
                  data-testid="call-speaker-btn"
                  onClick={() => void toggleSpeaker()}
                  className={`flex min-h-[50px] min-w-[66px] flex-col items-center justify-center gap-1 rounded-2xl px-3 text-[11px] font-bold cursor-pointer ${
                    call.speakerOn
                      ? 'bg-[#A033FF]/70 text-white border border-[#A033FF]/60'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {call.speakerOn ? (
                    <Volume2 className="h-4 w-4" />
                  ) : (
                    <VolumeX className="h-4 w-4" />
                  )}
                  <span>{copy.call.speaker}</span>
                </button>

                <button
                  type="button"
                  data-testid="call-end-btn"
                  onClick={() => void handleEnd()}
                  className="flex min-h-[50px] min-w-[74px] flex-col items-center justify-center gap-1 rounded-2xl bg-rose-600 px-3.5 text-[11px] font-extrabold text-white hover:bg-rose-500 cursor-pointer"
                >
                  <PhoneOff className="h-4 w-4" />
                  <span>{copy.call.endCall}</span>
                </button>
              </div>

              {call.status !== 'ringing' && (
                <div className="flex justify-center">
                  {!isReconnecting ? (
                    <button
                      type="button"
                      data-testid="simulate-network-drop-btn"
                      onClick={() => void simulateNetworkDrop()}
                      className="inline-flex min-h-[30px] items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-3 text-[11px] font-semibold text-slate-300 backdrop-blur-md hover:bg-black/75 cursor-pointer"
                    >
                      <WifiOff className="h-3 w-3 text-amber-400" />
                      <span>{copy.call.simulateDrop}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="restore-network-btn"
                      onClick={() => void restoreNetworkNow()}
                      className="inline-flex min-h-[30px] items-center gap-1.5 rounded-full bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-3 text-[11px] font-bold text-white cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>{copy.call.restoreNetwork}</span>
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // FULL-SCREEN AUDIO CALL LAYOUT
  // ============================================================================
  const bars = [0.4, 0.7, 1.0, 0.7, 0.4];

  return (
    <div
      data-testid="active-call-modal"
      className="fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col justify-between overflow-hidden bg-gradient-to-b from-[#0F172A] via-[#1B124A] to-[#2B1055] p-5 text-white sm:p-8"
    >
      <audio
        ref={remoteAudioRef}
        data-testid="remote-audio"
        autoPlay
        playsInline
        className="hidden"
      />

      {/* Top Row */}
      <div className="flex items-center justify-between gap-2">
        <div
          data-testid="active-call-rate"
          className="text-xs font-bold text-blue-200 tabular-nums"
        >
          Audio Call · ₹{formatRs(activeCallRatePerMin)}/min
        </div>
        <button
          type="button"
          data-testid="call-minimize-btn"
          onClick={onMinimize}
          title="Keep call running in background"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 text-xs font-bold text-slate-100 hover:bg-white/20 cursor-pointer"
        >
          <Minimize2 className="h-3.5 w-3.5" />
          <span>Background</span>
        </button>
      </div>

      {/* Center Audio Stage */}
      <div className="mx-auto flex w-full max-w-md flex-col items-center text-center">
        {micPermissionDenied && (
          <div
            data-testid="mic-permission-denied-banner"
            className="mb-4 flex w-full items-center justify-between gap-2 rounded-2xl border border-rose-500/55 bg-rose-500/20 px-4 py-2.5 text-xs text-rose-100"
          >
            <span className="font-extrabold">Please Allow Mic to Talk</span>
            <button
              type="button"
              onClick={() => setMicRetryCounter((c) => c + 1)}
              className="shrink-0 rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
            >
              Retry Mic
            </button>
          </div>
        )}

        {isReconnecting && (
          <div
            data-testid="call-reconnecting-banner"
            className="mb-5 w-full rounded-2xl border border-amber-400/40 bg-amber-500/15 p-3 text-center"
          >
            <p className="inline-flex items-center gap-2 text-xs font-extrabold text-amber-200">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              <span>
                {reconnectSecondsLeft > 0
                  ? `Reconnecting... (Auto-recovering within ${reconnectSecondsLeft}s)`
                  : copy.call.reconnecting}
              </span>
            </p>
          </div>
        )}

        {(showLowBalance || showFreeExhaustedRecharge) && (
          <div
            data-testid={
              showFreeExhaustedRecharge ? 'post-free-recharge-popup' : 'low-balance-alert'
            }
            className="mb-4 flex w-full items-center justify-between gap-2 rounded-2xl border border-rose-500/45 bg-rose-500/20 px-3.5 py-2.5 text-xs text-rose-100"
          >
            <span className="inline-flex items-center gap-1.5 font-bold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
              <span>
                {showFreeExhaustedRecharge
                  ? copy.call.freeMinuteEnded
                  : copy.call.lowBalanceWarning}
              </span>
            </span>
            <button
              type="button"
              data-testid="call-recharge-btn"
              onClick={() => setInCallRechargeOpen(true)}
              className="shrink-0 rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 cursor-pointer"
            >
              {copy.call.rechargeNow}
            </button>
          </div>
        )}

        {inCallRechargeOpen && isCaller && (
          <div
            data-testid="in-call-recharge-drawer"
            className="mb-4 w-full rounded-2xl border border-white/20 bg-black/70 p-3.5 text-left text-white shadow-2xl backdrop-blur-md space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-blue-200">
                Instant Top-Up (Call Continues Live)
              </p>
              <button
                type="button"
                onClick={() => setInCallRechargeOpen(false)}
                className="rounded-lg bg-white/10 px-2 py-1 text-[10px] font-bold text-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>
            {inCallRechargeMsg && (
              <p className="text-[11px] font-bold text-rose-300">{inCallRechargeMsg}</p>
            )}
            <div className="grid grid-cols-3 gap-2">
              {quickRechargePacks.map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  data-testid={`in-call-pack-${pack.id}`}
                  disabled={Boolean(inCallRechargeBusy)}
                  onClick={() => void handleInCallQuickRecharge(pack.id)}
                  className="rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-2 py-2 text-center text-xs font-black text-white disabled:opacity-60 cursor-pointer"
                >
                  {inCallRechargeBusy === pack.id ? '...' : `+₹${pack.priceRs}`}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setInCallRechargeOpen(false);
                onMinimize();
                onOpenWallet();
              }}
              className="w-full text-center text-[11px] font-bold text-blue-300 underline cursor-pointer"
            >
              Open Full Wallet
            </button>
          </div>
        )}

        <div className="relative">
          {resolvedPartnerPhoto ? (
            <img
              src={resolvedPartnerPhoto}
              alt={partnerName}
              className="h-32 w-32 rounded-full border-4 border-[#0082FB]/70 object-cover shadow-2xl sm:h-36 sm:w-36"
            />
          ) : (
            <div className="flex h-32 w-32 items-center justify-center rounded-full border-4 border-[#0082FB]/70 bg-gradient-to-br from-[#0082FB] to-[#A033FF] text-3xl font-black text-white sm:h-36 sm:w-36">
              {partnerName.slice(0, 2).toUpperCase()}
            </div>
          )}
          {isWebRtcConnected && !isRinging && (
            <span className="absolute bottom-1 right-1 h-5 w-5 rounded-full border-2 border-[#1B124A] bg-[#0082FB]" />
          )}
        </div>

        <h2 className="mt-5 text-3xl font-extrabold text-white">{partnerName}</h2>
        <p
          data-testid="call-status-label"
          className={`mt-1.5 text-xs font-extrabold uppercase tracking-wider ${
            isWebRtcConnected && !isReconnecting
              ? 'text-blue-300'
              : 'text-purple-200'
          }`}
        >
          {connectionStatusLabel}
        </p>

        {isRinging && isCaller && (
          <div className="mt-4 flex flex-col items-center gap-2">
            <div className="flex items-center gap-2.5">
              <div
                data-testid="call-ring-countdown"
                className="inline-flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#0082FB] bg-[#0082FB]/20 font-mono text-2xl font-black text-white tabular-nums shadow-lg shadow-[#0082FB]/25"
              >
                {ringSecondsLeft}
              </div>
            </div>
            <p
              data-testid="call-failover-indicator"
              className="text-xs font-bold text-blue-200"
            >
              Trying Listener {(call.failoverIndex ?? 0) + 1} of{' '}
              {Math.max(1, call.failoverQueue?.length ?? 1)} ·{' '}
              {(call.failoverQueue?.length ?? 1) >= 3
                ? '4s · 3s · 3s auto-connect'
                : '10s ring window'}
            </p>
            <p
              data-testid="no-charge-ring-note"
              className="rounded-lg border border-[#0082FB]/35 bg-[#0082FB]/20 px-3 py-1 text-[11px] font-bold text-blue-100"
            >
              No charge if call not answered
            </p>
          </div>
        )}

        {isRinging && !isCaller && (
          <div className="mt-4 flex flex-col items-center gap-2">
            <span
              data-testid="incoming-ringtone-status"
              className="rounded-xl border border-white/15 bg-white/10 px-3 py-1 text-xs font-bold text-amber-200"
            >
              {resolveRingtoneEnabled(currentUser)
                ? `Incoming Call · Loud Ringtone 100% + Vibrate (${ringSecondsLeft}s)`
                : `Incoming Call · Ringtone Muted (${ringSecondsLeft}s)`}
            </span>
            {ringtoneAutoplayBlocked && (
              <button
                type="button"
                data-testid="unblock-ringtone-btn"
                onClick={() => {
                  preloadCallAudioOnUserGesture();
                  void startLoudRingtoneLoop({
                    enabled: resolveRingtoneEnabled(currentUser),
                    onAutoplayBlocked: setRingtoneAutoplayBlocked,
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-4 py-1.5 text-xs font-extrabold text-slate-950 cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tap for Loud Ringtone</span>
              </button>
            )}
          </div>
        )}

        {/* Live Audio Level Indicator */}
        {isCallConnectedPhase && (
          <div
            data-testid="audio-level-indicator"
            aria-label="Live Audio Level Indicator"
            className="mt-3 flex h-7 items-center justify-center gap-1.5"
          >
            {bars.map((mult, idx) => {
              const activeBoost = isWebRtcConnected ? Math.max(18, audioLevel) : 10;
              const pxHeight = Math.max(
                6,
                Math.min(28, Math.round((activeBoost / 100) * 26 * mult)),
              );
              return (
                <span
                  key={idx}
                  style={{ height: `${pxHeight}px` }}
                  className={`w-1.5 rounded-full transition-all duration-100 ${
                    myMuted
                      ? 'bg-slate-600'
                      : isWebRtcConnected
                        ? 'bg-[#0082FB]'
                        : 'bg-[#A033FF]'
                  }`}
                />
              );
            })}
            <span className="ml-2 text-[11px] font-bold text-slate-300">
              {myMuted ? 'Mic Muted' : isWebRtcConnected ? 'Voice Live' : 'Setting up Mic'}
            </span>
          </div>
        )}

        <p
          data-testid="call-timer"
          className="mt-3 font-mono text-4xl font-black tracking-widest text-white tabular-nums"
        >
          {formatDurationMMSS(call.billedSeconds)}
        </p>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-xs font-bold tabular-nums">
          {showFreeBadge && (
            <span
              data-testid="free-call-timer-badge"
              className="rounded-xl bg-emerald-500 px-3 py-1.5 text-white"
            >
              FREE: {freeSecondsLeft}s left
            </span>
          )}
          {!isCaller ? (
            <span
              data-testid="listener-live-earnings"
              className="rounded-xl border border-[#0082FB]/50 bg-[#0082FB]/20 px-3.5 py-1.5 text-blue-200"
            >
              {copy.call.liveEarnings} ({listenerPercent}%): +₹{formatRs(call.listenerEarnedRs)}
            </span>
          ) : (
            <span
              data-testid="caller-live-charge"
              className="rounded-xl border border-white/10 bg-black/40 px-3.5 py-1.5 text-amber-300"
            >
              Charged: ₹{formatRs(call.totalChargedRs)} · Wallet Left: ₹
              {formatRs(callerBalanceRs)}
            </span>
          )}
        </div>

        {soundBlocked && (
          <button
            type="button"
            data-testid="tap-enable-sound-btn"
            onClick={() => void handleEnableSound()}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-amber-400 px-5 py-2 text-xs font-extrabold text-slate-950 shadow-xl hover:bg-amber-300 cursor-pointer"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            <span>Tap to Enable Sound</span>
          </button>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="mx-auto w-full max-w-md space-y-3">
        {isRinging && !isCaller ? (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              data-testid="decline-call-btn"
              onClick={() => void handleEnd()}
              className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 font-bold text-white hover:bg-rose-500 cursor-pointer"
            >
              <PhoneOff className="h-5 w-5" />
              <span>Decline</span>
            </button>
            <button
              type="button"
              data-testid="accept-call-btn"
              onClick={() => void handleAccept()}
              className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-4 font-bold text-white hover:opacity-95 cursor-pointer"
            >
              <PhoneCall className="h-5 w-5" />
              <span>Accept Call</span>
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-4 gap-2 rounded-3xl border border-white/15 bg-black/45 p-3 backdrop-blur-md">
              <button
                type="button"
                data-testid="call-mute-btn"
                onClick={() => void toggleMute()}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl border text-[11px] font-bold cursor-pointer ${
                  myMuted
                    ? 'border-rose-500/50 bg-rose-500/20 text-rose-200'
                    : 'border-white/10 bg-white/5 text-white hover:bg-white/10'
                }`}
              >
                {myMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                <span>{myMuted ? copy.call.unmute : copy.call.mute}</span>
              </button>

              <button
                type="button"
                data-testid="call-camera-btn"
                disabled
                className="flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl border border-white/10 bg-white/5 text-[11px] font-bold text-slate-400 opacity-40"
              >
                <VideoOff className="h-4 w-4" />
                <span>{copy.call.cameraOff}</span>
              </button>

              <button
                type="button"
                data-testid="call-speaker-btn"
                onClick={() => void toggleSpeaker()}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl border text-[11px] font-bold cursor-pointer ${
                  call.speakerOn
                    ? 'border-[#0082FB]/60 bg-[#0082FB]/30 text-white'
                    : 'border-white/10 bg-white/5 text-slate-300'
                }`}
              >
                {call.speakerOn ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
                <span>{copy.call.speaker}</span>
              </button>

              <button
                type="button"
                data-testid="call-end-btn"
                onClick={() => void handleEnd()}
                className="flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl bg-rose-600 text-[11px] font-extrabold text-white hover:bg-rose-500 cursor-pointer"
              >
                <PhoneOff className="h-4 w-4" />
                <span>{copy.call.endCall}</span>
              </button>
            </div>

            {call.status !== 'ringing' && (
              <div className="flex justify-center">
                {!isReconnecting ? (
                  <button
                    type="button"
                    data-testid="simulate-network-drop-btn"
                    onClick={() => void simulateNetworkDrop()}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 text-[11px] font-semibold text-slate-300 hover:bg-white/10 cursor-pointer"
                  >
                    <WifiOff className="h-3.5 w-3.5 text-amber-400" />
                    <span>{copy.call.simulateDrop}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="restore-network-btn"
                    onClick={() => void restoreNetworkNow()}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-3 text-[11px] font-bold text-white cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{copy.call.restoreNetwork}</span>
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
