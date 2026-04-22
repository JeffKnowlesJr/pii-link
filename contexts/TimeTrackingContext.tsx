import React, { createContext, useState, useContext, useEffect, useRef, useCallback, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import {
  subscribeActiveTimer,
  setActiveTimer,
  deleteActiveTimer,
  type ActiveTimerData
} from '../firebase/services/activeTimerService';

interface TimeSegment {
  start: Date;
  end?: Date;
}

interface TimeTrackingContextType {
  isTimerActive: boolean;
  activeTimerId: string | null;
  startTime: Date | null;
  description: string;
  projectId: string;
  clientId: string;
  notes: string;
  billable: boolean;
  elapsedTime: number;
  pausedElapsedTime: number;
  timeSegments: TimeSegment[];
  startTimer: (description: string, projectId?: string, clientId?: string, notes?: string, billable?: boolean) => void;
  pauseTimer: () => void;
  resumeTimer: () => void;
  stopTimer: () => void;
  resetTimer: () => void;
  updateTimerData: (data: {description?: string; projectId?: string; clientId?: string; notes?: string; billable?: boolean}) => void;
}

const TimeTrackingContext = createContext<TimeTrackingContextType | undefined>(undefined);

interface TimeTrackingProviderProps {
  children: ReactNode;
}

export const TimeTrackingProvider: React.FC<TimeTrackingProviderProps> = ({ children }) => {
  const { currentUser } = useAuth();
  const [isTimerActive, setIsTimerActive] = useState(false);
  const [activeTimerId, setActiveTimerId] = useState<string | null>(null);
  const [startTime, setStartTime] = useState<Date | null>(null);
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [clientId, setClientId] = useState('');
  const [notes, setNotes] = useState('');
  const [billable, setBillable] = useState(true);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [pausedElapsedTime, setPausedElapsedTime] = useState(0);
  const [timeSegments, setTimeSegments] = useState<TimeSegment[]>([]);

  // Calculate total elapsed time from all time segments plus current segment if active
  const calculateTotalElapsedTime = (): number => {
    // Calculate time from completed segments
    let total = timeSegments.reduce((sum, segment) => {
      if (!segment.end) return sum;
      return sum + (segment.end.getTime() - segment.start.getTime()) / 1000;
    }, 0);
    
    // Add current active segment if timer is running
    if (isTimerActive && startTime) {
      const now = new Date();
      total += (now.getTime() - startTime.getTime()) / 1000;
    }
    
    return Math.floor(total);
  };

  const resetAllState = () => {
    setIsTimerActive(false);
    setActiveTimerId(null);
    setStartTime(null);
    setDescription('');
    setProjectId('');
    setClientId('');
    setNotes('');
    setBillable(true);
    setElapsedTime(0);
    setPausedElapsedTime(0);
    setTimeSegments([]);
  };

  // Reset timer state on user change (Firestore subscription will hydrate for new user)
  useEffect(() => {
    if (!currentUser) {
      resetAllState();
      return;
    }
    resetAllState();
  }, [currentUser]);

  // Subscribe to active timer in Firestore for cross-device sync
  const tenantIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentUser) return;
    const tenantId = currentUser.uid;
    tenantIdRef.current = tenantId;
    const unsubscribe = subscribeActiveTimer(tenantId, currentUser.uid, (data) => {
      if (tenantIdRef.current !== tenantId) return;
      if (!data) {
        resetAllState();
        return;
      }
      setStartTime(data.startTime);
      setDescription(data.description ?? '');
      setProjectId(data.projectId ?? '');
      setClientId(data.clientId ?? '');
      setNotes(data.notes ?? '');
      setBillable(typeof data.billable === 'boolean' ? data.billable : true);
      setTimeSegments(data.segments ?? []);
      setIsTimerActive(data.isActive ?? false);
      if (data.startTime && !isNaN(data.startTime.getTime())) {
        setActiveTimerId(`timer_${data.startTime.getTime()}`);
      } else {
        setActiveTimerId(null);
      }
      // Calculate elapsed from all completed segments
      let total = (data.segments ?? []).reduce((sum, seg) => {
        if (!seg.end) return sum;
        return sum + (seg.end.getTime() - seg.start.getTime()) / 1000;
      }, 0);
      // Include the currently active segment so the display doesn't flash to 00:00:00
      if (data.isActive && data.segments && data.segments.length > 0) {
        const lastSeg = data.segments[data.segments.length - 1];
        if (!lastSeg.end) {
          total += (Date.now() - lastSeg.start.getTime()) / 1000;
        }
      }
      setPausedElapsedTime(Math.floor(total));
      setElapsedTime(Math.floor(total));
    });
    return () => {
      tenantIdRef.current = null;
      unsubscribe();
    };
  }, [currentUser]);

  // Update elapsed time periodically when timer is active
  useEffect(() => {
    let intervalId: ReturnType<typeof setInterval> | null = null;
    
    if (isTimerActive) {
      intervalId = setInterval(() => {
        setElapsedTime(calculateTotalElapsedTime());
      }, 1000);
    } else {
      // When paused, still calculate total from segments
      setElapsedTime(calculateTotalElapsedTime());
    }
    
    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [isTimerActive, startTime, timeSegments]);

  // Save timer state to localStorage when changes occur
  useEffect(() => {
    if (!currentUser || !activeTimerId) return;
    
    localStorage.setItem(`floating_timer_${currentUser.uid}`, JSON.stringify({
      start: startTime ? startTime.toISOString() : null,
      description,
      projectId,
      clientId,
      notes,
      billable,
      pausedElapsed: pausedElapsedTime,
      isActive: isTimerActive,
      segments: timeSegments.map(seg => ({
        start: seg.start instanceof Date && !isNaN(seg.start.getTime()) ? seg.start.toISOString() : null,
        end: seg.end && seg.end instanceof Date && !isNaN(seg.end.getTime()) ? seg.end.toISOString() : undefined
      })).filter(seg => seg.start !== null)
    }));
  }, [currentUser, isTimerActive, startTime, description, projectId, clientId, notes, billable, activeTimerId, pausedElapsedTime, timeSegments]);

  const startTimer = (desc: string, projId: string = '', clientIdArg: string = '', notesArg: string = '', billableArg: boolean = true) => {
    const now = new Date();
    setStartTime(now);
    setDescription(desc);
    setProjectId(projId);
    setClientId(clientIdArg);
    setNotes(notesArg);
    setBillable(billableArg);
    setIsTimerActive(true);
    setElapsedTime(0);
    setPausedElapsedTime(0);
    setTimeSegments([{ start: now }]);
    setActiveTimerId(`timer_${now.getTime()}`);
    if (currentUser) {
      const payload: ActiveTimerData = {
        startTime: now,
        description: desc,
        projectId: projId,
        clientId: clientIdArg,
        notes: notesArg,
        billable: billableArg,
        segments: [{ start: now }],
        isActive: true,
        updatedAt: now
      };
      setActiveTimer(currentUser.uid, currentUser.uid, payload).catch(() => {});
    }
  };

  const pauseTimer = () => {
    if (!isTimerActive || !startTime) return;
    flushPendingWrite();

    const now = new Date();
    const updatedSegments = [...timeSegments];
    if (updatedSegments.length > 0) {
      const lastIndex = updatedSegments.length - 1;
      updatedSegments[lastIndex] = { ...updatedSegments[lastIndex], end: now };
    }
    setTimeSegments(updatedSegments);
    const totalElapsed = calculateTotalElapsedTime();
    setPausedElapsedTime(totalElapsed);
    setElapsedTime(totalElapsed);
    setIsTimerActive(false);

    if (currentUser) {
      const payload: ActiveTimerData = {
        startTime,
        description,
        projectId,
        clientId,
        notes,
        billable,
        segments: updatedSegments,
        isActive: false,
        updatedAt: now
      };
      setActiveTimer(currentUser.uid, currentUser.uid, payload).catch(() => {});
    }
  };

  const resumeTimer = () => {
    if (isTimerActive) return;
    flushPendingWrite();
    const now = new Date();
    const newSegments = [...timeSegments, { start: now }];
    setStartTime(now);
    setTimeSegments(newSegments);
    setIsTimerActive(true);

    if (currentUser) {
      const payload: ActiveTimerData = {
        startTime: now,
        description,
        projectId,
        clientId,
        notes,
        billable,
        segments: newSegments,
        isActive: true,
        updatedAt: now
      };
      setActiveTimer(currentUser.uid, currentUser.uid, payload).catch(() => {});
    }
  };

  const stopTimer = () => {
    // Cancel any pending debounced write so it doesn't restore data after delete
    if (pendingWriteRef.current) {
      clearTimeout(pendingWriteRef.current);
      pendingWriteRef.current = null;
    }
    pendingDataRef.current = null;

    resetAllState();
    if (currentUser) {
      deleteActiveTimer(currentUser.uid, currentUser.uid).catch(() => {});
      localStorage.removeItem(`floating_timer_${currentUser.uid}`);
    }
  };

  const resetTimer = () => {
    setElapsedTime(0);
    setPausedElapsedTime(0);
    setTimeSegments([]);

    if (isTimerActive) {
      const now = new Date();
      const newSegments = [{ start: now }];
      setStartTime(now);
      setTimeSegments(newSegments);
      if (currentUser && activeTimerId) {
        const payload: ActiveTimerData = {
          startTime: now,
          description,
          projectId,
          clientId,
          notes,
          billable,
          segments: newSegments,
          isActive: true,
          updatedAt: now
        };
        setActiveTimer(currentUser.uid, currentUser.uid, payload).catch(() => {});
      }
    } else {
      setStartTime(null);
      if (currentUser && activeTimerId) {
        const payload: ActiveTimerData = {
          startTime: null,
          description,
          projectId,
          clientId,
          notes,
          billable,
          segments: [],
          isActive: false,
          updatedAt: new Date()
        };
        setActiveTimer(currentUser.uid, currentUser.uid, payload).catch(() => {});
      }
    }
  };

  // Debounce Firestore writes from updateTimerData to prevent subscription thrashing
  const pendingWriteRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDataRef = useRef<ActiveTimerData | null>(null);

  const flushPendingWrite = useCallback(() => {
    if (pendingWriteRef.current) {
      clearTimeout(pendingWriteRef.current);
      pendingWriteRef.current = null;
    }
    if (pendingDataRef.current && currentUser) {
      setActiveTimer(currentUser.uid, currentUser.uid, pendingDataRef.current).catch(() => {});
      pendingDataRef.current = null;
    }
  }, [currentUser]);

  const updateTimerData = (data: {description?: string; projectId?: string; clientId?: string; notes?: string; billable?: boolean}) => {
    const newDesc = data.description !== undefined ? data.description : description;
    const newProj = data.projectId !== undefined ? data.projectId : projectId;
    const newClient = data.clientId !== undefined ? data.clientId : clientId;
    const newNotes = data.notes !== undefined ? data.notes : notes;
    const newBillable = data.billable !== undefined ? data.billable : billable;
    if (data.description !== undefined) setDescription(newDesc);
    if (data.projectId !== undefined) setProjectId(newProj);
    if (data.clientId !== undefined) setClientId(newClient);
    if (data.notes !== undefined) setNotes(newNotes);
    if (data.billable !== undefined) setBillable(newBillable);
    if (currentUser && activeTimerId) {
      const payload: ActiveTimerData = {
        startTime,
        description: newDesc,
        projectId: newProj,
        clientId: newClient,
        notes: newNotes,
        billable: newBillable,
        segments: timeSegments,
        isActive: isTimerActive,
        updatedAt: new Date()
      };
      pendingDataRef.current = payload;
      if (pendingWriteRef.current) clearTimeout(pendingWriteRef.current);
      pendingWriteRef.current = setTimeout(() => {
        if (pendingDataRef.current && currentUser) {
          setActiveTimer(currentUser.uid, currentUser.uid, pendingDataRef.current).catch(() => {});
          pendingDataRef.current = null;
        }
        pendingWriteRef.current = null;
      }, 500);
    }
  };

  return (
    <TimeTrackingContext.Provider
      value={{
        isTimerActive,
        activeTimerId,
        startTime,
        description,
        projectId,
        clientId,
        notes,
        billable,
        elapsedTime,
        pausedElapsedTime,
        timeSegments,
        startTimer,
        pauseTimer,
        resumeTimer,
        stopTimer,
        resetTimer,
        updateTimerData
      }}
    >
      {children}
    </TimeTrackingContext.Provider>
  );
};

export const useTimeTracking = (): TimeTrackingContextType => {
  const context = useContext(TimeTrackingContext);
  if (context === undefined) {
    throw new Error('useTimeTracking must be used within a TimeTrackingProvider');
  }
  return context;
}; 