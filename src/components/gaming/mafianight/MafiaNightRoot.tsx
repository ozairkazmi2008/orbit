import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { MANSION_BICYCLE_SPAWN } from '../../../../shared/mafiaNight/bicyclePath';
import { createDefaultGardenState } from '../../../../shared/mafiaNight/gardenCatalog';
import type {
  BathroomTargetId,
  ChatChannel,
  ChatMessage,
  GardenState,
  KitchenTargetId,
  NegotiationTopic,
  PrivateKnowledgeState,
  RoomId,
  RoomPublicState,
  RoomVisibility,
  ServerMessage,
} from '../../../../shared/mafiaNight/types';
import { AudioEngine } from '../../../game/mafianight/audioEngine';
import {
  type BathroomActivity,
  type BicycleTouchInput,
  MansionEngine,
  type NearbyPrompt,
  type RideStatus,
} from '../../../game/mafianight/mansionEngine';
import { createMafiaRoom, MafiaNightWsClient } from '../../../lib/mafiaNightClient';
import type { UserPublic } from '../../../types/orbit';
import { CircleEmblem } from './CircleEmblem';
import { GameHUD } from './GameHUD';
import {
  CaptureModal,
  EliminationOverlay,
  MatchEndScreen,
  MeetingModal,
  RecruitmentModal,
  RoleRevealOverlay,
} from './GameModals';
import {
  CharacterDossierModal,
  HowToPlayModal,
  LobbyScreen,
  PlayRoomModal,
  SettingsModal,
  type TouchControlsPreference,
} from './LobbyModals';

interface MafiaNightRootProps {
  currentUser: UserPublic;
  allUsers: UserPublic[];
  followingIds: Set<string>;
  blockedUserIds: Set<string>;
  onExitToHub: () => void;
}

export function MafiaNightRoot({
  currentUser,
  allUsers,
  followingIds,
  blockedUserIds,
  onExitToHub,
}: MafiaNightRootProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MansionEngine | null>(null);
  const audioRef = useRef<AudioEngine | null>(null);
  const wsRef = useRef<MafiaNightWsClient | null>(null);

  const [modal, setModal] = useState<'none' | 'play' | 'how' | 'characters' | 'settings' | 'pause'>('none');
  const [soloMode, setSoloMode] = useState(false);
  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [selfId, setSelfId] = useState<string>('');
  const [privateState, setPrivateState] = useState<PrivateKnowledgeState | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentRoomId, setCurrentRoomId] = useState<RoomId>('entrance');
  const [playerPose, setPlayerPose] = useState<{ x: number; z: number; yaw: number }>({
    x: 0,
    z: 20.6,
    yaw: Math.PI,
  });
  const [nearby, setNearby] = useState<NearbyPrompt | null>(null);
  const [rideStatus, setRideStatus] = useState<RideStatus>({
    isRiding: false,
    canRide: false,
    speedKmh: 0,
    riderId: null,
    riderName: null,
    bikeX: MANSION_BICYCLE_SPAWN.x,
    bikeZ: MANSION_BICYCLE_SPAWN.z,
  });
  const [bathroomActivity, setBathroomActivity] = useState<BathroomActivity>('none');
  const [cinematicCaption, setCinematicCaption] = useState<{ title: string; subtitle: string } | null>(
    null
  );
  const [eliminationSeq, setEliminationSeq] = useState<{ playerName: string; reason: string } | null>(
    null
  );
  const [toast, setToast] = useState<{ title: string; body: string; level: string } | null>(null);
  const [errorText, setErrorText] = useState('');
  const [wsConnected, setWsConnected] = useState(false);

  const [gardenState, setGardenState] = useState<GardenState>(() =>
    createDefaultGardenState('blank_lawn')
  );
  const [gardenEditMode, setGardenEditMode] = useState(false);
  const [gardenToolMode, setGardenToolMode] = useState<'place' | 'select'>('place');
  const [gardenActiveCatalogId, setGardenActiveCatalogId] = useState<string | null>('tree_oak');
  const [gardenSelectedItemId, setGardenSelectedItemId] = useState<string | null>(null);
  const [gardenPreviewScale, setGardenPreviewScale] = useState(1);
  const [gardenCanUndo, setGardenCanUndo] = useState(false);
  const [gardenCanRedo, setGardenCanRedo] = useState(false);

  const [muted, setMuted] = useState(false);
  const [masterVol, setMasterVol] = useState(0.7);
  const [musicVol, setMusicVol] = useState(0.45);
  const [sfxVol, setSfxVol] = useState(0.75);
  const [sensitivity, setSensitivity] = useState(1.0);
  const [subtitles, setSubtitles] = useState(true);
  const [touchControlsMode, setTouchControlsMode] = useState<TouchControlsPreference>(() => {
    try {
      const saved = localStorage.getItem('orbit_mafia_touch_controls');
      if (saved === 'auto' || saved === 'always' || saved === 'off') return saved;
    } catch {
      // Ignore storage access errors
    }
    return 'auto';
  });

  const initialInviteCode = useRef<string>('');

  const showToast = useCallback((title: string, body: string, level = 'info') => {
    setToast({ title, body, level });
    window.setTimeout(() => setToast(null), 4200);
  }, []);

  const syncEngine = useCallback(
    (nextRoom: RoomPublicState, nextSelfId: string, nextPrivate: PrivateKnowledgeState | null) => {
      const missionIds = nextPrivate
        ? nextPrivate.missions
            .filter((m) => m.status === 'available')
            .map((m) => m.interactableId)
        : [];
      const known = nextPrivate
        ? nextPrivate.knownPlayers.map((k) => ({ playerId: k.playerId, faction: k.faction }))
        : [];
      engineRef.current?.syncRoomState(
        nextSelfId,
        nextRoom.players,
        nextRoom.doors,
        nextRoom.phase,
        known,
        missionIds,
        nextRoom.bicycle,
        nextRoom.kitchen,
        nextRoom.garden,
        nextRoom.bathroom
      );
    },
    []
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const invite = params.get('mafia') || params.get('room');
    if (invite) {
      initialInviteCode.current = invite.toUpperCase().slice(0, 6);
      setModal('play');
    }

    const audio = new AudioEngine();
    audioRef.current = audio;

    const handleServerMsg = (msg: ServerMessage) => {
      switch (msg.type) {
        case 'auth:session':
          wsRef.current?.setSession(msg.token, msg.roomCode);
          setSelfId(msg.selfId);
          setErrorText('');
          break;
        case 'snapshot': {
          setSelfId(msg.data.selfId);
          setRoom(msg.data.room);
          setPrivateState(msg.data.privateState);
          setMessages(msg.data.messages);
          setSoloMode(false);
          setModal('none');
          syncEngine(msg.data.room, msg.data.selfId, msg.data.privateState);
          break;
        }
        case 'room:updated': {
          setRoom((prev) => {
            if (prev?.phase !== 'meeting' && msg.room.phase === 'meeting') {
              audioRef.current?.playMeetingGong();
            }
            if (prev?.phase !== 'capture_event' && msg.room.phase === 'capture_event') {
              audioRef.current?.playCaptureAlert();
            }
            if (prev?.phase !== 'ended' && msg.room.phase === 'ended') {
              audioRef.current?.playVictory(true);
            }
            return msg.room;
          });
          setSelfId((sid) => {
            setPrivateState((ps) => {
              syncEngine(msg.room, sid, ps);
              return ps;
            });
            return sid;
          });
          break;
        }
        case 'private:updated': {
          setPrivateState((prev) => {
            if (!prev?.incomingRecruitment && msg.privateState.incomingRecruitment) {
              audioRef.current?.playRecruitmentInvite();
            }
            return msg.privateState;
          });
          setRoom((r) => {
            if (r) {
              setSelfId((sid) => {
                syncEngine(r, sid, msg.privateState);
                return sid;
              });
            }
            return r;
          });
          break;
        }
        case 'player:moved':
          engineRef.current?.applyRemoteMove(
            msg.playerId,
            msg.transform.x,
            msg.transform.y,
            msg.transform.z,
            msg.transform.yaw,
            msg.transform.anim
          );
          break;
        case 'door:updated':
          engineRef.current?.updateSingleDoor(msg.door);
          break;
        case 'kitchen:updated':
          engineRef.current?.syncKitchenState(msg.kitchen, msg.targetId, true);
          break;
        case 'bathroom:updated':
          engineRef.current?.syncBathroomState(msg.bathroom, msg.targetId, msg.actorId, true);
          break;
        case 'garden:updated':
          engineRef.current?.syncGardenState(msg.garden);
          if (typeof msg.canUndo === 'boolean') setGardenCanUndo(msg.canUndo);
          if (typeof msg.canRedo === 'boolean') setGardenCanRedo(msg.canRedo);
          break;
        case 'bicycle:sync':
          engineRef.current?.syncBicycle(msg.bicycle);
          break;
        case 'chat:message':
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.message.id)) return prev;
            return [...prev.slice(-199), msg.message];
          });
          break;
        case 'notification':
          if (msg.title === 'Objective Complete') audioRef.current?.playMissionComplete();
          showToast(msg.title, msg.body, msg.level);
          break;
        case 'elimination:sequence':
          audioRef.current?.playMeetingGong();
          setEliminationSeq({ playerName: msg.playerName, reason: msg.reason });
          window.setTimeout(() => setEliminationSeq(null), 4600);
          break;
        case 'kicked':
          wsRef.current?.clearSession();
          setRoom(null);
          setPrivateState(null);
          setMessages([]);
          showToast('Removed from Gathering', msg.reason, 'warning');
          break;
        case 'error':
          setErrorText(msg.error.message);
          showToast('Action Denied', msg.error.message, 'warning');
          break;
      }
    };

    const ws = new MafiaNightWsClient(handleServerMsg, setWsConnected);
    wsRef.current = ws;
    ws.connect();

    if (mountRef.current) {
      const engine = new MansionEngine(mountRef.current, audio, {
        onMoveEmit: (x, y, z, yaw, anim) => {
          ws.send({ type: 'move:update', x, y, z, yaw, anim });
        },
        onNearbyChange: setNearby,
        onRoomChange: setCurrentRoomId,
        onPlayerPose: (x, z, yaw) => setPlayerPose({ x, z, yaw }),
        onRideStatusChange: setRideStatus,
        onBicycleMountRequest: () => {
          ws.send({ type: 'bicycle:mount' });
        },
        onBicycleDismountRequest: (x, z, yaw) => {
          ws.send({ type: 'bicycle:dismount', x, z, yaw });
        },
        onBicycleControlEmit: (x, y, z, yaw, speedMps, steerAngle, leanAngle, distance) => {
          ws.send({
            type: 'bicycle:control',
            x,
            y,
            z,
            yaw,
            speedMps,
            steerAngle,
            leanAngle,
            distance,
          });
        },
        onCinematicScene: (_idx, caption) => {
          const [title, subtitle] = caption.split('|');
          setCinematicCaption({ title: title ?? '', subtitle: subtitle ?? '' });
        },
        onCinematicDone: () => {
          setCinematicCaption(null);
          ws.send({ type: 'intro:skip' });
        },
        onGardenStateChange: setGardenState,
        onGardenEditModeChange: setGardenEditMode,
        onGardenSelectionChange: setGardenSelectedItemId,
        onGardenToolChange: (tool, catalogId) => {
          setGardenToolMode(tool);
          setGardenActiveCatalogId(catalogId);
        },
        onGardenToast: (title, body, level) => showToast(title, body, level ?? 'info'),
        onGardenPlace: (catalogId, x, z, rotY, scale) =>
          ws.send({ type: 'garden:place', catalogId, x, z, rotY, scale }),
        onGardenUpdate: (id, patch) => ws.send({ type: 'garden:update', id, ...patch }),
        onGardenRemove: (id) => ws.send({ type: 'garden:remove', id }),
        onGardenUndo: () => ws.send({ type: 'garden:undo' }),
        onGardenRedo: () => ws.send({ type: 'garden:redo' }),
        onGardenClear: () => ws.send({ type: 'garden:clear' }),
        onGardenHistoryChange: (canUndo, canRedo) => {
          setGardenCanUndo(canUndo);
          setGardenCanRedo(canRedo);
        },
        onGardenSetLighting: (lighting) => ws.send({ type: 'garden:set_lighting', lighting }),
        onGardenApplyLayout: (presetId) => ws.send({ type: 'garden:apply_layout', presetId }),
        onGardenSaveDesign: (name) => ws.send({ type: 'garden:save_design', name }),
        onGardenLoadDesign: (designId) => ws.send({ type: 'garden:load_design', designId }),
        onGardenJobAccept: (jobId) => ws.send({ type: 'garden:job_accept', jobId }),
        onGardenJobClaim: (jobId) => ws.send({ type: 'garden:job_claim', jobId }),
        onBathroomActivityChange: setBathroomActivity,
        onBathroomExitRequest: (targetId) => ws.send({ type: 'bathroom:toggle', targetId }),
      });
      engineRef.current = engine;
    }

    return () => {
      ws.disconnect();
      engineRef.current?.dispose();
      engineRef.current = null;
      audio.dispose();
    };
  }, [showToast, syncEngine]);

  useEffect(() => {
    audioRef.current?.setMuted(muted);
    audioRef.current?.setVolumes(masterVol, musicVol, sfxVol);
    engineRef.current?.setLookSensitivity(sensitivity);
  }, [muted, masterVol, musicVol, sfxVol, sensitivity]);

  const handleToggleRide = useCallback(() => {
    audioRef.current?.ensureStarted();
    engineRef.current?.toggleBicycleMount();
  }, []);

  const handleExitBathroomActivity = useCallback(() => {
    audioRef.current?.ensureStarted();
    engineRef.current?.exitBathroomActivity();
  }, []);

  const handleInteract = useCallback(() => {
    if (rideStatus.isRiding) {
      audioRef.current?.ensureStarted();
      engineRef.current?.dismountBicycle();
      return;
    }
    if (bathroomActivity !== 'none') {
      audioRef.current?.ensureStarted();
      engineRef.current?.exitBathroomActivity();
      return;
    }
    if (!nearby) return;
    audioRef.current?.ensureStarted();
    if (nearby.kind === 'bicycle') {
      engineRef.current?.mountBicycle();
      return;
    }
    if (nearby.kind === 'door') {
      if (soloMode) {
        engineRef.current?.toggleLocalDoorInSolo(nearby.id);
      } else {
        wsRef.current?.send({ type: 'door:toggle', doorId: nearby.id });
      }
      return;
    }
    if (nearby.kind === 'kitchen') {
      if (soloMode) {
        engineRef.current?.toggleLocalKitchenInSolo(nearby.id as KitchenTargetId);
      } else {
        wsRef.current?.send({ type: 'kitchen:toggle', targetId: nearby.id as KitchenTargetId });
      }
      return;
    }
    if (nearby.kind === 'bathroom') {
      if (soloMode) {
        engineRef.current?.toggleLocalBathroomInSolo(nearby.id as BathroomTargetId);
      } else {
        wsRef.current?.send({ type: 'bathroom:toggle', targetId: nearby.id as BathroomTargetId });
      }
      return;
    }
    if (nearby.kind === 'interactable') {
      if (soloMode) {
        audioRef.current?.playInteract();
        showToast(nearby.label, nearby.hint, 'info');
        return;
      }
      if (nearby.id === 'council_bell') {
        wsRef.current?.send({
          type: 'meeting:call',
          reason: 'Council Gavel struck inside the Ballroom.',
        });
        return;
      }
      const matchMission = privateState?.missions.find(
        (m) => m.interactableId === nearby.id && m.status === 'available' && m.type !== 'recruit'
      );
      if (matchMission) {
        wsRef.current?.send({ type: 'mission:complete', missionId: matchMission.id });
      } else {
        audioRef.current?.playInteract();
        showToast(nearby.label, nearby.hint, 'info');
      }
    }
  }, [bathroomActivity, nearby, privateState, rideStatus.isRiding, showToast, soloMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (gardenEditMode) {
        if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
          e.preventDefault();
          if (e.shiftKey) {
            engineRef.current?.gardenRedo();
          } else {
            engineRef.current?.gardenUndo();
          }
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') {
          e.preventDefault();
          engineRef.current?.gardenRedo();
          return;
        }
        if (e.code === 'KeyR') {
          e.preventDefault();
          engineRef.current?.rotateGardenPreviewOrSelected();
          return;
        }
        if (e.code === 'Delete' || e.code === 'Backspace') {
          e.preventDefault();
          engineRef.current?.deleteGardenSelected();
          return;
        }
        if (e.code === 'Escape') {
          e.preventDefault();
          engineRef.current?.setGardenEditMode(false);
          return;
        }
      }
      if (e.code === 'KeyE') {
        handleInteract();
      } else if (e.code === 'Escape') {
        if (modal !== 'none') setModal('none');
        else if (soloMode || room?.phase === 'playing') setModal('pause');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gardenEditMode, handleInteract, modal, room?.phase, soloMode]);

  const handleCreateRoom = async (
    roomName: string,
    visibility: RoomVisibility,
    name: string,
    characterId?: string
  ): Promise<void> => {
    audioRef.current?.ensureStarted();
    setErrorText('');
    const client = wsRef.current;
    if (!client) {
      throw new Error('Multiplayer client is not ready yet. Please retry.');
    }
    try {
      await client.createAndJoinRoom({
        roomName,
        visibility,
        name,
        characterId,
        orbitUid: currentUser.uid,
        avatarUrl: currentUser.avatarUrl,
      });
    } catch (wsErr) {
      const wsMsg = wsErr instanceof Error ? wsErr.message : 'Unable to create room.';
      // If user input itself was rejected by the server, propagate immediately
      if (wsMsg.toLowerCase().includes('display name')) {
        throw wsErr;
      }
      // Fallback: create over HTTP POST then join via WebSocket
      const created = await createMafiaRoom(roomName, visibility).catch((httpErr) => {
        throw new Error(httpErr instanceof Error ? httpErr.message : wsMsg);
      });
      await client.joinRoom({
        roomCode: created.code,
        name,
        characterId,
        orbitUid: currentUser.uid,
        avatarUrl: currentUser.avatarUrl,
      });
    }
  };

  const handleJoinRoom = async (code: string, name: string, characterId?: string): Promise<void> => {
    audioRef.current?.ensureStarted();
    setErrorText('');
    const client = wsRef.current;
    if (!client) {
      throw new Error('Multiplayer client is not ready yet. Please retry.');
    }
    await client.joinRoom({
      roomCode: code,
      name,
      characterId,
      orbitUid: currentUser.uid,
      avatarUrl: currentUser.avatarUrl,
    });
  };

  const handleLeaveRoom = () => {
    wsRef.current?.send({ type: 'room:leave' });
    wsRef.current?.clearSession();
    setRoom(null);
    setPrivateState(null);
    setMessages([]);
    setSoloMode(false);
    setGardenEditMode(false);
    setGardenSelectedItemId(null);
    engineRef.current?.exitSoloWalkthrough();
    setModal('none');
  };

  const handleExploreSolo = (name: string, characterId: string) => {
    audioRef.current?.ensureStarted();
    setModal('none');
    setSoloMode(true);
    engineRef.current?.enterSoloWalkthrough(characterId, name);
    showToast(
      'Solo Walkthrough',
      'Full unrestricted access to all 12 mansion rooms, the Archive Vault, and secret passages.',
      'info'
    );
  };

  const handleMobileMove = useCallback((x: number, y: number, sprint: boolean) => {
    engineRef.current?.setMobileInput(x, y, sprint);
  }, []);

  const handleBicycleTouchInput = useCallback((patch: BicycleTouchInput) => {
    engineRef.current?.setBicycleTouchInput(patch);
  }, []);

  const handleCameraPan = useCallback((dx: number, dy: number) => {
    engineRef.current?.panCamera(dx, dy);
  }, []);

  const onTitleScreen = !room && !soloMode;

  return (
    <div className="fixed inset-0 z-50 w-full h-[100dvh] overflow-hidden bg-[#0c0c0f]">
      {/* Isolated WebGL 3D Estate Viewport */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full touch-none" />

      {/* TITLE SCREEN OVERLAY */}
      {onTitleScreen && (
        <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-10 bg-gradient-to-r from-[#0c0c0f]/90 via-[#0c0c0f]/52 to-transparent pointer-events-none overflow-y-auto">
          <div className="flex items-center justify-between gap-4 pointer-events-auto shrink-0">
            <button
              type="button"
              onClick={onExitToHub}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#13141a]/90 hover:bg-[#1b1d24] border border-white/15 text-[#f3efe6] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <ArrowLeft size={15} />
              Orbit Gaming
            </button>
            <div className="text-xs text-[#a6a29a] tabular-nums">
              {wsConnected ? 'Multiplayer Live' : 'Server Standby'}
            </div>
          </div>

          <div className="max-w-xl space-y-4 sm:space-y-6 pointer-events-auto my-auto py-4">
            <div className="flex items-center gap-3 sm:gap-4">
              <CircleEmblem size={56} />
              <div>
                <h1 className="font-mafia-display text-3xl sm:text-6xl font-semibold tracking-[0.06em] text-[#f3efe6] leading-none">
                  MAFIAnight
                </h1>
                <div className="font-mafia-display text-sm sm:text-xl tracking-[0.26em] sm:tracking-[0.32em] text-[#c9a255] mt-1.5 sm:mt-2">
                  THE CIRCLE · BLACKWOOD
                </div>
              </div>
            </div>
            <p className="text-sm sm:text-lg text-[#d4cfc4] font-light tracking-wide">
              “Trust is a currency. Loyalty is a choice.”
            </p>
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  audioRef.current?.ensureStarted();
                  setModal('play');
                }}
                className="min-h-[44px] px-6 sm:px-7 py-2.5 sm:py-3 bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f] font-semibold text-sm tracking-wider rounded-xl transition-colors whitespace-nowrap"
              >
                Play Now
              </button>
              <button
                type="button"
                onClick={() => setModal('how')}
                className="min-h-[44px] px-4 sm:px-5 py-2.5 sm:py-3 border border-[#c9a255]/50 text-[#f3efe6] hover:border-[#c9a255] hover:bg-[#c9a255]/10 text-sm rounded-xl transition-colors whitespace-nowrap"
              >
                How to Play
              </button>
              <button
                type="button"
                onClick={() => setModal('characters')}
                className="min-h-[44px] px-4 sm:px-5 py-2.5 sm:py-3 border border-white/20 text-[#d4cfc4] hover:border-[#c9a255]/60 text-sm rounded-xl transition-colors whitespace-nowrap"
              >
                Characters
              </button>
              <button
                type="button"
                onClick={() => setModal('settings')}
                className="min-h-[44px] px-4 sm:px-5 py-2.5 sm:py-3 border border-white/20 text-[#d4cfc4] hover:border-[#c9a255]/60 text-sm rounded-xl transition-colors whitespace-nowrap"
              >
                Settings
              </button>
            </div>
          </div>

          <div className="text-[11px] sm:text-xs text-[#9c978d] tracking-wide shrink-0">
            PC: WASD Move/Ride · Mouse Camera · E Interact/Ride · Space Brake · Mobile: Virtual Joystick + Touch Look
          </div>
        </div>
      )}

      {/* MULTIPLAYER LOBBY */}
      {room && room.phase === 'lobby' && (
        <LobbyScreen
          room={room}
          selfId={selfId}
          currentUser={currentUser}
          allUsers={allUsers}
          followingIds={followingIds}
          blockedUserIds={blockedUserIds}
          onSelectCharacter={(characterId) =>
            wsRef.current?.send({ type: 'room:select_character', characterId })
          }
          onToggleReady={(ready) => wsRef.current?.send({ type: 'room:set_ready', ready })}
          onUpdateSettings={(settings) =>
            wsRef.current?.send({ type: 'room:update_settings', settings })
          }
          onKickPlayer={(targetPlayerId) =>
            wsRef.current?.send({ type: 'room:kick', targetPlayerId })
          }
          onStartMatch={() => wsRef.current?.send({ type: 'room:start_match' })}
          onLeave={handleLeaveRoom}
          errorText={errorText}
        />
      )}

      {/* CINEMATIC OPENING SUBTITLES */}
      {room?.phase === 'cinematic_intro' && (
        <div className="fixed inset-0 z-30 flex flex-col justify-between p-8 pointer-events-none">
          <div className="flex justify-end pointer-events-auto">
            <button
              type="button"
              onClick={() => wsRef.current?.send({ type: 'intro:skip' })}
              className="px-4 py-2 text-xs bg-[#0c0c0f]/80 border border-[#c9a255]/45 text-[#e0be76] hover:bg-[#c9a255]/15 rounded-xl"
            >
              Skip Intro
            </button>
          </div>
          {subtitles && cinematicCaption && (
            <div className="text-center max-w-2xl mx-auto pb-8">
              <h2 className="font-mafia-display text-3xl sm:text-4xl tracking-[0.22em] text-[#e0be76]">
                {cinematicCaption.title}
              </h2>
              <p className="text-sm sm:text-base text-[#f3efe6] mt-2">{cinematicCaption.subtitle}</p>
            </div>
          )}
        </div>
      )}

      {/* SECRET ROLE REVEAL */}
      {room?.phase === 'role_reveal' && privateState && (
        <RoleRevealOverlay
          privateState={privateState}
          players={room.players}
          onContinue={() => wsRef.current?.send({ type: 'intro:skip' })}
        />
      )}

      {/* MAIN GAMEPLAY HUD */}
      {(soloMode || (room && (room.phase === 'playing' || room.phase === 'capture_event'))) && (
        <GameHUD
          room={room}
          selfId={selfId}
          currentRoomId={currentRoomId}
          playerPose={playerPose}
          privateState={privateState}
          messages={messages}
          nearby={nearby}
          rideStatus={rideStatus}
          bathroomActivity={bathroomActivity}
          onExitBathroomActivity={handleExitBathroomActivity}
          touchControlsMode={touchControlsMode}
          soloMode={soloMode}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          onOpenSettings={() => setModal('settings')}
          onPause={() => setModal('pause')}
          onInteract={handleInteract}
          onToggleRide={handleToggleRide}
          onCallMeeting={(reason) => wsRef.current?.send({ type: 'meeting:call', reason })}
          onSendChat={(channel: ChatChannel, text: string, recipientId?: string, topic?: NegotiationTopic) =>
            wsRef.current?.send({ type: 'chat:send', channel, text, recipientId, topic })
          }
          onCompleteMission={(missionId) =>
            wsRef.current?.send({ type: 'mission:complete', missionId })
          }
          onInviteRecruit={(targetPlayerId, message) =>
            wsRef.current?.send({ type: 'recruitment:invite', targetPlayerId, message })
          }
          onEliminateRefuser={(targetPlayerId) =>
            wsRef.current?.send({ type: 'recruitment:eliminate_refuser', targetPlayerId })
          }
          onEliminatePlayer={(targetPlayerId) =>
            wsRef.current?.send({ type: 'player:eliminate', targetPlayerId })
          }
          onInitiateCapture={(targetPlayerId) =>
            wsRef.current?.send({ type: 'capture:initiate', targetPlayerId })
          }
          onConfess={(recipientId) =>
            wsRef.current?.send({ type: 'player:confess_faction', recipientId })
          }
          onMobileMove={handleMobileMove}
          onBicycleTouchInput={handleBicycleTouchInput}
          onCameraPan={handleCameraPan}
          gardenState={gardenState}
          gardenEditMode={gardenEditMode}
          gardenToolMode={gardenToolMode}
          gardenActiveCatalogId={gardenActiveCatalogId}
          gardenSelectedItemId={gardenSelectedItemId}
          gardenPreviewScale={gardenPreviewScale}
          gardenCanUndo={gardenCanUndo}
          gardenCanRedo={gardenCanRedo}
          onEnterGardenMode={() => engineRef.current?.setGardenEditMode(true)}
          onExitGardenMode={() => engineRef.current?.setGardenEditMode(false)}
          onGardenSelectTool={(tool, catalogId) =>
            engineRef.current?.setGardenTool(tool, catalogId)
          }
          onGardenRotate={() => engineRef.current?.rotateGardenPreviewOrSelected()}
          onGardenScaleChange={(scale) => {
            if (!gardenSelectedItemId) setGardenPreviewScale(scale);
            engineRef.current?.setGardenPreviewOrSelectedScale(scale);
          }}
          onGardenUndo={() => engineRef.current?.gardenUndo()}
          onGardenRedo={() => engineRef.current?.gardenRedo()}
          onGardenClearAll={() => engineRef.current?.gardenClearAll()}
          onGardenDeleteSelected={() => engineRef.current?.deleteGardenSelected()}
          onGardenDeselect={() => engineRef.current?.selectGardenItem(null)}
          onGardenSetLighting={(lighting) => engineRef.current?.gardenSetLighting(lighting)}
          onGardenApplyLayout={(presetId) => engineRef.current?.gardenApplyLayout(presetId)}
          onGardenSaveDesign={(name) => engineRef.current?.gardenSaveDesign(name)}
          onGardenLoadDesign={(designId) => engineRef.current?.gardenLoadDesign(designId)}
          onGardenAcceptJob={(jobId) => engineRef.current?.gardenAcceptJob(jobId)}
          onGardenClaimJob={(jobId) => engineRef.current?.gardenClaimJob(jobId)}
          onGardenFocusPoint={(x, z) => engineRef.current?.focusGardenPoint(x, z)}
        />
      )}

      {/* PRIVATE RECRUITMENT INVITATION */}
      {room?.phase === 'playing' && privateState?.incomingRecruitment && (
        <RecruitmentModal
          offer={privateState.incomingRecruitment}
          onRespond={(offerId, accept) =>
            wsRef.current?.send({ type: 'recruitment:respond', offerId, accept })
          }
        />
      )}

      {/* CAPTURE & BETRAYAL */}
      {room?.phase === 'capture_event' && privateState && (
        <CaptureModal
          room={room}
          privateState={privateState}
          selfId={selfId}
          onCaptiveChoice={(eventId, choice) =>
            wsRef.current?.send({ type: 'capture:respond', eventId, choice })
          }
          onCircleVote={(eventId, decision) =>
            wsRef.current?.send({ type: 'capture:circle_vote', eventId, decision })
          }
        />
      )}

      {/* COUNCIL MEETING & VOTING */}
      {room?.phase === 'meeting' && room.meeting && (
        <MeetingModal
          room={room}
          meeting={room.meeting}
          selfId={selfId}
          messages={messages.filter((m) => m.channel === 'meeting')}
          onSendMeetingChat={(text) =>
            wsRef.current?.send({ type: 'chat:send', channel: 'meeting', text })
          }
          onAccuse={(targetPlayerId, note) =>
            wsRef.current?.send({ type: 'meeting:accuse', targetPlayerId, note })
          }
          onVote={(targetPlayerId) =>
            wsRef.current?.send({ type: 'meeting:vote', targetPlayerId })
          }
        />
      )}

      {/* ELIMINATION SEQUENCE */}
      {eliminationSeq && (
        <EliminationOverlay playerName={eliminationSeq.playerName} reason={eliminationSeq.reason} />
      )}

      {/* MATCH END */}
      {room?.phase === 'ended' && room.result && (
        <MatchEndScreen
          result={room.result}
          selfId={selfId}
          isHost={room.hostId === selfId}
          onReturnLobby={() => wsRef.current?.send({ type: 'room:return_lobby' })}
          onLeave={handleLeaveRoom}
        />
      )}

      {/* MODALS */}
      {modal === 'play' && (
        <PlayRoomModal
          defaultName={currentUser.displayName || 'Guest'}
          initialCode={initialInviteCode.current}
          onClose={() => setModal('none')}
          onCreate={handleCreateRoom}
          onJoin={handleJoinRoom}
          onExploreSolo={handleExploreSolo}
        />
      )}

      {modal === 'how' && <HowToPlayModal onClose={() => setModal('none')} />}
      {modal === 'characters' && <CharacterDossierModal onClose={() => setModal('none')} />}

      {modal === 'settings' && (
        <SettingsModal
          muted={muted}
          masterVol={masterVol}
          musicVol={musicVol}
          sfxVol={sfxVol}
          sensitivity={sensitivity}
          subtitles={subtitles}
          touchControlsMode={touchControlsMode}
          onChange={(p) => {
            if (p.muted !== undefined) setMuted(p.muted);
            if (p.masterVol !== undefined) setMasterVol(p.masterVol);
            if (p.musicVol !== undefined) setMusicVol(p.musicVol);
            if (p.sfxVol !== undefined) setSfxVol(p.sfxVol);
            if (p.sensitivity !== undefined) setSensitivity(p.sensitivity);
            if (p.subtitles !== undefined) setSubtitles(p.subtitles);
            if (p.touchControlsMode !== undefined) {
              setTouchControlsMode(p.touchControlsMode);
              try {
                localStorage.setItem('orbit_mafia_touch_controls', p.touchControlsMode);
              } catch {
                // Ignore storage write error
              }
            }
          }}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'pause' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4">
          <div className="w-full max-w-xs max-h-[90dvh] overflow-y-auto bg-[#121318] border border-[#c9a255]/45 rounded-2xl p-6 space-y-3 text-center">
            <h2 className="font-mafia-display text-2xl text-[#e0be76]">Paused</h2>
            <button
              type="button"
              onClick={() => setModal('none')}
              className="w-full py-2.5 bg-[#c9a255] text-[#0c0c0f] font-semibold text-sm rounded-xl"
            >
              Resume
            </button>
            <button
              type="button"
              onClick={() => setModal('settings')}
              className="w-full py-2.5 border border-white/20 text-[#f3efe6] text-sm rounded-xl"
            >
              Settings
            </button>
            <button
              type="button"
              onClick={handleLeaveRoom}
              className="w-full py-2.5 border border-[#a8394c]/60 text-[#d96c7e] text-sm rounded-xl"
            >
              {soloMode ? 'Exit Walkthrough' : 'Leave Gathering'}
            </button>
            <button
              type="button"
              onClick={() => {
                handleLeaveRoom();
                onExitToHub();
              }}
              className="w-full py-2.5 text-xs text-[#a6a29a] hover:text-[#f3efe6]"
            >
              Return to Orbit Gaming
            </button>
          </div>
        </div>
      )}

      {/* Toast Notifications */}
      {toast && (
        <div className="fixed top-20 right-4 z-50 max-w-xs bg-[#121318]/94 border border-[#c9a255]/50 rounded-xl px-4 py-3 shadow-2xl pointer-events-none">
          <div className="text-xs font-semibold text-[#e0be76]">{toast.title}</div>
          <div className="text-xs text-[#d4cfc4] mt-0.5">{toast.body}</div>
        </div>
      )}
    </div>
  );
}
