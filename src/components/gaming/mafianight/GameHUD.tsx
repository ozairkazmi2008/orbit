import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bath,
  Bike,
  ClipboardList,
  DoorOpen,
  Droplets,
  Flame,
  Gavel,
  Hand,
  Lightbulb,
  LogOut,
  MessageSquare,
  OctagonAlert,
  Pause,
  Refrigerator,
  Send,
  Settings,
  ShowerHead,
  Skull,
  Sprout,
  Users,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { ROOM_BY_ID } from '../../../../shared/mafiaNight/mansionLayout';
import {
  BODY_REPORT_RANGE_CLIENT,
  ELIMINATION_RANGE_CLIENT,
  type ChatChannel,
  type ChatMessage,
  type GardenLayoutPresetId,
  type GardenState,
  type GardenTimeOfDay,
  type NegotiationTopic,
  type PrivateKnowledgeState,
  type RoomId,
  type RoomPublicState,
} from '../../../../shared/mafiaNight/types';
import type {
  BathroomActivity,
  BicycleTouchInput,
  NearbyPrompt,
  RideStatus,
} from '../../../game/mafianight/mansionEngine';
import { GardenMakeoverPanel } from './GardenMakeoverPanel';
import { CharacterAvatar, type TouchControlsPreference } from './LobbyModals';
import { MobileJoystick } from './MobileJoystick';
import { SectorMinimap } from './SectorMinimap';
import { useViewportProfile } from './useViewportProfile';

const TOPIC_LABELS: Record<NegotiationTopic, string> = {
  join_resistance: 'Join Proposal',
  protect_player: 'Protection Offer',
  share_info: 'Share Intel',
  temporary_alliance: 'Temporary Alliance',
  future_advantage: 'Future Favor',
  request_protection: 'Request Protection',
  secret_deal: 'Secret Deal',
};

interface HoldButtonProps {
  onHoldChange: (held: boolean) => void;
  className: string;
  ariaLabel: string;
  children: React.ReactNode;
}

function TouchHoldButton({ onHoldChange, className, ariaLabel, children }: HoldButtonProps) {
  const pointerIdRef = useRef<number | null>(null);
  const [held, setHeld] = useState(false);
  const onHoldChangeRef = useRef(onHoldChange);
  onHoldChangeRef.current = onHoldChange;

  const release = useCallback(() => {
    if (pointerIdRef.current !== null || held) {
      pointerIdRef.current = null;
      setHeld(false);
      onHoldChangeRef.current(false);
    }
  }, [held]);

  useEffect(() => {
    const onHide = () => {
      if (document.hidden) release();
    };
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', onHide);
      onHoldChangeRef.current(false);
    };
  }, [release]);

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-pressed={held}
      onPointerDown={(e) => {
        if (pointerIdRef.current !== null) return;
        e.preventDefault();
        e.stopPropagation();
        pointerIdRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Safe fallback when pointer capture isn't supported
        }
        setHeld(true);
        onHoldChangeRef.current(true);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        e.stopPropagation();
        release();
      }}
      onPointerCancel={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        release();
      }}
      onLostPointerCapture={() => release()}
      onContextMenu={(e) => e.preventDefault()}
      className={`${className} touch-none select-none transition-transform ${
        held ? 'scale-95 brightness-110' : ''
      }`}
    >
      {children}
    </button>
  );
}

export function GameHUD({
  room,
  selfId,
  currentRoomId,
  playerPose,
  privateState,
  messages,
  nearby,
  rideStatus,
  bathroomActivity,
  onExitBathroomActivity,
  touchControlsMode,
  soloMode,
  muted,
  onToggleMute,
  onOpenSettings,
  onPause,
  onInteract,
  onToggleRide,
  onCallMeeting,
  onReportBody,
  onSendChat,
  onCompleteMission,
  onInviteRecruit,
  onEliminateRefuser,
  onEliminatePlayer,
  onConfess,
  onMobileMove,
  onBicycleTouchInput,
  onCameraPan,
  gardenState,
  gardenEditMode,
  gardenToolMode,
  gardenActiveCatalogId,
  gardenSelectedItemId,
  gardenPreviewScale,
  gardenCanUndo,
  gardenCanRedo,
  onEnterGardenMode,
  onExitGardenMode,
  onGardenSelectTool,
  onGardenRotate,
  onGardenScaleChange,
  onGardenUndo,
  onGardenRedo,
  onGardenClearAll,
  onGardenDeleteSelected,
  onGardenDeselect,
  onGardenSetLighting,
  onGardenApplyLayout,
  onGardenSaveDesign,
  onGardenLoadDesign,
  onGardenAcceptJob,
  onGardenClaimJob,
  onGardenFocusPoint,
}: {
  room: RoomPublicState | null;
  selfId: string;
  currentRoomId: RoomId;
  playerPose: { x: number; z: number; yaw: number };
  privateState: PrivateKnowledgeState | null;
  messages: ChatMessage[];
  nearby: NearbyPrompt | null;
  rideStatus: RideStatus;
  bathroomActivity: BathroomActivity;
  onExitBathroomActivity: () => void;
  touchControlsMode: TouchControlsPreference;
  soloMode: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onPause: () => void;
  onInteract: () => void;
  onToggleRide: () => void;
  onCallMeeting: (reason: string) => void;
  onReportBody: (reportedPlayerId: string, bodyName: string) => void;
  onSendChat: (channel: ChatChannel, text: string, recipientId?: string, topic?: NegotiationTopic) => void;
  onCompleteMission: (missionId: string) => void;
  onInviteRecruit: (targetId: string, message: string) => void;
  onEliminateRefuser: (targetId: string) => void;
  onEliminatePlayer: (targetId: string) => void;
  onConfess: (recipientId?: string) => void;
  onMobileMove: (x: number, y: number, sprint: boolean) => void;
  onBicycleTouchInput: (patch: BicycleTouchInput) => void;
  onCameraPan: (dx: number, dy: number) => void;
  gardenState: GardenState;
  gardenEditMode: boolean;
  gardenToolMode: 'place' | 'select';
  gardenActiveCatalogId: string | null;
  gardenSelectedItemId: string | null;
  gardenPreviewScale: number;
  gardenCanUndo: boolean;
  gardenCanRedo: boolean;
  onEnterGardenMode: () => void;
  onExitGardenMode: () => void;
  onGardenSelectTool: (tool: 'place' | 'select', catalogId?: string | null) => void;
  onGardenRotate: () => void;
  onGardenScaleChange: (scale: number) => void;
  onGardenUndo: () => void;
  onGardenRedo: () => void;
  onGardenClearAll: () => void;
  onGardenDeleteSelected: () => void;
  onGardenDeselect: () => void;
  onGardenSetLighting: (lighting: GardenTimeOfDay) => void;
  onGardenApplyLayout: (presetId: GardenLayoutPresetId) => void;
  onGardenSaveDesign: (name: string) => void;
  onGardenLoadDesign: (designId: string) => void;
  onGardenAcceptJob: (jobId: string) => void;
  onGardenClaimJob: (jobId: string) => void;
  onGardenFocusPoint: (x: number, z: number) => void;
}) {
  const vp = useViewportProfile();
  const showTouchControls =
    touchControlsMode === 'always'
      ? true
      : touchControlsMode === 'off'
        ? false
        : vp.isTouchPrimary || vp.isMobile || vp.isTablet;

  const [activeDrawer, setActiveDrawer] = useState<'none' | 'missions' | 'comms' | 'guests'>('none');
  const [channel, setChannel] = useState<ChatChannel>('public');
  const [dmTargetId, setDmTargetId] = useState<string>('');
  const [topic, setTopic] = useState<NegotiationTopic | ''>('');
  const [chatText, setChatText] = useState('');
  const [recruitNote] = useState('Join us to expose The Circle before it is too late.');
  const [sprintActive, setSprintActive] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const lastStickRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const onMobileMoveRef = useRef(onMobileMove);
  onMobileMoveRef.current = onMobileMove;
  const onBicycleTouchRef = useRef(onBicycleTouchInput);
  onBicycleTouchRef.current = onBicycleTouchInput;
  const onCameraPanRef = useRef(onCameraPan);
  onCameraPanRef.current = onCameraPan;

  // Dedicated right-side touch camera zone pointer tracking
  const camPointerIdRef = useRef<number | null>(null);
  const camLastPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    const clearAllTouch = () => {
      camPointerIdRef.current = null;
      lastStickRef.current = { x: 0, y: 0 };
      onMobileMoveRef.current(0, 0, false);
      onBicycleTouchRef.current({
        forward: false,
        backward: false,
        left: false,
        right: false,
        brake: false,
        sprint: false,
      });
    };
    window.addEventListener('blur', clearAllTouch);
    return () => {
      window.removeEventListener('blur', clearAllTouch);
      clearAllTouch();
    };
  }, []);

  useEffect(() => {
    if (!rideStatus.isRiding) {
      onBicycleTouchRef.current({
        forward: false,
        backward: false,
        left: false,
        right: false,
        brake: false,
        sprint: false,
      });
    }
  }, [rideStatus.isRiding]);

  const joystickSize = vp.isCompactHeight
    ? 92
    : vp.isMobile
      ? vp.isNarrowWidth
        ? 98
        : 114
      : vp.isTablet
        ? 124
        : 132;

  useEffect(() => {
    const endsAt = privateState?.eliminationCooldownEndsAt ?? 0;
    if (!endsAt) return;
    setNowMs(Date.now());
    if (endsAt <= Date.now()) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (t >= endsAt) {
        window.clearInterval(id);
      }
    }, 250);
    return () => clearInterval(id);
  }, [privateState?.eliminationCooldownEndsAt]);

  const zone = ROOM_BY_ID[currentRoomId];
  const mins = room ? Math.floor(room.matchTimerRemainingSec / 60) : 0;
  const secs = room ? room.matchTimerRemainingSec % 60 : 0;
  const selfPlayer = room?.players.find((p) => p.id === selfId);
  const selfIsAlive = !selfPlayer || selfPlayer.status === 'active';
  const isIndependent = privateState?.faction === 'independent';
  const isResistance = privateState?.faction === 'resistance';
  const isChairman = Boolean(privateState?.isChairman);
  const isRecruitedIndependent = Boolean(privateState?.isRecruitedIndependent);
  const canEliminate = Boolean(!soloMode && selfIsAlive && privateState?.canEliminate);
  const eliminationCooldownSec = Math.max(
    0,
    Math.ceil(((privateState?.eliminationCooldownEndsAt ?? 0) - nowMs) / 1000)
  );
  const configuredCooldownSec = room?.settings.eliminationCooldownSec ?? 30;
  const showMissionsTab = !soloMode && !isIndependent && (privateState?.missions.length ?? 0) > 0;

  // Closest eligible active non-self non-Chairman player within elimination range
  const nearbyEliminateTarget = (() => {
    if (!canEliminate || !room) return null;
    let best: { id: string; name: string; distance: number } | null = null;
    for (const p of room.players) {
      if (p.id === selfId || p.status !== 'active' || p.isChairman) continue;
      const dist = Math.hypot(p.transform.x - playerPose.x, p.transform.z - playerPose.z);
      if (dist <= ELIMINATION_RANGE_CLIENT && (!best || dist < best.distance)) {
        best = { id: p.id, name: p.name, distance: dist };
      }
    }
    return best;
  })();

  // Closest unreported eliminated body within discovery/report range
  const nearbyBodyTarget = (() => {
    if (soloMode || !selfIsAlive || !room?.eliminatedBodies?.length) return null;
    let best: { playerId: string; playerName: string; distance: number } | null = null;
    for (const body of room.eliminatedBodies) {
      if (body.reported) continue;
      const dist = Math.hypot(body.x - playerPose.x, body.z - playerPose.z);
      if (dist <= BODY_REPORT_RANGE_CLIENT && (!best || dist < best.distance)) {
        best = { playerId: body.playerId, playerName: body.playerName, distance: dist };
      }
    }
    return best;
  })();

  const canTriggerEliminate = Boolean(
    canEliminate && nearbyEliminateTarget && eliminationCooldownSec === 0 && !gardenEditMode
  );
  const canTriggerReportBody = Boolean(nearbyBodyTarget && !gardenEditMode);

  const handleEliminateNearby = useCallback(() => {
    if (!canTriggerEliminate || !nearbyEliminateTarget) return;
    onEliminatePlayer(nearbyEliminateTarget.id);
  }, [canTriggerEliminate, nearbyEliminateTarget, onEliminatePlayer]);

  const handleReportNearbyBody = useCallback(() => {
    if (!canTriggerReportBody || !nearbyBodyTarget) return;
    onReportBody(nearbyBodyTarget.playerId, nearbyBodyTarget.playerName);
  }, [canTriggerReportBody, nearbyBodyTarget, onReportBody]);

  // Unified PC keyboard bindings: K = Eliminate nearby target, R = Report nearby body
  useEffect(() => {
    if (soloMode || gardenEditMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'KeyK') {
        handleEliminateNearby();
      } else if (e.code === 'KeyR') {
        handleReportNearbyBody();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [soloMode, gardenEditMode, handleEliminateNearby, handleReportNearbyBody]);

  const missionInteractableIds = new Set(
    privateState?.missions.filter((m) => m.status === 'available').map((m) => m.interactableId) ?? []
  );

  const nearbyMission =
    !soloMode && nearby?.kind === 'interactable'
      ? privateState?.missions.find(
          (m) => m.interactableId === nearby.id && m.status === 'available' && m.type !== 'recruit'
        )
      : undefined;

  const visibleMessages = messages.filter((m) => {
    if (channel === 'public') return m.channel === 'public';
    if (channel === 'resistance') return m.channel === 'resistance';
    if (channel === 'private') {
      if (m.channel !== 'private') return false;
      if (!dmTargetId) return true;
      return (
        (m.senderId === selfId && m.recipientId === dmTargetId) ||
        (m.senderId === dmTargetId && m.recipientId === selfId)
      );
    }
    return false;
  });

  const handleJoystickMove = useCallback(
    (x: number, y: number) => {
      lastStickRef.current = { x, y };
      onMobileMove(x, y, sprintActive);
    },
    [onMobileMove, sprintActive]
  );

  const toggleSprint = useCallback(() => {
    setSprintActive((prev) => {
      const next = !prev;
      onMobileMove(lastStickRef.current.x, lastStickRef.current.y, next);
      return next;
    });
  }, [onMobileMove]);

  const primaryLabel = rideStatus.isRiding
    ? 'Get Off'
    : bathroomActivity === 'tub'
      ? 'Exit Bath'
      : bathroomActivity === 'shower'
        ? 'Exit Shower'
        : nearby?.kind === 'bicycle'
          ? 'Ride'
          : nearbyMission
            ? 'Action'
            : nearby?.kind === 'door'
              ? 'Door'
              : nearby?.kind === 'kitchen'
                ? nearby.id === 'kitchen_lights'
                  ? 'Lights'
                  : nearby.hint.startsWith('Close')
                    ? 'Close'
                    : nearby.hint.startsWith('Open')
                      ? 'Open'
                      : nearby.hint.includes('Off') ||
                          nearby.hint.includes('Stop') ||
                          nearby.hint.includes('Pop')
                        ? 'Off'
                        : 'Use'
                : nearby?.kind === 'bathroom'
                  ? nearby.id === 'bathroom_lights'
                    ? 'Lights'
                    : nearby.id === 'bathroom_toilet'
                      ? 'Flush'
                      : nearby.id === 'bathroom_tub'
                        ? nearby.hint.startsWith('Get Out')
                          ? 'Exit Bath'
                          : 'Bathe'
                        : nearby.id === 'bathroom_shower'
                          ? nearby.hint.startsWith('Step Out')
                            ? 'Exit'
                            : 'Shower'
                          : nearby.hint.includes('Off')
                            ? 'Off'
                            : 'Water'
                  : nearby?.id === 'council_bell'
                    ? 'Council'
                    : nearby?.id === 'garden_makeover_kiosk'
                      ? 'Garden'
                      : nearby
                        ? 'Use'
                        : 'Interact';

  const PrimaryIcon = rideStatus.isRiding || bathroomActivity !== 'none'
    ? LogOut
    : nearby?.kind === 'bicycle'
      ? Bike
      : nearby?.kind === 'door'
        ? DoorOpen
        : nearby?.kind === 'kitchen'
          ? nearby.id === 'kitchen_lights'
            ? Lightbulb
            : nearby.id === 'kitchen_fridge'
              ? Refrigerator
              : nearby.id === 'kitchen_tap' || nearby.id === 'kitchen_purifier'
                ? Droplets
                : nearby.id === 'kitchen_stove'
                  ? Flame
                  : UtensilsCrossed
          : nearby?.kind === 'bathroom'
            ? nearby.id === 'bathroom_lights'
              ? Lightbulb
              : nearby.id === 'bathroom_tub' || nearby.id === 'bathroom_tub_water'
                ? Bath
                : nearby.id === 'bathroom_shower' || nearby.id === 'bathroom_shower_water'
                  ? ShowerHead
                  : Droplets
            : nearby?.id === 'council_bell'
              ? Gavel
              : nearby?.id === 'garden_makeover_kiosk'
                ? Sprout
                : Hand;

  const isSmallScreen = vp.isNarrowWidth || vp.isCompactHeight;
  const utilityBtnClass = showTouchControls
    ? isSmallScreen
      ? 'w-11 h-11 rounded-full flex flex-col items-center justify-center border-2 shadow-lg active:scale-95 transition-transform'
      : 'w-12 h-12 rounded-full flex flex-col items-center justify-center border-2 shadow-lg active:scale-95 transition-transform'
    : 'min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-1.5 border text-xs font-medium shadow-md hover:border-[#f0be62]/70 transition-colors';

  const renderActionButtons = () => {
    const gardenBtn = (
      <button
        type="button"
        onClick={() => {
          setActiveDrawer('none');
          onEnterGardenMode();
        }}
        className={`${utilityBtnClass} ${
          currentRoomId === 'garden'
            ? 'bg-[#173b34] border-[#4ef5ce] text-[#d8fff5] shadow-[0_0_16px_rgba(78,245,206,0.28)]'
            : 'bg-[#0e1522]/90 border-[#4ef5ce]/55 text-[#c8fff1]'
        }`}
        aria-label="Open Garden Makeover"
      >
        <Sprout size={showTouchControls ? 16 : 14} className="text-[#4ef5ce]" />
        <span className={showTouchControls ? 'text-[9px] font-semibold leading-none mt-0.5' : ''}>
          Garden
        </span>
      </button>
    );

    if (soloMode) {
      return <div className="flex items-center gap-1.5 sm:gap-2 justify-end">{gardenBtn}</div>;
    }

    return (
      <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end">
        {gardenBtn}
        <button
          type="button"
          onClick={() => setActiveDrawer(activeDrawer === 'comms' ? 'none' : 'comms')}
          className={`${utilityBtnClass} ${
            activeDrawer === 'comms'
              ? 'bg-[#f0be62] border-[#fff0c4] text-[#0c121e]'
              : 'bg-[#0e1522]/90 border-[#e0be76]/45 text-[#f3efe6]'
          }`}
          aria-label="Open chat"
        >
          <MessageSquare size={showTouchControls ? 16 : 14} />
          <span className={showTouchControls ? 'text-[9px] font-semibold leading-none mt-0.5' : ''}>
            Chat
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveDrawer(activeDrawer === 'guests' ? 'none' : 'guests')}
          className={`${utilityBtnClass} ${
            activeDrawer === 'guests'
              ? 'bg-[#f0be62] border-[#fff0c4] text-[#0c121e]'
              : 'bg-[#0e1522]/90 border-[#e0be76]/45 text-[#f3efe6]'
          }`}
          aria-label="Guests and role actions"
        >
          <Users size={showTouchControls ? 16 : 14} />
          <span className={showTouchControls ? 'text-[9px] font-semibold leading-none mt-0.5' : ''}>
            Role
          </span>
        </button>

        {showMissionsTab && (
          <button
            type="button"
            onClick={() => setActiveDrawer(activeDrawer === 'missions' ? 'none' : 'missions')}
            className={`${utilityBtnClass} ${
              activeDrawer === 'missions'
                ? 'bg-[#f0be62] border-[#fff0c4] text-[#0c121e]'
                : 'bg-[#0e1522]/90 border-[#e0be76]/45 text-[#f3efe6]'
            }`}
            aria-label="Missions"
          >
            <ClipboardList size={showTouchControls ? 16 : 14} />
            <span className={showTouchControls ? 'text-[9px] font-semibold leading-none mt-0.5' : ''}>
              Tasks
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onCallMeeting('Urgent suspicion inside the Blackwood estate.')}
          className={`${utilityBtnClass} bg-[#5e2230]/94 border-[#f28597]/75 text-[#fff2f4]`}
          aria-label="Call Meeting"
        >
          <Gavel size={showTouchControls ? 16 : 14} />
          <span className={showTouchControls ? 'text-[9px] font-semibold leading-none mt-0.5' : ''}>
            Report
          </span>
        </button>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* Dedicated Right-Side Touch Camera Area (disabled in Garden Makeover mode so full canvas accepts placement taps) */}
      {showTouchControls && !gardenEditMode && (
        <div
          aria-label="Camera touch look area"
          onPointerDown={(e) => {
            if (camPointerIdRef.current !== null) return;
            camPointerIdRef.current = e.pointerId;
            camLastPosRef.current = { x: e.clientX, y: e.clientY };
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Ignore capture fallback
            }
          }}
          onPointerMove={(e) => {
            if (camPointerIdRef.current !== e.pointerId) return;
            const dx = e.clientX - camLastPosRef.current.x;
            const dy = e.clientY - camLastPosRef.current.y;
            camLastPosRef.current = { x: e.clientX, y: e.clientY };
            onCameraPanRef.current(dx, dy);
          }}
          onPointerUp={(e) => {
            if (camPointerIdRef.current === e.pointerId) {
              camPointerIdRef.current = null;
            }
          }}
          onPointerCancel={(e) => {
            if (camPointerIdRef.current === e.pointerId) {
              camPointerIdRef.current = null;
            }
          }}
          onLostPointerCapture={() => {
            camPointerIdRef.current = null;
          }}
          onContextMenu={(e) => e.preventDefault()}
          className="fixed inset-y-0 right-0 w-1/2 z-0 pointer-events-auto touch-none"
        />
      )}

      {/* Top-Left: Current Room, Affiliation, Compact Match Metrics on Narrow Screens & Speedometer */}
      <div className="relative z-10 flex flex-col gap-1.5 items-start p-2.5 sm:p-4 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2.5 bg-[#0e1522]/90 border border-[#e0be76]/45 rounded-2xl px-3 py-1.5 sm:px-3.5 sm:py-2 shadow-lg max-w-[54vw] sm:max-w-none">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mafia-display text-xs sm:text-base text-[#f6eedb] leading-tight tracking-wide truncate">
                {zone?.name ?? 'Central Hall'}
              </span>
            </div>
            <div className="text-[10px] sm:text-[11px] text-[#e0be76] leading-tight mt-0.5 flex items-center gap-2">
              <span>
                {soloMode
                  ? 'Free Exploration'
                  : privateState
                    ? isChairman
                      ? 'Permanent Chairman · Circle'
                      : isRecruitedIndependent
                        ? 'Recruited Independent'
                        : `${privateState.faction[0].toUpperCase()}${privateState.faction.slice(1)}`
                    : 'MAFIAnight'}
              </span>
              {!soloMode && room && vp.width < 600 && (
                <span className="font-mono text-[#c8d4e6] tabular-nums">
                  · {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')} ·{' '}
                  {room.players.filter((p) => p.status === 'active').length}/{room.players.length}
                </span>
              )}
            </div>
          </div>
        </div>

        {rideStatus.isRiding && (
          <div className="pointer-events-none inline-flex items-center gap-2 bg-[#0d1f21]/92 border border-[#4ef5ce]/65 rounded-xl px-3 py-1 shadow-md">
            <Bike size={14} className="text-[#4ef5ce]" />
            <span className="text-[11px] font-bold text-[#e6fff8] tabular-nums">
              {rideStatus.speedKmh} km/h
            </span>
          </div>
        )}
      </div>

      {/* Top-Center: Match Timer & Active Players (tablet & desktop widths) */}
      {!soloMode && room && vp.width >= 600 && (
        <div className="absolute top-3 sm:top-4 left-1/2 -translate-x-1/2 z-10 pointer-events-none flex items-center gap-2">
          <div className="bg-[#0e1522]/90 border border-[#e0be76]/40 rounded-xl px-3.5 py-1.5 text-xs sm:text-sm font-mono font-semibold text-[#f6eedb] tabular-nums shadow-lg">
            {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
          </div>
          <div className="bg-[#0e1522]/90 border border-[#e0be76]/40 rounded-xl px-3 py-1.5 text-xs sm:text-sm font-semibold text-[#f6eedb] flex items-center gap-1.5 tabular-nums shadow-lg">
            <Users size={13} className="text-[#e0be76]" />
            <span>
              {room.players.filter((p) => p.status === 'active').length}/{room.players.length}
            </span>
          </div>
        </div>
      )}

      {/* Top-Right: Utility Buttons + Sector Minimap */}
      <div className="absolute top-2.5 right-2.5 sm:top-4 sm:right-4 z-10 pointer-events-auto flex items-start gap-1.5 sm:gap-2">
        <div className="flex flex-col gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={onToggleMute}
            className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center bg-[#0e1522]/88 border border-[#e0be76]/35 text-[#f3efe6] active:scale-95 rounded-xl transition-transform shadow-md"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center bg-[#0e1522]/88 border border-[#e0be76]/35 text-[#f3efe6] active:scale-95 rounded-xl transition-transform shadow-md"
            aria-label="Settings"
          >
            <Settings size={15} />
          </button>
          <button
            type="button"
            onClick={onPause}
            className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center bg-[#0e1522]/88 border border-[#e0be76]/35 text-[#f3efe6] active:scale-95 rounded-xl transition-transform shadow-md"
            aria-label="Pause"
          >
            <Pause size={15} />
          </button>
        </div>

        <SectorMinimap
          playerX={playerPose.x}
          playerZ={playerPose.z}
          playerYaw={playerPose.yaw}
          currentRoomId={currentRoomId}
          missionInteractableIds={missionInteractableIds}
          bicyclePose={
            !rideStatus.riderId || rideStatus.isRiding
              ? { x: rideStatus.bikeX, z: rideStatus.bikeZ }
              : null
          }
          compact={isSmallScreen}
        />
      </div>

      {/* Drawers (Positioned cleanly in top-mid viewport so mobile thumbs & bottom HUD never overlap) */}
      {activeDrawer === 'missions' && showMissionsTab && privateState && (
        <div className="fixed top-20 right-3 sm:right-4 z-30 w-[min(360px,92vw)] max-h-[calc(100dvh-10rem)] overflow-y-auto bg-[#0f1724]/96 border border-[#e0be76]/45 rounded-2xl p-4 pointer-events-auto shadow-2xl space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <div>
              <h3 className="font-mafia-display text-base text-[#f0be62]">
                {privateState.faction === 'circle' ? 'Circle Objectives' : 'Resistance Operations'}
              </h3>
              <p className="text-[11px] text-[#9fb0c7] tabular-nums">
                Progress: {privateState.factionProgress}%
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveDrawer('none')}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#b4c0cf] hover:text-white"
              aria-label="Close objectives"
            >
              <X size={16} />
            </button>
          </div>
          <div className="space-y-2">
            {privateState.missions.map((m) => (
              <div key={m.id} className="p-3 rounded-xl bg-[#182235] border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#f3efe6]">
                    {m.code} · {m.title}
                  </span>
                  <span
                    className={`text-[11px] font-medium capitalize ${
                      m.status === 'completed'
                        ? 'text-[#4ef5ce]'
                        : m.status === 'locked'
                          ? 'text-[#6e7b8c]'
                          : m.status === 'disrupted'
                            ? 'text-[#ff7d93]'
                            : 'text-[#f0be62]'
                    }`}
                  >
                    {m.status}
                  </span>
                </div>
                <p className="text-[11px] text-[#b4c0cf] leading-snug">{m.description}</p>
                {m.status === 'available' && nearby?.id === m.interactableId && m.type !== 'recruit' && (
                  <button
                    type="button"
                    onClick={() => onCompleteMission(m.id)}
                    className="w-full min-h-[40px] py-2 text-xs font-bold bg-[#f0be62] text-[#0c121e] rounded-xl active:scale-95 transition-transform"
                  >
                    Complete Objective
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeDrawer === 'comms' && !soloMode && room && (
        <div className="fixed top-20 left-3 sm:left-4 z-30 w-[min(370px,92vw)] h-[min(350px,56dvh)] flex flex-col bg-[#0f1724]/96 border border-[#e0be76]/45 rounded-2xl p-3 pointer-events-auto shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setChannel('public')}
                className={`px-3 py-1.5 text-xs rounded-lg ${
                  channel === 'public' ? 'bg-[#f0be62] text-[#0c121e] font-bold' : 'text-[#9fb0c7]'
                }`}
              >
                Public
              </button>
              <button
                type="button"
                onClick={() => setChannel('private')}
                className={`px-3 py-1.5 text-xs rounded-lg ${
                  channel === 'private' ? 'bg-[#f0be62] text-[#0c121e] font-bold' : 'text-[#9fb0c7]'
                }`}
              >
                Private
              </button>
              {isResistance && (
                <button
                  type="button"
                  onClick={() => setChannel('resistance')}
                  className={`px-3 py-1.5 text-xs rounded-lg ${
                    channel === 'resistance' ? 'bg-[#8f283a] text-[#f3efe6] font-bold' : 'text-[#ff7d93]'
                  }`}
                >
                  Resistance
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveDrawer('none')}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#b4c0cf]"
              aria-label="Close comms"
            >
              <X size={16} />
            </button>
          </div>

          {channel === 'private' && (
            <div className="grid grid-cols-2 gap-1.5 mb-2">
              <select
                value={dmTargetId}
                onChange={(e) => setDmTargetId(e.target.value)}
                className="bg-[#182235] border border-white/15 rounded-lg px-2 py-1.5 text-xs text-[#f3efe6]"
              >
                <option value="">Recipient...</option>
                {room.players
                  .filter((p) => p.id !== selfId && p.status !== 'eliminated')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value as NegotiationTopic | '')}
                className="bg-[#182235] border border-white/15 rounded-lg px-2 py-1.5 text-xs text-[#f3efe6]"
              >
                <option value="">Topic...</option>
                {(Object.keys(TOPIC_LABELS) as NegotiationTopic[]).map((t) => (
                  <option key={t} value={t}>
                    {TOPIC_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex-1 overflow-y-auto space-y-1.5 text-xs pr-1">
            {visibleMessages.map((m) => (
              <div key={m.id} className="leading-snug">
                <span className="text-[#f0be62] font-semibold">{m.senderName}: </span>
                {m.topic && <span className="text-[#4ef5ce]">[{TOPIC_LABELS[m.topic]}] </span>}
                <span className="text-[#e4e9f0]">{m.text}</span>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!chatText.trim()) return;
              if (channel === 'private' && !dmTargetId) return;
              onSendChat(
                channel,
                chatText.trim(),
                channel === 'private' ? dmTargetId : undefined,
                topic || undefined
              );
              setChatText('');
            }}
            className="flex gap-1.5 pt-2 mt-2 border-t border-white/10"
          >
            <input
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              maxLength={240}
              placeholder={
                channel === 'private' ? 'Private message...' : `Message ${channel}...`
              }
              className="flex-1 bg-[#182235] border border-white/15 rounded-xl px-3 py-2 text-xs text-[#f3efe6] focus:outline-none focus:border-[#f0be62]"
            />
            <button
              type="submit"
              className="min-w-[42px] min-h-[38px] flex items-center justify-center bg-[#f0be62] text-[#0c121e] rounded-xl active:scale-95 transition-transform"
              aria-label="Send"
            >
              <Send size={14} />
            </button>
          </form>
        </div>
      )}

      {activeDrawer === 'guests' && !soloMode && room && (
        <div className="fixed top-20 right-3 sm:right-4 z-30 w-[min(360px,92vw)] max-h-[calc(100dvh-10rem)] overflow-y-auto bg-[#0f1724]/96 border border-[#e0be76]/45 rounded-2xl p-4 pointer-events-auto shadow-2xl space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <div>
              <h3 className="font-mafia-display text-base text-[#f0be62]">
                Guests &amp; Actions
              </h3>
              {isChairman && (
                <p className="text-[11px] text-[#e0be76]">
                  Permanent Chairman · Protected from Resistance &amp; Independent elimination
                </p>
              )}
              {canEliminate && (
                <p className="text-[11px] text-[#ff7d93] tabular-nums">
                  {isRecruitedIndependent ? 'Recruited Independent Power' : 'Resistance Elimination Power'}
                  {eliminationCooldownSec > 0 ? ` · Ready in ${eliminationCooldownSec}s` : ' · Ready'}
                </p>
              )}
              {isIndependent && (
                <p className="text-[11px] text-[#4ef5ce]">
                  Independent · Accept Resistance recruitment to unlock elimination power
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveDrawer('none')}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#b4c0cf]"
              aria-label="Close guests"
            >
              <X size={16} />
            </button>
          </div>
          <div className="space-y-2">
            {room.players
              .filter((p) => p.id !== selfId)
              .map((p) => {
                const known = privateState?.knownPlayers.find((k) => k.playerId === p.id);
                const refusedOffer = privateState?.sentRecruitments.find(
                  (o) => o.toPlayerId === p.id && o.status === 'refused'
                );
                return (
                  <div key={p.id} className="p-3 rounded-xl bg-[#182235] border border-white/10 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CharacterAvatar characterId={p.characterId} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#f3efe6] truncate flex items-center gap-1.5">
                            <span className="truncate">{p.name}</span>
                            {p.isChairman && (
                              <span className="text-[10px] font-semibold text-[#e0be76] bg-[#c9a255]/15 border border-[#c9a255]/45 px-1.5 py-0.5 rounded shrink-0">
                                Chairman
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#9fb0c7]">
                            {p.status === 'eliminated'
                              ? 'Removed'
                              : ROOM_BY_ID[p.currentRoom]?.name ?? 'Estate'}
                            {known && (
                              <span
                                className={
                                  known.faction === 'resistance' ? 'text-[#ff7d93]' : 'text-[#f0be62]'
                                }
                              >
                                {' '}
                                · Known {known.faction}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                    {p.status === 'active' && (
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setDmTargetId(p.id);
                            setChannel('private');
                            setActiveDrawer('comms');
                          }}
                          className="min-h-[36px] px-3 py-1.5 text-xs border border-white/20 text-[#e4e9f0] rounded-lg"
                        >
                          Negotiate
                        </button>
                        <button
                          type="button"
                          onClick={() => onConfess(p.id)}
                          className="min-h-[36px] px-3 py-1.5 text-xs border border-white/15 text-[#9fb0c7] rounded-lg"
                        >
                          Disclose Role
                        </button>
                        {canEliminate && (
                          p.isChairman ? (
                            <span className="min-h-[36px] px-3 py-1.5 text-[11px] border border-[#c9a255]/40 bg-[#c9a255]/10 text-[#e0be76] rounded-lg inline-flex items-center">
                              Protected (Chairman)
                            </span>
                          ) : (() => {
                            const dist = Math.hypot(
                              p.transform.x - playerPose.x,
                              p.transform.z - playerPose.z
                            );
                            const inRange = dist <= ELIMINATION_RANGE_CLIENT;
                            return (
                              <button
                                type="button"
                                disabled={eliminationCooldownSec > 0 || !inRange}
                                onClick={() => onEliminatePlayer(p.id)}
                                className="min-h-[36px] px-3 py-1.5 text-xs bg-[#7c2635] hover:bg-[#a8394c] disabled:bg-[#2a1d24] disabled:text-[#a88a91] border border-[#ff7d93]/60 text-[#fff2f4] font-semibold rounded-lg"
                              >
                                {eliminationCooldownSec > 0
                                  ? `Eliminate (${eliminationCooldownSec}s)`
                                  : inRange
                                    ? 'Eliminate'
                                    : 'Move Closer'}
                              </button>
                            );
                          })()
                        )}
                        {isResistance && !p.isChairman && known?.faction === 'independent' && !refusedOffer && (
                          <button
                            type="button"
                            onClick={() => onInviteRecruit(p.id, recruitNote)}
                            className="min-h-[36px] px-3 py-1.5 text-xs bg-[#8f283a] text-[#f3efe6] font-semibold rounded-lg"
                          >
                            Recruit
                          </button>
                        )}
                        {isResistance &&
                          !p.isChairman &&
                          refusedOffer &&
                          (privateState?.resistanceEliminationCharges ?? 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => onEliminateRefuser(p.id)}
                              className="min-h-[36px] px-3 py-1.5 text-xs bg-[#611725] border border-[#ff7d93] text-[#f3efe6] rounded-lg"
                            >
                              Silence Refuser
                            </button>
                          )}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* ==================== GARDEN MAKEOVER MODE OVERLAY DOCK ==================== */}
      {gardenEditMode ? (
        <GardenMakeoverPanel
          gardenState={gardenState}
          toolMode={gardenToolMode}
          activeCatalogId={gardenActiveCatalogId}
          selectedItemId={gardenSelectedItemId}
          previewScale={gardenPreviewScale}
          canUndo={gardenCanUndo}
          canRedo={gardenCanRedo}
          isTouchLayout={showTouchControls}
          onSelectTool={onGardenSelectTool}
          onRotate={onGardenRotate}
          onScaleChange={onGardenScaleChange}
          onUndo={onGardenUndo}
          onRedo={onGardenRedo}
          onClearAll={onGardenClearAll}
          onDeleteSelected={onGardenDeleteSelected}
          onDeselect={onGardenDeselect}
          onSetLighting={onGardenSetLighting}
          onApplyLayout={onGardenApplyLayout}
          onSaveDesign={onGardenSaveDesign}
          onLoadDesign={onGardenLoadDesign}
          onAcceptJob={onGardenAcceptJob}
          onClaimJob={onGardenClaimJob}
          onFocusPoint={onGardenFocusPoint}
          onExit={onExitGardenMode}
        />
      ) : /* ==================== MOBILE / TABLET DEDICATED TOUCH GAMING HUD ==================== */
      showTouchControls ? (
        <>
          {/* Bottom-Left Virtual Circular Joystick (Movement + Steering) */}
          <div className="fixed bottom-3 left-3 sm:bottom-5 sm:left-5 z-10 pointer-events-auto flex flex-col items-center gap-1">
            <MobileJoystick onMove={handleJoystickMove} size={joystickSize} />
            <span className="text-[10px] font-semibold tracking-wider text-[#e0be76]/85 uppercase bg-[#0e1522]/75 px-2 py-0.5 rounded-md border border-white/10">
              {rideStatus.isRiding ? 'Steer Bike' : 'Move'}
            </span>
          </div>

          {/* Bottom-Right Dedicated Touch Action & Bicycle Pedal Cluster */}
          <div className="fixed bottom-3 right-3 sm:bottom-5 sm:right-5 z-10 pointer-events-auto flex flex-col items-end gap-2">
            {renderActionButtons()}

            {rideStatus.isRiding ? (
              <div className="flex flex-col items-end gap-2">
                {/* Get Off Bicycle Button */}
                <button
                  type="button"
                  onClick={onToggleRide}
                  className="min-h-[46px] px-4 py-2 rounded-2xl bg-[#131a29]/95 border-2 border-[#f0be62] text-[#fff2cc] font-bold text-xs shadow-xl inline-flex items-center gap-2 active:scale-95 transition-transform"
                  aria-label="Get Off Bicycle"
                >
                  <LogOut size={16} className="text-[#f0be62]" />
                  <span>Get Off</span>
                </button>

                {/* Brake, Boost & Forward / Backward Pedals */}
                <div className="flex items-end gap-2 sm:gap-2.5">
                  <TouchHoldButton
                    ariaLabel="Sprint Boost"
                    onHoldChange={(held) => onBicycleTouchInput({ sprint: held })}
                    className="w-[52px] h-[52px] sm:w-14 sm:h-14 rounded-full bg-[#0e1522]/90 border-2 border-[#4ef5ce]/65 text-[#8cf5dc] flex flex-col items-center justify-center shadow-xl"
                  >
                    <Zap size={17} />
                    <span className="text-[9px] font-bold leading-none mt-0.5">Boost</span>
                  </TouchHoldButton>

                  <TouchHoldButton
                    ariaLabel="Brake Bicycle"
                    onHoldChange={(held) => onBicycleTouchInput({ brake: held })}
                    className="w-[64px] h-[64px] sm:w-[70px] sm:h-[70px] rounded-2xl bg-[#611d2a]/92 border-2 border-[#ff8095] text-[#fff0f3] flex flex-col items-center justify-center shadow-2xl"
                  >
                    <OctagonAlert size={22} />
                    <span className="text-[10px] font-bold leading-none mt-1">Brake</span>
                  </TouchHoldButton>

                  <div className="flex flex-col gap-1.5">
                    <TouchHoldButton
                      ariaLabel="Pedal Forward"
                      onHoldChange={(held) => onBicycleTouchInput({ forward: held })}
                      className="w-[68px] h-[62px] sm:w-[74px] sm:h-[66px] rounded-2xl bg-gradient-to-br from-[#f6d17c] to-[#c9953b] border-2 border-[#fff4d4] text-[#111722] flex flex-col items-center justify-center shadow-2xl"
                    >
                      <ArrowUp size={22} />
                      <span className="text-[10px] font-extrabold leading-none mt-0.5">Forward</span>
                    </TouchHoldButton>

                    <TouchHoldButton
                      ariaLabel="Reverse Bicycle"
                      onHoldChange={(held) => onBicycleTouchInput({ backward: held })}
                      className="w-[68px] h-[50px] sm:w-[74px] sm:h-[54px] rounded-2xl bg-[#131d2f]/94 border-2 border-[#93a7c4]/70 text-[#eef3fb] flex flex-col items-center justify-center shadow-xl"
                    >
                      <ArrowDown size={18} />
                      <span className="text-[9px] font-bold leading-none mt-0.5">Back</span>
                    </TouchHoldButton>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-end gap-2">
                {/* Large prominent Ride CTA whenever player is near the bicycle */}
                {rideStatus.canRide && (
                  <button
                    type="button"
                    onClick={onToggleRide}
                    className="min-h-[54px] px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#4ef5ce] to-[#22b896] border-2 border-[#dcfff6] text-[#071c17] font-extrabold text-sm shadow-[0_0_26px_rgba(78,245,206,0.45)] inline-flex items-center gap-2.5 active:scale-95 transition-transform"
                    aria-label="Ride Bicycle"
                  >
                    <Bike size={22} />
                    <span>Ride Bicycle</span>
                  </button>
                )}

                {bathroomActivity !== 'none' && (
                  <button
                    type="button"
                    onClick={onExitBathroomActivity}
                    className="min-h-[48px] px-4 py-2 rounded-2xl bg-[#113142]/95 border-2 border-[#7edcf5] text-[#e6faff] font-bold text-xs shadow-xl inline-flex items-center gap-2 active:scale-95 transition-transform"
                    aria-label={bathroomActivity === 'tub' ? 'Exit Bathtub' : 'Exit Shower'}
                  >
                    <LogOut size={18} />
                    <span>{bathroomActivity === 'tub' ? 'Exit Bathtub' : 'Exit Shower'}</span>
                  </button>
                )}

                {nearby && !rideStatus.canRide && bathroomActivity === 'none' && (
                  <button
                    type="button"
                    onClick={onInteract}
                    className="max-w-[58vw] px-3 py-1.5 rounded-xl bg-[#0e1522]/92 border border-[#f0be62]/70 text-right shadow-lg active:scale-95 transition-transform"
                  >
                    <div className="text-[11px] font-bold text-[#f0be62] leading-tight truncate">
                      {nearby.label}
                    </div>
                    <div className="text-[10px] text-[#e6e9ef] leading-tight truncate">
                      {nearbyMission ? nearbyMission.title : nearby.hint}
                    </div>
                  </button>
                )}

                {/* Mobile Report Body & Eliminate Buttons (thumb-friendly, clear cooldown) */}
                {(canTriggerReportBody || canEliminate) && (
                  <div className="flex items-center justify-end gap-2">
                    {canTriggerReportBody && nearbyBodyTarget && (
                      <button
                        type="button"
                        onClick={handleReportNearbyBody}
                        className="min-h-[54px] px-4 py-2 rounded-2xl bg-gradient-to-br from-[#f59e0b] to-[#c2410c] border-2 border-[#fff0c2] text-[#fff8e6] font-extrabold text-xs shadow-[0_0_24px_rgba(245,158,11,0.48)] inline-flex items-center gap-2 active:scale-95 transition-transform"
                        aria-label={`Report ${nearbyBodyTarget.playerName}'s body`}
                      >
                        <OctagonAlert size={19} />
                        <span className="flex flex-col items-start leading-tight">
                          <span>REPORT</span>
                          <span className="text-[10px] font-semibold opacity-90 max-w-[92px] truncate">
                            {nearbyBodyTarget.playerName}
                          </span>
                        </span>
                      </button>
                    )}

                    {canEliminate && (
                      <button
                        type="button"
                        onClick={handleEliminateNearby}
                        disabled={!canTriggerEliminate}
                        className={`min-h-[60px] min-w-[104px] px-4 py-2 rounded-2xl border-2 font-extrabold text-xs shadow-2xl inline-flex items-center justify-center gap-2 transition-all active:scale-95 ${
                          canTriggerEliminate
                            ? 'bg-gradient-to-br from-[#dc2626] to-[#881337] border-[#ffd0d6] text-white shadow-[0_0_28px_rgba(220,38,38,0.58)]'
                            : 'bg-[#1a1419]/88 border-[#7c3543]/55 text-[#bda0a6] cursor-not-allowed'
                        }`}
                        aria-label={
                          eliminationCooldownSec > 0
                            ? `Eliminate recharging, ${eliminationCooldownSec} seconds remaining`
                            : nearbyEliminateTarget
                              ? `Eliminate ${nearbyEliminateTarget.name}`
                              : 'Eliminate unavailable — move closer to a guest'
                        }
                      >
                        <Skull size={19} />
                        <span className="flex flex-col items-start leading-tight">
                          <span>
                            {eliminationCooldownSec > 0
                              ? `${eliminationCooldownSec}s`
                              : 'ELIMINATE'}
                          </span>
                          <span className="text-[10px] font-semibold opacity-85 max-w-[90px] truncate">
                            {eliminationCooldownSec > 0
                              ? `CD ${configuredCooldownSec}s`
                              : nearbyEliminateTarget
                                ? nearbyEliminateTarget.name
                                : 'No target'}
                          </span>
                        </span>
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-end gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={toggleSprint}
                    className={`w-13 h-13 sm:w-14 sm:h-14 rounded-full flex flex-col items-center justify-center border-2 shadow-xl active:scale-95 transition-transform ${
                      sprintActive
                        ? 'bg-[#3ef0c7] border-[#d6fff5] text-[#081b18]'
                        : 'bg-[#0e1522]/88 border-[#4ef5ce]/55 text-[#8cf5dc]'
                    }`}
                    aria-label={sprintActive ? 'Disable sprint' : 'Enable sprint'}
                  >
                    <Zap size={19} />
                    <span className="text-[9px] font-bold leading-none mt-0.5">
                      {sprintActive ? 'Run' : 'Walk'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onInteract}
                    disabled={!nearby}
                    className={`w-[72px] h-[72px] sm:w-20 sm:h-20 rounded-full flex flex-col items-center justify-center border-2 shadow-2xl active:scale-95 transition-transform ${
                      nearby
                        ? 'bg-gradient-to-br from-[#f6d17c] to-[#cc983b] border-[#fff4d4] text-[#111722] shadow-[0_0_24px_rgba(240,190,98,0.42)]'
                        : 'bg-[#0e1522]/80 border-[#e0be76]/35 text-[#8b98aa] cursor-not-allowed'
                    }`}
                    aria-label={primaryLabel}
                  >
                    <PrimaryIcon size={24} />
                    <span className="text-[11px] font-bold leading-tight mt-0.5">{primaryLabel}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      ) : (
        /* ==================== PC DESKTOP KEYBOARD & MOUSE HUD ==================== */
        <>
          {/* Bottom-Left Desktop Comms & Role Dock */}
          <div className="fixed bottom-5 left-5 z-10 pointer-events-auto flex flex-col items-start gap-2">
            {renderActionButtons()}
          </div>

          {/* Bottom-Center Contextual Prompt + PC Control Key Legend */}
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-10 pointer-events-none flex flex-col items-center gap-2 max-w-[60vw]">
            {(rideStatus.isRiding || rideStatus.canRide || bathroomActivity !== 'none' || nearby) && (
              <button
                type="button"
                onClick={
                  bathroomActivity !== 'none'
                    ? onExitBathroomActivity
                    : rideStatus.isRiding || rideStatus.canRide
                      ? onToggleRide
                      : onInteract
                }
                className="pointer-events-auto flex items-center gap-2.5 px-4 py-2 bg-[#0e1522]/94 border border-[#f0be62] rounded-2xl shadow-xl hover:bg-[#172133] active:scale-95 transition-all"
              >
                <span className="px-2 py-0.5 rounded-md bg-[#f0be62] text-[#0c121e] text-xs font-extrabold">
                  E
                </span>
                <span className="text-xs font-bold text-[#f0be62]">
                  {bathroomActivity === 'tub'
                    ? 'Exit Bathtub'
                    : bathroomActivity === 'shower'
                      ? 'Exit Shower'
                      : rideStatus.isRiding
                        ? 'Get Off Bicycle'
                        : rideStatus.canRide
                          ? 'Ride Bicycle'
                          : nearby?.label}
                </span>
                {bathroomActivity === 'none' && !rideStatus.isRiding && nearby && !rideStatus.canRide && (
                  <>
                    <span aria-hidden="true" className="text-white/30">
                      ·
                    </span>
                    <span className="text-xs text-[#e6e9ef]">
                      {nearbyMission ? nearbyMission.title : nearby.hint}
                    </span>
                  </>
                )}
              </button>
            )}

            <div className="bg-[#0e1522]/88 border border-white/12 rounded-xl px-3.5 py-1.5 text-[11px] text-[#b4c0cf] shadow-lg whitespace-nowrap">
              {bathroomActivity !== 'none' ? (
                <span>
                  <strong className="text-[#f0be62]">WASD</strong> Step Out ·{' '}
                  <strong className="text-[#f0be62]">E</strong> Exit {bathroomActivity === 'tub' ? 'Bathtub' : 'Shower'} ·{' '}
                  <strong className="text-[#f0be62]">Mouse Drag</strong> Camera ·{' '}
                  <strong className="text-[#f0be62]">Wheel</strong> Zoom
                </span>
              ) : rideStatus.isRiding ? (
                <span>
                  <strong className="text-[#f0be62]">W/S</strong> Pedal ·{' '}
                  <strong className="text-[#f0be62]">A/D</strong> Steer ·{' '}
                  <strong className="text-[#f0be62]">Space</strong> Brake ·{' '}
                  <strong className="text-[#f0be62]">Shift</strong> Boost ·{' '}
                  <strong className="text-[#f0be62]">E</strong> Get Off ·{' '}
                  <strong className="text-[#f0be62]">Drag</strong> Camera
                </span>
              ) : (
                <span>
                  <strong className="text-[#f0be62]">WASD</strong> Move ·{' '}
                  <strong className="text-[#f0be62]">Mouse Drag</strong> Camera ·{' '}
                  <strong className="text-[#f0be62]">Wheel</strong> Zoom ·{' '}
                  <strong className="text-[#f0be62]">Shift</strong> Sprint ·{' '}
                  <strong className="text-[#f0be62]">E</strong> Interact / Ride
                  {canEliminate && (
                    <>
                      {' · '}
                      <strong className="text-[#ff7d93]">K</strong> Eliminate
                    </>
                  )}
                  {!soloMode && (
                    <>
                      {' · '}
                      <strong className="text-[#fbbf24]">R</strong> Report Body
                    </>
                  )}
                </span>
              )}
            </div>
          </div>

          {/* Bottom-Right Quick Actions: Report Body, Eliminate (K), Ride / Exit Bathroom */}
          {(canTriggerReportBody || canEliminate || rideStatus.isRiding || rideStatus.canRide || bathroomActivity !== 'none') && (
            <div className="fixed bottom-5 right-5 z-10 pointer-events-auto flex flex-col items-end gap-2">
              {canTriggerReportBody && nearbyBodyTarget && (
                <button
                  type="button"
                  onClick={handleReportNearbyBody}
                  className="min-h-[48px] px-4 py-2 rounded-2xl border-2 border-[#fff0c2] bg-gradient-to-r from-[#f59e0b] to-[#c2410c] text-[#fff8e6] font-extrabold text-xs shadow-[0_0_24px_rgba(245,158,11,0.45)] inline-flex items-center gap-2.5 transition-transform active:scale-95"
                >
                  <span className="px-1.5 py-0.5 rounded bg-black/30 text-[11px] font-mono">R</span>
                  <OctagonAlert size={16} />
                  <span>Report {nearbyBodyTarget.playerName}</span>
                </button>
              )}

              {canEliminate && (
                <button
                  type="button"
                  onClick={handleEliminateNearby}
                  disabled={!canTriggerEliminate}
                  className={`min-h-[52px] min-w-[172px] px-4 py-2.5 rounded-2xl border-2 font-extrabold text-xs shadow-2xl inline-flex items-center justify-between gap-3 transition-all active:scale-95 ${
                    canTriggerEliminate
                      ? 'bg-gradient-to-r from-[#dc2626] to-[#881337] border-[#ffd0d6] text-white shadow-[0_0_26px_rgba(220,38,38,0.55)] hover:brightness-110'
                      : 'bg-[#1a1419]/90 border-[#7c3543]/55 text-[#c7a9af] cursor-not-allowed'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Skull size={17} className="shrink-0" />
                    <span className="flex flex-col items-start leading-tight min-w-0">
                      <span>
                        {eliminationCooldownSec > 0
                          ? `ELIMINATE (${eliminationCooldownSec}s)`
                          : 'ELIMINATE'}
                      </span>
                      <span className="text-[10px] font-semibold opacity-85 truncate max-w-[110px]">
                        {eliminationCooldownSec > 0
                          ? `Cooldown · ${configuredCooldownSec}s`
                          : nearbyEliminateTarget
                            ? nearbyEliminateTarget.name
                            : 'Move closer'}
                      </span>
                    </span>
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-black/35 border border-white/20 text-[11px] font-mono shrink-0">
                    K
                  </span>
                </button>
              )}

              {bathroomActivity !== 'none' ? (
                <button
                  type="button"
                  onClick={onExitBathroomActivity}
                  className="min-h-[46px] px-4 py-2.5 rounded-2xl border-2 border-[#7edcf5] bg-[#113142]/95 text-[#e6faff] font-bold text-xs shadow-xl inline-flex items-center gap-2 transition-transform active:scale-95"
                >
                  <LogOut size={16} />
                  <span>{bathroomActivity === 'tub' ? 'Exit Bathtub (E)' : 'Exit Shower (E)'}</span>
                </button>
              ) : (rideStatus.isRiding || rideStatus.canRide) ? (
                <button
                  type="button"
                  onClick={onToggleRide}
                  className={`min-h-[46px] px-4 py-2.5 rounded-2xl border-2 font-bold text-xs shadow-xl inline-flex items-center gap-2 transition-transform active:scale-95 ${
                    rideStatus.isRiding
                      ? 'bg-[#131a29]/95 border-[#f0be62] text-[#fff2cc]'
                      : 'bg-gradient-to-r from-[#4ef5ce] to-[#22b896] border-[#dcfff6] text-[#071c17]'
                  }`}
                >
                  {rideStatus.isRiding ? <LogOut size={16} /> : <Bike size={18} />}
                  <span>{rideStatus.isRiding ? 'Get Off (E)' : 'Ride Bicycle (E)'}</span>
                </button>
              ) : null}
            </div>
          )}
        </>
      )}
    </div>
  );
}
