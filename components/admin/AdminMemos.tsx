import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Alert,
  Avatar,
  Badge,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Divider,
  Drawer,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import NotificationsIcon from '@mui/icons-material/Notifications';
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import FeedbackIcon from '@mui/icons-material/Feedback';
import BugReportIcon from '@mui/icons-material/BugReport';
import LightbulbIcon from '@mui/icons-material/Lightbulb';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutline';
import CheckIcon from '@mui/icons-material/Check';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import UnarchiveOutlinedIcon from '@mui/icons-material/UnarchiveOutlined';
import EditNoteIcon from '@mui/icons-material/EditNote';
import SearchIcon from '@mui/icons-material/Search';
import FilterListIcon from '@mui/icons-material/FilterList';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import {
  getMemos,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  addMemo,
  deleteMemo,
} from '../../firebase/services/memoService';
import {
  getFeedbackForTenant,
  updateFeedback,
  deleteFeedback,
  type FeedbackEntry,
  type FeedbackCategory,
  type FeedbackStatus,
} from '../../firebase/services/feedbackService';
import type { AdminMemo, AdminMemoCategory, AdminMemoPriority } from '../../types/adminMemo';
import { useAuth } from '../../contexts/AuthContext';

// ─── Colour maps ──────────────────────────────────────────────────────────────

const CATEGORY_COLOR: Record<AdminMemoCategory, 'default' | 'info' | 'warning' | 'error' | 'success'> = {
  status: 'info',
  recommendation: 'success',
  alert: 'error',
  changelog: 'default',
};

const PRIORITY_COLOR: Record<AdminMemoPriority, string> = {
  low: 'text.secondary',
  medium: 'warning.main',
  high: 'error.main',
};

const FEEDBACK_CATEGORY_ICON: Record<FeedbackCategory, React.ReactNode> = {
  bug: <BugReportIcon sx={{ fontSize: 18 }} />,
  feature: <LightbulbIcon sx={{ fontSize: 18 }} />,
  general: <ChatBubbleOutlineIcon sx={{ fontSize: 18 }} />,
};

const FEEDBACK_CATEGORY_COLOR: Record<FeedbackCategory, 'error' | 'info' | 'default'> = {
  bug: 'error',
  feature: 'info',
  general: 'default',
};

const FEEDBACK_STATUS_COLOR: Record<FeedbackStatus, 'default' | 'warning' | 'success'> = {
  new: 'default',
  acknowledged: 'warning',
  resolved: 'success',
  archived: 'default',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatRelativeTime(ts: { toDate: () => Date } | Date | undefined): string {
  if (!ts) return '';
  const date = typeof (ts as { toDate?: () => Date }).toDate === 'function'
    ? (ts as { toDate: () => Date }).toDate()
    : (ts as Date);
  const diff = Date.now() - date.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}


// ─── MemoCard ─────────────────────────────────────────────────────────────────

interface MemoCardProps {
  memo: AdminMemo;
  onMarkRead: (id: string) => void;
  onDelete: (id: string) => void;
}

function MemoCard({ memo, onMarkRead, onDelete }: MemoCardProps) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        mb: 1.5,
        opacity: memo.read ? 0.6 : 1,
        borderLeft: memo.read ? undefined : '3px solid',
        borderLeftColor: memo.read ? undefined : 'primary.main',
        transition: 'opacity 0.2s',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
        <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main', flexShrink: 0, mt: 0.25 }}>
          <SmartToyIcon sx={{ fontSize: 18 }} />
        </Avatar>

        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap', mb: 0.5 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              {memo.author}
            </Typography>
            <Chip
              label={memo.category}
              size="small"
              color={CATEGORY_COLOR[memo.category]}
              sx={{ height: 18, fontSize: '0.65rem' }}
            />
            {memo.priority !== 'low' && (
              <Typography variant="caption" color={PRIORITY_COLOR[memo.priority]} sx={{ fontWeight: 600 }}>
                [{memo.priority.toUpperCase()}]
              </Typography>
            )}
            <Typography variant="caption" color="text.disabled" sx={{ ml: 'auto' }}>
              {formatRelativeTime(memo.createdAt)}
            </Typography>
          </Box>

          <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
            {memo.title}
          </Typography>

          <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
            {memo.message}
          </Typography>

          <Box sx={{ mt: 1, display: 'flex', gap: 0.5 }}>
            {!memo.read && memo.id && (
              <Button
                size="small"
                startIcon={<CheckIcon sx={{ fontSize: 14 }} />}
                onClick={() => onMarkRead(memo.id!)}
                sx={{ fontSize: '0.7rem', px: 1, py: 0.25, minHeight: 0 }}
              >
                Mark read
              </Button>
            )}
            {memo.id && (
              <Tooltip title="Delete memo">
                <IconButton
                  size="small"
                  onClick={() => onDelete(memo.id!)}
                  sx={{ ml: 'auto', opacity: 0.5, '&:hover': { opacity: 1, color: 'error.main' } }}
                >
                  <DeleteOutlineIcon sx={{ fontSize: 16 }} />
                </IconButton>
              </Tooltip>
            )}
          </Box>
        </Box>
      </Box>
    </Paper>
  );
}

// ─── FeedbackCard ─────────────────────────────────────────────────────────────

interface FeedbackCardProps {
  entry: FeedbackEntry;
  onUpdate: (entry: FeedbackEntry) => void;
  onDelete: (entry: FeedbackEntry) => void;
}

function FeedbackCard({ entry, onUpdate, onDelete }: FeedbackCardProps) {
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(entry.adminNote ?? '');
  const [saving, setSaving] = useState(false);

  const tenantId = useMemo(() => {
    const path = (entry as FeedbackEntry & { _path?: string })._path ?? '';
    const m = path.match(/^tenants\/([^/]+)\//);
    return m ? m[1] : null;
  }, [entry]);

  const handleStatusChange = async (status: FeedbackStatus) => {
    if (!entry.id || !tenantId) return;
    setSaving(true);
    try {
      await updateFeedback(tenantId, entry.id, { status });
      onUpdate({ ...entry, status, resolvedAt: status === 'resolved' ? { toDate: () => new Date() } as never : entry.resolvedAt });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNote = async () => {
    if (!entry.id || !tenantId) return;
    setSaving(true);
    try {
      await updateFeedback(tenantId, entry.id, { adminNote: note });
      onUpdate({ ...entry, adminNote: note });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveToggle = async () => {
    if (!entry.id || !tenantId) return;
    const newStatus: FeedbackStatus = currentStatus === 'archived' ? 'new' : 'archived';
    setSaving(true);
    try {
      await updateFeedback(tenantId, entry.id, { status: newStatus });
      onUpdate({ ...entry, status: newStatus });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!entry.id || !tenantId) return;
    setSaving(true);
    try {
      await deleteFeedback(tenantId, entry.id);
      onDelete(entry);
    } finally {
      setSaving(false);
    }
  };

  const currentStatus: FeedbackStatus = entry.status ?? 'new';

  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
        <Avatar
          sx={{
            width: 32,
            height: 32,
            bgcolor:
              FEEDBACK_CATEGORY_COLOR[entry.category] === 'error'
                ? 'error.main'
                : FEEDBACK_CATEGORY_COLOR[entry.category] === 'info'
                ? 'info.main'
                : 'text.secondary',
            flexShrink: 0,
            mt: 0.25,
          }}
        >
          {FEEDBACK_CATEGORY_ICON[entry.category]}
        </Avatar>

        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap', mb: 0.5 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              {entry.userEmail || entry.userId}
            </Typography>
            <Chip
              label={entry.category}
              size="small"
              color={FEEDBACK_CATEGORY_COLOR[entry.category]}
              sx={{ height: 18, fontSize: '0.65rem' }}
            />
            <Chip
              label={currentStatus}
              size="small"
              color={FEEDBACK_STATUS_COLOR[currentStatus]}
              variant="outlined"
              sx={{ height: 18, fontSize: '0.65rem' }}
            />
            <Typography variant="caption" color="text.disabled" sx={{ ml: 'auto' }}>
              {formatRelativeTime(entry.createdAt)}
            </Typography>
          </Box>

          <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
            {entry.message}
          </Typography>

          {entry.adminNote && !editing && (
            <Box sx={{ mt: 1, p: 1, bgcolor: 'action.hover', borderRadius: 1 }}>
              <Typography variant="caption" color="text.disabled" sx={{ fontWeight: 600 }}>
                Admin note:
              </Typography>
              <Typography variant="caption" display="block" color="text.secondary">
                {entry.adminNote}
              </Typography>
            </Box>
          )}

          <Collapse in={editing}>
            <Box sx={{ mt: 1, display: 'flex', gap: 1, alignItems: 'flex-end' }}>
              <TextField
                size="small"
                multiline
                rows={2}
                fullWidth
                placeholder="Admin note (internal)…"
                value={note}
                onChange={e => setNote(e.target.value)}
                sx={{ fontSize: '0.8rem' }}
              />
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                <Button size="small" variant="contained" onClick={handleSaveNote} disabled={saving} sx={{ whiteSpace: 'nowrap', fontSize: '0.7rem' }}>
                  Save
                </Button>
                <Button size="small" onClick={() => setEditing(false)} sx={{ fontSize: '0.7rem' }}>
                  Cancel
                </Button>
              </Box>
            </Box>
          </Collapse>

          <Box sx={{ mt: 1, display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
            {currentStatus === 'new' && (
              <Button size="small" onClick={() => handleStatusChange('acknowledged')} disabled={saving} sx={{ fontSize: '0.7rem', px: 1, py: 0.25, minHeight: 0 }}>
                Acknowledge
              </Button>
            )}
            {currentStatus !== 'resolved' && currentStatus !== 'archived' && (
              <Button size="small" color="success" onClick={() => handleStatusChange('resolved')} disabled={saving} sx={{ fontSize: '0.7rem', px: 1, py: 0.25, minHeight: 0 }}>
                Resolve
              </Button>
            )}
            {currentStatus === 'resolved' && (
              <Button size="small" onClick={() => handleStatusChange('new')} disabled={saving} sx={{ fontSize: '0.7rem', px: 1, py: 0.25, minHeight: 0 }}>
                Reopen
              </Button>
            )}
            <Tooltip title={currentStatus === 'archived' ? 'Unarchive' : 'Archive'}>
              <IconButton size="small" onClick={handleArchiveToggle} disabled={saving} sx={{ opacity: 0.6, '&:hover': { opacity: 1 } }}>
                {currentStatus === 'archived'
                  ? <UnarchiveOutlinedIcon sx={{ fontSize: 16 }} />
                  : <ArchiveOutlinedIcon sx={{ fontSize: 16 }} />}
              </IconButton>
            </Tooltip>
            <Tooltip title="Add/edit admin note">
              <IconButton size="small" onClick={() => setEditing(e => !e)} sx={{ opacity: 0.6, '&:hover': { opacity: 1 } }}>
                <EditNoteIcon sx={{ fontSize: 16 }} />
              </IconButton>
            </Tooltip>
            <Tooltip title="Delete permanently">
              <IconButton size="small" onClick={handleDelete} disabled={saving} sx={{ ml: 'auto', opacity: 0.5, '&:hover': { opacity: 1, color: 'error.main' } }}>
                <DeleteOutlineIcon sx={{ fontSize: 16 }} />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>
      </Box>
    </Paper>
  );
}

// ─── ComposeForm ──────────────────────────────────────────────────────────────

interface ComposeFormProps {
  onAdd: (memo: AdminMemo) => void;
  onCancel: () => void;
}

function ComposeForm({ onAdd, onCancel }: ComposeFormProps) {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState<AdminMemoCategory>('status');
  const [priority, setPriority] = useState<AdminMemoPriority>('low');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!title.trim() || !message.trim()) {
      setError('Title and message are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const id = await addMemo({ title: title.trim(), message: message.trim(), author: 'Admin', category, priority });
      const { Timestamp } = await import('firebase/firestore');
      onAdd({ id, title: title.trim(), message: message.trim(), author: 'Admin', category, priority, read: false, createdAt: Timestamp.now() });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add memo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
      <Typography variant="subtitle2" sx={{ mb: 1.5, fontWeight: 700 }}>
        New Memo
      </Typography>

      {error && <Alert severity="error" sx={{ mb: 1.5, fontSize: '0.8rem' }}>{error}</Alert>}

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <TextField size="small" label="Title" value={title} onChange={e => setTitle(e.target.value)} fullWidth autoFocus />
        <TextField size="small" label="Message" value={message} onChange={e => setMessage(e.target.value)} multiline rows={3} fullWidth />

        <Box sx={{ display: 'flex', gap: 1 }}>
          <FormControl size="small" sx={{ flex: 1 }}>
            <InputLabel>Category</InputLabel>
            <Select value={category} label="Category" onChange={e => setCategory(e.target.value as AdminMemoCategory)}>
              <MenuItem value="status">Status</MenuItem>
              <MenuItem value="recommendation">Recommendation</MenuItem>
              <MenuItem value="alert">Alert</MenuItem>
              <MenuItem value="changelog">Changelog</MenuItem>
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ flex: 1 }}>
            <InputLabel>Priority</InputLabel>
            <Select value={priority} label="Priority" onChange={e => setPriority(e.target.value as AdminMemoPriority)}>
              <MenuItem value="low">Low</MenuItem>
              <MenuItem value="medium">Medium</MenuItem>
              <MenuItem value="high">High</MenuItem>
            </Select>
          </FormControl>
        </Box>

        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
          <Button size="small" onClick={onCancel} disabled={saving}>Cancel</Button>
          <Button size="small" variant="contained" onClick={handleSubmit} disabled={saving}
            startIcon={saving ? <CircularProgress size={14} /> : undefined}
          >
            {saving ? 'Saving…' : 'Post memo'}
          </Button>
        </Box>
      </Box>
    </Paper>
  );
}

// ─── AdminMemos (main component) ──────────────────────────────────────────────

export function AdminMemos() {
  const { currentUser, superAdminClaim, systemRole } = useAuth();

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState(0);

  // Memos state
  const [memos, setMemos] = useState<AdminMemo[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [composing, setComposing] = useState(false);

  // Feedback state
  const [feedback, setFeedback] = useState<FeedbackEntry[]>([]);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackUnread, setFeedbackUnread] = useState(0);

  // Filters
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState<AdminMemoCategory | 'all'>('all');
  const [filterRead, setFilterRead] = useState<'all' | 'unread'>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [feedbackFilter, setFeedbackFilter] = useState<FeedbackStatus | 'all'>('all');

  // Error state
  const [error, setError] = useState<string | null>(null);

  const claimMismatch = systemRole === 'superAdmin' && !superAdminClaim;

  // ── Load memos ──────────────────────────────────────────────────────────────

  const refreshUnread = useCallback(async () => {
    if (!superAdminClaim) return;
    try {
      const count = await getUnreadCount();
      setUnreadCount(count);
    } catch (err: unknown) {
      console.warn('AdminMemos: failed to refresh unread count', err);
    }
  }, [superAdminClaim]);

  const loadMemos = useCallback(async () => {
    if (!superAdminClaim) {
      if (claimMismatch) setError('Your superAdmin custom claim is not set. The bell is visible but memos cannot be loaded until the claim is provisioned. Run: npm run claims:set <uid> superAdmin, then sign out and back in.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await getMemos(50);
      setMemos(data);
      setUnreadCount(data.filter(m => !m.read).length);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
        setError('Permission denied loading memos. Your superAdmin claim may be stale — sign out and back in, then try again.');
      } else {
        setError(`Failed to load memos: ${msg}`);
      }
    } finally {
      setLoading(false);
    }
  }, [superAdminClaim, claimMismatch]);

  const loadFeedback = useCallback(async () => {
    if (!currentUser) return;
    setFeedbackLoading(true);
    setError(null);
    try {
      const data = await getFeedbackForTenant(currentUser.uid, 50);
      setFeedback(data);
      setFeedbackUnread(data.filter(f => !f.status || f.status === 'new').length);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
        setError('Permission denied loading feedback. Firestore rules may not be deployed yet — run: firebase deploy --only firestore:rules');
      } else {
        setError(`Failed to load feedback: ${msg}`);
      }
    } finally {
      setFeedbackLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    refreshUnread();
    const interval = setInterval(refreshUnread, 60_000);
    return () => clearInterval(interval);
  }, [refreshUnread]);

  // ── Actions ─────────────────────────────────────────────────────────────────

  const handleOpen = () => {
    setOpen(true);
    loadMemos();
  };

  const handleMarkRead = async (id: string) => {
    await markAsRead(id);
    setMemos(prev => prev.map(m => m.id === id ? { ...m, read: true } : m));
    setUnreadCount(c => Math.max(0, c - 1));
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await markAllAsRead();
      setMemos(prev => prev.map(m => ({ ...m, read: true })));
      setUnreadCount(0);
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteMemo(id);
    setMemos(prev => {
      const next = prev.filter(m => m.id !== id);
      setUnreadCount(next.filter(m => !m.read).length);
      return next;
    });
  };

  const handleMemoAdded = (memo: AdminMemo) => {
    setMemos(prev => [memo, ...prev]);
    setUnreadCount(c => c + 1);
    setComposing(false);
  };

  const handleFeedbackUpdate = (updated: FeedbackEntry) => {
    setFeedback(prev => prev.map(f => f.id === updated.id ? updated : f));
    setFeedbackUnread(prev => {
      const wasNew = feedback.find(f => f.id === updated.id)?.status === 'new' || !feedback.find(f => f.id === updated.id)?.status;
      const isNowNew = updated.status === 'new';
      if (wasNew && !isNowNew) return Math.max(0, prev - 1);
      if (!wasNew && isNowNew) return prev + 1;
      return prev;
    });
  };

  const handleFeedbackDelete = async (entry: FeedbackEntry) => {
    setFeedback(prev => prev.filter(f => f.id !== entry.id));
    if (!entry.status || entry.status === 'new') {
      setFeedbackUnread(c => Math.max(0, c - 1));
    }
  };

  // ── Filtered views ───────────────────────────────────────────────────────────

  const filteredMemos = useMemo(() => {
    let list = memos;
    if (filterRead === 'unread') list = list.filter(m => !m.read);
    if (filterCategory !== 'all') list = list.filter(m => m.category === filterCategory);
    if (search.trim()) {
      const lc = search.toLowerCase();
      list = list.filter(m => m.title.toLowerCase().includes(lc) || m.message.toLowerCase().includes(lc));
    }
    return list;
  }, [memos, filterRead, filterCategory, search]);

  const filteredFeedback = useMemo(() => {
    // Archived entries are hidden unless explicitly selected
    const base = feedbackFilter === 'archived'
      ? feedback.filter(f => f.status === 'archived')
      : feedback.filter(f => f.status !== 'archived');
    if (feedbackFilter === 'all' || feedbackFilter === 'archived') return base;
    return base.filter(f => (f.status ?? 'new') === feedbackFilter);
  }, [feedback, feedbackFilter]);

  const totalBadge = unreadCount + feedbackUnread;

  return (
    <>
      <Tooltip title="Admin memos & feedback">
        <IconButton color="inherit" onClick={handleOpen} sx={{ ml: 0.5 }}>
          <Badge badgeContent={totalBadge} color="error" max={99}>
            {totalBadge > 0 ? <NotificationsIcon /> : <NotificationsNoneIcon />}
          </Badge>
        </IconButton>
      </Tooltip>

      <Drawer
        anchor="right"
        open={open}
        onClose={() => setOpen(false)}
        PaperProps={{ sx: { width: { xs: '100vw', sm: 440 }, display: 'flex', flexDirection: 'column' } }}
      >
        {/* Header */}
        <Box sx={{ px: 2.5, py: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
          {tab === 0 ? <SmartToyIcon color="primary" /> : <FeedbackIcon color="primary" />}
          <Typography variant="h6" sx={{ flex: 1, fontWeight: 700 }}>
            {tab === 0 ? 'Admin Memos' : 'User Feedback'}
          </Typography>

          {tab === 0 && (
            <Box sx={{ display: 'flex', gap: 0.5 }}>
              <Tooltip title="Toggle filters">
                <IconButton size="small" onClick={() => setShowFilters(f => !f)} color={showFilters ? 'primary' : 'default'}>
                  <FilterListIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Compose memo">
                <IconButton size="small" onClick={() => setComposing(c => !c)} color={composing ? 'primary' : 'default'}>
                  <EditNoteIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              {unreadCount > 0 && (
                <Tooltip title="Mark all as read">
                  <span>
                    <IconButton size="small" onClick={handleMarkAllRead} disabled={markingAll}>
                      {markingAll ? <CircularProgress size={18} /> : <DoneAllIcon fontSize="small" />}
                    </IconButton>
                  </span>
                </Tooltip>
              )}
            </Box>
          )}
        </Box>

        {/* Claim mismatch banner */}
        {claimMismatch && (
          <Alert severity="warning" icon={<WarningAmberIcon />} sx={{ mx: 2, mb: 1, fontSize: '0.78rem' }}>
            SuperAdmin claim not set — memos and feedback cannot load. Run:<br />
            <code>npm run claims:set {'<uid>'} superAdmin</code><br />
            Then sign out and back in.
          </Alert>
        )}

        {/* Error banner */}
        {error && (
          <Alert severity="error" onClose={() => setError(null)} sx={{ mx: 2, mb: 1, fontSize: '0.78rem' }}>
            {error}
          </Alert>
        )}

        <Tabs
          value={tab}
          onChange={(_, v) => {
            setTab(v);
            setError(null);
            if (v === 1 && feedback.length === 0) loadFeedback();
          }}
          variant="fullWidth"
          sx={{ minHeight: 36 }}
        >
          <Tab
            label={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                Memos
                {unreadCount > 0 && (
                  <Chip label={unreadCount} size="small" color="error" sx={{ height: 16, fontSize: '0.6rem', '& .MuiChip-label': { px: 0.75 } }} />
                )}
              </Box>
            }
            sx={{ minHeight: 36, py: 0 }}
          />
          <Tab
            label={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                Feedback
                {feedbackUnread > 0 && (
                  <Chip label={feedbackUnread} size="small" color="warning" sx={{ height: 16, fontSize: '0.6rem', '& .MuiChip-label': { px: 0.75 } }} />
                )}
              </Box>
            }
            sx={{ minHeight: 36, py: 0 }}
          />
        </Tabs>
        <Divider />

        {/* Filter bar — Memos */}
        <Collapse in={tab === 0 && showFilters}>
          <Box sx={{ px: 2, pt: 1.5, pb: 1, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <TextField
              size="small"
              placeholder="Search memos…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              sx={{ flex: 2, minWidth: 140 }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ fontSize: 16, color: 'text.disabled' }} />
                  </InputAdornment>
                ),
              }}
            />
            <FormControl size="small" sx={{ flex: 1, minWidth: 110 }}>
              <InputLabel>Category</InputLabel>
              <Select value={filterCategory} label="Category" onChange={e => setFilterCategory(e.target.value as AdminMemoCategory | 'all')}>
                <MenuItem value="all">All</MenuItem>
                <MenuItem value="status">Status</MenuItem>
                <MenuItem value="alert">Alert</MenuItem>
                <MenuItem value="recommendation">Rec</MenuItem>
                <MenuItem value="changelog">Changelog</MenuItem>
              </Select>
            </FormControl>
            <FormControl size="small" sx={{ flex: 1, minWidth: 90 }}>
              <InputLabel>Show</InputLabel>
              <Select value={filterRead} label="Show" onChange={e => setFilterRead(e.target.value as 'all' | 'unread')}>
                <MenuItem value="all">All</MenuItem>
                <MenuItem value="unread">Unread</MenuItem>
              </Select>
            </FormControl>
          </Box>
          <Divider />
        </Collapse>

        {/* Filter bar — Feedback */}
        <Collapse in={tab === 1}>
          <Box sx={{ px: 2, pt: 1, pb: 0.5, display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
            {(['all', 'new', 'acknowledged', 'resolved', 'archived'] as const).map(s => (
              <Chip
                key={s}
                label={s}
                size="small"
                variant={feedbackFilter === s ? 'filled' : 'outlined'}
                color={feedbackFilter === s ? (s === 'resolved' ? 'success' : s === 'acknowledged' ? 'warning' : 'default') : 'default'}
                onClick={() => setFeedbackFilter(s)}
                sx={{ cursor: 'pointer', fontSize: '0.7rem' }}
              />
            ))}
          </Box>
          <Divider sx={{ mt: 0.5 }} />
        </Collapse>

        {/* Body */}
        <Box sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
          {tab === 0 ? (
            <>
              <Collapse in={composing}>
                <ComposeForm onAdd={handleMemoAdded} onCancel={() => setComposing(false)} />
              </Collapse>

              {loading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                  <CircularProgress size={32} />
                </Box>
              ) : filteredMemos.length === 0 ? (
                <Box sx={{ textAlign: 'center', py: 6 }}>
                  <NotificationsNoneIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }} />
                  <Typography color="text.secondary" variant="body2">
                    {memos.length === 0 ? 'No memos yet. Run the seed script or compose one above.' : 'No memos match your filters.'}
                  </Typography>
                </Box>
              ) : (
                filteredMemos.map(memo => (
                  <MemoCard key={memo.id} memo={memo} onMarkRead={handleMarkRead} onDelete={handleDelete} />
                ))
              )}
            </>
          ) : (
            feedbackLoading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                <CircularProgress size={32} />
              </Box>
            ) : filteredFeedback.length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 6 }}>
                <FeedbackIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }} />
                <Typography color="text.secondary" variant="body2">
                  {feedback.length === 0
                    ? 'No feedback yet. Feedback submitted via the widget will appear here.'
                    : 'No feedback matches this filter.'}
                </Typography>
              </Box>
            ) : (
              filteredFeedback.map(entry => (
                <FeedbackCard key={entry.id} entry={entry} onUpdate={handleFeedbackUpdate} onDelete={handleFeedbackDelete} />
              ))
            )
          )}
        </Box>

        {/* Footer */}
        <Divider />
        <Box sx={{ px: 2.5, py: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="caption" color="text.disabled">
            Visible to superAdmins only
          </Typography>
          <Typography variant="caption" color="text.disabled">
            {tab === 0
              ? `${filteredMemos.length} / ${memos.length} memo${memos.length !== 1 ? 's' : ''}`
              : `${filteredFeedback.length} / ${feedback.length} entr${feedback.length !== 1 ? 'ies' : 'y'}`}
          </Typography>
        </Box>
      </Drawer>
    </>
  );
}
